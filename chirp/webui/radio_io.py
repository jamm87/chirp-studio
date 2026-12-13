# Copyright 2026 CHIRP contributors
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU General Public License
# along with this program.  If not, see <http://www.gnu.org/licenses/>.

"""Serial ports, model list and clone (download/upload) jobs.

Ported from chirp/wxui/clone.py, which imports wx at module level:
open_serial (clone.py:158), port_label / port_sort_key (278/298), the
vendor/model list with aliases (ChirpCloneDialog.__init__ 422-436 and
_add_aliases 565) and CloneThread (74).
"""

import datetime
import logging
import os
import platform
import re
import threading
import time
import uuid

import serial
from serial.tools import list_ports

from chirp import chirp_common
from chirp import directory
from chirp import errors
from chirp import platform as chirp_platform

LOG = logging.getLogger(__name__)
_MODELS = None
_MODEL_INDEX = {}
FAKE_PORTS = {}


# ---- ports ---------------------------------------------------------------

def port_label(port):
    if platform.system() == 'Windows':
        label_fmt = '%(dev)s: %(desc)s'
    else:
        label_fmt = '%(desc)s (%(dev)s)'
    dev = port.device
    if dev.startswith('/dev/'):
        dev = dev.split('/dev/')[1]
    if not port.description or port.description == 'n/a':
        return dev
    return label_fmt % {'desc': port.description, 'dev': dev}


def port_sort_key(port):
    key = port.device
    if platform.system() == 'Windows':
        m = re.match('^COM([0-9]+)$', port.device)
        if m:
            key = 'COM%08i' % int(m.group(1))
    return key


def list_serial_ports():
    ports = []
    for p in sorted(list_ports.comports(), key=port_sort_key):
        ports.append({'device': p.device, 'label': port_label(p),
                      'description': p.description or '',
                      'usb': bool(getattr(p, 'vid', None))})
    for name in FAKE_PORTS:
        ports.append({'device': name, 'label': name, 'description': 'Fake',
                      'usb': False})
    return ports


def register_fake_ports():
    from chirp.drivers import fake
    FAKE_PORTS.update({
        'Fake F7E': fake.FakeKenwoodSerial,
        'Fake UV-PRO': fake.FakeUVProSerial,
        'Fake UV17': fake.FakeUV17Serial,
        'Fake UV17Pro': fake.FakeUV17ProSerial,
    })


def open_serial(port, rclass):
    if port in FAKE_PORTS:
        return FAKE_PORTS[port]()
    write_timeout = 2
    if '://' in port:
        pipe = serial.serial_for_url(port, do_not_open=True)
        pipe.timeout = 0.25
        pipe.write_timeout = write_timeout
        pipe.rtscts = rclass.HARDWARE_FLOW
        pipe.rts = rclass.WANTS_RTS
        pipe.dtr = rclass.WANTS_DTR
        try:
            pipe.open()
        except NotImplementedError:
            pipe.write_timeout = None
            pipe.open()
        pipe.baudrate = rclass.BAUD_RATE
    else:
        from chirp import serialtrace
        pipe = serialtrace.SerialTrace(baudrate=rclass.BAUD_RATE,
                                       rtscts=rclass.HARDWARE_FLOW,
                                       timeout=0.25,
                                       write_timeout=write_timeout)
        pipe.rts = rclass.WANTS_RTS
        pipe.dtr = rclass.WANTS_DTR
        pipe.port = port
        pipe.open()
    return pipe


# ---- models --------------------------------------------------------------

def _alias_class(rclass, alias):
    class DynamicRadioAlias(rclass):
        _orig_rclass = rclass
        VENDOR = alias.VENDOR
        MODEL = alias.MODEL
        VARIANT = alias.VARIANT
    return DynamicRadioAlias


def model_id(rclass):
    base = getattr(rclass, '_orig_rclass', rclass)
    rcid = directory.radio_class_id(base)
    if base is rclass or (
            (rclass.VENDOR, rclass.MODEL, rclass.VARIANT or '') ==
            (base.VENDOR, base.MODEL, base.VARIANT or '')):
        return rcid
    return '%s|%s|%s|%s' % (rcid, rclass.VENDOR, rclass.MODEL,
                            rclass.VARIANT)


def list_models(include_detected=False):
    """All clone-mode and live radio models, aliases included."""
    global _MODELS
    if _MODELS is not None and not include_detected:
        return _MODELS
    out = []
    for rclass in list(directory.DRV_TO_RADIO.values()):
        if not (issubclass(rclass, chirp_common.CloneModeRadio) or
                issubclass(rclass, chirp_common.LiveRadio)):
            continue
        if getattr(rclass, '_DETECTED_BY', None) and not include_detected:
            continue
        classes = [rclass] + [_alias_class(rclass, a)
                              for a in rclass.ALIASES]
        for cls in classes:
            mid = model_id(cls)
            _MODEL_INDEX[mid] = cls
            out.append({'id': mid, 'vendor': cls.VENDOR, 'model': cls.MODEL,
                        'variant': cls.VARIANT or '',
                        'live': issubclass(cls, chirp_common.LiveRadio)})
    out.sort(key=lambda m: (m['vendor'].lower(), m['model'].lower(),
                            m['variant']))
    if not include_detected:
        _MODELS = out
    return out


def get_model(mid):
    if not _MODEL_INDEX:
        list_models()
    if mid not in _MODEL_INDEX:
        list_models(include_detected=True)
    try:
        return _MODEL_INDEX[mid]
    except KeyError:
        raise ValueError(_('Unknown radio model %s') % mid)


def class_features(rclass):
    """Features for a class without an open radio (None if unavailable)."""
    try:
        return rclass(None).get_features()
    except Exception as e:
        LOG.debug('Unable to get features for %s: %s', rclass, e)
        return None


def prompts(rclass):
    p = rclass.get_prompts()
    return {'experimental': p.experimental or '', 'info': p.info or '',
            'pre_download': p.pre_download or '',
            'pre_upload': p.pre_upload or ''}


# ---- backups (main.py ChirpMain._make_backup) -----------------------------

def make_backup(radio, backup_type, conf):
    if not isinstance(radio, chirp_common.CloneModeRadio):
        return None
    backup_dir = chirp_platform.get_platform().config_file('backups')
    now = datetime.datetime.now()
    fn = os.path.join(backup_dir, '%s_%s_%s' % (
        directory.radio_class_id(getattr(radio, '_orig_rclass',
                                         radio.__class__)),
        backup_type, now.strftime('%Y%m%dT%H%M%S.img')))
    try:
        os.makedirs(backup_dir, exist_ok=True)
        radio.save(fn)
    except Exception as e:
        LOG.warning('Failed to backup %s %s: %s', backup_type, radio, e)
        return None
    try:
        keep_days = conf.get_int('keep_backups_days', 'prefs')
    except TypeError:
        keep_days = 365
    try:
        for f in os.listdir(backup_dir):
            path = os.path.join(backup_dir, f)
            age = (time.time() - os.stat(path).st_mtime) // 86400
            if keep_days and keep_days > 0 and age > keep_days:
                os.remove(path)
    except Exception as e:
        LOG.warning('Failed to prune backups: %s', e)
    return fn


# ---- jobs (clone.py CloneThread) ------------------------------------------

# Some radios restart after a clone and do not answer meanwhile. A Baofeng
# K5-Plus needs between 2.5 and 3 seconds.
SETTLE_S = 5
_LAST_CLONE = {}        # port -> when its last transfer ended


def settle(job, port):
    """Wait until the radio on @port can answer again after a transfer."""
    until = _LAST_CLONE.get(port, -SETTLE_S) + SETTLE_S
    while time.monotonic() < until and not job.cancelled:
        time.sleep(0.1)


def transfer_ended(port):
    if port not in FAKE_PORTS:
        _LAST_CLONE[port] = time.monotonic()


def save_radio_contents(job, port, rclass, conf):
    """Read the radio on @port and keep the image. Returns its path.

    Raises if anything goes wrong, so that a caller about to write to the
    radio stops first. Returns None only if the job was cancelled.
    """
    settle(job, port)
    if job.cancelled:
        return None
    job.pipe = open_serial(port, rclass)
    radio = rclass(job.pipe)
    radio.status_fn = job.status
    radio.sync_in()
    if job.cancelled:
        return None
    path = make_backup(radio, 'before_upload', conf)
    if not path:
        raise errors.RadioError('The radio was read, but the copy could not '
                                'be saved to disk')
    job.release()
    return path


class Job:
    def __init__(self, kind, title, events):
        self.id = uuid.uuid4().hex[:10]
        self.kind = kind
        self.title = title
        self.events = events
        self.cancelled = False
        self.pipe = None
        self.port = None        # set for transfers that use the cable
        self.thread = None
        self._last = 0
        self.stage = None       # shown instead of the driver's message

    def status(self, status):
        now = time.monotonic()
        pct = 0
        if status.max:
            pct = min(100.0, 100.0 * status.cur / status.max)
        if now - self._last < 0.1 and pct < 100:
            return
        self._last = now
        if not self.cancelled:
            self.events.publish('job.progress', {
                'job_id': self.id, 'kind': self.kind, 'title': self.title,
                'msg': self.stage or status.msg, 'cur': status.cur, 'max': status.max,
                'pct': round(pct, 1)})

    def cancel(self):
        self.cancelled = True
        if self.pipe is not None:
            try:
                self.pipe.close()
            except Exception:
                pass

    def release(self):
        """Let go of the port. Done before saying a transfer has finished,
        or the next one could find the port still taken."""
        pipe, self.pipe = self.pipe, None
        if pipe is None:
            return
        try:
            pipe.close()
        except Exception:
            LOG.exception('Job %s could not close its port', self.id)
        if self.port:
            transfer_ended(self.port)

    def fail(self, e):
        if self.cancelled:
            LOG.warning('Job %s failed after cancel: %s', self.id, e)
            return
        info = {'job_id': self.id, 'kind': self.kind, 'error': str(e),
                'before_write': getattr(self, 'before_write', False),
                'type': e.__class__.__name__}
        if isinstance(e, errors.SpecificRadioError):
            try:
                info['link'] = e.get_link()
            except Exception:
                pass
        self.events.publish('job.failed', info)

    def start(self, fn):
        def run():
            try:
                fn(self)
            except Exception as e:
                LOG.exception('Job %s failed: %s', self.id, e)
                self.fail(e)
            finally:
                self.release()
        self.thread = threading.Thread(target=run, daemon=True,
                                       name='job-%s' % self.id)
        self.thread.start()
        return self
