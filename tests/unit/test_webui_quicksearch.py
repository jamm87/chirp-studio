import os
import shutil
import threading
from unittest import mock

import pytest

from tests.unit import base  # noqa: F401
from chirp import chirp_common
from chirp import directory
from chirp.sources import base as srcbase
from chirp.webui import api
from chirp.webui import quicksearch
from chirp.webui import radio_io
from chirp.webui import session as sessmod
from chirp.webui import sources
from chirp.wxui import config

directory.import_drivers()
IMAGES = os.path.join(os.path.dirname(__file__), '..', 'images')
LOC = {'on': True, 'name': 'Becerril de la Sierra', 'lat': 40.727,
       'lon': -3.9489, 'radius': 50, 'zones': ['Madrid / Sierra'],
       'country': 'Spain'}


@pytest.fixture
def s(tmp_path):
    old = config._CONFIG
    config._CONFIG = config.ChirpConfig(str(tmp_path))
    with mock.patch.object(radio_io, 'make_backup', return_value=None):
        sess = sessmod.Session()
        yield sess
    config._CONFIG = old


def uv5r(s):
    from chirp.drivers import uv5r as drv
    s.set_pref('session_radio', radio_io.model_id(drv.BaofengUV5R))


def test_auto_values_follow_location_and_radio(s):
    s.set_pref('location', LOC)
    uv5r(s)
    v = quicksearch.auto_values('repeaterbook', s)
    assert (v['lat'], v['lon'], v['dist']) == ('40.727', '-3.9489', '50')
    assert v['country'] == 'Spain'
    # UV-5R: FM only, VHF/UHF only
    assert v['modes'] == ['FM'] and v['fmconv'] is True
    assert v['bands'] and not any('10 Meter' in b or '6 Meter' in b
                                  for b in v['bands'])
    eu = quicksearch.auto_values('przemienniki_eu', s)
    assert set(eu['band']) == {'2m', '70cm'} and eu['mode'] == 'fm'
    net = quicksearch.auto_values('przemienniki_net', s)
    assert net['country'] == 'es' and set(net['band']) == {'2m', '70cm'}


def test_device_filter_off_requests_everything(s):
    s.set_pref('location', LOC)
    uv5r(s)
    s.set_pref('device_filter', False)
    v = quicksearch.auto_values('repeaterbook', s)
    assert 'bands' not in v and 'modes' not in v
    assert set(quicksearch.auto_values('przemienniki_eu', s)['band']) == \
        {'2m', '70cm'}


def test_located_sources_need_a_location(s):
    uv5r(s)
    assert quicksearch.auto_values('przemienniki_eu', s) is None
    res = api.call(s, 'source.quick', {'id': 'przemienniki_eu'})
    assert res['needs_form'] and res['needs_location']


def test_form_only_offers_radio_bands(s):
    uv5r(s)
    forms = {f['id']: f for f in api.call(s, 'source.list', {})['sources']}
    bands = next(f for f in forms['przemienniki_eu']['fields']
                 if f['name'] == 'band')
    assert set(bands['options']) <= {'2m', '70cm', 'crossband'}
    modes = next(f for f in forms['repeaterbook']['fields']
                 if f['name'] == 'modes')
    assert modes['options'] == ['FM']


def test_sources_cover_the_users_country(s):
    s.set_pref('location', LOC)
    forms = {f['id']: f for f in api.call(s, 'source.list', {})['sources']}
    assert forms['repeaterbook']['covers']
    assert forms['przemienniki_net']['covers']
    assert not forms['mapy73pl']['covers']
    assert not forms['przemienniki_eu']['covers']
    assert not forms['radioreference']['covers']
    s.set_pref('location', dict(LOC, country='Poland'))
    forms = {f['id']: f for f in api.call(s, 'source.list', {})['sources']}
    assert forms['mapy73pl']['covers'] and forms['przemienniki_eu']['covers']


def test_location_beats_saved_values(s):
    s.set_pref('source_values', {'repeaterbook': {'dist': '100',
                                                  'lat': '1', 'lon': '2'}})
    s.set_pref('location', LOC)
    forms = {f['id']: f for f in api.call(s, 'source.list', {})['sources']}
    vals = forms['repeaterbook']['values']
    assert (vals['lat'], vals['dist']) == ('40.727', '50')


class Result(srcbase.NetworkResultRadio):
    def do_fetch(self, status, params):
        out = []
        for i, (f, mode) in enumerate([(145600000, 'FM'), (438925000, 'FM'),
                                       (145500000, 'DMR'),
                                       (1297500000, 'FM')]):
            m = chirp_common.Memory(i)
            m.freq, m.mode, m.name = f, mode, 'R%i' % i
            out.append(m)
        self._memories = out
        status.send_end()


def wait_done(s, fn):
    q = s.events.subscribe()
    fn()
    for _i in range(100):
        msg = q.get(timeout=5)
        if msg['topic'] in ('job.done', 'job.failed'):
            return msg


def test_quick_search_and_fit(s):
    s.set_pref('location', LOC)
    uv5r(s)
    src = sources.BY_ID['repeaterbook']
    with mock.patch.object(src, 'radio', return_value=Result()):
        msg = wait_done(s, lambda: api.call(s, 'source.quick',
                                            {'id': 'repeaterbook'}))
    assert msg['topic'] == 'job.done', msg
    doc = msg['data']['doc']
    assert 'Becerril' in doc['title'] and doc['source_id'] == 'repeaterbook'
    fit = api.call(s, 'doc.fit', {'doc': doc['doc']})
    assert fit['radio'] == 'Baofeng UV-5R'
    ok = {k for k, v in fit['fit'].items() if v['ok']}
    assert ok == {'0', '1'}     # DMR and 23 cm do not fit a UV-5R
    assert fit['fit']['3']['reason']


def test_source_timeout(s):
    class Hang(srcbase.NetworkResultRadio):
        def do_fetch(self, status, params):
            threading.Event().wait(5)

    src = sources.BY_ID['amsats']
    with mock.patch.object(src, 'radio', return_value=Hang()), \
            mock.patch.object(api, 'SOURCE_TIMEOUT', 0.3):
        msg = wait_done(s, lambda: api.call(s, 'source.quick',
                                            {'id': 'amsats'}))
    assert msg['topic'] == 'job.failed'
    assert 'did not answer' in msg['data']['error']


def test_failed_source_goes_last(tmp_path):
    from chirp.webui import api, sources
    old = config._CONFIG
    config._CONFIG = config.ChirpConfig(str(tmp_path))
    try:
        s = sessmod.Session()
        first = sources.describe(s)[0]['id']
        api._mark_source(s, first, 'refused')
        desc = sources.describe(s)
        assert desc[-1]['id'] == first and desc[-1]['down'] == 'refused'
        api._mark_source(s, first, None)
        assert not any(x['down'] for x in sources.describe(s))
    finally:
        config._CONFIG = old
