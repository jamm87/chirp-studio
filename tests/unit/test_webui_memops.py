import os
import shutil
import tempfile

import pytest

from tests.unit import base  # noqa: F401  (installs builtins._)
from chirp import bandplan
from chirp import directory
from chirp.webui import document
from chirp.webui import memops
from chirp.webui import memquery
from chirp.wxui import config

directory.import_drivers()
IMAGES = os.path.join(os.path.dirname(__file__), '..', 'images')


@pytest.fixture
def conf(tmp_path):
    old = config._CONFIG
    config._CONFIG = config.ChirpConfig(str(tmp_path))
    c = config.get()
    yield c
    config._CONFIG = old


def open_doc(tmp_path, name='Baofeng_UV-5R.img'):
    path = os.path.join(str(tmp_path), name)
    shutil.copy(os.path.join(IMAGES, name), path)
    return document.Document(directory.get_radio_by_image(path), path)


def used(doc):
    lo, hi = doc.features.memory_bounds
    return [n for n in range(lo, hi + 1) if not doc.get(n).empty]


def freqs(doc, numbers):
    return [doc.get(n).freq for n in numbers]


def test_edit_applies_bandplan_defaults(tmp_path, conf):
    conf.set_bool('north_america', True, 'bandplan')
    plans = bandplan.BandPlans(conf)
    doc = open_doc(tmp_path)
    empty = [n for n in range(0, 128) if doc.get(n).empty][0]
    r = memops.edit_memory(doc, empty, {'freq': 146940000}, plans, True)
    assert not r['rejected']
    mem = doc.get(empty)
    assert mem.freq == 146940000
    assert mem.duplex == '-'
    assert mem.offset == 600000
    assert any(a['field'] == 'duplex' for a in r['auto'])
    assert doc.undo_stack


def test_edit_out_of_band_is_rejected(tmp_path, conf):
    doc = open_doc(tmp_path)
    n = used(doc)[0]
    before = doc.get(n).freq
    r = memops.edit_memory(doc, n, {'freq': 30000000}, None, False)
    assert r['rejected']
    assert r['errors']
    assert doc.get(n).freq == before
    assert not doc.undo_stack


def test_tx_freq_workflow(tmp_path, conf):
    doc = open_doc(tmp_path)
    n = used(doc)[0]
    base_freq = doc.get(n).freq
    memops.edit_memory(doc, n, {'tx_freq': base_freq + 600000}, None, False)
    mem = doc.get(n)
    assert (mem.duplex, mem.offset) == ('+', 600000)
    memops.edit_memory(doc, n, {'tx_freq': base_freq}, None, False)
    assert doc.get(n).duplex == ''


def test_insert_shifts_down_to_next_hole(tmp_path, conf):
    doc = open_doc(tmp_path)
    nums = used(doc)
    first = nums[0]
    block = []
    n = first
    while not doc.get(n).empty:
        block.append(n)
        n += 1
    before = freqs(doc, block)
    memops.insert(doc, first)
    assert doc.get(first).empty
    assert freqs(doc, [b + 1 for b in block]) == before


def test_delete_shift_block_and_undo(tmp_path, conf):
    doc = open_doc(tmp_path)
    nums = used(doc)
    a = nums[0]
    snapshot = {n: doc.get(n).freq for n in range(0, 128)}
    block_after = []
    n = a + 1
    while not doc.get(n).empty:
        block_after.append(n)
        n += 1
    expected = freqs(doc, block_after)
    memops.delete(doc, [a], 'block')
    assert freqs(doc, [b - 1 for b in block_after]) == expected
    if block_after:
        assert doc.get(block_after[-1]).empty
    doc.undo()
    assert {n: doc.get(n).freq for n in range(0, 128)} == snapshot
    doc.redo()
    assert freqs(doc, [b - 1 for b in block_after]) == expected


def make_run(doc, count, start=100):
    nums = list(range(start, start + count))
    for i, n in enumerate(nums):
        memops.edit_memory(doc, n, {'freq': 146000000 + i * 25000,
                                    'name': 'M%i' % i}, None, False)
    doc.undo_stack.clear()
    return nums


def test_move_like_drag(tmp_path, conf):
    doc = open_doc(tmp_path)
    nums = make_run(doc, 4)
    f = freqs(doc, nums)
    # Drag the first memory to just before the 4th
    touched, new = memops.move(doc, [nums[0]], nums[3])
    assert freqs(doc, nums) == [f[1], f[2], f[0], f[3]]
    assert new == [nums[2]]
    # Drag two memories up to the top
    memops.move(doc, [nums[2], nums[3]], nums[0])
    assert freqs(doc, nums) == [f[0], f[3], f[1], f[2]]
    doc.undo()
    doc.undo()
    assert freqs(doc, nums) == f


def test_sort_and_arrange(tmp_path, conf):
    doc = open_doc(tmp_path)
    nums = make_run(doc, 5)
    memops.sort(doc, nums, 'freq', reverse=True)
    fs = freqs(doc, nums)
    assert fs == sorted(fs, reverse=True)
    memops.delete(doc, [nums[1]])
    memops.arrange(doc, nums)
    assert [doc.get(n).empty for n in nums] == [False] * 4 + [True]


def test_copy_paste_between_radios(tmp_path, conf):
    src = open_doc(tmp_path)
    dst = open_doc(tmp_path, 'Quansheng_UV-K5.img')
    nums = used(src)[:3]
    clip, text = memops.copy(src, nums, portable=False)
    assert text
    lo, hi = dst.features.memory_bounds
    target = [n for n in range(lo, hi + 1) if dst.get(n).empty][0]
    touched, pasted, problems = memops.paste(dst, target, clip)
    assert pasted
    assert dst.get(target).freq == src.get(nums[0]).freq


def test_portable_text_roundtrip(tmp_path, conf):
    doc = open_doc(tmp_path)
    n = used(doc)[0]
    clip, text = memops.copy(doc, [n], portable=True)
    clip2 = memops.clip_from_text(text)
    assert clip2['mems'][0].freq == doc.get(n).freq


def test_export_csv(tmp_path, conf):
    doc = open_doc(tmp_path)
    out = os.path.join(str(tmp_path), 'out.csv')
    count = memops.export_csv(doc, out)
    assert count == len(used(doc))
    csv = directory.get_radio_by_image(out)
    assert csv.get_memory(used(doc)[0]).freq == doc.get(used(doc)[0]).freq


def test_memquery(tmp_path, conf):
    doc = open_doc(tmp_path)
    mems = [doc.get(n) for n in range(0, 128)]
    allused = memquery.filter_memories(mems, '')
    vhf = memquery.filter_memories(mems, 'freq<136,174>')
    assert vhf and all(136e6 <= m.freq <= 174e6 for m in vhf)
    both = memquery.filter_memories(mems,
                                    'freq<136,174> OR freq<400,520>')
    assert len(both) >= len(vhf)
    assert len(both) <= len(allused)
    name = allused[0].name
    if name.strip():
        hit = memquery.filter_memories(mems, 'name~"%s"' % name.strip())
        assert any(m.number == allused[0].number for m in hit)
    with pytest.raises(memquery.QueryError):
        memquery.filter_memories(mems, 'freq<<<')


def test_bulk_edit_is_one_undo_step(tmp_path, conf):
    doc = open_doc(tmp_path)
    nums = used(doc)[:3]
    before = [doc.get(n).skip for n in nums]
    r = memops.edit_many(doc, nums, {'skip': 'S'}, None, False)
    assert not r['rejected']
    assert len(r['rows']) == 3
    assert [doc.get(n).skip for n in nums] == ['S'] * 3
    assert len(doc.undo_stack) == 1
    doc.undo()
    assert [doc.get(n).skip for n in nums] == before


def test_bulk_edit_skips_rejected(tmp_path, conf):
    doc = open_doc(tmp_path)
    nums = used(doc)[:2]
    r = memops.edit_many(doc, nums, {'freq': 30000000}, None, False)
    assert len(r['rejected']) == 2
    assert not r['rows']
    assert not doc.undo_stack



def test_step_fix_rounds_to_a_valid_step():
    from chirp import chirp_common
    from chirp.webui import serialize
    rf = chirp_common.RadioFeatures()
    rf.valid_tuning_steps = [2.5, 5.0, 6.25, 10.0, 12.5, 25.0]
    m = chirp_common.Memory()
    m.freq = 131174060
    fixes = serialize.step_fixes(m, rf)
    assert fixes and fixes[0]['patch'] == {'freq': 131175000, 'tuning_step': 25.0}
    assert fixes[0]['label'] == 'Round to 131.175 MHz'
    m.freq = 145500000
    assert serialize.step_fixes(m, rf) == []
