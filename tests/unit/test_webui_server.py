import http.client
import json
import os
import shutil
import threading
import time
from unittest import mock

import pytest

from tests.unit import base  # noqa: F401
from chirp import directory
from chirp.drivers import fake
from chirp.webui import radio_io
from chirp.webui import server as srv
from chirp.webui import session as sessmod
from chirp.wxui import config

directory.import_drivers()
IMAGES = os.path.join(os.path.dirname(__file__), '..', 'images')


@pytest.fixture
def app(tmp_path):
    old = config._CONFIG
    config._CONFIG = config.ChirpConfig(str(tmp_path))
    with mock.patch.object(radio_io, 'make_backup', return_value=None):
        session = sessmod.Session()
        server = srv.Server(session, port=0).start()
        yield session, server
        server.stop()
    config._CONFIG = old


def call(server, method, params=None, token=True):
    conn = http.client.HTTPConnection('127.0.0.1', server.port, timeout=10)
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['X-Chirp-Token'] = server.token
    conn.request('POST', '/rpc', json.dumps({'id': 1, 'method': method,
                                             'params': params or {}}),
                 headers)
    r = conn.getresponse()
    body = r.read()
    conn.close()
    return r.status, json.loads(body)


def ok(server, method, params=None):
    status, body = call(server, method, params)
    assert status == 200
    assert 'error' not in body, body
    return body['result']


def test_token_required(app):
    session, server = app
    status, body = call(server, 'session.state', token=False)
    assert status == 403


def test_bad_host_rejected(app):
    session, server = app
    conn = http.client.HTTPConnection('127.0.0.1', server.port, timeout=5)
    conn.request('GET', '/', headers={'Host': 'evil.example'})
    assert conn.getresponse().status == 403


def test_static_index(app):
    session, server = app
    conn = http.client.HTTPConnection('127.0.0.1', server.port, timeout=5)
    conn.request('GET', '/index.html')
    r = conn.getresponse()
    assert r.status == 200
    assert b'<html' in r.read().lower()


def test_open_edit_save_reopen(app, tmp_path):
    session, server = app
    path = os.path.join(str(tmp_path), 'uv5r.img')
    shutil.copy(os.path.join(IMAGES, 'Baofeng_UV-5R.img'), path)
    doc = ok(server, 'file.open', {'path': path})
    feats = ok(server, 'doc.features', {'doc': doc['doc']})
    assert feats['memory_bounds'] == [0, 127]
    rows = ok(server, 'memory.list', {'doc': doc['doc']})['rows']
    empty = [r for r in rows if r['empty'] and
             isinstance(r['number'], int)][0]['number']
    res = ok(server, 'memory.set', {'doc': doc['doc'], 'number': empty,
                                    'patch': {'freq': 145500000,
                                              'name': 'WEBUI'}})
    assert res['row']['freq'] == 145500000
    state = ok(server, 'session.state')
    assert state['docs'][0]['modified']
    ok(server, 'file.save', {'doc': doc['doc']})
    ok(server, 'file.close', {'doc': doc['doc']})
    doc2 = ok(server, 'file.open', {'path': path})
    rows2 = ok(server, 'memory.list', {'doc': doc2['doc']})['rows']
    row = [r for r in rows2 if r['number'] == empty][0]
    assert row['name'].strip() == 'WEBUI'


def test_query_and_errors(app, tmp_path):
    session, server = app
    path = os.path.join(str(tmp_path), 'uv5r.img')
    shutil.copy(os.path.join(IMAGES, 'Baofeng_UV-5R.img'), path)
    doc = ok(server, 'file.open', {'path': path})
    res = ok(server, 'memory.list', {'doc': doc['doc'],
                                     'query': 'freq<400,520>'})
    assert 'matched' in res
    res = ok(server, 'memory.list', {'doc': doc['doc'], 'query': '((('})
    assert 'query_error' in res
    status, body = call(server, 'file.open', {'path': 'nope.img'})
    assert body['error']['type'] == 'user'


def test_stock_and_new(app):
    session, server = app
    state = ok(server, 'session.state')
    assert 'US Calling Frequencies' in state['stock']
    doc = ok(server, 'file.open_stock', {'name': 'US Calling Frequencies'})
    rows = ok(server, 'memory.list', {'doc': doc['doc']})['rows']
    assert any(not r['empty'] for r in rows)
    new = ok(server, 'file.new')
    assert new['csv']


def test_settings_roundtrip(app, tmp_path):
    session, server = app
    path = os.path.join(str(tmp_path), 'uv5r.img')
    shutil.copy(os.path.join(IMAGES, 'Baofeng_UV-5R.img'), path)
    doc = ok(server, 'file.open', {'path': path})
    tree = ok(server, 'settings.get', {'doc': doc['doc']})

    def first_list(node):
        for c in node['children']:
            if c['kind'] == 'group':
                r = first_list(c)
                if r:
                    return r
            elif c['values'] and c['values'][0]['type'] == 'list' and \
                    c['values'][0]['mutable'] and \
                    len(c['values'][0]['options']) > 1:
                return c
    setting = first_list(tree)
    assert setting
    new = [o for o in setting['values'][0]['options']
           if o != setting['values'][0]['value']][0]
    res = ok(server, 'settings.set', {'doc': doc['doc'],
                                      'changes': {setting['path']: new}})
    assert res['ok'], res
    tree2 = ok(server, 'settings.get', {'doc': doc['doc']})

    def find(node, path):
        for c in node['children']:
            if c['path'] == path:
                return c
            if c['kind'] == 'group':
                r = find(c, path)
                if r:
                    return r
    assert find(tree2, setting['path'])['values'][0]['value'] == new


def _wait_events(session, topics, timeout=20):
    q = session.events.subscribe()
    got = []

    def collect():
        end = time.time() + timeout
        while time.time() < end:
            try:
                msg = q.get(timeout=0.5)
            except Exception:
                continue
            got.append(msg)
            if msg['topic'] in topics:
                return
    t = threading.Thread(target=collect)
    t.start()
    return t, got


def test_download_job_with_fake_serial(app, monkeypatch, tmp_path):
    session, server = app
    from chirp import chirp_common, memmap
    from chirp.drivers import uv5r

    class FakeDownloadUV5R(uv5r.BaofengUV5R):
        @classmethod
        def detect_from_serial(cls, pipe):
            raise NotImplementedError()

        def sync_in(self):
            with open(os.path.join(IMAGES, 'Baofeng_UV-5R.img'), 'rb') as f:
                data, _meta = chirp_common.CloneModeRadio._strip_metadata(
                    f.read())
            for i in range(0, 11):
                s = chirp_common.Status()
                s.msg, s.cur, s.max = 'Cloning', i * 10, 100
                self.status_fn(s)
                time.sleep(0.02)
            self._mmap = memmap.MemoryMapBytes(data)
            self.process_mmap()

    radio_io.FAKE_PORTS['Fake NOP'] = mock.MagicMock
    monkeypatch.setattr(radio_io, 'SETTLE_S', 0)
    t, got = _wait_events(session, ('job.done', 'job.failed'))
    with mock.patch.object(radio_io, 'get_model',
                           return_value=FakeDownloadUV5R):
        res = ok(server, 'radio.download', {'model_id': 'x',
                                            'port': 'Fake NOP'})
        t.join()
    topics = [m['topic'] for m in got]
    assert topics[-1] == 'job.done', got[-1]
    pcts = [m['data']['pct'] for m in got if m['topic'] == 'job.progress']
    assert pcts == sorted(pcts)
    assert got[-1]['data']['job_id'] == res['job_id']
    assert len(session.docs) == 1
    doc = list(session.docs.values())[0]
    assert doc.summary()['downloaded'] and doc.summary()['uploaded'] is None

    def save(radio, kind, conf):
        fn = str(tmp_path / (kind + '.img'))
        radio.save(fn)
        return fn
    monkeypatch.setattr(radio_io, 'make_backup', save)

    # an upload leaves a lasting record; a failed one does not
    for fail in (False, True):
        t, got = _wait_events(session, ('job.done', 'job.failed'))
        with mock.patch.object(
                doc.radio.__class__, 'sync_out', create=True,
                side_effect=Exception('no answer') if fail else None):
            ok(server, 'radio.upload', {'doc': doc.id, 'port': 'Fake NOP'})
            t.join()
        assert got[-1]['topic'] == ('job.failed' if fail else 'job.done')
        up = doc.summary()['uploaded']
        assert (up is None) if fail else up['at']
        # either way, what the radio held was saved before writing
        assert os.path.exists(doc.summary()['radio_copy']['path'])

    # if the radio cannot be read, or the copy cannot be saved, do not write
    for target, kw in ((doc.radio.__class__, {'attribute': 'sync_in',
                                              'side_effect': Exception('x')}),
                       (radio_io, {'attribute': 'make_backup',
                                   'return_value': None})):
        t, got = _wait_events(session, ('job.done', 'job.failed'))
        with mock.patch.object(target, **kw), \
                mock.patch.object(doc.radio.__class__, 'sync_out') as out:
            ok(server, 'radio.upload', {'doc': doc.id, 'port': 'Fake NOP'})
            t.join()
        assert got[-1]['topic'] == 'job.failed'
        assert got[-1]['data']['before_write'] is True
        out.assert_not_called()

    # the copy can be turned off
    t, got = _wait_events(session, ('job.done', 'job.failed'))
    with mock.patch.object(doc.radio.__class__, 'sync_in') as sin, \
            mock.patch.object(doc.radio.__class__, 'sync_out') as out:
        ok(server, 'radio.upload', {'doc': doc.id, 'port': 'Fake NOP',
                                    'backup': False})
        t.join()
    assert got[-1]['topic'] == 'job.done'
    sin.assert_not_called()
    out.assert_called_once()

    # cancelled while saving: nothing is written either
    def cancel_in(radio):
        list(session.jobs.values())[-1].cancel()
    with mock.patch.object(doc.radio.__class__, 'sync_in', cancel_in), \
            mock.patch.object(doc.radio.__class__, 'sync_out') as out:
        ok(server, 'radio.upload', {'doc': doc.id, 'port': 'Fake NOP'})
        list(session.jobs.values())[-1].thread.join()
    out.assert_not_called()


def test_download_job_failure(app):
    session, server = app
    fake.register_fakes()
    radio_io.FAKE_PORTS['Fake NOP'] = mock.MagicMock
    mid = radio_io.model_id(fake.FakeCloneFail)
    t, got = _wait_events(session, ('job.done', 'job.failed'))
    ok(server, 'radio.download', {'model_id': mid, 'port': 'Fake NOP'})
    t.join()
    assert got[-1]['topic'] == 'job.failed'
    assert 'always fails' in got[-1]['data']['error']


def _raw(server, headers, body=b'{"id":1,"method":"session.state"}'):
    conn = http.client.HTTPConnection('127.0.0.1', server.port, timeout=10)
    conn.request('POST', '/rpc', body, headers)
    r = conn.getresponse()
    r.read()
    conn.close()
    return r.status


def test_foreign_origin_and_content_type_rejected(app):
    session, server = app
    base_h = {'X-Chirp-Token': server.token,
              'Content-Type': 'application/json'}
    assert _raw(server, base_h) == 200
    assert _raw(server, dict(base_h, Origin='https://evil.example')) == 403
    assert _raw(server, dict(base_h, Origin='null')) == 403
    own = 'http://127.0.0.1:%i' % server.port
    assert _raw(server, dict(base_h, Origin=own)) == 200
    assert _raw(server, dict(base_h, **{'Content-Type': 'text/plain'})) == 415


def test_security_headers(app):
    session, server = app
    conn = http.client.HTTPConnection('127.0.0.1', server.port, timeout=10)
    conn.request('GET', '/')
    r = conn.getresponse()
    r.read()
    assert r.getheader('X-Frame-Options') == 'DENY'
    assert "frame-ancestors 'none'" in r.getheader('Content-Security-Policy')


def test_filter_errors_are_explained():
    from chirp import chirp_common
    from chirp.webui import memquery
    for q, want in (('freq<144', 'freq<144,148>'), ('name~', 'quotes'),
                    ('name=CALL', 'quotes'), ('name="CALL', 'quote'),
                    ('foo=1', 'Unknown field foo')):
        try:
            memquery.filter_memories([chirp_common.Memory()], q)
        except memquery.QueryError as e:
            assert want in str(e), (q, str(e))
        else:
            assert q == 'foo=1'     # no used memory to look at


def test_settle_waits_after_a_transfer(monkeypatch):
    """A radio that restarts after a transfer gets time to come back"""
    monkeypatch.setattr(radio_io, 'SETTLE_S', 0.4)
    monkeypatch.setattr(radio_io, '_LAST_CLONE', {})
    job = radio_io.Job('download', 'x', None)

    def wait(port):
        t = time.monotonic()
        radio_io.settle(job, port)
        return time.monotonic() - t

    assert wait('COM1') < 0.1
    radio_io.transfer_ended('COM1')
    assert wait('COM2') < 0.1
    assert wait('COM1') >= 0.3
    radio_io.transfer_ended('COM1')
    job.cancelled = True
    assert wait('COM1') < 0.1


def test_port_is_free_before_a_transfer_is_announced(monkeypatch):
    monkeypatch.setattr(radio_io, '_LAST_CLONE', {})
    closed = []

    class Pipe:
        def close(self):
            closed.append(1)

    job = radio_io.Job('download', 'x', None)
    job.pipe, job.port = Pipe(), 'COM1'
    seen = []

    def run(job):
        job.release()
        seen.append((len(closed), 'COM1' in radio_io._LAST_CLONE, job.pipe))

    job.start(run)
    job.thread.join(5)
    assert seen == [(1, True, None)]
    assert len(closed) == 1     # not closed again at the end
