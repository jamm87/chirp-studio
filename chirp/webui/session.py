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

"""Application state shared by all RPC calls, plus the event bus."""

import copy
import datetime
import json
import logging
import os
import queue
import re
import sys
import threading
import time
from importlib import resources

from chirp import bandplan
from chirp import chirp_common
from chirp import directory
from chirp import platform as chirp_platform
from chirp import settings as rs
from chirp.webui import document
from chirp.webui import radio_io
from chirp.wxui import config

LOG = logging.getLogger(__name__)
KEEP_RECENT = 10


class EventBus:
    def __init__(self):
        self._clients = set()
        self._lock = threading.Lock()

    def subscribe(self):
        q = queue.Queue(maxsize=2000)
        with self._lock:
            self._clients.add(q)
        return q

    def unsubscribe(self, q):
        with self._lock:
            self._clients.discard(q)

    def publish(self, topic, data):
        msg = {'topic': topic, 'data': data}
        with self._lock:
            clients = list(self._clients)
        for q in clients:
            try:
                q.put_nowait(msg)
            except queue.Full:
                LOG.warning('Dropping event %s for slow client', topic)


class Session:
    def __init__(self, host=None):
        self.conf = config.get()
        self.events = EventBus()
        self.host = host
        self.docs = {}
        self.order = []
        self.jobs = {}
        self.clip = None
        self.clip_text = None
        self._default_bandplan()
        self.bandplans = bandplan.BandPlans(self.conf)
        self._lock = threading.RLock()
        self.library = None

    @staticmethod
    def locale_country():
        """ISO country code from the system locale ('' if unknown)."""
        import locale
        try:
            loc = locale.getlocale()[0] or ''
        except ValueError:
            loc = ''
        if not loc and sys.platform == 'win32':
            try:
                import ctypes
                lcid = ctypes.windll.kernel32.GetUserDefaultUILanguage()
                loc = locale.windows_locale.get(lcid, '')
            except Exception:
                loc = ''
        if loc.lower().startswith(('spanish_spain', 'es_es', 'es-es')):
            return 'ES'
        return re.split(r'[_\-.]', loc)[1].upper() if \
            re.search(r'[_\-]', loc) else ''

    COUNTRY_NAMES = {
        'ES': 'Spain', 'PT': 'Portugal', 'FR': 'France', 'IT': 'Italy',
        'DE': 'Germany', 'GB': 'United Kingdom', 'IE': 'Ireland',
        'NL': 'Netherlands', 'BE': 'Belgium', 'CH': 'Switzerland',
        'AT': 'Austria', 'PL': 'Poland', 'CZ': 'Czech Republic',
        'SE': 'Sweden', 'NO': 'Norway', 'DK': 'Denmark', 'FI': 'Finland',
        'US': 'United States', 'CA': 'Canada', 'MX': 'Mexico',
        'AR': 'Argentina', 'CL': 'Chile', 'CO': 'Colombia', 'BR': 'Brazil',
        'AU': 'Australia', 'NZ': 'New Zealand',
    }

    def locale_country_name(self):
        return self.COUNTRY_NAMES.get(self.locale_country(), '')

    def _default_bandplan(self):
        """Pick a band plan from the locale once (CHIRP defaults to NA)."""
        if self.conf.get('bandplan_chosen', 'webui'):
            return
        loc = ''
        country = self.locale_country()
        if country in ('US', 'CA', 'MX', 'PR'):
            plan = 'north_america'
        elif country in ('AU', 'NZ'):
            plan = 'australia'
        elif country in ('JP', 'CN', 'KR', 'IN', 'TW', 'TH', 'ID', 'PH',
                         'MY', 'SG', 'VN'):
            plan = 'iaru_r3'
        elif country in ('BR', 'AR', 'CL', 'CO', 'PE', 'VE', 'UY'):
            plan = 'iaru_r2'
        elif country:
            plan = 'iaru_r1'
        else:
            plan = None
        if plan:
            for short in ('north_america', 'australia', 'iaru_r1', 'iaru_r2',
                          'iaru_r3'):
                self.conf.set_bool(short, short == plan, 'bandplan')
        self.conf.set('bandplan_chosen', plan or 'default', 'webui')
        LOG.info('Default band plan for locale %r: %s', loc, plan)

    # ---- documents -----------------------------------------------------
    def add(self, doc):
        with self._lock:
            self.docs[doc.id] = doc
            self.order.append(doc.id)
        self.events.publish('session.changed', {})
        return doc

    def doc(self, doc_id):
        try:
            return self.docs[doc_id]
        except KeyError:
            raise ValueError(_('That radio is no longer open'))

    def close(self, doc_id):
        with self._lock:
            doc = self.docs.pop(doc_id, None)
            if doc_id in self.order:
                self.order.remove(doc_id)
        if doc and doc.live:
            try:
                doc.radio.pipe.close()
            except Exception:
                pass
        self.events.publish('session.changed', {})

    def find_path(self, path):
        path = os.path.abspath(path)
        for doc in self.docs.values():
            if doc.path and os.path.abspath(doc.path) == path:
                return doc
        return None

    # ---- prefs ---------------------------------------------------------
    # Web UI preferences live in their own JSON file, read and written on
    # every change. chirp.config is rewritten whole from each process's
    # in-memory copy, so two CHIRP windows would undo each other's prefs.
    def _prefs_path(self):
        # Same directory as the active chirp.config (honours --config-dir
        # and the temporary configs used by tests)
        base = getattr(config._CONFIG, '_ChirpConfig__basepath', None) or \
            chirp_platform.get_platform().config_dir()
        return os.path.join(base, 'webui_prefs.json')

    def _read_prefs(self):
        try:
            with open(self._prefs_path(), encoding='utf-8') as f:
                return json.load(f)
        except (OSError, ValueError):
            return {}

    def pref(self, key, default=None):
        v = self._read_prefs().get(key)
        if v is None:
            legacy = self.conf.get(key, 'webui')
            if legacy is not None:
                try:
                    return json.loads(legacy)
                except ValueError:
                    return legacy
            return default
        return v

    def set_pref(self, key, value):
        with self._lock:
            prefs = self._read_prefs()
            prefs[key] = value
            path = self._prefs_path()
            os.makedirs(os.path.dirname(path), exist_ok=True)
            tmp = path + '.tmp'
            with open(tmp, 'w', encoding='utf-8') as f:
                json.dump(prefs, f, ensure_ascii=False, indent=1)
            # Windows refuses to replace a file another thread or process
            # is reading at that moment; it is free again a moment later.
            for attempt in range(20):
                try:
                    os.replace(tmp, path)
                    break
                except PermissionError:
                    if attempt == 19:
                        raise
                    time.sleep(0.05)

    def save_conf(self):
        try:
            config._CONFIG.save()
        except Exception as e:
            LOG.warning('Failed to save config: %s', e)

    @property
    def auto_edits(self):
        return self.conf.get_bool('auto_edits', 'state', True)

    def bandplan_list(self):
        out = []
        for short, (name, plan) in self.bandplans.plans.items():
            out.append({'id': short, 'name': name,
                        'enabled': self.conf.get_bool(short, 'bandplan')})
        return out

    def set_bandplan(self, shortname):
        for short in self.bandplans.plans:
            self.conf.set_bool(short, short == shortname, 'bandplan')

    # ---- recent / stock --------------------------------------------------
    def recent(self):
        return [p for p in self.pref('recent', []) if os.path.exists(p)]

    def add_recent(self, path):
        path = os.path.abspath(path)
        rec = [p for p in self.pref('recent', []) if p != path]
        rec.insert(0, path)
        self.set_pref('recent', rec[:KEEP_RECENT])

    def stock_dir(self):
        return self.conf.get('stock_configs', 'prefs') or \
            chirp_platform.get_platform().config_file('stock_configs')

    def stock_configs(self):
        found = {}
        try:
            for f in resources.files('chirp.stock_configs').iterdir():
                if f.name.lower().endswith('.csv'):
                    found[f.name[:-4]] = ('builtin', f.name)
        except Exception as e:
            LOG.warning('No builtin stock configs: %s', e)
        user = self.stock_dir()
        if user and os.path.isdir(user):
            for f in os.listdir(user):
                if f.lower().endswith('.csv'):
                    found[f[:-4]] = ('user', os.path.join(user, f))
        return found

    # ---- session radio ---------------------------------------------------
    def session_radio(self):
        mid = self.pref('session_radio')
        if not mid:
            return None
        try:
            cls = radio_io.get_model(mid)
        except ValueError:
            return None
        return {'id': mid, 'vendor': cls.VENDOR, 'model': cls.MODEL,
                'variant': cls.VARIANT or ''}

    def session_features(self):
        mid = self.pref('session_radio')
        if not mid:
            return None, None
        # Prefer an open document of the same model (real features)
        for doc in self.docs.values():
            try:
                if radio_io.model_id(doc.radio.__class__) == mid:
                    return doc.features, doc.radio
            except Exception:
                pass
        cls = radio_io.get_model(mid)
        try:
            radio = cls(None)
            return radio.get_features(), radio
        except Exception:
            return radio_io.class_features(cls), None

    # ---- state ---------------------------------------------------------
    def state(self):
        return {'docs': [self.docs[d].summary() for d in self.order],
                'recent': self.recent(),
                'stock': sorted(self.stock_configs()),
                'session_radio': self.session_radio(),
                'auto_edits': self.auto_edits,
                'bandplans': self.bandplan_list(),
                'prefs': {k: self.pref(k) for k in (
                    'theme', 'density', 'txwf', 'extras', 'hidden_cols',
                    'view', 'last_port', 'upload_backup', 'sidebar', 'last_model',
                    'tour_done', 'location', 'device_filter', 'lang',
                    'aliases', 'hidden_sources', 'ui_level', 'ui_style',
                    'ui_blocks', 'setup_done')},
                'locale_country': self.locale_country_name(),
                'host': self.host.name if self.host else 'browser',
                'jobs': [j for j in self.jobs if
                         self.jobs[j].thread and
                         self.jobs[j].thread.is_alive()]}


def default_filename(radio):
    stamp = datetime.date.today().strftime('%Y%m%d')
    name = '%s_%s_%s' % (radio.VENDOR, radio.MODEL, stamp)
    name = name.replace(' ', '_').replace('/', '_')
    return '%s.%s' % (name, getattr(radio, 'FILE_EXTENSION', 'img'))


def remove_dead_settings(settings):
    """Port of settingsedit._remove_dead_settings on a deep copy."""
    settings = copy.deepcopy(settings)

    def walk(root):
        for e in list(root.values()):
            if isinstance(e, rs.RadioSetting):
                if any(not v.get_mutable() or not v.initialized
                       for v in e):
                    del root[e]
            elif isinstance(e, rs.RadioSettingGroup):
                walk(e)
    for g in settings:
        if isinstance(g, rs.RadioSettingGroup):
            walk(g)
    return settings


def open_radio_file(path):
    radio = directory.get_radio_by_image(path)
    return document.Document(radio, path)


def is_clone(radio):
    return isinstance(radio, chirp_common.CloneModeRadio)
