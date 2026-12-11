# Copyright 2026 CHIRP contributors
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
"""Programming cables: which chip they use and whether the system can.

A cable without its driver has no serial port, so the port list alone
cannot tell "nothing plugged in" from "plugged in but not working". On
Windows the device tree can: it lists every USB device that is present
along with its problem code (28 means no driver is installed).
"""

import logging
import re
import sys

LOG = logging.getLogger(__name__)

# The USB-to-serial chips found in programming cables, by USB vendor id,
# with the manufacturer's own driver page.
CHIPS = [
    {'id': 'ch340', 'vid': 0x1A86, 'name': 'CH340 / CH341',
     'maker': 'WCH',
     'windows': 'https://www.wch-ic.com/downloads/CH341SER_EXE.html',
     'mac': 'https://www.wch-ic.com/downloads/CH34XSER_MAC_ZIP.html'},
    {'id': 'pl2303', 'vid': 0x067B, 'name': 'PL2303',
     'maker': 'Prolific',
     'windows': 'https://www.prolific.com.tw/en/products/'
                'smart-i-o-solution-en/usb-1-1-to-uart-serial-printer/',
     'mac': 'https://www.prolific.com.tw/en/products/'
            'smart-i-o-solution-en/usb-1-1-to-uart-serial-printer/'},
    {'id': 'ftdi', 'vid': 0x0403, 'name': 'FT232',
     'maker': 'FTDI',
     'windows': 'https://ftdichip.com/drivers/vcp-drivers/',
     'mac': 'https://ftdichip.com/drivers/vcp-drivers/'},
    {'id': 'cp210x', 'vid': 0x10C4, 'name': 'CP210x',
     'maker': 'Silicon Labs',
     'windows': 'https://www.silabs.com/software-and-tools/'
                'usb-to-uart-bridge-vcp-drivers',
     'mac': 'https://www.silabs.com/software-and-tools/'
            'usb-to-uart-bridge-vcp-drivers'},
]
GUIDE = 'https://chirpmyradio.com/projects/chirp/wiki/CableGuide'

_VID = re.compile(r'VID_([0-9A-F]{4})', re.I)


def chip_for(vid):
    return next((c for c in CHIPS if c['vid'] == vid), None)


def system():
    return {'win32': 'windows', 'darwin': 'mac'}.get(sys.platform, 'linux')


def _windows_usb_devices():
    """(instance id, problem code) of the USB devices plugged in now."""
    import ctypes
    from ctypes import wintypes
    cfg = ctypes.WinDLL('cfgmgr32')
    flags = 0x1 | 0x100     # FILTER_ENUMERATOR | FILTER_PRESENT
    size = wintypes.ULONG()
    if cfg.CM_Get_Device_ID_List_SizeW(ctypes.byref(size), 'USB', flags):
        return []
    buf = ctypes.create_unicode_buffer(size.value)
    if cfg.CM_Get_Device_ID_ListW('USB', buf, size, flags):
        return []
    out = []
    for dev in filter(None, buf[:].split('\0')):
        node, status, problem = (wintypes.DWORD(), wintypes.ULONG(),
                                 wintypes.ULONG())
        if cfg.CM_Locate_DevNodeW(ctypes.byref(node), dev, 0):
            continue
        if cfg.CM_Get_DevNode_Status(ctypes.byref(status),
                                     ctypes.byref(problem), node, 0):
            continue
        # The problem number only counts when DN_HAS_PROBLEM is set
        out.append((dev, problem.value if status.value & 0x400 else 0))
    return out


def broken_cables(devices=None):
    """Known cables that are plugged in but that the system cannot use."""
    if devices is None:
        if sys.platform != 'win32':
            return []
        try:
            devices = _windows_usb_devices()
        except Exception as e:
            LOG.warning('Cannot list USB devices: %s', e)
            return []
    out = []
    for dev, problem in devices:
        m = _VID.search(dev)
        chip = chip_for(int(m.group(1), 16)) if m else None
        if chip and problem:
            out.append({'chip': chip['id'], 'problem': problem,
                        'no_driver': problem in (1, 28)})
    return out


def info():
    return {'system': system(), 'guide': GUIDE, 'broken': broken_cables(),
            'chips': [{'id': c['id'], 'name': c['name'], 'maker': c['maker'],
                       'url': c.get(system())} for c in CHIPS]}
