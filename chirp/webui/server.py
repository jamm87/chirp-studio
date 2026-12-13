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

"""Local HTTP server: static files, POST /rpc and GET /events (SSE).

Binds to 127.0.0.1 only. Every request must carry the per-launch token
(X-Chirp-Token header, or ?t= for EventSource) and a local Host header,
so other web pages cannot drive the radio through DNS rebinding.
"""

import http.server
import json
import logging
import mimetypes
import os
import queue
import secrets
import threading
import urllib.parse

from chirp.webui import api

LOG = logging.getLogger(__name__)
STATIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'static')
mimetypes.add_type('text/javascript', '.js')
mimetypes.add_type('text/css', '.css')
mimetypes.add_type('font/woff2', '.woff2')
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' "
       "'unsafe-inline'; img-src 'self' data:; connect-src 'self'; "
       "frame-src 'self' about:; object-src 'none'; base-uri 'none'; "
       "form-action 'none'; frame-ancestors 'none'")


class _HTTPServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        LOG.debug('HTTP connection error from %s', client_address,
                  exc_info=True)


class Server:
    def __init__(self, session, port=0, token=None):
        self.session = session
        self.token = secrets.token_urlsafe(24) if token is None else token
        handler = self._make_handler()
        self.httpd = _HTTPServer(('127.0.0.1', port), handler)
        self.httpd.daemon_threads = True
        self.port = self.httpd.server_address[1]
        self.thread = None

    @property
    def url(self):
        frag = '#t=%s' % self.token if self.token else ''
        return 'http://127.0.0.1:%i/%s' % (self.port, frag)

    def start(self):
        self.thread = threading.Thread(target=self.httpd.serve_forever,
                                       daemon=True, name='webui-http')
        self.thread.start()
        return self

    def stop(self):
        self.httpd.shutdown()
        self.httpd.server_close()

    def _make_handler(self):
        server = self

        class Handler(http.server.BaseHTTPRequestHandler):
            protocol_version = 'HTTP/1.1'

            def log_message(self, fmt, *args):
                LOG.debug('http: ' + fmt, *args)

            # -- security ---------------------------------------------------
            def _host_ok(self):
                host = (self.headers.get('Host') or '').split(':')[0]
                return host in ('127.0.0.1', 'localhost')

            def _origin_ok(self):
                # Browsers send Origin on cross-site requests; only our own
                # page may call the API (blocks CSRF even without a token)
                origin = self.headers.get('Origin')
                if not origin or origin == 'null':
                    return origin is None
                return origin in ('http://127.0.0.1:%i' % server.port,
                                  'http://localhost:%i' % server.port)

            def _token_ok(self, query):
                if not server.token:
                    return True
                tok = self.headers.get('X-Chirp-Token') or \
                    query.get('t', [None])[0]
                return tok is not None and secrets.compare_digest(
                    tok, server.token)

            def _send(self, code, body, ctype='application/json',
                      cache=False):
                if isinstance(body, str):
                    body = body.encode('utf-8')
                self.send_response(code)
                self.send_header('Content-Type', ctype)
                self.send_header('Content-Length', str(len(body)))
                self.send_header('X-Content-Type-Options', 'nosniff')
                self.send_header('X-Frame-Options', 'DENY')
                self.send_header('Referrer-Policy', 'no-referrer')
                if ctype.startswith('text/html'):
                    self.send_header('Content-Security-Policy', CSP)
                self.send_header('Cache-Control',
                                 'max-age=60' if cache else 'no-store')
                self.end_headers()
                self.wfile.write(body)

            # -- routes -----------------------------------------------------
            def do_GET(self):
                url = urllib.parse.urlparse(self.path)
                query = urllib.parse.parse_qs(url.query)
                if not self._host_ok():
                    return self._send(403, '{"error":"bad host"}')
                if url.path == '/events':
                    if not self._origin_ok() or not self._token_ok(query):
                        return self._send(403, '{"error":"token"}')
                    return self._events()
                return self._static(url.path)

            def do_POST(self):
                url = urllib.parse.urlparse(self.path)
                query = urllib.parse.parse_qs(url.query)
                if not self._host_ok():
                    return self._send(403, '{"error":"bad host"}')
                if url.path != '/rpc':
                    return self._send(404, '{"error":"not found"}')
                if not self._origin_ok():
                    return self._send(403, '{"error":"origin"}')
                if not self._token_ok(query):
                    return self._send(403, '{"error":"token"}')
                ctype = (self.headers.get('Content-Type') or '').split(';')[0]
                if ctype.strip().lower() != 'application/json':
                    # A JSON content type forces a CORS preflight, which
                    # other sites cannot pass
                    return self._send(415, '{"error":"content type"}')
                length = int(self.headers.get('Content-Length') or 0)
                if length > 8 * 1024 * 1024:
                    return self._send(413, '{"error":"too large"}')
                try:
                    req = json.loads(self.rfile.read(length) or b'{}')
                except ValueError:
                    return self._send(400, '{"error":"bad json"}')
                rid = req.get('id')
                try:
                    result = api.call(server.session, req.get('method'),
                                      req.get('params'))
                    body = {'id': rid, 'result': result}
                except api.UserError as e:
                    body = {'id': rid, 'error': {'type': 'user',
                                                 'message': str(e)}}
                except Exception as e:
                    LOG.exception('RPC %s failed', req.get('method'))
                    body = {'id': rid, 'error': {
                        'type': e.__class__.__name__, 'message': str(e)}}
                self._send(200, json.dumps(body, default=str))

            def _static(self, path):
                if path in ('', '/'):
                    path = '/index.html'
                rel = os.path.normpath(urllib.parse.unquote(path)).lstrip(
                    '\\/')
                full = os.path.abspath(os.path.join(STATIC, rel))
                if not full.startswith(STATIC) or not os.path.isfile(full):
                    return self._send(404, 'Not found', 'text/plain')
                ctype = mimetypes.guess_type(full)[0] or \
                    'application/octet-stream'
                if ctype.startswith('text/'):
                    ctype += '; charset=utf-8'
                with open(full, 'rb') as f:
                    self._send(200, f.read(), ctype)

            def _events(self):
                q = server.session.events.subscribe()
                self.send_response(200)
                self.send_header('Content-Type', 'text/event-stream')
                self.send_header('Cache-Control', 'no-store')
                self.send_header('Connection', 'keep-alive')
                self.end_headers()
                self.close_connection = True
                try:
                    self.wfile.write(b'retry: 2000\n\n')
                    self.wfile.flush()
                    while True:
                        try:
                            msg = q.get(timeout=15)
                            data = json.dumps(msg, default=str)
                            self.wfile.write(
                                ('data: %s\n\n' % data).encode('utf-8'))
                        except queue.Empty:
                            self.wfile.write(b': ping\n\n')
                        self.wfile.flush()
                except (BrokenPipeError, ConnectionError, OSError):
                    pass
                finally:
                    server.session.events.unsubscribe(q)

        return Handler
