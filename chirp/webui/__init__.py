# Copyright 2026 CHIRP contributors
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
"""CHIRP web front end.

A local HTTP server exposes CHIRP's radio/driver core over a small JSON-RPC
API, and a vanilla-JS single page app (chirp/webui/static) talks to it.
`chirp-web` shows that page in a pywebview desktop window; `--browser` serves
it to a normal browser instead (handy for development and testing).
"""

import argparse
import builtins
import gettext
import logging
import os
import sys

LOG = logging.getLogger(__name__)

# CHIRP Studio's own version (CHIRP's is chirp.CHIRP_VERSION)
STUDIO_VERSION = '0.1.1 beta'


def install_i18n(lang=None):
    """Install builtins._ before any chirp module is imported."""
    localedir = os.path.join(os.path.dirname(os.path.dirname(
        os.path.abspath(__file__))), 'locale')
    trans = gettext.translation('CHIRP', localedir,
                                languages=[lang] if lang else None,
                                fallback=True)
    builtins._ = trans.gettext
    builtins.ngettext = trans.ngettext


if not hasattr(builtins, '_'):
    install_i18n()


def portable_dir():
    """Settings folder of a portable copy, or None.

    A packaged app keeps its settings in a Data folder of its own when a
    portable.txt sits next to the program, so it can live on a USB stick.
    """
    if not getattr(sys, 'frozen', False):
        return None
    base = os.path.dirname(os.path.abspath(sys.executable))
    if not os.path.exists(os.path.join(base, 'portable.txt')):
        return None
    data = os.path.join(base, 'Data')
    try:
        os.makedirs(data, exist_ok=True)
        probe = os.path.join(data, '.write')
        with open(probe, 'w'):
            pass
        os.remove(probe)
    except OSError:
        return None     # read-only place: use the normal settings folder
    return data


def self_test(path):
    """Write what this copy contains to @path (checks packaged builds)."""
    import json
    from chirp import directory
    from chirp.webui import api
    from chirp.webui import server
    from chirp.webui import session
    directory.import_drivers()
    s = session.Session()
    window = 'ok'
    if sys.platform == 'win32':
        try:
            # The window's .NET parts, which fail first in a bad package
            from webview.platforms import edgechromium  # noqa: F401
            from webview.platforms import winforms  # noqa: F401
        except Exception as e:
            window = str(e)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({'models': len(api.call(s, 'session.models', {})),
                   'stock': len(s.stock_configs()),
                   'window': window,
                   'page': os.path.exists(os.path.join(server.STATIC,
                                                       'index.html'))}, f)
    return 0


def main(argv=None):
    data = portable_dir()
    if data:
        # Before anything asks for the platform (the log, the settings)
        from chirp import platform
        platform.get_platform(data)
    parser = argparse.ArgumentParser(prog='chirp-web',
                                     description='CHIRP (web interface)')
    parser.add_argument('files', nargs='*', help='Files to open')
    parser.add_argument('--browser', action='store_true',
                        help='Serve to a browser instead of opening a window')
    parser.add_argument('--port', type=int, default=0,
                        help='Port to listen on (default: random)')
    parser.add_argument('--no-open', action='store_true',
                        help='With --browser, only print the URL')
    parser.add_argument('--no-token', action='store_true',
                        help=argparse.SUPPRESS)
    parser.add_argument('--config-dir', help='Alternate config directory')
    parser.add_argument('--fakes', action='store_true',
                        help='Register fake radios and serial ports')
    parser.add_argument('--lang', help='Force language (ISO code)')
    parser.add_argument('--self-test', metavar='FILE',
                        help=argparse.SUPPRESS)
    from chirp import logger
    logger.add_arguments(parser)
    args = parser.parse_args(argv)
    logger.handle_options(args)
    if args.lang:
        install_i18n(args.lang)

    from chirp.wxui import config
    if args.config_dir:
        os.makedirs(args.config_dir, exist_ok=True)
        config._CONFIG = config.ChirpConfig(args.config_dir)

    if args.self_test:
        return self_test(args.self_test)

    from chirp.webui import app
    return app.run(args)
