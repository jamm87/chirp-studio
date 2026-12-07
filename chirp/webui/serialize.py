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

"""JSON conversions for memories, radio features and settings.

Frequencies, offsets and band edges are always integer Hz on the wire.
"""

import logging

from chirp import chirp_common
from chirp import settings as rs

LOG = logging.getLogger(__name__)

MEM_FIELDS = ['freq', 'name', 'rtone', 'ctone', 'dtcs', 'rx_dtcs', 'tmode',
              'cross_mode', 'dtcs_polarity', 'skip', 'duplex', 'offset',
              'mode', 'tuning_step', 'comment']
INT_FIELDS = {'freq', 'offset', 'dtcs', 'rx_dtcs'}
FLOAT_FIELDS = {'rtone', 'ctone', 'tuning_step'}


def tx_freq(mem):
    """TX frequency implied by duplex/offset (None when TX is off)."""
    if mem.duplex == '+':
        return mem.freq + mem.offset
    if mem.duplex == '-':
        return mem.freq - mem.offset
    if mem.duplex == 'split':
        return mem.offset
    if mem.duplex == 'off':
        return None
    return mem.freq


# ---- settings values ------------------------------------------------------

def value_to_json(val):
    d = {'mutable': bool(val.get_mutable()),
         'initialized': bool(getattr(val, 'initialized', True))}
    try:
        cur = val.get_value()
    except Exception:
        cur = None
    if isinstance(val, rs.RadioSettingValueBoolean):
        d.update(type='bool', value=bool(cur))
    elif isinstance(val, rs.RadioSettingValueList):
        d.update(type='list', value=str(cur) if cur is not None else None,
                 options=[str(x) for x in val.get_options()])
    elif isinstance(val, rs.RadioSettingValueInteger):
        d.update(type='int', value=cur, min=val.get_min(), max=val.get_max(),
                 step=val.get_step())
    elif isinstance(val, rs.RadioSettingValueFloat):
        d.update(type='float', value=cur, min=val.get_min(),
                 max=getattr(val, '_max', None),
                 precision=getattr(val, '_pre', None))
    elif isinstance(val, rs.RadioSettingValueString):
        d.update(type='string', value=str(cur if cur is not None else ''),
                 maxlen=val.maxlength, minlen=val.minlength)
    else:
        d.update(type='string', value=str(cur), mutable=False)
    return d


def value_from_json(val, jvalue):
    """Apply a JSON value to a RadioSettingValue (raises on invalid)."""
    if isinstance(val, rs.RadioSettingValueBoolean):
        val.set_value(bool(jvalue))
    elif isinstance(val, rs.RadioSettingValueList):
        val.set_value(str(jvalue))
    elif isinstance(val, rs.RadioSettingValueInteger):
        val.set_value(int(jvalue))
    elif isinstance(val, rs.RadioSettingValueFloat):
        val.set_value(float(jvalue))
    else:
        val.set_value(str(jvalue))


def _iter_extra(extra):
    if not extra:
        return []
    if hasattr(extra, 'items'):
        return list(extra.items())
    return [(s.get_name(), s) for s in extra]


def extra_to_json(extra):
    out = {}
    for name, setting in _iter_extra(extra):
        if not isinstance(setting, rs.RadioSetting):
            continue
        try:
            v = value_to_json(setting.value)
        except Exception as e:
            LOG.debug('Skipping extra %s: %s', name, e)
            continue
        v['label'] = setting.get_shortname()
        out[name] = v
    return out


# ---- memories -------------------------------------------------------------

def mem_to_json(mem, features=None):
    d = {'number': mem.number,
         'extd_number': mem.extd_number or '',
         'empty': bool(mem.empty),
         'immutable': list(mem.immutable or [])}
    for f in MEM_FIELDS:
        v = getattr(mem, f, None)
        if f in INT_FIELDS and v is not None:
            v = int(v)
        elif f in FLOAT_FIELDS and v is not None:
            v = float(v)
        d[f] = v
    d['power'] = str(mem.power) if mem.power is not None else ''
    d['extra'] = extra_to_json(mem.extra)
    d['tx_freq'] = None if mem.empty else tx_freq(mem)
    return d


def find_power(features, label):
    for p in features.valid_power_levels or []:
        if str(p) == str(label):
            return p
    return None


def apply_patch(mem, patch, features):
    """Apply a JSON patch (field -> value) to @mem in place."""
    for key, value in patch.items():
        if key in ('number', 'extd_number', 'empty', 'immutable',
                   'tx_freq', 'extra', 'power'):
            continue
        if key not in MEM_FIELDS:
            raise ValueError('Unknown field %s' % key)
        if key in INT_FIELDS:
            value = int(value)
        elif key in FLOAT_FIELDS:
            value = float(value)
        elif value is None:
            value = ''
        setattr(mem, key, value)
    if 'power' in patch:
        mem.power = find_power(features, patch['power'])
    if 'extra' in patch and mem.extra:
        extras = dict(_iter_extra(mem.extra))
        for name, value in patch['extra'].items():
            if name in extras:
                value_from_json(extras[name].value, value)


def features_to_json(rf):
    lo, hi = rf.memory_bounds
    return {
        'memory_bounds': [lo, hi],
        'special': list(rf.valid_special_chans or []),
        'valid_modes': list(rf.valid_modes or []),
        'valid_tmodes': list(rf.valid_tmodes or []),
        'valid_duplexes': list(rf.valid_duplexes or []),
        'valid_cross_modes': list(rf.valid_cross_modes or []),
        'valid_tones': [float(x) for x in (rf.valid_tones or [])],
        'valid_dtcs_codes': list(rf.valid_dtcs_codes or []),
        'valid_dtcs_pols': list(rf.valid_dtcs_pols or []),
        'valid_skips': list(rf.valid_skips or []),
        # PowerLevel stores dBm (float() returns dBm), so convert for display
        'valid_power_levels': [{'label': str(p),
                                'watts': round(chirp_common.dBm_to_watts(
                                    float(p)), 2) if float(p) else 0,
                                'dbm': float(p)}
                               for p in (rf.valid_power_levels or [])],
        'valid_name_length': rf.valid_name_length,
        'valid_characters': rf.valid_characters,
        'valid_tuning_steps': [float(x) for x in
                               (rf.valid_tuning_steps or [])],
        'valid_bands': [[int(a), int(b)] for a, b in (rf.valid_bands or [])],
        'has': {k: bool(getattr(rf, k)) for k in (
            'has_name', 'has_offset', 'has_ctone', 'has_cross', 'has_dtcs',
            'has_rx_dtcs', 'has_dtcs_polarity', 'has_mode', 'has_tuning_step',
            'has_comment', 'has_bank', 'has_settings', 'has_infinite_number',
            'has_variable_power', 'can_odd_split')},
    }


# ---- settings tree --------------------------------------------------------

def settings_to_json(group, path=''):
    """Convert a RadioSettings / RadioSettingGroup tree to JSON."""
    children = []
    elements = group.values() if hasattr(group, 'values') and \
        not isinstance(group, list) else list(group)
    for el in elements:
        if isinstance(el, rs.RadioSetting):
            p = '%s/%s' % (path, el.get_name())
            values = []
            for i in range(len(el.keys())):
                try:
                    values.append(value_to_json(el[i]))
                except Exception as e:
                    LOG.debug('Bad setting value %s[%i]: %s', p, i, e)
            children.append({'kind': 'setting', 'name': el.get_name(),
                             'label': el.get_shortname(), 'path': p,
                             'doc': (el.__doc__ or '').strip() if
                             el.__doc__ != rs.RadioSetting.__doc__ else '',
                             'volatile': bool(getattr(el, 'volatile', False)),
                             'values': values})
        elif isinstance(el, rs.RadioSettingGroup):
            p = '%s/%s' % (path, el.get_name())
            children.append({'kind': 'group', 'name': el.get_name(),
                             'label': el.get_shortname(), 'path': p,
                             'children': settings_to_json(el, p)['children']})
    return {'kind': 'group', 'name': '', 'label': '', 'path': path,
            'children': children}


def find_setting(group, path):
    parts = [p for p in path.split('/') if p]
    node = group
    for part in parts:
        found = None
        elements = node.values() if hasattr(node, 'values') and \
            not isinstance(node, list) else list(node)
        for el in elements:
            if el.get_name() == part:
                found = el
                break
        if found is None:
            raise KeyError(path)
        node = found
    return node


def memory_from_entry(entry):
    """Build a chirp_common.Memory from a library entry dict (Hz units)."""
    mem = chirp_common.Memory()
    mem.number = 0
    mem.freq = int(entry['freq'])
    mem.name = entry.get('name', '') or ''
    mem.mode = entry.get('mode') or 'FM'
    mem.duplex = entry.get('duplex') or ''
    mem.offset = int(entry.get('offset') or 0)
    mem.tmode = entry.get('tmode') or ''
    if entry.get('rtone'):
        mem.rtone = float(entry['rtone'])
    if entry.get('ctone'):
        mem.ctone = float(entry['ctone'])
    if entry.get('dtcs'):
        mem.dtcs = int(entry['dtcs'])
    if entry.get('rx_dtcs'):
        mem.rx_dtcs = int(entry['rx_dtcs'])
    if entry.get('cross_mode'):
        mem.cross_mode = entry['cross_mode']
    if entry.get('dtcs_polarity'):
        mem.dtcs_polarity = entry['dtcs_polarity']
    if entry.get('tuning_step'):
        mem.tuning_step = float(entry['tuning_step'])
    mem.skip = entry.get('skip') or ''
    mem.comment = entry.get('comment', '') or ''
    if entry.get('power'):
        try:
            mem.power = chirp_common.parse_power(entry['power'])
        except Exception:
            mem.power = None
    return mem


def _mhz(hz):
    s = ('%.6f' % (hz / 1e6)).rstrip('0')
    return s + '0' * max(0, 3 - len(s.split('.')[1]))


def step_fixes(mem, rf):
    """A frequency the radio cannot tune to with any of its steps: offer the
    nearest one it can store, as a patch the UI can apply in one click."""
    steps = list(rf.valid_tuning_steps or [])
    if mem.empty or not mem.freq or not steps or rf.has_nostep_tuning:
        return []
    try:
        chirp_common.required_step(mem.freq, steps)
        return []
    except Exception:
        pass
    best = None
    for step in steps:
        hz = step * 1000
        if abs(hz - round(hz)) > 1e-6:      # 8.33 kHz has no exact Hz grid
            continue
        hz = int(round(hz))
        cand = int(round(mem.freq / hz)) * hz
        try:
            chirp_common.required_step(cand, steps)
        except Exception:
            continue
        key = (abs(cand - mem.freq), -hz)   # nearest, then the coarser step
        if best is None or key < best[0]:
            best = (key, cand, step)
    if best is None:
        return []
    _key, cand, step = best
    return [{'patch': {'freq': cand, 'tuning_step': step},
             'label': 'Round to %s MHz' % _mhz(cand),
             'detail': '%g kHz step' % step}]
