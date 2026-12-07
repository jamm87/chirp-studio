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

"""Frequency library: lists of frequencies the user keeps.

A source is a file on this computer or a link on the web, in CSV, Excel or
JSON. Rows are cached as plain dicts in the CHIRP config directory, so the
library works offline. Mapping profiles turn rows into memory-like entries:

* "table": a spreadsheet whose columns are recognised by name (see
  tables.py and the template that comes with CHIRP Studio).
* "chirp-csv": CHIRP's own CSV export.
* "radio-repo" and "ure": the JSON lists of the Radio España project
  (github.com/jamm87/radio-repo), the default library.

Compatibility with a radio reuses import_logic.import_mem and
validate_memory, the same path pasting/importing uses.
"""

import json
import logging
import os
import re
import time
import zlib

import requests

from chirp import chirp_common
from chirp import import_logic
from chirp import platform as chirp_platform
from chirp.webui import serialize
from chirp.webui import tables

LOG = logging.getLogger(__name__)
CACHE_NAME = 'webui_library.json'

DIGITAL_MODES = ('DV', 'DMR', 'DN')

# What a new user starts with: the open lists of the Radio España project
# (MIT licence). Anyone can remove them or add their own in the library.
REPO = 'https://raw.githubusercontent.com/jamm87/radio-repo/main/data/'
REPO_PAGE = 'https://github.com/jamm87/radio-repo'
DEFAULT_SOURCES = [
    {'id': 'default-radio-espana', 'name': 'Radio España (radio-repo)',
     'kind': 'url', 'url': REPO + 'frecuencias.json', 'profile': 'radio-repo',
     'default': True},
    {'id': 'default-ure', 'name': 'Repetidores URE (radio-repo)',
     'kind': 'url', 'url': REPO + 'repetidores_balizas_ure.json',
     'profile': 'ure', 'default': True},
]


class LibraryError(Exception):
    pass


def _num(v):
    if v is None or v == '':
        return None
    if isinstance(v, (int, float)):
        return v
    try:
        return float(str(v).replace(',', '.').strip())
    except ValueError:
        return None


def _mhz_to_hz(v):
    if v is None:
        return None
    if isinstance(v, str):
        try:
            return chirp_common.parse_freq(v.replace(',', '.').strip())
        except Exception:
            return None
    return int(round(float(v) * 1000000))


LAT_KEYS = ('Lat', 'Latitude', 'Latitud', 'lat')
LON_KEYS = ('Lon', 'Lng', 'Longitude', 'Longitud', 'lon')
COORD_KEYS = ('Coordinates', 'Coordenadas', 'Ubicación', 'Location (lat,lon)')
ZONE_KEYS = ('Zona', 'Zone', 'Area', 'Área', 'Region', 'Región')


def location_of(p):
    """(zone, lat, lon) from a row's properties; any part may be None."""
    zone = next((p[k] for k in ZONE_KEYS if p.get(k)), None)
    if isinstance(zone, list):
        zone = zone[0] if zone else None
    lat = next((_num(p[k]) for k in LAT_KEYS if p.get(k) not in (None, '')),
               None)
    lon = next((_num(p[k]) for k in LON_KEYS if p.get(k) not in (None, '')),
               None)
    if lat is None or lon is None:
        for k in COORD_KEYS:
            m = re.match(r'\s*(-?\d+(?:[.,]\d+)?)\s*[,; ]\s*(-?\d+(?:[.,]\d+)?)',
                         str(p.get(k) or ''))
            if m:
                lat, lon = (float(x.replace(',', '.')) for x in m.groups())
                break
    if lat is not None and not -90 <= lat <= 90:
        lat = None
    if lon is not None and not -180 <= lon <= 180:
        lon = None
    return zone, lat, lon


def map_chirp_csv(row):
    p = row['props']
    title = (p.get('Name') or '').strip()
    entry = {'id': row['id'], 'title': title or _('Untitled'),
             'name': title, 'url': row.get('url'),
             'notes': p.get('Comment') or '', 'tags': [],
             'status': 'ok', 'reasons': [], 'warnings': []}
    freq = _num(p.get('Frequency'))
    if not freq:
        entry['status'] = 'not_frequency'
        entry['reasons'].append(_('No frequency in this row'))
        return entry
    offset = _num(p.get('Offset')) or 0
    duplex = (p.get('Duplex') or '').strip()
    if not duplex and offset:
        # No Duplex column: a negative offset is explicit. A positive one is
        # ambiguous; CHIRP CSV stores offsets unsigned with a separate
        # Duplex, and IARU Region 1 repeaters listen below their output,
        # so assume "-" and say so.
        duplex = '-'
        if offset > 0 and 'Duplex' not in p:
            entry['warnings'].append(_('No duplex column: assumed '
                                       'repeater input below (−)'))
    ctone = _num(p.get('cToneFreq'))
    rtone = _num(p.get('rToneFreq')) or ctone
    entry.update(
        freq=_mhz_to_hz(freq), duplex=duplex,
        offset=_mhz_to_hz(abs(offset)) if offset else 0,
        tmode=(p.get('Tone') or '').strip(), rtone=rtone, ctone=ctone,
        dtcs=int(_num(p.get('DtcsCode')) or 23),
        rx_dtcs=int(_num(p.get('RxDtcsCode')) or 23),
        dtcs_polarity=p.get('DtcsPolarity') or 'NN',
        cross_mode=p.get('CrossMode') or 'Tone->Tone',
        mode=(p.get('Mode') or 'FM').strip(),
        tuning_step=_num(p.get('TStep')), skip=p.get('Skip') or '',
        power=p.get('Power') or '', comment=p.get('Comment') or '',
        location=_num(p.get('Location')), digital=False, rx_only=False)
    entry['zone'], entry['lat'], entry['lon'] = location_of(p)
    if entry['location'] is not None:
        entry['tags'].append({'group': 'Location',
                              'value': '#%i' % entry['location']})
    if entry['mode']:
        entry['tags'].append({'group': 'Mode', 'value': entry['mode']})
    return entry


# ---- web JSON sources (e.g. a GitHub repository) --------------------------

def github_raw(url):
    """Turn a github.com/<o>/<r>/blob/<branch>/<path> link into raw."""
    m = re.match(r'https?://github\.com/([^/]+)/([^/]+)/blob/([^/]+)/(.+)',
                 url)
    if m:
        return 'https://raw.githubusercontent.com/%s/%s/%s/%s' % m.groups()
    return url


def guess_profile(url):
    name = url.rsplit('/', 1)[-1].lower()
    if 'repetidor' in name or 'ure' in name:
        return 'ure'
    return 'radio-repo'


def _json_rows(data, source_id):
    if isinstance(data, dict):
        data = data.get('frecuencias') or data.get('frequencies') or \
            data.get('rows') or []
    return [{'id': '%s-%i' % (source_id, i), 'url': None, 'props': item}
            for i, item in enumerate(data) if isinstance(item, dict)]


def rows_from_bytes(data, name, source_id):
    """(rows, format) from a downloaded or local file: JSON, CSV or XLSX."""
    kind = tables.kind_of(name, data)
    if kind == 'json':
        try:
            return _json_rows(json.loads(data.decode('utf-8-sig')),
                              source_id), 'json'
        except ValueError:
            raise LibraryError(_('%s is not a JSON list of frequencies') %
                               name)
    try:
        items = tables.read_table(data, name)
    except tables.TableError as e:
        raise LibraryError('%s: %s' % (name, e))
    return [{'id': '%s-%i' % (source_id, i), 'url': None, 'props': item}
            for i, item in enumerate(items)], kind


def fetch_url_rows(url, source_id, session=None):
    """Download a list from the web (JSON, CSV or XLSX)."""
    http = session or requests
    try:
        r = http.get(url, timeout=30, headers={'User-Agent': 'CHIRP'})
    except requests.exceptions.RequestException as e:
        raise LibraryError(_('Could not download %s: %s') % (url, e))
    if r.status_code >= 400:
        raise LibraryError(_('%s returned error %s') % (url, r.status_code))
    if len(r.content) > tables.MAX_BYTES:
        raise LibraryError(_('%s is too large') % url)
    return rows_from_bytes(r.content, url, source_id)


def read_file_rows(path, source_id):
    """Read a list kept on this computer (CSV, Excel or JSON)."""
    try:
        if os.path.getsize(path) > tables.MAX_BYTES:
            raise LibraryError(_('%s is too large') % path)
        with open(path, 'rb') as f:
            data = f.read()
    except OSError as e:
        raise LibraryError(_('Could not read %s: %s') % (path, e))
    return rows_from_bytes(data, path, source_id)


def fetch_json_rows(url, source_id, session=None):
    """Download a JSON list (or {'frecuencias': [...]}) of records."""
    http = session or requests
    try:
        r = http.get(url, timeout=30, headers={'User-Agent': 'CHIRP'})
    except requests.exceptions.RequestException as e:
        raise LibraryError(_('Could not download %s: %s') % (url, e))
    if r.status_code >= 400:
        raise LibraryError(_('%s returned error %s') % (url, r.status_code))
    try:
        data = r.json()
    except ValueError:
        raise LibraryError(_('%s is not a JSON list of frequencies') % url)
    if isinstance(data, dict):
        data = data.get('frecuencias') or data.get('frequencies') or \
            data.get('rows') or []
    return [{'id': '%s-%i' % (source_id, i), 'url': None, 'props': item}
            for i, item in enumerate(data) if isinstance(item, dict)]


def maidenhead(loc):
    """Centre (lat, lon) of a 4/6/8 character Maidenhead locator."""
    loc = (loc or '').strip()
    if not re.match(r'^[A-Ra-r]{2}\d{2}([A-Xa-x]{2}(\d{2})?)?$', loc):
        return None, None
    loc = loc.upper()
    lon = (ord(loc[0]) - 65) * 20 - 180
    lat = (ord(loc[1]) - 65) * 10 - 90
    lon += int(loc[2]) * 2
    lat += int(loc[3])
    w, h = 2.0, 1.0
    if len(loc) >= 6:
        lon += (ord(loc[4]) - 65) * 5 / 60
        lat += (ord(loc[5]) - 65) * 2.5 / 60
        w, h = 5 / 60, 2.5 / 60
    if len(loc) == 8:
        lon += int(loc[6]) * 0.5 / 60
        lat += int(loc[7]) * 0.25 / 60
        w, h = 0.5 / 60, 0.25 / 60
    return round(lat + h / 2, 5), round(lon + w / 2, 5)


# The repository's JSON was saved through a codepage that lost accents
FIX_TEXT = {'Aeron�utica': 'Aeronáutica', 'Aeronautica': 'Aeronáutica',
            'Protecci�n civil': 'Protección civil',
            'Uso com�n': 'Uso común', 'Maritima': 'Marítima',
            'Esc�ner a�reo': 'Escáner aéreo'}
TX_CATEGORIES = ('Radioaficionados', 'PMR446/Uso libre', 'Uso común')
REPO_MODES = {'FM': 'FM', 'NFM': 'NFM', 'FM-N': 'NFM', 'AM': 'AM',
              'WFM': 'WFM', 'USB': 'USB', 'LSB': 'LSB', 'CW': 'CW',
              'DV': 'DV', 'D-Star': 'DV', 'DMR': 'DMR', 'C4FM': 'DN'}


def _fix(text):
    text = FIX_TEXT.get(text, text)
    return text.replace('�', '') if isinstance(text, str) else text


def map_radio_repo(row):
    """A user-kept JSON list with nombre/frecuencia_mhz/modo/categoria
    keys (the layout of data/frecuencias.json in radio-repo)."""
    p = row['props']
    title = (_fix(p.get('nombre')) or '').strip() or _('Untitled')
    cat = _fix(p.get('categoria') or '')
    entry = {'id': row['id'], 'title': title, 'name': title, 'url': None,
             'notes': _fix(p.get('notas') or ''), 'tags': [],
             'status': 'ok', 'reasons': [], 'warnings': [],
             'zone': p.get('zona'), 'lat': _num(p.get('lat')),
             'lon': _num(p.get('lng') or p.get('lon'))}
    for group, val in (('Categoría', cat), ('Banda', _fix(p.get('banda'))),
                       ('Zona', p.get('zona')), ('Fuente', p.get('fuente'))):
        if val:
            entry['tags'].append({'group': group, 'value': val})
    for dev in p.get('dispositivos') or []:
        entry['tags'].append({'group': 'Dispositivo', 'value': _fix(dev)})
    if str(p.get('publicable', 'SI')).upper() != 'SI':
        entry['status'] = 'not_frequency'
        entry['reasons'].append(_('Not marked as publishable (%s)') %
                                p.get('publicable'))
        return entry
    freq = _mhz_to_hz(p.get('frecuencia_mhz'))
    if not freq:
        entry['status'] = 'not_frequency'
        entry['reasons'].append(_('No frequency'))
        return entry
    raw = str(p.get('modo') or 'FM').strip()
    mode = REPO_MODES.get(raw, 'FM')
    entry.update(freq=freq, mode=mode, duplex='', offset=0, tmode='',
                 digital=raw.lower() == 'digital', rx_only=cat not in TX_CATEGORIES,
                 comment=' · '.join(x for x in (cat, entry['notes'])
                                    if x)[:200])
    return entry


def _shift(text):
    m = re.match(r'\s*([+-])?\s*([\d.,]+)\s*(kHz|MHz)?', text or '', re.I)
    if not m or not m.group(2):
        return '', 0
    val = float(m.group(2).replace(',', '.'))
    hz = int(round(val * (1000 if (m.group(3) or '').lower() == 'khz'
                          else 1000000)))
    return (m.group(1) or '+'), hz


CALLSIGN = re.compile(r'^\s*([A-Z]{1,2}\d[A-Z]{1,4})\b', re.I)


def place_of(p):
    """'Town (Province)' from Localidad/Provincia, or whichever is set."""
    town = (p.get('Localidad') or '').strip()
    prov = (p.get('Provincia') or '').strip()
    if town and prov and town.lower() != prov.lower():
        return '%s (%s)' % (town, prov)
    return town or prov or None


def map_ure(row):
    """data/repetidores_balizas_ure.json: URE repeaters and beacons."""
    p = row['props']
    call = (p.get('Callsign') or '').strip()
    canal = (p.get('Canal') or '').strip()
    tipo = p.get('Tipo') or ''
    title = call + (' · %s' % canal if canal else '')
    lat, lon = maidenhead(p.get('Locator'))
    entry = {'id': row['id'], 'title': title or _('Untitled'), 'name': call,
             'url': None, 'notes': p.get('Titular') or '', 'tags': [],
             'status': 'ok', 'reasons': [], 'warnings': [],
             'zone': None, 'lat': lat, 'lon': lon, 'place': place_of(p)}
    for group, val in (('Categoría', 'Balizas URE' if tipo.lower().startswith(
                            'baliza') else 'Repetidores URE'),
                       ('Banda', p.get('Banda')), ('Modo', p.get('Modo'))):
        if val:
            entry['tags'].append({'group': group, 'value': val})
    if (p.get('Estado') or 'Activo') != 'Activo':
        entry['status'] = 'not_frequency'
        entry['reasons'].append(_('Out of service'))
        return entry
    freq = _mhz_to_hz(p.get('Frecuencia_MHz'))
    mode = REPO_MODES.get((p.get('Modo') or 'FM').strip())
    if not freq or not mode:
        entry['status'] = 'not_frequency'
        entry['reasons'].append(_('Not a voice channel (%s)') % p.get('Modo'))
        return entry
    duplex, offset = _shift(p.get('Shift'))
    tone = _num(p.get('Subtono_CTCSS'))
    beacon = tipo.lower().startswith('baliza')
    entry.update(freq=freq, mode=mode, duplex=duplex, offset=offset,
                 tmode='Tone' if tone else '', rtone=tone, ctone=tone,
                 digital=False, rx_only=beacon,
                 comment=' · '.join(x for x in (
                     tipo, entry['place'], p.get('Locator'), entry['notes'])
                     if x)[:200])
    return entry


def map_table(row):
    """A spreadsheet row (CSV/Excel) with columns recognised by name."""
    return tables.map_table(row, maidenhead=maidenhead,
                            chirp_csv=map_chirp_csv)


PROFILES = {'chirp-csv': map_chirp_csv,
            'radio-repo': map_radio_repo, 'ure': map_ure,
            'table': map_table}


def resolve_profile(source, fmt=None):
    """The mapping for a source; 'auto' picks one from the file format."""
    p = source.get('profile') or 'auto'
    if p != 'auto':
        return p
    if fmt in ('csv', 'xlsx'):
        return 'table'
    ref = (source.get('url') or source.get('path') or '').lower()
    if ref.endswith(('.csv', '.tsv', '.xlsx', '.xlsm')):
        return 'table'
    return guess_profile(ref)


def map_rows(rows, profile):
    fn = PROFILES.get(profile)
    if not fn:
        raise LibraryError('Unknown profile %s' % profile)
    return [fn(r) for r in rows]


# ---- compatibility --------------------------------------------------------

def _permissive_features():
    rf = chirp_common.RadioFeatures()
    rf.valid_modes = list(chirp_common.MODES)
    rf.valid_tmodes = list(chirp_common.TONE_MODES)
    rf.valid_duplexes = ['', '+', '-', 'split', 'off']
    rf.valid_cross_modes = list(chirp_common.CROSS_MODES)
    rf.has_ctone = True
    rf.has_rx_dtcs = True
    rf.has_cross = True
    rf.valid_name_length = 999
    rf.valid_characters = ''.join(chr(c) for c in range(32, 0x2000))
    rf.valid_bands = [(1, 100000000000)]
    rf.memory_bounds = (0, 0)
    return rf


def entry_memory(entry, rf):
    """Memory for @entry adapted to radio features @rf (mode/duplex)."""
    e = dict(entry)
    warnings = []
    if e.get('digital'):
        for dm in DIGITAL_MODES:
            if dm in rf.valid_modes:
                e['mode'] = dm
                break
        else:
            e['mode'] = 'FM'
            warnings.append(_('Digital signal: stored as FM for listening'))
    elif e.get('mode') == 'NFM' and 'NFM' not in rf.valid_modes and \
            'FM' in rf.valid_modes:
        e['mode'] = 'FM'
    if e.get('rx_only') and 'off' in (rf.valid_duplexes or []):
        e['duplex'] = 'off'
    mem = serialize.memory_from_entry(e)
    try:
        mem.number = rf.memory_bounds[0]
    except (AttributeError, TypeError, IndexError):
        pass
    return mem, warnings


def check_entry(entry, rf, radio=None):
    """Return (status, reasons, warnings, memory-or-None)."""
    if entry['status'] == 'not_frequency':
        return 'not_frequency', entry['reasons'], [], None
    if rf is None:
        return 'ok', [], [], None
    mem, warnings = entry_memory(entry, rf)
    return fit_memory(mem, _permissive_features(), rf, radio, warnings)


def fit_memory(mem, srcrf, rf, radio=None, warnings=None):
    """Would @mem (from a source with features @srcrf) fit this radio?

    Returns (status, reasons, warnings, converted-memory-or-None), with
    status one of ok / warn / incompatible. Uses the same conversion and
    validation as pasting (import_logic.import_mem + validate_memory).
    """
    warnings = list(warnings or [])
    mem = mem.dupe()
    try:
        mem.number = rf.memory_bounds[0]
    except (AttributeError, TypeError, IndexError):
        pass
    mem.extd_number = ''
    mem.extra = []
    mem2 = mem
    try:
        if radio is None:
            raise LookupError('no radio instance')
        mem2 = import_logic.import_mem(radio, srcrf, mem)
        msgs = radio.validate_memory(chirp_common.FrozenMemory(mem2))
    except import_logic.DestNotCompatible as e:
        return 'incompatible', [str(e)], warnings, None
    except Exception as e:
        # Drivers without a loaded image may not be able to validate
        # (they read their memory map); the features alone still tell us
        # bands, modes, tones and name length.
        if radio is not None:
            LOG.debug('Falling back to feature checks: %s', e)
        mem2 = mem
        try:
            msgs = rf.validate_memory(mem2)
        except Exception as e2:
            return 'incompatible', [str(e2)], warnings, None
        if len(mem.name) > rf.valid_name_length > 0:
            warnings.append(_('Name shortened to “%s”') %
                            mem.name[:rf.valid_name_length])
        msgs = [m for m in msgs if 'name' not in str(m).lower()]
    warns, errs = chirp_common.split_validation_msgs(msgs)
    if errs:
        return 'incompatible', [str(x) for x in errs], warnings, None
    warnings += [str(w) for w in warns]
    if mem2.name != mem.name and mem.name:
        warnings.append(_('Name shortened to “%s”') % mem2.name)
    return ('warn' if warnings else 'ok'), [], warnings, mem2


# ---- service --------------------------------------------------------------

class Library:
    def __init__(self, session):
        self.session = session
        self.cache_path = chirp_platform.get_platform().config_file(
            CACHE_NAME)
        self._cache = None

    # cache
    def _load(self):
        if self._cache is None:
            try:
                with open(self.cache_path, encoding='utf-8') as f:
                    self._cache = json.load(f)
            except (OSError, ValueError):
                self._cache = {'sources': {}}
        return self._cache

    def _save(self):
        os.makedirs(os.path.dirname(self.cache_path), exist_ok=True)
        with open(self.cache_path, 'w', encoding='utf-8') as f:
            json.dump(self._cache, f, ensure_ascii=False)

    def sources(self):
        """Configured sources. Never configured: the default library."""
        srcs = self.session.pref('library_sources')
        if srcs is None:
            srcs = self._load().get('config') or DEFAULT_SOURCES
        # Notion is no longer supported: such a source has no way to update
        srcs = [x for x in srcs if x.get('kind') != 'notion' and
                x.get('profile') != 'listening']
        out = []
        for s in srcs:
            c = self._load()['sources'].get(s['id'], {})
            out.append(dict(s, fetched_at=c.get('fetched_at'),
                            count=len(c.get('rows', []))))
        return out

    def configure(self, sources=None):
        if sources is not None:
            clean = []
            for s in sources:
                if s.get('default'):     # one of DEFAULT_SOURCES: keep its id
                    d = {x['id']: x for x in DEFAULT_SOURCES}.get(s.get('id'))
                    if d:
                        clean.append(dict(d, name=s.get('name') or d['name']))
                        continue
                ref = (s.get('url') or s.get('data_source') or
                       s.get('path') or '').strip()
                profile = s.get('profile') or 'auto'
                low = ref.lower()
                if low.startswith(('http://', 'https://')):
                    url = github_raw(ref)
                    clean.append({'id': 'url-%08x' % (
                        zlib.crc32(url.encode()) & 0xffffffff),
                        'name': s.get('name') or url.rsplit('/', 1)[-1],
                        'kind': 'url', 'url': url, 'profile': profile})
                elif os.path.isabs(ref) or low.endswith(
                        ('.csv', '.xlsx', '.xlsm', '.json', '.tsv')):
                    path = os.path.abspath(ref)
                    if not os.path.isfile(path):
                        raise LibraryError(_('File not found: %s') % ref)
                    clean.append({'id': 'file-%08x' % (
                        zlib.crc32(path.encode()) & 0xffffffff),
                        'name': s.get('name') or os.path.basename(path),
                        'kind': 'file', 'path': path, 'profile': profile})
                else:
                    raise LibraryError(_('Not a file or a web link: %s') % ref)
            self.session.set_pref('library_sources', clean)

    def refresh(self, source_id=None, session=None):
        cache = self._load()
        done = []
        for s in self.sources():
            if source_id and s['id'] != source_id:
                continue
            fmt = None
            if s.get('kind') == 'url':
                rows, fmt = fetch_url_rows(s['url'], s['id'],
                                           session=session)
            elif s.get('kind') == 'file':
                rows, fmt = read_file_rows(s['path'], s['id'])
            else:
                continue
            cache['sources'][s['id']] = {'fetched_at': time.time(),
                                         'rows': rows, 'format': fmt}
            done.append({'id': s['id'], 'count': len(rows)})
        # forget copies of lists that are no longer in the library
        keep = {x['id'] for x in self.sources()}
        cache['sources'] = {k: v for k, v in cache['sources'].items()
                            if k in keep}
        cache.pop('config', None)
        self._save()
        return done

    def store_rows(self, source, rows):
        """Seed or replace cached rows for a source (also adds config)."""
        cache = self._load()
        cfg = [c for c in cache.get('config', []) if c['id'] != source['id']]
        cfg.append(source)
        cache['config'] = cfg
        cache['sources'][source['id']] = {'fetched_at': time.time(),
                                          'rows': rows}
        self._save()

    def _mapped(self):
        """(source, entry) pairs for every cached row, without duplicates.

        The same repeater can appear in several lists (radio-repo's
        frecuencias.json repeats the URE repeaters, without coordinates).
        Entries with the same callsign and frequency are merged, keeping
        the one that has a position so the location filter works.
        """
        cache = self._load()
        pairs = []
        for s in self.sources():
            c = cache['sources'].get(s['id'], {})
            for e in map_rows(c.get('rows', []),
                              resolve_profile(s, c.get('format'))):
                pairs.append((s, e))
        best = {}
        for i, (s, e) in enumerate(pairs):
            m = CALLSIGN.match(e.get('title') or '')
            if not m or not e.get('freq'):
                continue
            key = (m.group(1).upper(), e['freq'])
            j = best.get(key)
            if j is None or (pairs[j][1].get('lat') is None and
                             e.get('lat') is not None):
                best[key] = i
        drop = set()
        for i, (s, e) in enumerate(pairs):
            m = CALLSIGN.match(e.get('title') or '')
            if m and e.get('freq') and \
                    best.get((m.group(1).upper(), e['freq'])) != i:
                drop.add(i)
        return [p for i, p in enumerate(pairs) if i not in drop]

    def entries(self, rf=None, radio=None, mems=None):
        out = []
        on_radio = {}
        for m in mems or []:
            if not m.empty:
                on_radio.setdefault(m.freq, []).append(
                    m.extd_number or m.number)
        for s, e in self._mapped():
            status, reasons, warns, mem = check_entry(e, rf, radio)
            warns = e.get('warnings', []) + warns
            if status == 'ok' and warns:
                status = 'warn'
            e = dict(e, source=s['id'], source_name=s['name'],
                     status=status, reasons=reasons, warnings=warns)
            e['on_radio'] = on_radio.get(e.get('freq'), [])
            if mem is not None:
                e['memory'] = serialize.mem_to_json(mem)
            out.append(e)
        return out

    def memories_for(self, ids, rf, radio):
        want = set(ids)
        found = {}
        cache = self._load()
        for s in self.sources():
            c = cache['sources'].get(s['id'], {})
            for e in map_rows(c.get('rows', []),
                              resolve_profile(s, c.get('format'))):
                if e['id'] in want:
                    status, reasons, warns, mem = check_entry(e, rf, radio)
                    found[e['id']] = (e, status, reasons, mem)
        return [found[i] for i in ids if i in found]
