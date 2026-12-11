"""Cable help and the portable settings folder of CHIRP Studio."""
import os
import sys

from chirp import webui
from chirp.webui import cables


def test_cable_without_driver():
    got = cables.broken_cables([
        ('USB\VID_1A86&PID_7523\5&1', 28),        # CH340, no driver
        ('USB\VID_067B&PID_2303\5&2', 10),        # PL2303, rejected
        ('USB\VID_0403&PID_6001\A1', 0),          # FTDI, working
        ('USB\VID_30C9&PID_003B\0001', 28),       # not a cable
        ('USB\ROOT_HUB30\5&3', 0)])
    assert [(x['chip'], x['no_driver']) for x in got] == [
        ('ch340', True), ('pl2303', False)]


def test_every_chip_has_a_driver_page():
    for system in ('windows', 'mac'):
        assert all(c[system].startswith('https://') for c in cables.CHIPS)


def test_device_list_failure_is_not_fatal(monkeypatch):
    def boom():
        raise OSError('no')
    monkeypatch.setattr(sys, 'platform', 'win32')
    monkeypatch.setattr(cables, '_windows_usb_devices', boom)
    assert cables.broken_cables() == []


def test_portable_dir(monkeypatch, tmp_path):
    monkeypatch.setattr(sys, 'executable', str(tmp_path / 'app.exe'))
    (tmp_path / 'portable.txt').write_text('')
    assert webui.portable_dir() is None             # not a packaged app
    monkeypatch.setattr(sys, 'frozen', True, raising=False)
    assert webui.portable_dir() == os.path.join(str(tmp_path), 'Data')
    (tmp_path / 'portable.txt').unlink()
    assert webui.portable_dir() is None
