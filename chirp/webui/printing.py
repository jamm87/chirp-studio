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

"""Printable HTML for a memory list (replaces wxui/printing.py, which is wx)."""

import datetime
import html

from chirp import chirp_common

COLUMNS = [
    ('number', 'Loc'), ('freq', 'Frequency'), ('name', 'Name'),
    ('duplex', 'Duplex'), ('offset', 'Offset / TX'), ('tmode', 'Tone mode'),
    ('tone', 'Tone'), ('mode', 'Mode'), ('power', 'Power'),
    ('skip', 'Skip'), ('comment', 'Comment'),
]


def _tone(m):
    if m.tmode == 'Tone':
        return '%.1f' % m.rtone
    if m.tmode in ('TSQL', 'TSQL-R'):
        return '%.1f' % m.ctone
    if m.tmode in ('DTCS', 'DTCS-R'):
        return 'D%03i' % m.dtcs
    if m.tmode == 'Cross':
        return m.cross_mode
    return ''


def _cell(m, key):
    if key == 'number':
        return m.extd_number or str(m.number)
    if key == 'freq':
        return chirp_common.format_freq(m.freq)
    if key == 'offset':
        if m.duplex in ('+', '-', 'split'):
            return chirp_common.format_freq(m.offset)
        return ''
    if key == 'tone':
        return _tone(m)
    if key == 'power':
        return str(m.power) if m.power is not None else ''
    return str(getattr(m, key, '') or '')


def memories_html(doc, mems, columns=None):
    cols = [c for c in COLUMNS if not columns or c[0] in columns]
    rows = []
    for m in mems:
        if m.empty:
            continue
        rows.append('<tr>%s</tr>' % ''.join(
            '<td class="%s">%s</td>' % (k, html.escape(_cell(m, k)))
            for k, _l in cols))
    title = '%s %s' % (doc.radio.VENDOR, doc.radio.MODEL)
    sub = '%s · %s · %i memories' % (
        html.escape(doc.title), datetime.date.today().isoformat(), len(rows))
    return """<!doctype html><html><head><meta charset="utf-8">
<title>%(title)s</title><style>
@page { size: A4 landscape; margin: 12mm; }
body { font: 10pt "Segoe UI", system-ui, sans-serif; color: #111; }
h1 { font-size: 15pt; margin: 0 0 2px; } p { margin: 0 0 10px; color: #555; }
table { border-collapse: collapse; width: 100%%; }
th { text-align: left; font-weight: 600; border-bottom: 1.5px solid #111;
     padding: 3px 6px; font-size: 9pt; }
td { border-bottom: 0.5px solid #bbb; padding: 3px 6px; vertical-align: top; }
td.freq, td.offset, td.number, td.tone { font-family: Consolas, monospace;
     white-space: nowrap; }
tr { break-inside: avoid; }
</style></head><body><h1>%(title)s</h1><p>%(sub)s</p>
<table><thead><tr>%(head)s</tr></thead><tbody>%(rows)s</tbody></table>
</body></html>""" % {'title': html.escape(title), 'sub': sub,
                     'head': ''.join('<th>%s</th>' % html.escape(l)
                                     for _k, l in cols),
                     'rows': ''.join(rows)}
