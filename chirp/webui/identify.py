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

"""Guess what a stored frequency is.

Given a frequency (and optionally its mode and where it was heard), rank
candidates from the frequency library (radio-repo, URE repeaters, your own
lists) and from well known channel plans (PMR446, LPD433, Spanish 2 m
repeater channels, marine VHF, CB, airband…). Each candidate carries a
0-100 score, the reasons behind it, and the memory fields to apply.
"""

import math


MATCH_HZ = 12500          # widest gap still considered the same channel


def _km(a_lat, a_lon, b_lat, b_lon):
    r = math.radians
    h = (math.sin(r(b_lat - a_lat) / 2) ** 2 +
         math.cos(r(a_lat)) * math.cos(r(b_lat)) *
         math.sin(r(b_lon - a_lon) / 2) ** 2)
    return 2 * 6371 * math.asin(math.sqrt(h))


def _fmt(hz):
    s = ('%.5f' % (hz / 1e6)).rstrip('0')
    return s + '0' * max(0, 3 - len(s.split('.')[1]))


# ---- well known channel plans ---------------------------------------------

MARINE = {16: 156800000, 6: 156300000, 8: 156400000, 9: 156450000,
          10: 156500000, 11: 156550000, 12: 156600000, 13: 156650000,
          14: 156700000, 67: 156375000, 69: 156475000, 70: 156525000,
          72: 156625000, 73: 156675000, 77: 156875000}
CB = [26965, 26975, 26985, 27005, 27015, 27025, 27035, 27055, 27065, 27075,
      27085, 27105, 27115, 27125, 27135, 27155, 27165, 27175, 27185, 27205,
      27215, 27225, 27255, 27235, 27245, 27265, 27275, 27285, 27295, 27305,
      27315, 27325, 27335, 27345, 27355, 27365, 27375, 27385, 27395, 27405]


def plan_candidates(freq):
    """Candidates computed from channel plans: [(freq, title, tags, extra)]."""
    out = []
    # PMR446: 16 channels of 12.5 kHz from 446.00625
    n = round((freq - 446006250) / 12500)
    if 0 <= n < 16:
        out.append((446006250 + n * 12500, 'PMR446 channel %i' % (n + 1),
                    ['PMR446', 'Licence-free'],
                    {'name': 'PMR%i' % (n + 1), 'mode': 'NFM'}))
    # LPD433: 69 channels of 25 kHz from 433.075
    n = round((freq - 433075000) / 25000)
    if 0 <= n < 69:
        out.append((433075000 + n * 25000, 'LPD433 channel %i' % (n + 1),
                    ['LPD433', 'Licence-free'],
                    {'name': 'LPD%i' % (n + 1), 'mode': 'NFM'}))
    # Spanish/IARU R1 2 m repeater outputs R0-R7 (input -600 kHz)
    n = round((freq - 145600000) / 12500)
    if 0 <= n <= 15:
        ch = 'R%i' % (n // 2) + ('X' if n % 2 else '')
        out.append((145600000 + n * 12500,
                    '2 m repeater output %s (input −600 kHz)' % ch,
                    ['Radioaficionados', 'Repeater'],
                    {'name': ch, 'duplex': '-', 'offset': 600000}))
    if 438600000 <= freq <= 439425000 and freq % 12500 == 0:
        out.append((freq, '70 cm repeater output (input −7.6 MHz)',
                    ['Radioaficionados', 'Repeater'],
                    {'duplex': '-', 'offset': 7600000}))
    for f, title, tags, extra in (
            (145500000, '2 m FM calling frequency (S20)',
             ['Radioaficionados'], {'name': 'CALL2M'}),
            (433500000, '70 cm FM calling frequency', ['Radioaficionados'],
             {'name': 'CALL70'}),
            (144800000, 'APRS (IARU Region 1)', ['Radioaficionados',
                                                 'Digital'],
             {'name': 'APRS'}),
            (145800000, 'ISS voice downlink', ['Satellite'], {'name': 'ISS'}),
            (121500000, 'Aviation emergency (guard)', ['Aeronáutica',
                                                       'Emergency'],
             {'name': 'GUARD', 'mode': 'AM'}),
            (161975000, 'AIS channel A', ['Marítima', 'Digital'], {}),
            (162025000, 'AIS channel B', ['Marítima', 'Digital'], {})):
        out.append((f, title, tags, extra))
    for ch, f in MARINE.items():
        out.append((f, 'Marine VHF channel %i' % ch, ['Marítima'],
                    {'name': 'MAR%i' % ch}))
    for i, khz in enumerate(CB):
        out.append((khz * 1000, 'CB channel %i' % (i + 1),
                    ['CB', 'Licence-free'], {'name': 'CB%i' % (i + 1),
                                             'mode': 'AM'}))
    if 118000000 <= freq < 137000000:
        out.append((freq, 'Airband (aviation, AM): tower, approach or '
                    'en-route control', ['Aeronáutica'],
                    {'mode': 'AM', 'name': 'AIR ' + _fmt(freq), 'band': True}))
    if 87500000 <= freq <= 108000000:
        out.append((freq, 'FM broadcast radio station', ['Broadcast'],
                    {'mode': 'WFM', 'name': 'FM ' + _fmt(freq), 'band': True}))
    return [c for c in out if abs(c[0] - freq) <= MATCH_HZ]


# ---- scoring ----------------------------------------------------------------

def _freq_score(df):
    df = abs(df)
    if df <= 100:
        return 55, 'exact frequency'
    if df <= 2500:
        return 42, '%.1f kHz off' % (df / 1000)
    if df <= 6250:
        return 28, '%.2f kHz off' % (df / 1000)
    return 12, '%.1f kHz off (next channel?)' % (df / 1000)


def _where_score(e, where):
    """(points, reason, far) for an entry relative to where it was heard."""
    if not where:
        return 0, None, False
    lat, lon = where.get('lat'), where.get('lon')
    if e.get('lat') is not None and lat is not None:
        d = _km(float(lat), float(lon), e['lat'], e['lon'])
        radius = float(where.get('radius') or 50)
        name = where.get('name') or 'there'
        if d <= radius:
            return int(30 - 15 * d / radius), '%i km from %s' % (d, name), \
                False
        return -35, '%i km away, far from %s' % (d, name), True
    zone = e.get('zone')
    if zone:
        if zone in (where.get('zones') or []):
            return 22, 'listed for %s' % zone, False
        if libmod_is_wide(zone):
            return 6, 'national listing (%s)' % zone, False
        if where.get('zones'):
            return -25, 'listed for %s, not your area' % zone, True
    return 0, None, False


def libmod_is_wide(zone):
    z = str(zone).lower()
    return any(w in z for w in ('nacional', 'national', 'global', 'world'))


def _mode_score(mode, cand_mode):
    if not mode or not cand_mode:
        return 0, None
    fam = {'FM': 'fm', 'NFM': 'fm', 'WFM': 'fm', 'AM': 'am', 'NAM': 'am',
           'USB': 'ssb', 'LSB': 'ssb', 'DV': 'dig', 'DMR': 'dig', 'DN': 'dig',
           'CW': 'cw'}
    if mode == cand_mode:
        return 10, 'same mode (%s)' % mode
    if fam.get(mode) and fam.get(mode) == fam.get(cand_mode):
        return 5, None
    return -15, 'listed as %s, you store %s' % (cand_mode, mode)


def identify(lib, freq, mode=None, where=None, limit=6):
    """Ranked candidates for @freq. @where: {lat, lon, radius, zones,
    name} or None for "anywhere"."""
    cands = []
    seen = set()
    for s, e in lib._mapped():
        if e.get('status') == 'not_frequency' or not e.get('freq'):
            continue
        df = e['freq'] - freq
        if abs(df) > MATCH_HZ:
            continue
        fs, freason = _freq_score(df)
        ws, wreason, far = _where_score(e, where)
        ms, mreason = _mode_score(mode, e.get('mode'))
        score = fs + ws + ms + 8
        # Long descriptive titles make poor names on a radio display
        if len(e['title']) > 24:
            score -= 6
        key = (e['title'].lower(), e['freq'])
        if key in seen:
            continue
        seen.add(key)
        apply = {'name': e.get('name') or e['title'],
                 'comment': e.get('comment') or e['title']}
        if e.get('duplex') in ('+', '-') and e.get('offset'):
            apply.update(duplex=e['duplex'], offset=e['offset'])
        if e.get('tmode'):
            apply.update(tmode=e['tmode'])
            if e.get('rtone'):
                apply['rtone'] = e['rtone']
            if e.get('ctone'):
                apply['ctone'] = e['ctone']
        cands.append({
            'title': e['title'], 'freq': e['freq'], 'mode': e.get('mode'),
            'source': s['name'], 'personal': True,
            'score': score, 'far': far,
            'reasons': [r for r in (freason, wreason, mreason) if r],
            'tags': [t['value'] for t in e.get('tags', [])
                     if t['group'] in ('Categoría', 'Banda', 'Zona',
                                       'Tipo')][:4],
            'notes': (e.get('notes') or '')[:240], 'apply': apply})
    for f, title, tags, extra in plan_candidates(freq):
        fs, freason = _freq_score(f - freq)
        ms, mreason = _mode_score(mode, extra.get('mode'))
        band = bool(extra.get('band'))
        exact_channel = not band and ('channel' in title or 'output' in title
                                      or 'calling' in title or f == freq)
        score = fs + ms + (16 if exact_channel else 2)
        apply = {k: v for k, v in extra.items() if k not in ('mode', 'band')}
        apply.setdefault('comment', title)
        cands.append({'title': title, 'freq': f, 'mode': extra.get('mode'),
                      'source': 'Channel plan', 'personal': False,
                      'score': score, 'band': band,
                      'far': False,
                      'reasons': [r for r in (freason, mreason) if r],
                      'tags': tags, 'notes': '', 'apply': apply})
    cands.sort(key=lambda c: -c['score'])
    top = cands[:limit]
    for c in top:
        c['score'] = max(1, min(99, int(c['score'])))
        c['freq_text'] = _fmt(c['freq'])
    return top
