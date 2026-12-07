import os
import shutil
from unittest import mock

import pytest

from tests.unit import base  # noqa: F401
from chirp import directory
from chirp.webui import api
from chirp.webui import identify
from chirp.webui import library
from chirp.webui import radio_io
from chirp.webui import session as sessmod
from chirp.wxui import config

directory.import_drivers()
IMAGES = os.path.join(os.path.dirname(__file__), '..', 'images')
BECERRIL = {'on': True, 'name': 'Becerril', 'lat': 40.727, 'lon': -3.9489,
            'radius': 60, 'zones': ['Madrid / Sierra']}


def row(_id, **props):
    return {'id': _id, 'url': None, 'props': props}


@pytest.fixture
def s(tmp_path):
    old = config._CONFIG
    config._CONFIG = config.ChirpConfig(str(tmp_path))
    with mock.patch.object(radio_io, 'make_backup', return_value=None):
        sess = sessmod.Session()
        lib = library.Library(sess)
        lib.cache_path = os.path.join(str(tmp_path), 'lib.json')
        lib.store_rows({'id': 'repo', 'name': 'Radio España',
                        'data_source': 'repo', 'profile': 'radio-repo'}, [
            row('atis', nombre='LEMD ATIS Llegadas', frecuencia_mhz=118.255,
                modo='AM', categoria='Aeronáutica', zona='Madrid / Sierra',
                publicable='SI'),
            row('vigo', nombre='Vigo TWR', frecuencia_mhz=118.25, modo='AM',
                categoria='Aeronáutica', zona='Galicia', publicable='SI')])
        lib.store_rows({'id': 'ure', 'name': 'URE', 'data_source': 'ure',
                        'profile': 'ure'}, [
            row('near', Callsign='ED4YAE', Frecuencia_MHz=145.775,
                Tipo='Repetidor', Shift='-600 kHz', Modo='FM',
                Subtono_CTCSS='88.5', Locator='IN80dr', Estado='Activo'),
            row('far', Callsign='ED1YAE', Frecuencia_MHz=145.775,
                Tipo='Repetidor', Shift='-600 kHz', Modo='FM',
                Subtono_CTCSS='77.0', Locator='IN52pi', Estado='Activo')])
        sess.library = lib
        yield sess
    config._CONFIG = old


def test_airband_near_home_wins(s):
    c = identify.identify(s.library, 118255000, 'AM', BECERRIL)
    assert c[0]['title'] == 'LEMD ATIS Llegadas'
    assert c[0]['score'] >= 85 and 'exact frequency' in c[0]['reasons']
    vigo = next(x for x in c if x['title'] == 'Vigo TWR')
    assert vigo['score'] < c[0]['score'] and vigo['far']


def test_repeater_distance_and_apply_fields(s):
    c = identify.identify(s.library, 145775000, 'FM', BECERRIL)
    titles = [x['title'] for x in c]
    near = c[titles.index('ED4YAE')]
    far = c[titles.index('ED1YAE')]
    assert near['score'] > far['score'] and far['far']
    assert near['apply']['duplex'] == '-' and near['apply']['offset'] == 600000
    assert near['apply']['rtone'] == 88.5
    assert any(t.startswith('2 m repeater output R7') for t in titles)


def test_channel_plans(s):
    c = identify.identify(s.library, 446031250, 'NFM', None)
    assert c[0]['title'] == 'PMR446 channel 3'
    assert c[0]['apply']['name'] == 'PMR3'
    assert identify.identify(s.library, 27185000, 'AM', None)[0]['title'] \
        == 'CB channel 19'
    assert identify.identify(s.library, 300000000, 'FM', None) == []


def test_identify_rpc(s, tmp_path):
    path = os.path.join(str(tmp_path), 'uv5r.img')
    shutil.copy(os.path.join(IMAGES, 'Baofeng_UV-5R.img'), path)
    doc = api.call(s, 'file.open', {'path': path})['doc']
    api.call(s, 'memory.set', {'doc': doc, 'number': 100,
                               'patch': {'freq': 145775000}})
    s.set_pref('location', BECERRIL)
    res = api.call(s, 'identify', {'doc': doc, 'numbers': [100]})
    assert res['where']['name'] == 'Becerril'
    assert res['results'][0]['candidates'][0]['title'] == 'ED4YAE'
    res = api.call(s, 'identify', {'doc': doc, 'numbers': [100],
                                   'where': 'anywhere'})
    assert res['where'] is None


def test_doc_changes_summary(s, tmp_path):
    path = os.path.join(str(tmp_path), 'uv5r.img')
    shutil.copy(os.path.join(IMAGES, 'Baofeng_UV-5R.img'), path)
    doc = api.call(s, 'file.open', {'path': path})['doc']
    assert api.call(s, 'doc.changes', {'doc': doc}) == {
        'added': [], 'edited': [], 'cleared': [], 'complete': True}
    used = [r['number'] for r in api.call(s, 'memory.list', {'doc': doc})['rows']
            if not r['empty']][:2]
    api.call(s, 'memory.set', {'doc': doc, 'number': 100,
                               'patch': {'freq': 145775000}})
    api.call(s, 'memory.set', {'doc': doc, 'number': used[0],
                               'patch': {'name': 'CHG'}})
    api.call(s, 'memory.delete', {'doc': doc, 'numbers': [used[1]]})
    ch = api.call(s, 'doc.changes', {'doc': doc})
    assert ch['added'] == [100] and ch['edited'] == [used[0]]
    assert ch['cleared'] == [used[1]]


def test_band_guess_has_a_name_and_is_not_an_exact_channel(s):
    # 134.955 MHz AM: only the airband plan matches. It must come with a
    # usable name and must not score as an exact channel.
    from chirp.webui import identify
    c = [x for x in identify.identify(s.library, 134955000, 'AM', None)
         if x['source'] == 'Channel plan']
    assert c, c
    air = c[0]
    assert air['band'] is True
    assert air['apply']['name'] == 'AIR 134.955'
    assert air['score'] < 75
