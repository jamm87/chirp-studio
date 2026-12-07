import os
import shutil
from unittest import mock

import pytest

from tests.unit import base  # noqa: F401
from chirp import chirp_common
from chirp import directory
from chirp.drivers import fake
from chirp.sources import base as srcbase
from chirp.webui import api
from chirp.webui import document
from chirp.webui import radio_io
from chirp.webui import session as sessmod
from chirp.webui import sources
from chirp.wxui import config

directory.import_drivers()
IMAGES = os.path.join(os.path.dirname(__file__), '..', 'images')


@pytest.fixture
def s(tmp_path):
    old = config._CONFIG
    config._CONFIG = config.ChirpConfig(str(tmp_path))
    with mock.patch.object(radio_io, 'make_backup', return_value=None):
        yield sessmod.Session()
    config._CONFIG = old


def open_img(s, tmp_path, name):
    path = os.path.join(str(tmp_path), name)
    shutil.copy(os.path.join(IMAGES, name), path)
    return api.call(s, 'file.open', {'path': path})['doc']


def test_banks(s, tmp_path):
    d = open_img(s, tmp_path, 'Yaesu_FT-60.img')
    b = api.call(s, 'bank.get', {'doc': d})
    assert b['banks']
    member = b['members'][0]
    bank = b['banks'][0]['index']
    r = api.call(s, 'bank.set', {'doc': d, 'number': member['number'],
                                 'bank': bank, 'member': True})
    assert bank in r['banks']
    r = api.call(s, 'bank.set', {'doc': d, 'number': member['number'],
                                 'bank': bank, 'member': False})
    assert bank not in r['banks']
    assert s.doc(d).modified


def test_no_banks(s, tmp_path):
    d = open_img(s, tmp_path, 'Baofeng_UV-5R.img')
    with pytest.raises(api.UserError):
        api.call(s, 'bank.get', {'doc': d})


def test_transfer_between_radios(s, tmp_path):
    src = open_img(s, tmp_path, 'Baofeng_UV-5R.img')
    dst = open_img(s, tmp_path, 'Quansheng_UV-K5.img')
    rows = api.call(s, 'memory.list', {'doc': src})['rows']
    used = [r['number'] for r in rows if not r['empty']][:3]
    res = api.call(s, 'memory.transfer', {'doc': src, 'target': dst,
                                          'numbers': used})
    # Incompatible memories are skipped with a reason, the rest are copied
    assert res['pasted']
    assert len(res['pasted']) + len(res['problems']) >= 3
    ddoc = s.doc(dst)
    first = res['pasted'][0]
    assert not ddoc.get(first).empty
    # One undo step removes the whole transfer
    assert ddoc.undo()
    assert all(ddoc.get(n).empty for n in res['pasted'])


def test_print_html(s, tmp_path):
    d = open_img(s, tmp_path, 'Baofeng_UV-5R.img')
    html = api.call(s, 'doc.print_html', {'doc': d})['html']
    assert '<table>' in html and 'Baofeng UV-5R' in html


def test_raw_memory(s, tmp_path):
    d = open_img(s, tmp_path, 'Baofeng_UV-5R.img')
    raw = api.call(s, 'memory.raw', {'doc': d, 'number': 0})['raw']
    assert raw


def test_source_forms_and_params(s):
    forms = {f['id']: f for f in api.call(s, 'source.list', {})['sources']}
    assert 'repeaterbook' in forms and 'przemienniki_eu' in forms
    rb = sources.BY_ID['repeaterbook']
    p = rb.params({'country': 'Spain', 'lat': '40.4', 'lon': '-3.7',
                   'dist': '50', 'modes': ['FM']}, s)
    assert p['country'] == 'Spain' and p['state'] == 'All'
    assert p['modes'] == ['FM'] and p['service'] == ''
    eu = sources.BY_ID['przemienniki_eu'].params(
        {'band': ['2m'], 'locator': 'IN80dk', 'dist': '30',
         'working': True}, s)
    assert eu == {'band': '2m', 'status': 'working', 'locator': 'IN80dk',
                  'distance': '30'}


def test_source_query_job_opens_readonly_doc(s):
    class FakeSource(srcbase.NetworkResultRadio):
        def do_fetch(self, status, params):
            status.send_status('Downloading', 50)
            m = chirp_common.Memory(0)
            m.freq = 145600000
            m.name = 'RPT'
            self._memories = [m]
            status.send_end()

    src = sources.BY_ID['dmrmarc']
    q = s.events.subscribe()
    with mock.patch.object(src, 'radio', return_value=FakeSource()):
        api.call(s, 'source.query', {'id': 'dmrmarc',
                                     'values': {'city': 'Madrid'}})
        msg = None
        for _i in range(50):
            msg = q.get(timeout=5)
            if msg['topic'] in ('job.done', 'job.failed'):
                break
    assert msg['topic'] == 'job.done', msg
    doc = s.doc(msg['data']['doc']['doc'])
    assert doc.readonly and msg['data']['doc']['readonly']
    with pytest.raises(api.UserError):
        api.call(s, 'memory.set', {'doc': doc.id, 'number': 0,
                                   'patch': {'name': 'X'}})


def test_live_radio_cache(s):
    radio = fake.FakeLiveRadio(None)
    doc = document.Document(radio, None)
    statuses = []
    doc.preload(statuses.append)
    assert statuses and statuses[-1].cur == statuses[-1].max
    with mock.patch.object(radio, 'get_memory',
                           side_effect=AssertionError('no serial')):
        assert doc.get(1).name == 'channel 1'
    s.add(doc)
    res = api.call(s, 'memory.set', {'doc': doc.id, 'number': 6,
                                     'patch': {'freq': 146520000}})
    assert not res['rejected']
    assert radio.memories[5].freq == 146520000


def test_bugreport_zip(s, tmp_path):
    import zipfile
    d = open_img(s, tmp_path, 'Baofeng_UV-5R.img')
    out = api.call(s, 'bugreport.prepare',
                   {'doc': d, 'path': os.path.join(str(tmp_path), 'bug'),
                    'notes': 'Upload fails'})['path']
    names = zipfile.ZipFile(out).namelist()
    assert 'report.txt' in names and any(n.startswith('radio.')
                                         for n in names)
