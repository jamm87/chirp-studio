import os
from unittest import mock

import pytest

from tests.unit import base  # noqa: F401
from chirp import directory
from chirp.webui import library
from chirp.webui import session as sessmod
from chirp.wxui import config

directory.import_drivers()
IMAGES = os.path.join(os.path.dirname(__file__), '..', 'images')


def row(**props):
    return {'id': props.pop('_id', 'p1'), 'url': 'https://n/x',
            'props': props}


LISTEN = [
    row(_id='air', nombre='LEMD TWR', frecuencia_mhz='118.975', modo='AM',
        categoria='Aeronáutica', zona='Madrid / Sierra',
        banda='Airband 118-137', publicable='SI'),
    row(_id='call', nombre='Llamada FM 2m', frecuencia_mhz='145,5',
        modo='NFM', categoria='Radioaficionados', publicable='SI'),
    row(_id='aprs', nombre='APRS Europa', frecuencia_mhz='144.8',
        modo='Digital', categoria='Radioaficionados', publicable='SI'),
    row(_id='empty', nombre='León', frecuencia_mhz=None, modo='AM',
        publicable='SI'),
    row(_id='sdr', nombre='RTL-SDR', publicable='NO'),
    row(_id='hf', nombre='NDB', frecuencia_mhz='0.421', modo='AM',
        categoria='Utilidad', publicable='SI'),
]

CSV = [
    row(_id='pmr1', Name='PMR001', Frequency=446.00625, Offset=0,
        cToneFreq=88.5, Mode='NFM', Power='1.0W', Location=1),
    row(_id='rpt', Name='RPT', Frequency=145.775, Offset=-0.6,
        Tone='Tone', cToneFreq=77.0, Mode='FM', Location=2),
    row(_id='uhf', Name='ED1YAX', Frequency=438.9, Offset=7.6,
        Tone='TSQL', cToneFreq=77.0, Mode='NFM', Location=17),
]


def radio(name):
    return directory.get_radio_by_image(os.path.join(IMAGES, name))


def test_map_radio_repo_list():
    entries = {e['id']: e for e in library.map_rows(LISTEN, 'radio-repo')}
    assert entries['air']['freq'] == 118975000
    assert entries['call']['freq'] == 145500000
    assert entries['air']['rx_only'] and not entries['call']['rx_only']
    assert entries['aprs']['digital']
    assert entries['empty']['status'] == 'not_frequency'
    assert entries['sdr']['status'] == 'not_frequency'
    assert {'group': 'Zona', 'value': 'Madrid / Sierra'} in \
        entries['air']['tags']


def test_map_chirp_csv_offset_sign():
    e = {x['id']: x for x in library.map_rows(CSV, 'chirp-csv')}
    assert e['rpt']['duplex'] == '-'
    assert e['rpt']['offset'] == 600000
    assert e['rpt']['rtone'] == 77.0
    assert e['pmr1']['duplex'] == ''
    # Unsigned offset with no Duplex column: Region 1 repeater convention
    assert e['uhf']['duplex'] == '-'
    assert e['uhf']['offset'] == 7600000
    assert e['uhf']['warnings']


def statuses(r):
    rf = r.get_features()
    out = {}
    for e in library.map_rows(LISTEN, 'radio-repo') + \
            library.map_rows(CSV, 'chirp-csv'):
        st, reasons, warns, mem = library.check_entry(e, rf, r)
        out[e['id']] = (st, reasons, warns)
    return out


def test_uv5r_compatibility():
    st = statuses(radio('Baofeng_UV-5R.img'))
    assert st['air'][0] == 'incompatible'      # 118 MHz AM: out of band
    assert st['hf'][0] == 'incompatible'
    assert st['call'][0] in ('ok', 'warn')
    assert st['aprs'][0] == 'warn'             # digital -> FM warning
    assert st['pmr1'][0] in ('ok', 'warn')
    assert st['rpt'][0] in ('ok', 'warn')
    assert st['empty'][0] == 'not_frequency'


def test_uvk5_receives_airband():
    st = statuses(radio('Quansheng_UV-K5.img'))
    assert st['air'][0] in ('ok', 'warn'), st['air']


def test_radio_without_image_falls_back_to_features():
    # A driver instance with no memory map cannot validate; the features
    # alone must still decide (UV-K5 receives AM airband).
    cls = radio('Quansheng_UV-K5.img').__class__
    bare = cls(None)
    rf = bare.get_features()
    air = library.map_rows(LISTEN, 'radio-repo')[0]
    st, reasons, warns, mem = library.check_entry(air, rf, bare)
    assert st in ('ok', 'warn'), reasons


def test_no_radio_shows_everything():
    for e in library.map_rows(LISTEN, 'radio-repo'):
        st, _r, _w, _m = library.check_entry(e, None)
        assert st in ('ok', 'not_frequency')


class FakeResp:
    def __init__(self, code, data=None):
        self.status_code = code
        self._data = data or {}
        self.text = str(data)
        import json as _j
        self.content = _j.dumps(self._data).encode()

    def json(self):
        return self._data


def test_location_of_row():
    assert library.location_of({'Zona': 'Madrid / Sierra'}) == \
        ('Madrid / Sierra', None, None)
    z, lat, lon = library.location_of({'Latitud': '40,727', 'Longitud': -3.95})
    assert (z, lat, lon) == (None, 40.727, -3.95)
    z, lat, lon = library.location_of({'Coordenadas': '42.55, -6.59',
                                       'Zone': ['El Bierzo / León']})
    assert (z, lat, lon) == ('El Bierzo / León', 42.55, -6.59)
    assert library.location_of({'Lat': 140, 'Lon': 3})[1] is None
    e = library.map_rows(LISTEN, 'radio-repo')[0]
    assert e['zone'] == 'Madrid / Sierra'


def test_maidenhead_and_github_links():
    lat, lon = library.maidenhead('IN80dk')
    assert 40.4 < lat < 40.5 and -3.75 < lon < -3.65
    assert library.maidenhead('nope') == (None, None)
    assert library.github_raw(
        'https://github.com/u/r/blob/main/data/frecuencias.json') == \
        'https://raw.githubusercontent.com/u/r/main/data/frecuencias.json'
    assert library.guess_profile('x/repetidores_balizas_ure.json') == 'ure'


def test_map_radio_repo():
    rows = [row(_id='a', nombre='LEMD ATIS', frecuencia_mhz=118.255,
                modo='AM', categoria='Aeron�utica', zona='Madrid/Nacional',
                publicable='SI', dispositivos=['Esc�ner a�reo']),
            row(_id='b', nombre='Policía', frecuencia_mhz=169.5, modo='NFM',
                categoria='Seguridad/Defensa', publicable='NO'),
            row(_id='c', nombre='Llamada 2m', frecuencia_mhz=145.5,
                modo='NFM', categoria='Radioaficionados', publicable='SI')]
    e = {x['id']: x for x in library.map_rows(rows, 'radio-repo')}
    assert e['a']['freq'] == 118255000 and e['a']['mode'] == 'AM'
    assert e['a']['rx_only'] and not e['c']['rx_only']
    assert {'group': 'Categoría', 'value': 'Aeronáutica'} in e['a']['tags']
    assert e['b']['status'] == 'not_frequency'


def test_map_ure():
    rows = [row(_id='r', Callsign='ED4YAX', Frecuencia_MHz=145.775,
                Tipo='Repetidor', Shift='-600 kHz', Modo='FM',
                Canal='RV62 - R7', Subtono_CTCSS='77.0', Locator='IN80dk',
                Localidad='Leganés', Provincia='Madrid', Estado='Activo'),
            row(_id='u', Callsign='ED4ZZZ', Frecuencia_MHz=438.925,
                Tipo='Repetidor', Shift='-7.6 MHz', Modo='C4FM',
                Subtono_CTCSS='', Locator='IN80', Estado='Activo'),
            row(_id='b', Callsign='ED4YBC', Frecuencia_MHz=432.4,
                Tipo='Baliza', Shift='', Modo='CW', Locator='IN80',
                Estado='Activo'),
            row(_id='x', Callsign='ED1OLD', Frecuencia_MHz=145.6,
                Tipo='Repetidor', Shift='-600 kHz', Modo='FM',
                Estado='Fuera de servicio')]
    e = {x['id']: x for x in library.map_rows(rows, 'ure')}
    r = e['r']
    assert (r['duplex'], r['offset'], r['tmode'], r['rtone']) == \
        ('-', 600000, 'Tone', 77.0)
    assert r['title'] == 'ED4YAX · RV62 - R7' and r['lat'] is not None
    assert (e['u']['offset'], e['u']['mode']) == (7600000, 'DN')
    assert r['place'] == 'Leganés (Madrid)' and 'Leganés' in r['comment']
    assert e['u']['place'] is None
    assert e['b']['rx_only'] and e['b']['mode'] == 'CW'
    assert e['x']['status'] == 'not_frequency'
    st = library.check_entry(r, radio('Baofeng_UV-5R.img').get_features(),
                             radio('Baofeng_UV-5R.img'))
    assert st[0] in ('ok', 'warn')


def test_duplicates_keep_the_located_entry(tmp_path):
    old = config._CONFIG
    config._CONFIG = config.ChirpConfig(str(tmp_path))
    try:
        s = sessmod.Session()
        lib = library.Library(s)
        lib.cache_path = os.path.join(str(tmp_path), 'lib.json')
        lib.store_rows({'id': 'repo', 'name': 'Radio España',
                        'data_source': 'repo', 'profile': 'radio-repo'},
                       [row(_id='d', nombre='ED4YAS Repetidor 144 MHz — URE',
                            frecuencia_mhz=145.6, modo='NFM',
                            categoria='Radioaficionados', publicable='SI',
                            zona='Madrid/Nacional'),
                        row(_id='k', nombre='Llamada 2m',
                            frecuencia_mhz=145.5, modo='NFM',
                            categoria='Radioaficionados', publicable='SI')])
        lib.store_rows({'id': 'ure', 'name': 'URE', 'data_source': 'ure',
                        'profile': 'ure'},
                       [row(_id='u', Callsign='ED4YAS', Frecuencia_MHz=145.6,
                            Tipo='Repetidor', Shift='-600 kHz', Modo='FM',
                            Locator='IM68', Estado='Activo')])
        ids = {e['id'] for e in lib.entries()}
        assert ids == {'k', 'u'}
    finally:
        config._CONFIG = old


def test_configure_web_source(tmp_path):
    old = config._CONFIG
    config._CONFIG = config.ChirpConfig(str(tmp_path))
    try:
        s = sessmod.Session()
        lib = library.Library(s)
        lib.cache_path = os.path.join(str(tmp_path), 'lib.json')
        lib.configure(sources=[{
            'name': 'Radio España',
            'url': 'https://github.com/u/r/blob/main/data/frecuencias.json'}])
        src = lib.sources()[0]
        assert src['kind'] == 'url' and library.resolve_profile(src) == 'radio-repo'
        assert src['url'].startswith('https://raw.githubusercontent.com/')
        http = mock.MagicMock()
        http.get.return_value = FakeResp(200, [
            {'nombre': 'X', 'frecuencia_mhz': 145.5, 'modo': 'NFM',
             'publicable': 'SI', 'categoria': 'Radioaficionados'}])
        done = lib.refresh(session=http)
        assert done[0]['count'] == 1
        assert lib.entries()[0]['freq'] == 145500000
    finally:
        config._CONFIG = old


def test_cache_and_entries(tmp_path):
    old = config._CONFIG
    config._CONFIG = config.ChirpConfig(str(tmp_path))
    try:
        s = sessmod.Session()
        lib = library.Library(s)
        lib.cache_path = os.path.join(str(tmp_path), 'lib.json')
        lib.store_rows({'id': 'src', 'name': 'radio',
                        'data_source': 'src', 'profile': 'radio-repo'},
                       LISTEN)
        lib2 = library.Library(s)
        lib2.cache_path = lib.cache_path
        r = radio('Baofeng_UV-5R.img')
        entries = lib2.entries(r.get_features(), r)
        assert len(entries) == len(LISTEN)
    finally:
        config._CONFIG = old


def test_new_user_gets_the_default_lists(tmp_path):
    old = config._CONFIG
    config._CONFIG = config.ChirpConfig(str(tmp_path))
    try:
        s = sessmod.Session()
        lib = library.Library(s)
        lib.cache_path = os.path.join(str(tmp_path), 'lib.json')
        ids = [x['id'] for x in lib.sources()]
        assert ids == [x['id'] for x in library.DEFAULT_SOURCES]
        assert all('jamm87/radio-repo' in x['url'] for x in lib.sources())
        # emptied on purpose: stays empty
        s.set_pref('library_sources', [])
        assert lib.sources() == []
        # old Notion sources are dropped, the rest kept
        s.set_pref('library_sources', [
            {'id': 'n', 'name': 'N', 'kind': 'notion', 'data_source': 'n'},
            dict(library.DEFAULT_SOURCES[0])])
        assert [x['id'] for x in lib.sources()] == ['default-radio-espana']
        # saving the settings keeps the default list's identity
        lib.configure(sources=[dict(library.DEFAULT_SOURCES[1])])
        assert lib.sources()[0]['id'] == 'default-ure'
    finally:
        config._CONFIG = old


@pytest.mark.parametrize('fmt', ['csv', 'xlsx'])
@pytest.mark.parametrize('lang', ['es', 'en'])
def test_template_reads_back(tmp_path, fmt, lang):
    from chirp.webui import templates
    data = (templates.as_xlsx if fmt == 'xlsx' else templates.as_csv)(lang)
    path = tmp_path / ('plantilla.' + fmt)
    path.write_bytes(data)
    rows, got = library.read_file_rows(str(path), 'x')
    assert got == fmt
    entries = library.map_rows(rows, 'table')
    assert [e['freq'] for e in entries] == [446006250, 145500000,
                                            145600000, 121500000, 156800000]
    rpt = entries[2]
    assert (rpt['duplex'], rpt['offset'], rpt['rtone']) == ('-', 600000, 88.5)
    assert rpt['lat'] == 40.4168 and rpt['zone'] == 'Madrid'
