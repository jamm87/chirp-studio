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

"""JSON-RPC methods. Each takes (session, params) and returns JSON data."""

import logging
import os
import threading
import time

from chirp import chirp_common
from chirp import directory
from chirp import errors
from chirp import import_logic
from chirp import platform as chirp_platform
from chirp.webui import cables
from chirp.webui import document
from chirp.webui import library
from chirp.webui import memops
from chirp.webui import memquery
from chirp.webui import radio_io
from chirp.webui import serialize
from chirp.webui import session as sessmod
from chirp.webui import sources
from chirp.webui import templates

LOG = logging.getLogger(__name__)
METHODS = {}


class UserError(Exception):
    """An error whose message is meant for the user."""


def rpc(name):
    def deco(fn):
        METHODS[name] = fn
        return fn
    return deco


def _num(n):
    """Memory numbers arrive as ints or special-channel names."""
    if isinstance(n, str) and not n.lstrip('-').isdigit():
        return n
    return int(n)


def _rows(doc, numbers):
    return [doc.row(n) for n in numbers]


# ---- session --------------------------------------------------------------

@rpc('session.state')
def session_state(s, p):
    return s.state()


@rpc('session.about')
def session_about(s, p):
    """What CHIRP Studio runs on: CHIRP's version and how many drivers."""
    from chirp import CHIRP_VERSION
    from chirp.webui import STUDIO_VERSION
    return {'studio_version': STUDIO_VERSION,
            'chirp_version': CHIRP_VERSION,
            'drivers': len(directory.DRV_TO_RADIO),
            'models': len(radio_io.list_models())}


@rpc('session.models')
def session_models(s, p):
    return radio_io.list_models()


@rpc('session.set_radio')
def session_set_radio(s, p):
    mid = p.get('id')
    if mid:
        radio_io.get_model(mid)
    s.set_pref('session_radio', mid or None)
    s.events.publish('library.updated', {})
    return s.session_radio()


@rpc('session.radio_info')
def session_radio_info(s, p):
    """Features summary for a model id (for the session picker cards)."""
    cls = radio_io.get_model(p['id'])
    rf = radio_io.class_features(cls)
    if rf is None:
        return {'id': p['id'], 'features': None}
    return {'id': p['id'], 'features': serialize.features_to_json(rf)}


@rpc('prefs.set')
def prefs_set(s, p):
    for k, v in p.items():
        if k == 'auto_edits':
            s.conf.set_bool('auto_edits', bool(v), 'state')
            s.save_conf()
        elif k == 'bandplan':
            s.set_bandplan(v)
            s.save_conf()
        else:
            s.set_pref(k, v)
    return s.state()


# ---- files ----------------------------------------------------------------

@rpc('file.new')
def file_new(s, p):
    radio = directory.get_radio('Generic_CSV')(None)
    doc = document.Document(radio, None, title=_('Untitled.csv'))
    doc.modified = False
    s.add(doc)
    return doc.summary()


@rpc('file.open')
def file_open(s, p):
    path = os.path.abspath(p['path'])
    existing = s.find_path(path)
    if existing:
        return existing.summary()
    if not os.path.exists(path):
        raise UserError(_('File not found: %s') % path)
    try:
        doc = sessmod.open_radio_file(path)
    except errors.ImageDetectFailed:
        raise UserError(_('CHIRP does not recognise this file. Is it a '
                          'radio image (.img) or a CHIRP CSV?'))
    s.add(doc)
    s.add_recent(path)
    chirp_platform.get_platform().set_last_dir(os.path.dirname(path))
    return doc.summary()


@rpc('file.open_stock')
def file_open_stock(s, p):
    configs = s.stock_configs()
    if p['name'] not in configs:
        raise UserError(_('Unknown stock config %s') % p['name'])
    kind, ref = configs[p['name']]
    if kind == 'builtin':
        from importlib import resources
        with resources.as_file(
                resources.files('chirp.stock_configs') / ref) as path:
            radio = directory.get_radio('Generic_CSV')(str(path))
    else:
        radio = directory.get_radio('Generic_CSV')(ref)
    doc = document.Document(radio, None, title=p['name'] + '.csv')
    doc.stock = p['name']
    doc.modified = False
    s.add(doc)
    return doc.summary()


@rpc('file.save')
def file_save(s, p):
    doc = s.doc(p['doc'])
    path = p.get('path') or doc.path
    if not path:
        return {'needs_path': True,
                'suggested': sessmod.default_filename(doc.radio)
                if not doc.is_csv else doc.title}
    with doc.lock:
        doc.check_idle()
        doc.radio.save(path)
        doc.path = os.path.abspath(path)
        doc.stock = None        # saved as your own list: editable now
        doc.modified = False
    s.add_recent(doc.path)
    s.events.publish('session.changed', {})
    return doc.summary()


@rpc('file.export_csv')
def file_export_csv(s, p):
    doc = s.doc(p['doc'])
    numbers = [_num(n) for n in p.get('numbers') or []]
    with doc.lock:
        count = memops.export_csv(doc, p['path'], numbers)
    return {'count': count, 'path': p['path']}


@rpc('file.close')
def file_close(s, p):
    doc = s.doc(p['doc'])
    if doc.modified and not p.get('force'):
        return {'unsaved': True}
    s.close(doc.id)
    return {'closed': True}


@rpc('file.dialog')
def file_dialog(s, p):
    if not s.host or not hasattr(s.host, 'file_dialog'):
        return {'path': None, 'unsupported': True}
    return {'path': s.host.file_dialog(p.get('mode', 'open'),
                                       p.get('filters') or [],
                                       p.get('default') or '',
                                       p.get('directory'))}


@rpc('fs.list')
def fs_list(s, p):
    """Minimal file browser used when no native dialog is available."""
    d = p.get('dir') or chirp_platform.get_platform().get_last_dir() or \
        os.path.expanduser('~')
    d = os.path.abspath(d)
    exts = tuple(x.lower() for x in p.get('exts') or [])
    entries = []
    try:
        for name in sorted(os.listdir(d), key=str.lower):
            if name.startswith('.'):
                continue
            full = os.path.join(d, name)
            if os.path.isdir(full):
                entries.append({'name': name, 'dir': True})
            elif not exts or name.lower().endswith(exts):
                entries.append({'name': name, 'dir': False,
                                'size': os.path.getsize(full)})
    except OSError as e:
        raise UserError(str(e))
    return {'dir': d, 'parent': os.path.dirname(d), 'entries': entries,
            'sep': os.sep}


# ---- documents & memories --------------------------------------------------

@rpc('doc.features')
def doc_features(s, p):
    doc = s.doc(p['doc'])
    d = serialize.features_to_json(doc.features)
    d['extra_cols'] = doc.extra_cols()
    d['summary'] = doc.summary()
    return d


@rpc('memory.list')
def memory_list(s, p):
    doc = s.doc(p['doc'])
    with doc.lock:
        mems = []
        rows = []
        for n in doc.numbers():
            try:
                mem = doc.get(n)
            except Exception as e:
                rows.append({'number': n, 'slot': n, 'empty': True,
                             'extd_number': n if isinstance(n, str) else '',
                             'error': str(e),
                             'validation': {'errors': [str(e)],
                                            'warnings': []}})
                continue
            mems.append(mem)
            rows.append(doc.mem_json(mem))
    result = {'rows': rows}
    if p.get('query'):
        try:
            matched = memquery.filter_memories(mems, p['query'])
            result['matched'] = [m.extd_number or m.number for m in matched]
        except memquery.QueryError as e:
            result['query_error'] = str(e)
    return result


@rpc('memory.query')
def memory_query(s, p):
    doc = s.doc(p['doc'])
    with doc.lock:
        mems = [doc.get(n) for n in doc.numbers()]
    try:
        matched = memquery.filter_memories(mems, p.get('query', ''))
    except memquery.QueryError as e:
        return {'error': str(e)}
    return {'matched': [m.extd_number or m.number for m in matched]}


@rpc('memory.set')
def memory_set(s, p):
    doc = s.doc(p['doc'])
    with doc.lock:
        try:
            # auto=False: a fix that should change only what it says
            return memops.edit_memory(doc, _num(p['number']), p['patch'],
                                      s.bandplans,
                                      s.auto_edits and p.get('auto', True))
        except (memops.OpError, chirp_common.ImmutableValueError,
                errors.InvalidValueError, ValueError) as e:
            raise UserError(str(e))


@rpc('memory.set_many')
def memory_set_many(s, p):
    """Bulk edit: the same field values for every selected memory."""
    doc = s.doc(p['doc'])
    with doc.lock:
        try:
            res = memops.edit_many(doc, [_num(n) for n in p['numbers']],
                                   p['patch'], s.bandplans, s.auto_edits)
        except (memops.OpError, chirp_common.ImmutableValueError,
                errors.InvalidValueError, ValueError) as e:
            raise UserError(str(e))
    s.events.publish('doc.changed', {'doc': doc.id,
                                     'modified': doc.modified})
    return res


def _mutate(s, doc, fn, *args):
    with doc.lock:
        try:
            result = fn(doc, *args)
        except (memops.OpError, errors.InvalidMemoryLocation,
                chirp_common.ImmutableValueError) as e:
            raise UserError(str(e))
    s.events.publish('doc.changed', {'doc': doc.id,
                                     'modified': doc.modified})
    return result


@rpc('memory.insert')
def memory_insert(s, p):
    doc = s.doc(p['doc'])
    nums = _mutate(s, doc, memops.insert, int(p['at']), int(p.get('count', 1)))
    return {'rows': _rows(doc, nums)}


@rpc('memory.delete')
def memory_delete(s, p):
    doc = s.doc(p['doc'])
    nums = _mutate(s, doc, memops.delete, [_num(n) for n in p['numbers']],
                   p.get('mode', 'clear'))
    return {'rows': _rows(doc, nums)}


@rpc('memory.move')
def memory_move(s, p):
    doc = s.doc(p['doc'])
    nums, new = _mutate(s, doc, memops.move,
                        [_num(n) for n in p['numbers']], int(p['to']))
    return {'rows': _rows(doc, nums), 'moved_to': new}


@rpc('memory.sort')
def memory_sort(s, p):
    doc = s.doc(p['doc'])
    nums = _mutate(s, doc, memops.sort, [_num(n) for n in p['numbers']],
                   p['key'], bool(p.get('reverse')))
    return {'rows': _rows(doc, nums)}


@rpc('memory.arrange')
def memory_arrange(s, p):
    doc = s.doc(p['doc'])
    nums = _mutate(s, doc, memops.arrange, [_num(n) for n in p['numbers']])
    return {'rows': _rows(doc, nums)}


@rpc('memory.copy')
def memory_copy(s, p):
    doc = s.doc(p['doc'])
    numbers = [_num(n) for n in p['numbers']]
    with doc.lock:
        clip, text = memops.copy(doc, numbers, bool(p.get('portable')))
    s.clip, s.clip_text = clip, text
    rows = []
    if p.get('cut'):
        nums = _mutate(s, doc, memops.delete, numbers, 'clear')
        rows = _rows(doc, nums)
    return {'text': text, 'count': len(clip['mems']), 'rows': rows}


@rpc('memory.paste')
def memory_paste(s, p):
    doc = s.doc(p['doc'])
    text = p.get('text')
    if text and text != s.clip_text:
        try:
            clip = memops.clip_from_text(text)
        except Exception:
            raise UserError(_('The clipboard does not contain CHIRP '
                              'memories'))
    elif s.clip:
        clip = s.clip
    else:
        raise UserError(_('Nothing to paste. Copy some memories first.'))
    nums, pasted, problems = _mutate(s, doc, memops.paste, int(p['at']), clip)
    return {'rows': _rows(doc, nums), 'pasted': pasted,
            'problems': problems}


@rpc('doc.undo')
def doc_undo(s, p):
    doc = s.doc(p['doc'])
    ch = doc.undo()
    if not ch:
        return {'rows': [], 'label': None}
    s.events.publish('doc.changed', {'doc': doc.id, 'modified': True})
    return {'rows': _rows(doc, ch.numbers), 'label': ch.label}


@rpc('doc.redo')
def doc_redo(s, p):
    doc = s.doc(p['doc'])
    ch = doc.redo()
    if not ch:
        return {'rows': [], 'label': None}
    s.events.publish('doc.changed', {'doc': doc.id, 'modified': True})
    return {'rows': _rows(doc, ch.numbers), 'label': ch.label}


# ---- settings ---------------------------------------------------------------

@rpc('settings.get')
def settings_get(s, p):
    doc = s.doc(p['doc'])
    if not doc.features.has_settings:
        return {'unsupported': True}
    with doc.lock:
        doc._settings = doc.radio.get_settings()
    return serialize.settings_to_json(doc._settings)


@rpc('settings.set')
def settings_set(s, p):
    doc = s.doc(p['doc'])
    root = getattr(doc, '_settings', None)
    if root is None:
        root = doc._settings = doc.radio.get_settings()
    errs = {}
    reload_needed = False
    with doc.lock:
        doc.check_idle()
        for path, value in p['changes'].items():
            try:
                setting = serialize.find_setting(root, path)
                values = value if isinstance(value, list) else [value]
                for i, v in enumerate(values):
                    if v is None:
                        continue
                    serialize.value_from_json(setting[i], v)
                if getattr(setting, 'volatile', False):
                    reload_needed = True
            except Exception as e:
                errs[path] = str(e)
        if errs:
            return {'ok': False, 'errors': errs}
        try:
            doc.radio.set_settings(sessmod.remove_dead_settings(root))
        except Exception as e:
            LOG.exception('set_settings failed')
            return {'ok': False, 'errors': {'': str(e)}}
        doc.modified = True
        if reload_needed:
            doc._settings = doc.radio.get_settings()
    s.events.publish('doc.changed', {'doc': doc.id, 'modified': True})
    return {'ok': True, 'reload': reload_needed,
            'tree': serialize.settings_to_json(doc._settings)
            if reload_needed else None}


# ---- radio I/O ----------------------------------------------------------------

@rpc('radio.ports')
def radio_ports(s, p):
    return {'ports': radio_io.list_serial_ports(),
            'last_port': s.pref('last_port')}


@rpc('radio.cables')
def radio_cables(s, p):
    return cables.info()


@rpc('radio.prepare')
def radio_prepare(s, p):
    if p.get('doc'):
        cls = s.doc(p['doc']).radio.__class__
    else:
        cls = radio_io.get_model(p['model_id'])
    return {'prompts': radio_io.prompts(cls), 'vendor': cls.VENDOR,
            'model': cls.MODEL, 'live': issubclass(
                cls, chirp_common.LiveRadio)}


@rpc('radio.download')
def radio_download(s, p):
    rclass = radio_io.get_model(p['model_id'])
    port = p['port']
    title = '%s %s' % (rclass.VENDOR, rclass.MODEL)
    job = radio_io.Job('download', title, s.events)
    s.jobs[job.id] = job

    def run(job):
        job.port = port
        radio_io.settle(job, port)
        if job.cancelled:
            return
        job.pipe = radio_io.open_serial(port, rclass)
        cls = rclass
        try:
            cls = rclass.detect_from_serial(job.pipe)
        except NotImplementedError:
            pass
        radio = cls(job.pipe)
        if isinstance(radio, chirp_common.LiveRadio):
            doc = document.Document(radio, None, title=title + ' (live)')
            doc.preload(job.status)
            job.pipe = None   # keep the port open for the live radio
        else:
            radio.status_fn = job.status
            radio.sync_in()
            if job.cancelled:
                return
            doc = document.Document(
                radio, None, title=sessmod.default_filename(radio))
            radio_io.make_backup(radio, 'download', s.conf)
            job.release()
        doc.downloaded = time.time()
        s.set_pref('last_port', port)
        s.set_pref('last_model', p['model_id'])
        s.add(doc)
        s.events.publish('job.done', {'job_id': job.id, 'kind': 'download',
                                      'doc': doc.summary()})

    job.start(run)
    return {'job_id': job.id}


@rpc('radio.upload')
def radio_upload(s, p):
    doc = s.doc(p['doc'])
    if not isinstance(doc.radio, chirp_common.CloneModeRadio):
        raise UserError(_('Only radio files can be saved to a radio. Read '
                          'the radio first, then paste these memories '
                          'into it.'))
    port = p['port']
    job = radio_io.Job('upload', doc.title, s.events)
    s.jobs[job.id] = job
    doc.check_idle()

    def run(job):
        job.port = port
        doc.busy = _('Saving to the radio')
        s.events.publish('doc.changed', {'doc': doc.id,
                                         'modified': doc.modified})
        try:
            # This is the image being sent, not what the radio holds now
            doc.uploaded = None
            copy = radio_io.make_backup(doc.radio, 'upload', s.conf)
            if p.get('backup', True):
                # If this fails, nothing is written
                job.before_write = True
                job.stage = 'Step 1 of 2: saving what the radio holds'
                path = radio_io.save_radio_contents(
                    job, port, doc.radio.__class__, s.conf)
                if job.cancelled or not path:
                    return
                doc.radio_copy = {'at': time.time(), 'path': path}
                job.before_write = False
                job.stage = 'Step 2 of 2: writing to the radio'
            radio_io.settle(job, port)
            job.pipe = radio_io.open_serial(port, doc.radio.__class__)
            if job.cancelled:
                return
            with doc.lock:
                doc.radio.set_pipe(job.pipe)
                doc.radio.status_fn = job.status
                doc.radio.sync_out()
            job.release()
            s.set_pref('last_port', port)
            if not job.cancelled:
                doc.uploaded = {'at': time.time(), 'copy': copy}
                s.events.publish('job.done', {'job_id': job.id,
                                              'kind': 'upload',
                                              'doc': doc.summary()})
        finally:
            doc.busy = None
            s.events.publish('doc.changed', {'doc': doc.id,
                                             'modified': doc.modified})

    job.start(run)
    return {'job_id': job.id}


@rpc('job.cancel')
def job_cancel(s, p):
    job = s.jobs.get(p['job_id'])
    if job:
        job.cancel()
    return {'cancelled': bool(job)}


# ---- library ------------------------------------------------------------------

def _lib(s):
    if s.library is None:
        s.library = library.Library(s)
    return s.library


@rpc('library.sources')
def library_sources(s, p):
    lib = _lib(s)
    urls = {x.get('url') for x in lib.sources()}
    return {'sources': lib.sources(), 'repo_page': library.REPO_PAGE,
            'defaults_missing': [x for x in library.DEFAULT_SOURCES
                                 if x['url'] not in urls]}


@rpc('library.config')
def library_config(s, p):
    lib = _lib(s)
    try:
        lib.configure(p.get('sources'))
    except library.LibraryError as e:
        raise UserError(str(e))
    return library_sources(s, {})


@rpc('library.add_defaults')
def library_add_defaults(s, p):
    """Put the default lists (Radio España) back in the library."""
    lib = _lib(s)
    have = lib.sources()
    urls = {x.get('url') for x in have}
    keep = [{k: v for k, v in x.items() if k not in ('fetched_at', 'count')}
            for x in have]
    s.set_pref('library_sources', keep + [x for x in library.DEFAULT_SOURCES
                                          if x['url'] not in urls])
    return library_sources(s, {})


@rpc('library.template')
def library_template(s, p):
    """Write the list template (CSV or Excel) to @path."""
    path = p['path']
    xlsx = path.lower().endswith(('.xlsx', '.xlsm'))
    data = (templates.as_xlsx if xlsx else templates.as_csv)(p.get('lang'))
    with open(path, 'wb') as f:
        f.write(data)
    return {'path': path}


@rpc('library.from_doc')
def library_from_doc(s, p):
    """Save a radio's memories as a CSV list and add it to the library."""
    doc = s.doc(p['doc'])
    numbers = [_num(n) for n in p.get('numbers') or []]
    with doc.lock:
        count = memops.export_csv(doc, p['path'], numbers)
    lib = _lib(s)
    keep = [{k: v for k, v in x.items() if k not in ('fetched_at', 'count')}
            for x in lib.sources()]
    try:
        lib.configure(keep + [{'name': p.get('name') or '', 'url': p['path'],
                               'profile': 'auto'}])
        lib.refresh()
    except library.LibraryError as e:
        raise UserError(str(e))
    s.events.publish('library.updated', {})
    return {'count': count, 'path': p['path']}


@rpc('library.refresh')
def library_refresh(s, p):
    try:
        done = _lib(s).refresh(p.get('source'))
    except library.LibraryError as e:
        raise UserError(str(e))
    except Exception as e:
        LOG.warning('Library refresh failed: %s', e)
        raise UserError(_('Could not update the library (%s). Showing the saved '
                          'copy.') % e.__class__.__name__)
    s.events.publish('library.updated', {})
    return {'refreshed': done}


def _target(s, p):
    """Radio features used for compatibility: a doc, else session radio."""
    if p.get('doc'):
        doc = s.doc(p['doc'])
        return doc.features, doc.radio, doc
    rf, radio = s.session_features()
    return rf, radio, None


@rpc('library.entries')
def library_entries(s, p):
    rf, radio, doc = _target(s, p)
    mems = []
    if p.get('compare_doc'):
        cdoc = s.doc(p['compare_doc'])
        with cdoc.lock:
            mems = [cdoc.get(n) for n in cdoc.numbers()]
    return {'entries': _lib(s).entries(rf, radio, mems),
            'session_radio': s.session_radio(),
            'filtered': rf is not None}


@rpc('library.add')
def library_add(s, p):
    doc = s.doc(p['doc'])
    found = _lib(s).memories_for(p['ids'], doc.features, doc.radio)
    mems, skipped = [], []
    for e, status, reasons, _mem in found:
        if status in ('incompatible', 'not_frequency'):
            skipped.append({'title': e['title'], 'reason': '; '.join(reasons)})
            continue
        mem, _w = library.entry_memory(e, doc.features)
        if not mem.duplex and not e.get('rx_only'):
            # Same band plan defaults as typing the frequency by hand
            # (e.g. a 2 m repeater output gets its -600 kHz input).
            memops.set_defaults(mem, doc.features, s.bandplans,
                                s.auto_edits, only=['duplex', 'offset'])
        mems.append(mem)
    if not mems:
        raise UserError(_('None of those entries fit this radio'))
    res = _place(s, doc, mems, library._permissive_features(), p.get('at'),
                 _('Add from library'))
    res['skipped'] = skipped
    return res


def _place(s, doc, mems, srcrf, at, label):
    """Paste @mems into @doc at @at, or the first free slot, making room.

    Insert and paste are folded into one undo step labelled @label.
    """
    lo, hi = doc.features.memory_bounds
    with doc.lock:
        if at is None:
            at = next((n for n in range(lo, hi + 1) if doc.get(n).empty),
                      None)
            if at is None:
                raise UserError(_('This radio has no free memories'))
        at = int(at)
        # Make room: insert enough empty slots unless the target run is free
        need = len(mems)
        free = all(doc.get(n).empty for n in range(at, min(hi, at + need - 1)
                                                    + 1))
    depth = len(doc.undo_stack)
    if not free:
        _mutate(s, doc, memops.insert, at, need)
    clip = {'mems': mems, 'features': srcrf, 'source_class': None}
    nums, pasted, problems = _mutate(s, doc, memops.paste, at, clip)
    if len(doc.undo_stack) - depth == 2:
        # Fold the insert and paste into one undo step
        paste_ch = doc.undo_stack.pop()
        ins_ch = doc.undo_stack[-1]
        for n, m in paste_ch.before.items():
            ins_ch.before.setdefault(n, m)
        ins_ch.after.update(paste_ch.after)
        ins_ch.label = label
    elif doc.undo_stack and len(doc.undo_stack) > depth:
        doc.undo_stack[-1].label = label
    return {'rows': [], 'reload': True, 'pasted': pasted,
            'problems': problems}


# ---- online sources -------------------------------------------------------------

@rpc('doc.changes')
def doc_changes(s, p):
    """What the edits since the radio was opened change, slot by slot,
    for the summary shown before an upload."""
    doc = s.doc(p['doc'])
    first = {}
    with doc.lock:
        for ch in doc.undo_stack:
            for n, m in ch.before.items():
                first.setdefault(n, m)
        added, edited, cleared = [], [], []
        for n, old in first.items():
            new = doc.get(n)
            if old.empty and new.empty:
                continue
            label = new.extd_number or new.number
            if old.empty:
                added.append(label)
            elif new.empty:
                cleared.append(old.extd_number or old.number)
            elif serialize.mem_to_json(old) != serialize.mem_to_json(new):
                edited.append(label)
    return {'added': added, 'edited': edited, 'cleared': cleared,
            'complete': len(doc.undo_stack) < document.UNDO_DEPTH}


@rpc('doc.reread')
def doc_reread(s, p):
    """Forget what was read from a live radio so it is read again."""
    doc = s.doc(p['doc'])
    if not doc.live:
        raise UserError(_('Only live radios can be read again'))
    with doc.lock:
        doc.cache = {}
    return {'ok': True}


@rpc('source.list')
def source_list(s, p):
    return {'sources': sources.describe(s)}


SOURCE_TIMEOUT = 60


@rpc('source.quick')
def source_quick(s, p):
    """Search a source straight away from the top-bar location and radio."""
    from chirp.webui import quicksearch
    src = sources.BY_ID.get(p['id'])
    if not src:
        raise UserError(_('Unknown source'))
    values = quicksearch.auto_values(src.id, s)
    if values is None:
        return {'needs_form': True,
                'needs_location': src.id in quicksearch.LOCATED and
                not quicksearch.location(s)}
    res = _run_source(s, src, values, quick=True)
    res['place'] = quicksearch.describe_place(s) \
        if src.id in quicksearch.LOCATED else ''
    res['device'] = quicksearch.device(s) is not None
    return res


@rpc('source.query')
def source_query(s, p):
    src = sources.BY_ID.get(p['id'])
    if not src:
        raise UserError(_('Unknown source'))
    values = p.get('values') or {}
    sources.remember(s, src.id, values)
    return _run_source(s, src, values)


def _mark_source(s, sid, why):
    """Remember a source that failed on its side, so the sidebar can put
    it last and say so; a later successful search clears it."""
    import time
    down = dict(s.pref('source_down', {}) or {})
    if why:
        down[sid] = {'why': why, 'at': int(time.time())}
    elif sid not in down:
        return
    else:
        down.pop(sid)
    s.set_pref('source_down', down)
    s.events.publish('sources.changed', {})


def _run_source(s, src, values, quick=False):
    params = src.params(values, s)
    radio = src.radio()
    if src.id == 'radioreference':
        if not values.get('username') or not values.get('password'):
            raise UserError(_('RadioReference needs your username and '
                              'password'))
        s.conf.set('username', values['username'], 'radioreference')
        s.save_conf()
        radio.set_auth(values['username'], values['password'])
    job = radio_io.Job('query', src.name, s.events)
    s.jobs[job.id] = job

    def run(job):
        status = sources.JobStatus(job)
        # The source modules call requests without a timeout, so a silent
        # server would hang the search forever; give up after a while.
        err = []

        def fetch():
            try:
                radio.do_fetch(status, params)
            except Exception as e:
                err.append(e)
        t = threading.Thread(target=fetch, daemon=True)
        t.start()
        t.join(SOURCE_TIMEOUT)
        if t.is_alive():
            _mark_source(s, src.id, 'timeout')
            raise UserError(_('%s did not answer within %i seconds. The '
                              'site may be down or slow; try again later.')
                            % (src.name, SOURCE_TIMEOUT))
        if err:
            raise err[0]
        if status.failed:
            if '403' in str(status.failed):
                _mark_source(s, src.id, 'refused')
                raise UserError(_('%s refused the request (error 403). The '
                                  'problem is on the server side, not in '
                                  'your settings; try another source or '
                                  'again later.') % src.name)
            raise UserError(status.failed)
        if job.cancelled:
            return
        _mark_source(s, src.id, None)
        if hasattr(radio, '_memories') and not radio._memories:
            raise UserError(_('No results. Try a wider search.'))
        title = '%s: %s' % (src.name, _summary(s, src, values))
        doc = document.Document(radio, None, title=title)
        doc.source_id = src.id
        doc.source_values = values
        s.add(doc)
        s.events.publish('job.done', {'job_id': job.id, 'kind': 'query',
                                      'doc': doc.summary(),
                                      'count': len(getattr(radio,
                                                           '_memories', []))})

    job.start(run)
    return {'job_id': job.id}


def _summary(s, src, values):
    from chirp.webui import quicksearch
    if values.get('lat') and src.id in quicksearch.LOCATED:
        loc = quicksearch.location(s)
        near = (loc or {}).get('name') or '%s, %s' % (values['lat'],
                                                       values['lon'])
        return _('near %s (%s km)') % (near, values.get('dist') or '?')
    keys = ('state', 'country', 'city', 'mode', 'locator', 'api_option',
            'zipcounty')
    parts = [str(values[k]) for k in keys
             if values.get(k) and values.get(k) != _('All')]
    if values.get('dist') and values.get('locator'):
        parts.append('%s km' % values['dist'])
    return ', '.join(parts[:3]) or _('results')


@rpc('doc.fit')
def doc_fit(s, p):
    """Which memories of @doc fit the session radio (for search results)."""
    from chirp.webui import quicksearch
    doc = s.doc(p['doc'])
    rf, radio = s.session_features()
    sr = s.session_radio()
    if rf is None:
        return {'radio': None, 'fit': {}}
    out = {}
    with doc.lock:
        for n in doc.numbers():
            mem = doc.get(n)
            if mem.empty:
                continue
            status, reasons, warns, _m = library.fit_memory(
                mem, doc.features, rf, radio)
            out[str(mem.extd_number or mem.number)] = {
                'ok': status != 'incompatible',
                'reason': '; '.join(reasons), 'warn': '; '.join(warns)}
    return {'radio': '%s %s' % (sr['vendor'], sr['model']) if sr else None,
            'fit': out,
            'device_filter': s.pref('device_filter', True) is not False}


@rpc('memory.transfer')
def memory_transfer(s, p):
    """Copy memories from one open document into another (converted)."""
    src = s.doc(p['doc'])
    dst = s.doc(p['target'])
    with src.lock:
        mems = [src.get(_num(n)).dupe() for n in p['numbers']]
    mems = [m for m in mems if not m.empty]
    if not mems:
        raise UserError(_('Select some memories first'))
    for m in mems:
        m.extra = []
    res = _place(s, dst, mems, src.features, p.get('at'),
                 _('Copy from %s') % src.title)
    return res


# ---- banks --------------------------------------------------------------------------

def _bank_model(doc):
    if not doc.features.has_bank:
        raise UserError(_('This radio has no banks'))
    try:
        model = doc.radio.get_bank_model()
    except Exception as e:
        raise UserError(_('Banks are not available for this radio: %s') % e)
    if model is None:
        raise UserError(_('Banks are not available for this radio'))
    return model


@rpc('bank.get')
def bank_get(s, p):
    doc = s.doc(p['doc'])
    with doc.lock:
        model = _bank_model(doc)
        banks = model.get_mappings()
        indexed = isinstance(model, chirp_common.MappingModelIndexInterface)
        out = {'name': model.get_name(),
               'banks': [{'index': b.get_index(), 'name': b.get_name(),
                          'renamable': hasattr(b, 'set_name')}
                         for b in banks],
               'multi': isinstance(model, chirp_common.MTOBankModel),
               'indexed': indexed,
               'fixed': isinstance(model, chirp_common.StaticBankModel),
               'members': []}
        if indexed:
            out['index_bounds'] = list(model.get_index_bounds())
        lo, hi = doc.features.memory_bounds
        for n in range(lo, hi + 1):
            mem = doc.get(n)
            if mem.empty:
                continue
            try:
                in_banks = [b.get_index() for b in
                            model.get_memory_mappings(mem)]
            except Exception as e:
                LOG.debug('Bank lookup failed for %s: %s', n, e)
                in_banks = []
            row = {'number': n, 'freq': mem.freq, 'name': mem.name,
                   'banks': in_banks}
            if indexed and in_banks:
                try:
                    row['index'] = model.get_memory_index(
                        mem, banks[[b.get_index() for b in banks].index(
                            in_banks[0])])
                except Exception:
                    row['index'] = None
            out['members'].append(row)
    return out


@rpc('bank.set')
def bank_set(s, p):
    doc = s.doc(p['doc'])
    with doc.lock:
        doc.check_idle()
        model = _bank_model(doc)
        banks = {b.get_index(): b for b in model.get_mappings()}
        mem = doc.get(int(p['number']))
        bank = banks[p['bank']]
        try:
            if p.get('member'):
                if not isinstance(model, chirp_common.MTOBankModel):
                    for other in model.get_memory_mappings(mem):
                        model.remove_memory_from_mapping(mem, other)
                model.add_memory_to_mapping(mem, bank)
                if 'index' in p and p['index'] is not None:
                    model.set_memory_index(mem, bank, int(p['index']))
            else:
                model.remove_memory_from_mapping(mem, bank)
        except errors.RadioFixedBanks:
            raise UserError(_('This radio has fixed banks'))
        except Exception as e:
            raise UserError(str(e))
        doc.modified = True
        in_banks = [b.get_index() for b in model.get_memory_mappings(mem)]
    s.events.publish('doc.changed', {'doc': doc.id, 'modified': True})
    return {'number': mem.number, 'banks': in_banks}


@rpc('bank.rename')
def bank_rename(s, p):
    doc = s.doc(p['doc'])
    with doc.lock:
        model = _bank_model(doc)
        bank = {b.get_index(): b for b in model.get_mappings()}[p['bank']]
        if not hasattr(bank, 'set_name'):
            raise UserError(_('This radio does not allow renaming banks'))
        bank.set_name(p['name'])
        doc.modified = True
        name = bank.get_name()
    s.events.publish('doc.changed', {'doc': doc.id, 'modified': True})
    return {'name': name}


# ---- identification wizard ------------------------------------------------------

@rpc('identify')
def identify_memories(s, p):
    """Suggest what each memory is. where: 'location' (top bar), 'anywhere'
    or {lat, lon, radius, zones, name}."""
    from chirp.webui import identify, quicksearch
    doc = s.doc(p['doc'])
    where = p.get('where', 'location')
    if where == 'location':
        where = quicksearch.location(s)
    elif where == 'anywhere':
        where = None
    lib = _lib(s)
    out = []
    with doc.lock:
        mems = [doc.get(_num(n)) for n in p['numbers']]
    for m in mems:
        if m.empty:
            continue
        out.append({'number': m.extd_number or m.number, 'freq': m.freq,
                    'name': m.name, 'mode': m.mode,
                    'candidates': identify.identify(lib, m.freq, m.mode,
                                                    where)})
    return {'results': out, 'where': where}


# ---- printing, raw memory, bug report --------------------------------------------

@rpc('doc.print_html')
def doc_print_html(s, p):
    from chirp.webui import printing
    doc = s.doc(p['doc'])
    with doc.lock:
        mems = [doc.get(_num(n)) for n in (p.get('numbers') or
                                           doc.numbers())]
    return {'html': printing.memories_html(doc, mems, p.get('columns'))}


@rpc('memory.raw')
def memory_raw(s, p):
    doc = s.doc(p['doc'])
    with doc.lock:
        try:
            raw = doc.radio.get_raw_memory(_num(p['number']))
        except Exception as e:
            raise UserError(_('This driver cannot show raw memory: %s') % e)
    return {'raw': str(raw)}


@rpc('bugreport.prepare')
def bugreport_prepare(s, p):
    from chirp.webui import bugreport
    doc = s.docs.get(p.get('doc') or '')
    path = bugreport.make_zip(p['path'], s, doc, p.get('notes', ''))
    return {'path': path}


def call(session, method, params):
    try:
        fn = METHODS[method]
    except KeyError:
        raise UserError('Unknown method %s' % method)
    try:
        return fn(session, params or {})
    except document.Busy as e:
        raise UserError(str(e))
    except import_logic.DestNotCompatible as e:
        raise UserError(str(e))
