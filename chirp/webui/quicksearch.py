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

"""One-click online searches from the user's location and radio.

Turns the saved location (Near …) and the session radio (Working with …)
into the form values each online source expects, so clicking a source
searches straight away. With the device filter on, only the radio's bands
and modes are requested; the results are also checked against the radio.
"""

import logging

from chirp import bandplan
from chirp.sources import repeaterbook

LOG = logging.getLogger(__name__)

# Amateur band names used by przemienniki and their edges in Hz
HAM_BANDS = {
    '10m': (28000000, 29700000), '6m': (50000000, 54000000),
    '4m': (70000000, 70500000), '2m': (144000000, 148000000),
    '70cm': (430000000, 440000000), '23cm': (1240000000, 1300000000),
    '13cm': (2300000000, 2450000000), '3cm': (10000000000, 10500000000),
}
# przemienniki.net country codes by English country name
PRZ_CODES = {
    'Austria': 'at', 'Bulgaria': 'bg', 'Belarus': 'by', 'Switzerland': 'ch',
    'Czech Republic': 'cz', 'Czechia': 'cz', 'Germany': 'de',
    'Denmark': 'dk', 'Spain': 'es', 'Finland': 'fi', 'France': 'fr',
    'Hungary': 'hu', 'Iceland': 'is', 'Italy': 'it', 'Lithuania': 'lt',
    'Latvia': 'lv', 'Norway': 'no', 'Netherlands': 'nl', 'Poland': 'pl',
    'Romania': 'ro', 'Russia': 'ru', 'Sweden': 'se', 'Slovenia': 'si',
    'Slovakia': 'sk', 'Ukraine': 'ua', 'United Kingdom': 'uk',
}
# Sources that search around a point; the others need their own form
LOCATED = ('repeaterbook', 'przemienniki_eu', 'przemienniki_net')
NO_FORM = ('amsats', 'satnogs', 'dmrmarc')


def _overlaps(a, b):
    return a[0] < b[1] and b[0] < a[1]


def radio_bands(rf, names=None):
    """Names from @names (default HAM_BANDS) the radio can use."""
    names = names or HAM_BANDS
    if rf is None or not rf.valid_bands:
        return list(names)
    return [n for n, lim in names.items()
            if any(_overlaps(lim, b) for b in rf.valid_bands)]


def rb_bands(session, rf):
    """RepeaterBook band filter (name -> limits) limited to the radio."""
    out = {}
    for b in bandplan.BandPlans(session.conf).get_repeater_bands():
        if rf is None or any(_overlaps(b.limits, vb)
                             for vb in rf.valid_bands or []):
            out[b.name] = b.limits
    return out


def location(session):
    loc = session.pref('location') or {}
    if not loc.get('on'):
        return None
    return loc


def device(session):
    """Session radio features when the device filter is on, else None."""
    if session.pref('device_filter', True) is False:
        return None
    try:
        rf, _radio = session.session_features()
    except Exception as e:
        LOG.debug('No session radio features: %s', e)
        return None
    return rf


def auto_values(src_id, session):
    """Form values for a source, or None when it needs the user's input."""
    loc = location(session)
    rf = device(session)
    has_point = bool(loc and loc.get('lat') is not None and
                     loc.get('lon') is not None)
    country = (loc or {}).get('country') or session.locale_country_name()
    radius = str(int((loc or {}).get('radius') or 50))
    modes = set(rf.valid_modes) if rf else None
    v = {}
    if src_id == 'repeaterbook':
        if not has_point and not country:
            return None
        v = {'country': country if country in repeaterbook.COUNTRIES
             else 'Spain', 'cached': True, 'openonly': False}
        states = repeaterbook.STATES.get(v['country'])
        if states:
            saved = (session.pref('source_values', {}) or {}).get(
                'repeaterbook', {})
            v['state'] = saved.get('state') if saved.get('state') in states \
                else states[0]
        if has_point:
            v.update(lat=str(loc['lat']), lon=str(loc['lon']), dist=radius)
        if rf:
            v['bands'] = list(rb_bands(session, rf))
            v['modes'] = [m for m in repeaterbook.MODES if m in modes]
            # Dual-mode digital repeaters are usable as FM on analog radios
            v['fmconv'] = 'FM' in modes
    elif src_id == 'przemienniki_eu':
        if not has_point:
            return None
        v = {'mode': 'fm', 'working': True,
             'lat': str(loc['lat']), 'lon': str(loc['lon']), 'dist': radius,
             'band': radio_bands(rf, {k: HAM_BANDS[k] for k in (
                 '70cm', '2m', '23cm', '10m', '4m', '6m')}) if rf
             else ['2m', '70cm']}
        if rf and 'DMR' in modes and 'FM' not in modes:
            v['mode'] = 'dmr'
    elif src_id == 'przemienniki_net':
        if not has_point:
            return None
        v = {'country': PRZ_CODES.get(country, 'es'), 'mode': 'FM',
             'onlyworking': True, 'lat': str(loc['lat']),
             'lon': str(loc['lon']), 'dist': radius,
             'band': radio_bands(rf) if rf else ['2m', '70cm']}
    elif src_id == 'dmrmarc':
        v = {'country': country or '', 'city': '', 'state': ''}
    elif src_id == 'satnogs':
        v = {'modes': [m for m in ('FM', 'FMN', 'USB', 'LSB', 'CW', 'AM')
                       if not rf or m.replace('FMN', 'NFM') in modes]
             or ['FM']}
    elif src_id == 'amsats':
        v = {}
    else:
        return None
    return v


def describe_place(session):
    loc = location(session)
    if not loc:
        return ''
    if loc.get('lat') is not None:
        return '%s, %s km' % (loc.get('name') or _('your location'),
                              int(loc.get('radius') or 50))
    return loc.get('name') or ', '.join(loc.get('zones') or [])


def limit_field_options(fields, session):
    """Offer only the bands/modes the session radio can use."""
    rf = device(session)
    if rf is None:
        return fields
    modes = set(rf.valid_modes)
    rb = None
    for f in fields:
        name = f['name']
        if f.get('type') != 'multi' and f.get('type') != 'select':
            continue
        opts = f.get('options') or []
        keep = opts
        if name == 'bands':
            rb = rb if rb is not None else rb_bands(session, rf)
            keep = [o for o in opts if o in rb]
        elif name == 'band':
            keep = [o for o in opts if o not in HAM_BANDS or
                    o in radio_bands(rf)]
        elif name == 'modes' and set(opts) <= {'FM', 'DV', 'DMR', 'DN'}:
            keep = [o for o in opts if o in modes]
        if keep and keep != opts:
            f['options'] = keep
            f['limited'] = True
            if isinstance(f.get('default'), list):
                f['default'] = [o for o in f['default'] if o in keep] or keep
    return fields
