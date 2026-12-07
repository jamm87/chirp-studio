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

"""Collect a bug report bundle (what wxui/bugreport.py gathers), as a zip.

The wx version also uploads to the CHIRP issue tracker through a wizard;
here the user attaches the zip to an issue themselves, so nothing is sent
anywhere automatically.
"""

import os
import platform
import sys
import tempfile
import zipfile

from chirp import CHIRP_VERSION
from chirp import platform as chirp_platform
from chirp.wxui import config

ISSUE_URL = 'https://www.chirpmyradio.com/projects/chirp/issues/new'


def make_zip(path, session, doc=None, notes=''):
    if not path.lower().endswith('.zip'):
        path += '.zip'
    p = chirp_platform.get_platform()
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        info = ['CHIRP %s (web interface)' % CHIRP_VERSION,
                'Python %s on %s' % (sys.version.split()[0],
                                     platform.platform())]
        if doc is not None:
            info.append('Radio: %s %s %s (%s)' % (
                doc.radio.VENDOR, doc.radio.MODEL,
                getattr(doc.radio, 'VARIANT', ''),
                doc.radio.__class__.__module__))
        if notes:
            info += ['', notes]
        z.writestr('report.txt', '\n'.join(info) + '\n')

        # Config, with anything that looks like a secret removed
        try:
            config._CONFIG.save()
            with open(p.config_file('chirp.config'), 'rb') as f:
                lines = [ln for ln in f.read().splitlines()
                         if b'password' not in ln.lower() and
                         b'token' not in ln.lower()]
            z.writestr('config.txt', b'\n'.join(lines))
        except OSError:
            pass

        log = p.config_file('debug.log')
        if os.path.exists(log):
            with open(log, 'rb') as f:
                z.writestr('debug.log', f.read()[-2000000:])

        if doc is not None and hasattr(doc.radio, 'save') and \
                not doc.readonly:
            ext = getattr(doc.radio, 'FILE_EXTENSION', 'img')
            with tempfile.TemporaryDirectory() as tmp:
                fn = os.path.join(tmp, 'radio.%s' % ext)
                try:
                    doc.radio.save(fn)
                    z.write(fn, 'radio.%s' % ext)
                except Exception as e:
                    z.writestr('radio-save-error.txt', str(e))
    return path
