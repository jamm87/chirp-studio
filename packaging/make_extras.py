"""Build helper: version.txt for the exe, then readme and licences.

    make_extras.py version <file>
    make_extras.py docs <app folder>
    make_extras.py check <app exe>
"""
import importlib.metadata as md
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BUNDLED = ['pywebview', 'pythonnet', 'clr_loader', 'cffi', 'pycparser',
           'bottle', 'proxy_tools', 'typing_extensions', 'requests',
           'urllib3', 'idna', 'certifi', 'charset-normalizer', 'pyserial',
           'lark', 'suds', 'yattag', 'pywin32', 'pyinstaller']


def studio_version():
    with open(os.path.join(ROOT, 'chirp', 'webui', '__init__.py'),
              encoding='utf-8') as f:
        return re.search(r"STUDIO_VERSION = '([^']+)'", f.read()).group(1)


def version(path):
    v = studio_version()
    nums = ([int(x) for x in re.findall(r'\d+', v)] + [0] * 4)[:4]
    strings = {'ProductName': 'CHIRP Studio', 'FileDescription': 'CHIRP Studio',
               'ProductVersion': v, 'FileVersion': v,
               'OriginalFilename': 'CHIRP Studio.exe',
               'LegalCopyright': 'CHIRP contributors, GPL-3.0-or-later'}
    with open(path, 'w', encoding='utf-8') as f:
        f.write('VSVersionInfo(ffi=FixedFileInfo(filevers=%r, prodvers=%r),'
                'kids=[StringFileInfo([StringTable("040904B0", [%s])]),'
                'VarFileInfo([VarStruct("Translation", [1033, 1200])])])' % (
                    tuple(nums), tuple(nums), ','.join(
                        'StringStruct(%r, %r)' % kv for kv in strings.items())))


def docs(dest):
    with open(os.path.join(HERE, 'LEEME.txt'), encoding='utf-8') as f:
        text = f.read()
    # Notepad-friendly: BOM and CRLF
    with open(os.path.join(dest, 'LEEME - README.txt'), 'w',
              encoding='utf-8-sig', newline='\r\n') as f:
        f.write(text)
    shutil.copy(os.path.join(ROOT, 'COPYING'),
                os.path.join(dest, 'COPYING.txt'))
    out = os.path.join(dest, 'licenses')
    os.makedirs(out, exist_ok=True)
    shutil.copy(os.path.join(sys.base_prefix, 'LICENSE.txt'),
                os.path.join(out, 'Python.txt'))
    for name in BUNDLED:
        try:
            dist = md.distribution(name)
        except md.PackageNotFoundError:
            print('not bundled:', name)
            continue
        found = [p for p in dist.files or [] if re.search(
            r'(licen[cs]e|copying|notice)', os.path.basename(str(p)), re.I)]
        with open(os.path.join(out, name + '.txt'), 'w',
                  encoding='utf-8') as f:
            f.write('%s %s\n%s\n' % (name, dist.version,
                                     dist.metadata.get('Home-page') or ''))
            f.write('License: %s\n' % (dist.metadata.get('License-Expression')
                                       or dist.metadata.get('License') or ''))
            for p in found:
                f.write('\n---- %s ----\n' % p)
                f.write(dist.locate_file(p).read_text('utf-8', 'replace'))
        if not found:
            print('no licence file in the package:', name)


def check(exe):
    """The packaged app must hold the same as the source it came from.

    It runs from a copy marked as downloaded from the Internet, as Windows
    leaves it for everybody who gets the zip with a browser.
    """
    with tempfile.TemporaryDirectory() as tmp:
        app = shutil.copytree(os.path.dirname(exe), os.path.join(tmp, 'app'))
        for folder, _dirs, files in os.walk(app):
            for name in files:
                with open(os.path.join(folder, name) + ':Zone.Identifier',
                          'w') as f:
                    f.write('[ZoneTransfer]\nZoneId=3\n')
        compare(os.path.join(app, os.path.basename(exe)))


def compare(exe):
    out = []
    for cmd in ([sys.executable, '-m', 'chirp.webui'], [exe]):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, 'result.json')
            subprocess.run(cmd + ['--self-test', path], check=True,
                           timeout=180, cwd=ROOT,
                           env=dict(os.environ, APPDATA=tmp))
            with open(path, encoding='utf-8') as f:
                out.append(f.read())
    print('source  ', out[0])
    print('packaged', out[1])
    if out[0] != out[1]:
        sys.exit('The packaged app does not match the source')


if __name__ == '__main__':
    if sys.argv[1] == 'version':
        version(sys.argv[2])
    elif sys.argv[1] == 'docs':
        docs(sys.argv[2])
    elif sys.argv[1] == 'check':
        check(sys.argv[2])
    else:
        print(studio_version())
