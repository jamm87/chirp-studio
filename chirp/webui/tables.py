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

"""Frequency lists kept as tables: CSV and Excel files, local or on the web.

Anyone can keep a list of frequencies in a spreadsheet. This module reads
such a table (a .csv file, an .xlsx workbook, or a link to either, such as
a CSV in a GitHub repository) into rows of {column: value}, and maps each
row to a library entry by recognising common column names in English and
Spanish (Frequency/Frecuencia, Name/Nombre, Mode/Modo, Offset/Shift,
Tone/CTCSS, Comment/Notas...). A table exported by CHIRP itself (its CSV
columns) is mapped with the CHIRP CSV profile.

Excel files are read with the standard library (an .xlsx file is a zip of
XML parts), so no extra dependency is needed. Only the first sheet is read.
"""

import csv
import io
import re
import unicodedata
import zipfile
from xml.etree import ElementTree

MAX_BYTES = 20 * 1024 * 1024        # downloaded or read file
MAX_XLSX_PART = 60 * 1024 * 1024    # one uncompressed part of a workbook
MAX_ROWS = 50000

NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
      'r': 'http://schemas.openxmlformats.org/officeDocument/2006/'
           'relationships',
      'rel': 'http://schemas.openxmlformats.org/package/2006/relationships'}


class TableError(Exception):
    pass


def kind_of(name, data=b''):
    """'xlsx', 'csv' or 'json' from a file name or URL, else the content."""
    low = (name or '').lower().split('?')[0]
    if low.endswith(('.xlsx', '.xlsm')):
        return 'xlsx'
    if low.endswith(('.csv', '.tsv', '.txt')):
        return 'csv'
    if low.endswith('.json'):
        return 'json'
    if data[:2] == b'PK':
        return 'xlsx'
    if data.lstrip()[:1] in (b'[', b'{'):
        return 'json'
    return 'csv'


def read_table(data, name=''):
    """Rows (dicts keyed by the header row) from CSV or XLSX bytes."""
    if len(data) > MAX_BYTES:
        raise TableError(_('The file is too large (over %i MB)') %
                         (MAX_BYTES // 1024 // 1024))
    if kind_of(name, data) == 'xlsx':
        grid = _xlsx_grid(data)
    else:
        grid = _csv_grid(data)
    return _with_header(grid)


def _csv_grid(data):
    for enc in ('utf-8-sig', 'cp1252', 'latin-1'):
        try:
            text = data.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    sample = text[:4096]
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=',;\t|')
    except csv.Error:
        dialect = csv.excel
    return list(csv.reader(io.StringIO(text), dialect))


def _col_index(ref):
    letters = re.match(r'[A-Z]+', ref or '')
    n = 0
    for ch in (letters.group(0) if letters else ''):
        n = n * 26 + ord(ch) - 64
    return n - 1


def _read_part(z, name):
    info = z.getinfo(name)
    if info.file_size > MAX_XLSX_PART:
        raise TableError(_('The workbook is too large to read'))
    return z.read(name)


def _first_sheet(z):
    """Path of the first worksheet in workbook order."""
    try:
        wb = ElementTree.fromstring(_read_part(z, 'xl/workbook.xml'))
        rels = ElementTree.fromstring(
            _read_part(z, 'xl/_rels/workbook.xml.rels'))
        sheet = wb.find('m:sheets/m:sheet', NS)
        rid = sheet.get('{%s}id' % NS['r'])
        for rel in rels.findall('rel:Relationship', NS):
            if rel.get('Id') == rid:
                target = rel.get('Target').lstrip('/')
                return target if target.startswith('xl/') else 'xl/' + target
    except (KeyError, AttributeError, ElementTree.ParseError):
        pass
    sheets = sorted(n for n in z.namelist()
                    if n.startswith('xl/worksheets/sheet'))
    if not sheets:
        raise TableError(_('No sheet found in the workbook'))
    return sheets[0]


def _xlsx_grid(data):
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile:
        raise TableError(_('This is not an Excel (.xlsx) file'))
    with z:
        shared = []
        if 'xl/sharedStrings.xml' in z.namelist():
            root = ElementTree.fromstring(_read_part(z,
                                                     'xl/sharedStrings.xml'))
            for si in root.findall('m:si', NS):
                shared.append(''.join(t.text or '' for t in si.iter(
                    '{%s}t' % NS['m'])))
        try:
            root = ElementTree.fromstring(_read_part(z, _first_sheet(z)))
        except (KeyError, ElementTree.ParseError):
            raise TableError(_('The first sheet of the workbook could not '
                               'be read'))
    grid = []
    for row in root.iter('{%s}row' % NS['m']):
        cells = []
        for c in row.findall('m:c', NS):
            idx = _col_index(c.get('r'))
            if idx < 0:
                idx = len(cells)
            kind = c.get('t')
            v = c.find('m:v', NS)
            if kind == 's' and v is not None:
                val = shared[int(v.text)] if v.text and \
                    int(v.text) < len(shared) else ''
            elif kind == 'inlineStr':
                val = ''.join(t.text or '' for t in c.iter('{%s}t' % NS['m']))
            elif kind == 'b':
                val = 'TRUE' if v is not None and v.text == '1' else 'FALSE'
            else:
                val = v.text if v is not None and v.text else ''
                # 145.5 stored as 145.50000000000001: keep it readable
                if re.match(r'^-?\d+\.\d{9,}$', val):
                    val = repr(round(float(val), 6))
            while len(cells) < idx:
                cells.append('')
            cells.append(val)
        grid.append(cells)
        if len(grid) > MAX_ROWS:
            break
    return grid


def _with_header(grid):
    """Use the first non-empty row as the header."""
    rows = [r for r in grid if any(str(x).strip() for x in r)]
    if not rows:
        return []
    head = [str(h).strip() for h in rows[0]]
    out = []
    for r in rows[1:MAX_ROWS + 1]:
        item = {}
        for i, h in enumerate(head):
            if h and i < len(r) and str(r[i]).strip() != '':
                item[h] = str(r[i]).strip()
        if item:
            out.append(item)
    return out


# ---- mapping ---------------------------------------------------------------

def norm(text):
    """'Frecuencia (MHz)' -> 'frecuenciamhz'"""
    text = unicodedata.normalize('NFKD', str(text)).encode(
        'ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]', '', text)


FREQ = ('frequency', 'frecuencia', 'freq', 'frequencymhz', 'frecuenciamhz',
        'freqmhz', 'mhz', 'rxfrequency', 'rxfreq', 'frecuenciarx', 'rx',
        'receive', 'recepcion', 'output', 'salida', 'frecuenciamhzrx')
TXFREQ = ('txfrequency', 'txfreq', 'frecuenciatx', 'tx', 'transmit',
          'transmision', 'input', 'entrada')
NAME = ('name', 'nombre', 'title', 'titulo', 'channel', 'canal', 'label',
        'etiqueta', 'callsign', 'indicativo', 'station', 'estacion',
        'emisora', 'alias')
MODE = ('mode', 'modo', 'modulation', 'modulacion', 'emission', 'emision')
DUPLEX = ('duplex', 'duplexdir', 'direction', 'direccion')
OFFSET = ('offset', 'shift', 'desplazamiento', 'separacion', 'offsetmhz',
          'shiftmhz')
TONE = ('ctcss', 'tone', 'tono', 'subtono', 'rtonefreq', 'ctonefreq',
        'ctcsshz', 'tonehz', 'subtonoctcss', 'pl', 'accesstone')
COMMENT = ('comment', 'comments', 'comentario', 'comentarios', 'notes',
           'notas', 'nota', 'description', 'descripcion', 'info', 'remarks')
ZONE = ('zone', 'zona', 'area', 'region', 'city', 'ciudad', 'localidad',
        'provincia', 'province', 'state', 'estado', 'country', 'pais')
LAT = ('lat', 'latitude', 'latitud')
LON = ('lon', 'lng', 'long', 'longitude', 'longitud')
LOCATOR = ('locator', 'locatormaidenhead', 'qthlocator', 'qth', 'grid',
           'gridsquare', 'cuadricula')
TAGS = ('category', 'categoria', 'band', 'banda', 'type', 'tipo', 'group',
        'grupo', 'tags', 'etiquetas', 'service', 'servicio', 'use', 'uso')
LINK = ('url', 'link', 'enlace', 'web')
DIGITAL = ('DMR', 'DSTAR', 'D-STAR', 'DV', 'C4FM', 'YSF', 'DN', 'NXDN',
           'P25', 'TETRA', 'DPMR', 'M17')
CHIRP_CSV = {'location', 'name', 'frequency', 'duplex', 'offset'}


def _getter(p):
    keys = {}
    for k in p:
        keys.setdefault(norm(k), k)

    def get(names):
        for n in names:
            k = keys.get(n)
            if k is not None and str(p[k]).strip() != '':
                return str(p[k]).strip(), k
        return None, None
    return keys, get


def parse_freq(value):
    """Hz from '145.500', '145,5', '145500 kHz', '145500000'..."""
    if value is None:
        return None
    text = str(value).strip().lower().replace(' ', '')
    unit = 1000000
    if text.endswith('khz'):
        unit, text = 1000, text[:-3]
    elif text.endswith('mhz'):
        text = text[:-3]
    elif text.endswith('hz'):
        unit, text = 1, text[:-2]
    if text.count(',') == 1 and '.' not in text:
        text = text.replace(',', '.')
    text = text.replace(',', '')
    try:
        v = float(text)
    except ValueError:
        return None
    if v <= 0:
        return None
    if unit == 1000000:
        if v >= 1e7:         # already in Hz
            unit = 1
        elif v >= 1e4:       # kHz without a unit
            unit = 1000
    return int(round(v * unit))


def map_table(row, maidenhead=None, location_of=None, chirp_csv=None):
    """A library entry from one spreadsheet row (see the module doc)."""
    p = row['props']
    keys, get = _getter(p)
    if chirp_csv and CHIRP_CSV <= set(keys):
        return chirp_csv(row)
    name, _k = get(NAME)
    entry = {'id': row['id'], 'title': name or _('Untitled'),
             'name': name or '', 'url': get(LINK)[0] or row.get('url'),
             'notes': get(COMMENT)[0] or '', 'tags': [],
             'status': 'ok', 'reasons': [], 'warnings': [],
             'zone': get(ZONE)[0], 'lat': None, 'lon': None}
    lat, _k = get(LAT)
    lon, _k = get(LON)
    try:
        entry['lat'], entry['lon'] = float(lat.replace(',', '.')), \
            float(lon.replace(',', '.'))
    except (AttributeError, ValueError):
        loc, _k = get(LOCATOR)
        if loc and maidenhead:
            entry['lat'], entry['lon'] = maidenhead(loc)
    for n in TAGS:
        k = keys.get(n)
        if k and str(p[k]).strip():
            for v in re.split(r'\s*[,;]\s*', str(p[k]).strip()):
                if v:
                    entry['tags'].append({'group': k, 'value': v})
    if entry['zone']:
        entry['tags'].append({'group': keys.get(next(
            n for n in ZONE if keys.get(n) and p[keys[n]])), 'value':
            entry['zone']})
    raw, _k = get(FREQ)
    freq = parse_freq(raw)
    if not freq:
        entry['status'] = 'not_frequency'
        entry['reasons'].append(_('No frequency in this row') if not raw else
                                _('Not a frequency (%s)') % raw)
        return entry

    mode_raw = (get(MODE)[0] or 'FM').strip()
    mode = mode_raw.upper().replace('NBFM', 'NFM').replace('WFM', 'WFM')
    digital = mode.replace(' ', '') in DIGITAL
    if mode in ('FMN', 'FM-N', 'FM N', 'FM NARROW', 'NARROW'):
        mode = 'NFM'

    duplex, offset = '', 0
    d_raw, _k = get(DUPLEX)
    o_raw, _k = get(OFFSET)
    tx = parse_freq(get(TXFREQ)[0])
    if o_raw:
        text = o_raw.strip()
        sign = text[0] if text[:1] in '+-' else ''
        hz = parse_freq(text.lstrip('+-'))
        # an offset given in MHz is small; one in kHz without a unit
        # (600) would read as kHz by parse_freq, which is right
        if hz:
            offset = hz
            duplex = sign or (d_raw if d_raw in ('+', '-', 'split') else '-')
            if not sign and d_raw not in ('+', '-', 'split'):
                entry['warnings'].append(_('No sign or duplex column for '
                                           'the offset: assumed repeater '
                                           'input below (−)'))
    elif tx and tx != freq:
        delta = tx - freq
        if abs(delta) < 70000000:
            duplex, offset = ('+' if delta > 0 else '-'), abs(delta)
        else:
            duplex, offset = 'split', tx
    if d_raw and d_raw.lower() in ('off', 'rx', 'rx only', 'solo rx'):
        duplex = 'off'

    tone = None
    t_raw, _k = get(TONE)
    if t_raw:
        try:
            tone = float(re.sub(r'[^\d.,]', '', t_raw).replace(',', '.'))
        except ValueError:
            tone = None
        if tone is not None and not 60 <= tone <= 260:
            tone = None

    entry.update(freq=freq, mode='FM' if digital else mode, duplex=duplex,
                 offset=offset, tmode='Tone' if tone else '', rtone=tone,
                 ctone=tone, digital=digital, rx_only=duplex == 'off',
                 comment=entry['notes'][:200])
    if digital:
        entry['tags'].append({'group': 'Mode', 'value': mode_raw})
    elif mode:
        entry['tags'].append({'group': 'Mode', 'value': mode})
    return entry
