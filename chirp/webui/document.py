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

"""An open radio (file, downloaded image or live radio) and its undo history.

Every change to memories goes through a Change (see Document.change()), which
records each touched slot's before/after state so undo/redo can restore exact
slots, like memedit's MemeditUndoContext.
"""

import contextlib
import logging
import os
import threading
import uuid

from chirp import chirp_common
from chirp import directory
from chirp.webui import serialize

LOG = logging.getLogger(__name__)
UNDO_DEPTH = 100


class Busy(Exception):
    pass


class Change:
    def __init__(self, doc, label):
        self.doc = doc
        self.label = label
        self.before = {}
        self.after = {}

    def _record(self, number):
        if number not in self.before:
            self.before[number] = self.doc.get(number).dupe()

    def set(self, mem):
        self._record(mem.number)
        self.doc.put(mem)
        self.after[mem.number] = self.doc.get(mem.number).dupe()

    def erase(self, number):
        self._record(number)
        self.doc.erase(number)
        self.after[number] = self.doc.get(number).dupe()

    @property
    def numbers(self):
        return sorted(self.before, key=_sort_key)


def _sort_key(n):
    return (1, str(n)) if isinstance(n, str) else (0, n)


class Document:
    def __init__(self, radio, path=None, title=None):
        self.id = uuid.uuid4().hex[:10]
        self.radio = radio
        self.path = path
        self.modified = path is None and isinstance(
            radio, chirp_common.CloneModeRadio)
        self.lock = threading.RLock()
        self.busy = None
        self.downloaded = None      # when it was read from the radio (epoch)
        self.uploaded = None        # last upload: {'at': epoch, 'copy': path}
        self.radio_copy = None      # what the radio held before an upload
        self.undo_stack = []
        self.redo_stack = []
        self.features = radio.get_features()
        self._title = title
        self._extra_cols = None
        self.source_id = None       # set for online search results
        self.stock = None           # name of a ready-made list (read-only)
        self.source_values = None
        # Live radios talk over serial on every call; keep what we read
        # (like wxui.common.LiveAdapter) so the table does not re-read.
        self.cache = {} if isinstance(radio, chirp_common.LiveRadio) \
            else None

    @property
    def readonly(self):
        # Search results and ready-made lists are references: copy from
        # them. A ready-made list saved as your own file becomes editable.
        return isinstance(self.radio, chirp_common.NetworkSourceRadio) or             self.stock is not None

    def preload(self, status_fn=None):
        """Read every memory of a live radio once, reporting progress."""
        nums = self.numbers()
        for i, n in enumerate(nums):
            self.get(n)
            if status_fn:
                s = chirp_common.Status()
                s.msg, s.cur, s.max = _('Reading memories'), i + 1, len(nums)
                status_fn(s)

    # ---- identity ------------------------------------------------------
    @property
    def title(self):
        if self.path and not self.readonly:
            return os.path.basename(self.path)
        return self._title or '%s %s' % (self.radio.VENDOR, self.radio.MODEL)

    @property
    def live(self):
        return isinstance(self.radio, chirp_common.LiveRadio)

    @property
    def is_csv(self):
        from chirp.drivers import generic_csv
        return isinstance(self.radio, generic_csv.CSVRadio)

    def summary(self):
        lo, hi = self.features.memory_bounds
        return {'doc': self.id, 'title': self.title,
                'vendor': self.radio.VENDOR, 'model': self.radio.MODEL,
                'variant': getattr(self.radio, 'VARIANT', ''),
                'path': self.path, 'modified': self.modified,
                'live': self.live, 'csv': self.is_csv,
                'readonly': self.readonly,
                'source_id': self.source_id,
                'stock': self.stock,
                'busy': self.busy,
                'downloaded': self.downloaded,
                'uploaded': self.uploaded,
                'radio_copy': self.radio_copy,
                'radio_id': directory.radio_class_id(
                    getattr(self.radio, '_orig_rclass',
                            self.radio.__class__)),
                'slots': hi - lo + 1,
                'has_settings': bool(self.features.has_settings),
                'has_bank': bool(self.features.has_bank),
                'formats': list(getattr(self.radio, 'FORMATS', []) or []),
                'extension': getattr(self.radio, 'FILE_EXTENSION', 'img')}

    # ---- raw access ----------------------------------------------------
    def numbers(self):
        lo, hi = self.features.memory_bounds
        return list(range(lo, hi + 1)) + list(
            self.features.valid_special_chans or [])

    def _key(self, number):
        if isinstance(number, str):
            return number
        for name in self.features.valid_special_chans or []:
            if self.cache is not None and name in self.cache and \
                    self.cache[name].number == number:
                return name
        return number

    def get(self, number):
        if self.cache is not None and self._key(number) in self.cache:
            return self.cache[self._key(number)].dupe()
        mem = self.radio.get_memory(number)
        if isinstance(self.radio, chirp_common.ExternalMemoryProperties):
            mem = self.radio.get_memory_extra(mem)
        if self.cache is not None:
            self.cache[mem.extd_number or number] = mem.dupe()
        return mem

    def _forget(self, number):
        if self.cache is not None:
            self.cache.pop(self._key(number), None)

    def put(self, mem):
        if self.readonly:
            raise Busy(_('Query results are read-only. Copy them into a '
                         'radio to edit them.'))
        self.radio.set_memory(chirp_common.FrozenMemory(mem, strict=False))
        if isinstance(self.radio, chirp_common.ExternalMemoryProperties):
            self.radio.set_memory_extra(mem)
        self._forget(mem.extd_number or mem.number)

    def erase(self, number):
        if self.readonly:
            raise Busy(_('Query results are read-only.'))
        self.radio.erase_memory(number)
        if isinstance(self.radio, chirp_common.ExternalMemoryProperties):
            self.radio.erase_memory_extra(number)
        self._forget(number)

    def special_number(self, name):
        return self.get(name).number

    # ---- changes -------------------------------------------------------
    def check_idle(self):
        if self.busy:
            raise Busy(_('The radio is busy (%s). Try again when it '
                         'finishes.') % self.busy)

    @contextlib.contextmanager
    def change(self, label):
        with self.lock:
            self.check_idle()
            if self.readonly:
                raise Busy(_('Query results are read-only. Copy them into '
                             'a radio to edit them.'))
            ch = Change(self, label)
            try:
                yield ch
            finally:
                if ch.before:
                    self.undo_stack.append(ch)
                    del self.undo_stack[:-UNDO_DEPTH]
                    self.redo_stack.clear()
                    self.modified = True

    def _restore(self, states):
        for number, mem in sorted(states.items(),
                                  key=lambda x: _sort_key(x[0])):
            mem = mem.dupe()
            if mem.empty:
                self.erase(number)
            else:
                self.put(mem)

    def undo(self):
        with self.lock:
            self.check_idle()
            if not self.undo_stack:
                return None
            ch = self.undo_stack.pop()
            self._restore(ch.before)
            self.redo_stack.append(ch)
            self.modified = True
            return ch

    def redo(self):
        with self.lock:
            self.check_idle()
            if not self.redo_stack:
                return None
            ch = self.redo_stack.pop()
            self._restore(ch.after)
            self.undo_stack.append(ch)
            self.modified = True
            return ch

    # ---- json views ----------------------------------------------------
    def extra_cols(self):
        """Driver-specific memory fields, discovered from a sample memory."""
        if self._extra_cols is None:
            cols = []
            try:
                lo = self.features.memory_bounds[0]
                sample = self.get(lo)
                for name, v in serialize.extra_to_json(sample.extra).items():
                    cols.append({'name': name, 'label': v['label'],
                                 'type': v['type'],
                                 'options': v.get('options')})
            except Exception as e:
                LOG.debug('No extra columns for %s: %s', self.radio, e)
            self._extra_cols = cols
        return self._extra_cols

    def mem_json(self, mem):
        d = serialize.mem_to_json(mem, self.features)
        d['slot'] = mem.extd_number or mem.number
        if not mem.empty:
            try:
                warns, errs = chirp_common.split_validation_msgs(
                    self.radio.validate_memory(
                        chirp_common.FrozenMemory(mem)))
            except Exception as e:
                warns, errs = [], [str(e)]
            d['validation'] = {'errors': [str(e) for e in errs],
                               'warnings': [str(w) for w in warns],
                               'fixes': serialize.step_fixes(
                                   mem, self.features) if errs else []}
        else:
            d['validation'] = {'errors': [], 'warnings': []}
        return d

    def row(self, number):
        try:
            return self.mem_json(self.get(number))
        except Exception as e:
            LOG.warning('Failed to load memory %s: %s', number, e)
            return {'number': number, 'slot': number, 'empty': True,
                    'error': str(e), 'extd_number': '',
                    'validation': {'errors': [str(e)], 'warnings': []}}
