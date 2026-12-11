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

"""Start the session, the HTTP server and the window (or browser)."""

import logging
import os
import sys
import threading
import webbrowser

from chirp import directory
from chirp.webui import api
from chirp.webui import radio_io
from chirp.webui import server as srv
from chirp.webui import session as sessmod

LOG = logging.getLogger(__name__)

FILTERS = ['CHIRP files (*.img;*.csv;*.dat;*.chirp)', 'All files (*.*)']


WEBVIEW2_ID = '{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
WEBVIEW2_URL = 'https://developer.microsoft.com/microsoft-edge/webview2/'


def has_webview2():
    """Is the WebView2 runtime (the window's engine on Windows) there?"""
    import winreg
    for root, sub in (
            (winreg.HKEY_LOCAL_MACHINE,
             r'SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients'),
            (winreg.HKEY_LOCAL_MACHINE,
             r'SOFTWARE\Microsoft\EdgeUpdate\Clients'),
            (winreg.HKEY_CURRENT_USER,
             r'Software\Microsoft\EdgeUpdate\Clients')):
        try:
            with winreg.OpenKey(root, sub + '\\' + WEBVIEW2_ID) as k:
                if winreg.QueryValueEx(k, 'pv')[0] not in ('', '0.0.0.0'):
                    return True
        except OSError:
            pass
    return False


def ask_for_webview2():
    import ctypes
    import locale
    es = (locale.getlocale()[0] or '').lower().startswith(('es', 'span'))
    text = ('CHIRP Studio necesita Microsoft Edge WebView2, que es gratis y '
            'falta en este equipo.\n\n¿Abrir la página de descarga?') if es \
        else ('CHIRP Studio needs Microsoft Edge WebView2, which is free and '
              'missing on this computer.\n\nOpen the download page?')
    if ctypes.windll.user32.MessageBoxW(None, text, 'CHIRP Studio',
                                        0x4 | 0x30) == 6:
        webbrowser.open(WEBVIEW2_URL)


class BrowserHost:
    name = 'browser'


class PyWebviewHost:
    name = 'desktop'

    def __init__(self):
        self.window = None

    def file_dialog(self, mode, filters, default='', directory=None):
        import webview
        kind = webview.SAVE_DIALOG if mode == 'save' else webview.OPEN_DIALOG
        kwargs = {'file_types': tuple(filters or FILTERS)}
        if directory:
            kwargs['directory'] = directory
        if mode == 'save':
            kwargs['save_filename'] = default or ''
        result = self.window.create_file_dialog(kind, **kwargs)
        if not result:
            return None
        return result if isinstance(result, str) else result[0]


def build(args, host):
    directory.import_drivers()
    if getattr(args, 'fakes', False):
        from chirp.drivers import fake
        fake.register_fakes()
        radio_io.register_fake_ports()
    session = sessmod.Session(host)
    for fn in getattr(args, 'files', []) or []:
        try:
            api.call(session, 'file.open', {'path': fn})
        except Exception as e:
            LOG.error('Failed to open %s: %s', fn, e)
    # --no-token is for development only, never in a packaged app
    token = '' if getattr(args, 'no_token', False) and \
        not getattr(sys, 'frozen', False) else None
    server = srv.Server(session, port=args.port, token=token).start()
    return session, server


def run(args):
    if args.browser:
        session, server = build(args, BrowserHost())
        print('CHIRP is running at %s' % server.url, flush=True)
        if not args.no_open:
            webbrowser.open(server.url)
        try:
            threading.Event().wait()
        except KeyboardInterrupt:
            pass
        server.stop()
        return 0

    try:
        import webview
    except ImportError:
        print('pywebview is not installed; install chirp[web] or run with '
              '--browser', file=sys.stderr)
        return 1
    if sys.platform == 'win32' and not has_webview2():
        ask_for_webview2()
        return 1
    host = PyWebviewHost()
    session, server = build(args, host)
    window = webview.create_window(
        'CHIRP Studio', server.url, width=1360, height=860, min_size=(900, 600),
        background_color='#ffffff', text_select=True)
    host.window = window

    def on_closing():
        unsaved = [d for d in session.docs.values() if d.modified]
        if not unsaved:
            return True
        names = ', '.join(d.title for d in unsaved[:3])
        return window.create_confirmation_dialog(
            'CHIRP Studio', 'Unsaved changes in %s. Close anyway?' % names)

    window.events.closing += on_closing
    webview.start(debug=bool(os.environ.get('CHIRP_WEBUI_DEBUG')))
    server.stop()
    return 0
