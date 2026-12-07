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

"""Memory operations, ported from chirp/wxui/memedit.py.

memedit implements these against grid rows; here they work on memory numbers
inside a Document.change() so they are undoable. Each function names the
memedit method it mirrors. Operations only touch regular (integer) memories
between memory_bounds unless noted.
"""

import logging

from chirp import chirp_common
from chirp import errors
from chirp import import_logic
from chirp.webui import serialize

LOG = logging.getLogger(__name__)


class OpError(Exception):
    pass


# ---- defaults / auto edits (memedit._set_memory_defaults) ---------------

def set_defaults(mem, features, bandplan, enabled=True, only=None):
    """Apply bandplan defaults to @mem. Returns nothing; mutates mem."""
    if not enabled or bandplan is None or not mem.freq:
        return
    only = list(only or ['offset', 'duplex', 'tuning_step', 'mode', 'rtone'])
    for prop in mem.immutable:
        if prop in only:
            only.remove(prop)

    defaults = bandplan.get_defaults_for_frequency(mem.freq)

    if not defaults.offset:
        want_duplex = ''
        want_offset = None
    elif defaults.duplex is not None:
        want_duplex = defaults.duplex
        want_offset = abs(defaults.offset)
    elif defaults.offset > 0:
        want_duplex = '+'
        want_offset = defaults.offset
    elif defaults.offset < 0:
        want_duplex = '-'
        want_offset = abs(defaults.offset)
    else:
        want_duplex = want_offset = None

    if want_duplex is not None and want_duplex in features.valid_duplexes:
        if 'duplex' in only:
            mem.duplex = want_duplex
    if want_offset is not None and features.has_offset:
        if 'offset' in only:
            mem.offset = want_offset

    if defaults.step_khz in features.valid_tuning_steps:
        want_step = defaults.step_khz
        if mem.freq % (want_step * 1000):
            want_step = chirp_common.required_step(mem.freq)
    else:
        want_step = 5.0
        try:
            want_step = chirp_common.required_step(
                mem.freq, features.valid_tuning_steps or None)
        except errors.InvalidDataError as e:
            LOG.warning('Failed to find step: %s', e)
    if 'tuning_step' in only and want_step:
        mem.tuning_step = want_step

    if defaults.mode and defaults.mode in features.valid_modes:
        if 'mode' in only:
            mem.mode = defaults.mode
    elif features.valid_modes and mem.mode not in features.valid_modes:
        mem.mode = features.valid_modes[0]

    if defaults.tones and defaults.tones[0] in features.valid_tones:
        if 'rtone' in only:
            mem.rtone = defaults.tones[0]


AUTO_FIELDS = ['duplex', 'offset', 'tuning_step', 'mode', 'rtone', 'tmode',
               'name']


def edit_memory(doc, number, patch, bandplan=None, auto=True):
    """Port of memedit._memory_edited without the interactive prompts.

    Returns dict(row, auto, warnings, errors, rejected). Errors from
    validate_memory reject the write, like the wx editor does.
    """
    orig, mem, autos, warns, errs = _prepare_edit(doc, number, patch,
                                                  bandplan, auto)
    if errs:
        return {'row': doc.mem_json(orig), 'rejected': True,
                'errors': [str(e) for e in errs],
                'warnings': [str(w) for w in warns], 'auto': [],
                'fixes': serialize.step_fixes(mem, doc.features)}

    with doc.change(_('Edit memory')) as ch:
        ch.set(mem)
    return {'row': doc.row(mem.number), 'rejected': False, 'errors': [],
            'warnings': [str(w) for w in warns], 'auto': autos}


def edit_many(doc, numbers, patch, bandplan=None, auto=True):
    """Apply the same @patch to several memories as one undo step.

    Memories the radio would reject are left as they were and listed in
    'rejected' with the reason; the rest are written together.
    """
    ok, rejected, warnings = [], [], []
    for number in numbers:
        if doc.get(number).empty:
            continue
        orig, mem, _autos, warns, errs = _prepare_edit(doc, number, patch,
                                                       bandplan, auto)
        if errs:
            rejected.append({'number': orig.extd_number or orig.number,
                             'error': str(errs[0])})
        else:
            ok.append(mem)
            warnings.extend(str(w) for w in warns)
    if ok:
        with doc.change(_('Edit memories')) as ch:
            for mem in ok:
                ch.set(mem)
    return {'rows': [doc.row(m.number) for m in ok], 'rejected': rejected,
            'warnings': sorted(set(warnings))}


def _prepare_edit(doc, number, patch, bandplan, auto):
    rf = doc.features
    orig = doc.get(number)
    mem = orig.dupe()
    was_empty = mem.empty
    patch = dict(patch)

    if 'name' in patch:
        patch['name'] = doc.radio.filter_name(str(patch['name']))
    if mem.empty:
        mem.empty = False
        if 'freq' not in patch and not mem.freq:
            raise OpError(_('Enter a frequency first'))

    tx = patch.pop('tx_freq', None)
    serialize.apply_patch(mem, patch, rf)
    if was_empty and mem.power is None and rf.valid_power_levels:
        mem.power = rf.valid_power_levels[0]

    if 'freq' in patch:
        set_defaults(mem, rf, bandplan, auto)

    # Tone conveniences from _memory_edited
    if 'cross_mode' in patch:
        mem.tmode = 'Cross'
    if 'rtone' in patch and mem.tmode not in ('Cross', 'Tone'):
        mem.tmode = 'Tone'
    elif 'ctone' in patch and mem.tmode not in ('Cross', 'TSQL'):
        mem.tmode = 'TSQL'
    elif 'dtcs' in patch and mem.tmode not in ('Cross', 'DTCS'):
        mem.tmode = 'DTCS'

    # _resolve_duplex / _resolve_offset, minus the prompts
    if 'duplex' in patch and mem.duplex not in ('', 'off'):
        if mem.duplex == 'split':
            if 'offset' not in patch and not (
                    mem.offset > 1000000):
                mem.offset = mem.freq
        else:
            set_defaults(mem, rf, bandplan, auto, only=['offset'])
            if not 0 < mem.offset < 70000000 and 'offset' not in patch:
                mem.offset = 600000
    if 'offset' in patch and mem.duplex in ('', 'off') and mem.offset:
        set_defaults(mem, rf, bandplan, auto, only=['duplex'])
        if mem.duplex in ('', 'off'):
            mem.duplex = '+'

    # TX frequency workflow
    if tx is not None:
        tx = int(tx)
        delta = tx - mem.freq
        if delta == 0:
            mem.duplex = ''
        elif abs(delta) < 70000000 and rf.has_offset and (
                '+' in rf.valid_duplexes):
            mem.duplex = '+' if delta > 0 else '-'
            mem.offset = abs(delta)
        else:
            mem.duplex = 'split'
            mem.offset = tx

    autos = []
    for f in AUTO_FIELDS:
        if f in patch:
            continue
        a, b = getattr(orig, f), getattr(mem, f)
        if was_empty and f in ('mode', 'tuning_step'):
            continue
        if a != b and not (was_empty and f == 'name'):
            autos.append({'field': f, 'from': _plain(a), 'to': _plain(b)})
    if 'name' in patch and patch['name'] != mem.name:
        pass

    warns, errs = chirp_common.split_validation_msgs(
        doc.radio.validate_memory(chirp_common.FrozenMemory(mem)))
    return orig, mem, autos, warns, errs


def _plain(v):
    if isinstance(v, (int, float, str)) or v is None:
        return v
    return str(v)


def _regular(doc, numbers):
    lo, hi = doc.features.memory_bounds
    out = sorted(int(n) for n in numbers if not isinstance(n, str))
    for n in out:
        if not lo <= n <= hi:
            raise OpError(_('Location %i is out of range') % n)
    return out


def _deletable(mem):
    return 'empty' not in mem.immutable


# ---- insert (memedit._mem_insert) ----------------------------------------

def insert(doc, at, count=1):
    lo, hi = doc.features.memory_bounds
    at = int(at)
    with doc.change(_('Insert row')) as ch:
        for _i in range(count):
            for n in range(at, hi + 1):
                if doc.get(n).empty:
                    empty = n
                    break
            else:
                raise OpError(_('No empty rows below!'))
            for target in range(empty, at, -1):
                mem = doc.get(target - 1).dupe()
                mem.number = target
                if mem.empty:
                    ch.erase(target)
                else:
                    ch.set(mem)
            ch.erase(at)
        return ch.numbers


# ---- delete (memedit._delete_memories_at) --------------------------------

def delete(doc, numbers, mode='clear'):
    """mode: clear | block (shift block up) | all (shift all up)."""
    lo, hi = doc.features.memory_bounds
    specials = [n for n in numbers if isinstance(n, str)]
    regular = _regular(doc, numbers)
    with doc.change(_('Delete memories')) as ch:
        for n in regular + specials:
            mem = doc.get(n)
            if not _deletable(mem):
                raise OpError(_('Memory %s is not deletable') % n)
            if not mem.empty:
                ch.erase(mem.number)
        if mode not in ('block', 'all') or not regular:
            return ch.numbers
        delta = len(regular)
        to_move = []
        for n in range(regular[-1] + 1, hi + 1):
            if mode == 'block' and doc.get(n).empty:
                break
            to_move.append(n)
        if not to_move:
            return ch.numbers
        for n in to_move:
            mem = doc.get(n).dupe()
            mem.number = n - delta
            if mem.empty:
                ch.erase(mem.number)
            else:
                ch.set(mem)
        for n in range(to_move[-1] - delta + 1, to_move[-1] + 1):
            ch.erase(n)
        return ch.numbers


# ---- move (generalised memedit.cb_move: drag to any slot) ----------------

def move(doc, numbers, to):
    """Move @numbers so the first lands just before slot @to.

    Slots between shift to fill the gap (like dragging a row in a table).
    Returns (numbers touched, new numbers of the moved memories).
    """
    lo, hi = doc.features.memory_bounds
    sel = _regular(doc, numbers)
    to = max(lo, min(int(to), hi + 1))
    if not sel:
        return [], []
    start = min(sel[0], to)
    end = max(sel[-1], to - 1)
    window = list(range(start, end + 1))
    mems = {n: doc.get(n).dupe() for n in window}
    moved = [mems[n] for n in sel]
    rest = [mems[n] for n in window if n not in sel]
    t = (to - start) - len([n for n in sel if n < to])
    order = rest[:t] + moved + rest[t:]
    new_numbers = list(range(start + t, start + t + len(moved)))
    if [m.number for m in order] == window:
        return [], sel
    with doc.change(_('Move %i memories') % len(sel)) as ch:
        for slot, mem in zip(window, order):
            if mem.number == slot:
                continue
            mem = mem.dupe()
            immutable = list(mem.immutable)
            mem.immutable = []
            mem.number = slot
            mem.immutable = immutable
            if mem.empty:
                if not doc.get(slot).empty:
                    ch.erase(slot)
            else:
                ch.set(mem)
        return ch.numbers, new_numbers


# ---- sort / arrange (memedit._do_sort_memories, _arrange_memories) -------

def _sort_key(attr):
    def key(m):
        v = getattr(m, attr)
        if attr == 'power':
            return float(v) if v is not None else -1
        if isinstance(v, str):
            return v.lower()
        return v
    return key


def sort(doc, numbers, attr, reverse=False):
    sel = _regular(doc, numbers)
    if len(sel) < 2:
        raise OpError(_('Select at least two memories to sort'))
    mems = [doc.get(n).dupe() for n in sel]
    if attr != 'empty' and any(m.empty for m in mems):
        mems_used = [m for m in mems if not m.empty]
        mems_used.sort(key=_sort_key(attr), reverse=reverse)
        empties = [m for m in mems if m.empty]
        mems = mems_used + empties
    else:
        mems.sort(key=_sort_key(attr), reverse=reverse)
    with doc.change(_('Sort %i memories') % len(mems)) as ch:
        for slot, mem in zip(sel, mems):
            if mem.number == slot:
                continue
            mem.number = slot
            if mem.empty:
                ch.erase(slot)
            else:
                ch.set(mem)
        return ch.numbers


def arrange(doc, numbers):
    return sort(doc, numbers, 'empty')


# ---- copy / paste (memedit.cb_copy_getdata / _cb_paste_memories) ---------

def copy(doc, numbers, portable=False):
    mems = [doc.get(n).dupe() for n in numbers]
    text = ''
    if portable:
        used = [m for m in mems if not m.empty]
        if used:
            text = chirp_common.mem_to_text(used[0])
    else:
        try:
            from chirp.drivers import generic_csv
            r = generic_csv.TSVRadio(None)
            r.clear()
            for m in mems:
                r.set_memory(m.dupe())
            text = r.as_string()
        except Exception as e:
            LOG.warning('TSV copy failed: %s', e)
    return {'mems': mems, 'features': doc.features,
            'source_class': doc.radio.__class__.__name__}, text


def paste(doc, at, clip):
    """Paste memories from a clip dict {mems, features, source_class}."""
    lo, hi = doc.features.memory_bounds
    at = int(at)
    srcrf = clip['features']
    same_class = clip.get('source_class') == doc.radio.__class__.__name__
    problems = []
    pasted = []
    with doc.change(_('Paste %i memories') % len(clip['mems'])) as ch:
        n = at
        for src in clip['mems']:
            if n > hi:
                if not src.empty:
                    problems.append(_('No more space available; some '
                                      'memories were not applied'))
                    break
                continue
            mem = src.dupe()
            immutable = list(mem.immutable)
            mem.immutable = []
            mem.number = n
            mem.extd_number = ''
            mem.immutable = immutable
            existing = doc.get(n)
            try:
                if mem.empty and existing.empty:
                    pass
                elif mem.empty:
                    ch.erase(n)
                else:
                    mem = import_logic.import_mem(doc.radio, srcrf, mem)
                    warns, errs = chirp_common.split_validation_msgs(
                        doc.radio.validate_memory(
                            chirp_common.FrozenMemory(mem)))
                    problems.extend('#%i: %s' % (n, e) for e in errs)
                    problems.extend('#%i: %s' % (n, w) for w in warns)
                    if not same_class:
                        mem.extra = []
                    if not errs:
                        ch.set(mem)
                        pasted.append(n)
            except (import_logic.DestNotCompatible,
                    chirp_common.ImmutableValueError,
                    errors.RadioError) as e:
                problems.append('#%i: %s' % (n, e))
            n += 1
        return ch.numbers, pasted, problems


def clip_from_text(text):
    """Parse portable text (mem_to_text format) into a clip."""
    mem = chirp_common.mem_from_text(text)
    rf = chirp_common.RadioFeatures()
    rf.valid_modes = list(chirp_common.MODES)
    rf.valid_tmodes = list(chirp_common.TONE_MODES)
    rf.valid_duplexes = ['', '+', '-', 'split', 'off']
    rf.has_ctone = True
    rf.has_rx_dtcs = True
    rf.valid_name_length = 999
    rf.valid_characters = chirp_common.CHARSET_ASCII
    rf.valid_bands = [(0, 10000000000)]
    rf.memory_bounds = (0, 0)
    return {'mems': [mem], 'features': rf, 'source_class': None}


# ---- export (memedit._export_to_file) ------------------------------------

def export_csv(doc, filename, numbers=None):
    from chirp.drivers import generic_csv
    if not filename.lower().endswith('.csv'):
        raise OpError(_('Export can only write CSV files'))
    lo, hi = doc.features.memory_bounds
    sel = _regular(doc, numbers) if numbers and len(numbers) > 1 else \
        list(range(lo, hi + 1))
    mems = [doc.get(n) for n in sel]
    max_memory = max([m.number for m in mems if m.number >= 0] or [999])
    r = generic_csv.CSVRadio(None, max_memory=max_memory)
    r.erase_memory(0)
    count = 0
    for m in mems:
        if m.number < 0:
            continue
        if not m.empty:
            try:
                m = import_logic.import_mem(r, doc.features, m,
                                            mem_cls=chirp_common.Memory)
            except import_logic.ImportError as e:
                LOG.error('Failed to export memory %i: %s', m.number, e)
                continue
            count += 1
        r.set_memory(m)
    r.save(filename)
    return count
