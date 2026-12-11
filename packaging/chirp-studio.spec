# PyInstaller recipe for CHIRP Studio. Run it with packaging/build.ps1.
import os

from PyInstaller.utils.hooks import collect_data_files, collect_submodules

ROOT = os.path.dirname(SPECPATH)


def tree(rel):
    return (os.path.join(ROOT, *rel.split('/')), rel)


# chirp.drivers lists its .py files to build __all__, and a packaged app has
# none on disk: write the list down now, for a hook that runs at startup.
drivers = sorted(f[:-3] for f in os.listdir(os.path.join(ROOT, 'chirp', 'drivers'))
                 if f.endswith('.py') and not f.startswith('__'))
hook = os.path.join(ROOT, 'build', 'rthook_drivers.py')
with open(hook, 'w', encoding='utf-8') as f:
    f.write('import chirp.drivers; chirp.drivers.__all__ = %r' % drivers)

a = Analysis(
    [os.path.join(SPECPATH, 'launcher.py')],
    pathex=[ROOT],
    datas=[tree('chirp/webui/static'), tree('chirp/stock_configs'),
           tree('chirp/locale'),
           (os.path.join(ROOT, 'chirp', 'share', '*.yaml'), 'chirp/share')]
    + collect_data_files('lark'),
    hiddenimports=collect_submodules('chirp.drivers')
    + collect_submodules('chirp.sources') + ['win32api'],
    runtime_hooks=[hook],
    excludes=['wx', 'tkinter', 'pytest', 'PIL', 'numpy', 'PyQt5', 'PyQt6',
              'PySide2', 'PySide6', 'gi'],
)
exe = EXE(
    PYZ(a.pure), a.scripts, [], exclude_binaries=True,
    name='CHIRP Studio', console=False, upx=False,
    icon=os.path.join(SPECPATH, 'chirp-studio.ico'),
    version=os.path.join(ROOT, 'build', 'version.txt'),
)
COLLECT(exe, a.binaries, a.datas, upx=False, name='CHIRP Studio')
