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

LOG = logging.getLogger(__name__)

# CHIRP Studio's own version (CHIRP's is chirp.CHIRP_VERSION)
STUDIO_VERSION = '0.1 beta'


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


def main(argv=None):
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

    from chirp.webui import app
    return app.run(args)
