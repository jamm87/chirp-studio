// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Memory details side panel (replaces the Properties dialog).
import { S, render, docState, rowBySlot, summary } from './store.js';
import { $, esc, ic, mhz, parseMHz, pad3, slotKey } from './util.js';
import { commitEdit, copyRows, deleteRows, focusSlot, numOf } from './table.js';
import { toast } from './ui.js';

const DUPLEX = { '': 'Simplex', '+': '+ (positive offset)', '-': '− (negative offset)', split: 'Split (separate TX frequency)', off: 'TX off (receive only)' };
const SKIP = { '': 'No', S: 'Skip', P: 'Priority' };

export function openDetail(d, r) {
  S.panel = { t: 'detail', doc: d.id, slot: r.slot };
  render('panel');
  setTimeout(() => $('#d-freq')?.focus(), 30);
}

export function renderDetail(p) {
  const d = docState(S.panel.doc), r = rowBySlot(d, S.panel.slot), s = summary(d.id);
  if (!r || !d.features) { S.panel = null; p.hidden = true; return; }
  const f = d.features, h = f.has;
  const imm = k => r.immutable?.includes(k) ? 'disabled title="Fixed by the radio"' : '';
  const sel = (k, opts, v, lab) => `<select id="d-${k}" data-d="${k}" ${imm(k)}>${opts.map(o => `<option value="${esc(o)}"${String(o) === String(v) ? ' selected' : ''}>${esc(lab ? lab(o) : o === '' ? 'None' : o)}</option>`).join('')}</select>`;
  const v = r.validation || { errors: [], warnings: [] };
  const label = r.extd_number || r.number;
  let extras = '';
  for (const [name, x] of Object.entries(r.extra || {})) {
    const id = 'd-x-' + name.replace(/\W/g, '_');
    const dis = x.mutable === false ? 'disabled' : '';
    let ctl;
    if (x.type === 'bool') ctl = `<input type="checkbox" id="${id}" data-x="${esc(name)}" ${x.value ? 'checked' : ''} ${dis}>`;
    else if (x.type === 'list') ctl = `<select id="${id}" data-x="${esc(name)}" ${dis}>${(x.options || []).map(o => `<option value="${esc(o)}"${o === x.value ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else ctl = `<input id="${id}" data-x="${esc(name)}" value="${esc(x.value ?? '')}" ${dis} ${x.type === 'int' ? `type="number" min="${x.min ?? ''}" max="${x.max ?? ''}"` : ''}>`;
    extras += `<div class="prop"><label for="${id}" data-help="x:${esc(name)}">${esc(x.label)}</label>${ctl}</div>`;
  }
  p.innerHTML = `<div class="p-head">${ic('wave', 15)}<span>Memory <b class="t">#${esc(label)}</b> · ${esc(s?.model || '')}</span><span class="spacer"></span>
    <button class="iconbtn" data-pact="prev" title="Previous memory (Alt+↑)" aria-label="Previous memory">${ic('aup')}</button>
    <button class="iconbtn" data-pact="next" title="Next memory (Alt+↓)" aria-label="Next memory">${ic('adown')}</button>
    <button class="iconbtn" data-pact="close" title="Close (Esc)" aria-label="Close">${ic('x')}</button></div>
  <div class="p-body">
    ${r.empty ? `<div class="msg info">${ic('plus', 15)}<span>This slot is empty. Enter a frequency to create a memory.</span></div>` : ''}
    ${h.has_name ? `<div class="p-name"><input class="p-title" id="d-name" data-d="name" value="${esc(r.name || '')}" placeholder="${r.empty ? 'Empty slot' : 'Untitled'}" maxlength="${Math.max(1, f.valid_name_length)}" aria-label="Name" ${imm('name')} ${r.empty ? 'disabled' : ''}></div>` : '<div style="height:10px"></div>'}
    ${v.errors.map(e => `<div class="msg err">${ic('err', 15)}${esc(e)}</div>`).join('')}${v.warnings.map(e => `<div class="msg warn">${ic('warn', 15)}${esc(e)}</div>`).join('')}
    ${!r.empty && !v.errors.length && !v.warnings.length ? `<div class="msg ok">${ic('check', 15)}Valid for ${esc(s?.vendor || '')} ${esc(s?.model || '')}</div>` : ''}
    <div class="prop"><label for="d-freq" data-help="freq">Frequency</label><input id="d-freq" class="mono" data-d="freq" value="${r.empty ? '' : mhz(r.freq)}" placeholder="MHz" ${imm('freq')}></div>
    ${r.empty ? '' : `
    <div class="prop"><label for="d-duplex" data-help="duplex">Duplex</label>${sel('duplex', f.valid_duplexes, r.duplex, o => DUPLEX[o] ?? o)}</div>
    ${h.has_offset ? `<div class="prop"><label for="d-offset" data-help="offset">${r.duplex === 'split' ? 'TX frequency' : 'Offset'}</label><input id="d-offset" class="mono" data-d="offset" value="${mhz(r.offset)}" ${imm('offset')}></div>` : ''}
    <div class="prop"><label data-help="tx_freq">Transmits on</label><span class="mono" style="padding-left:7px">${r.tx_freq === null ? 'Does not transmit' : mhz(r.tx_freq) + ' MHz'}</span></div>
    <div class="p-sec">Tones</div>
    <div class="prop"><label for="d-tmode" data-help="tmode">Tone mode</label>${sel('tmode', f.valid_tmodes, r.tmode)}</div>
    <div class="prop"><label for="d-rtone" data-help="rtone">Tone (TX)</label>${sel('rtone', f.valid_tones, r.rtone, o => (+o).toFixed(1) + ' Hz')}</div>
    ${h.has_ctone ? `<div class="prop"><label for="d-ctone" data-help="ctone">Tone squelch</label>${sel('ctone', f.valid_tones, r.ctone, o => (+o).toFixed(1) + ' Hz')}</div>` : ''}
    ${h.has_dtcs ? `<div class="prop"><label for="d-dtcs" data-help="dtcs">DTCS code</label>${sel('dtcs', f.valid_dtcs_codes, r.dtcs, o => pad3(o))}</div>` : ''}
    ${h.has_rx_dtcs ? `<div class="prop"><label for="d-rx_dtcs" data-help="rx_dtcs">RX DTCS code</label>${sel('rx_dtcs', f.valid_dtcs_codes, r.rx_dtcs, o => pad3(o))}</div>` : ''}
    ${h.has_dtcs_polarity ? `<div class="prop"><label for="d-dtcs_polarity" data-help="dtcs_polarity">DTCS polarity</label>${sel('dtcs_polarity', f.valid_dtcs_pols, r.dtcs_polarity)}</div>` : ''}
    ${h.has_cross ? `<div class="prop"><label for="d-cross_mode" data-help="cross_mode">Cross mode</label>${sel('cross_mode', f.valid_cross_modes, r.cross_mode)}</div>` : ''}
    <div class="p-sec">Channel</div>
    ${h.has_mode ? `<div class="prop"><label for="d-mode" data-help="mode">Mode</label>${sel('mode', [...new Set([...f.valid_modes, r.mode])], r.mode)}</div>` : ''}
    ${f.valid_power_levels.length ? `<div class="prop"><label for="d-power" data-help="power">Power</label>${sel('power', f.valid_power_levels.map(x => x.label), r.power)}</div>` : ''}
    ${h.has_tuning_step ? `<div class="prop"><label for="d-tuning_step" data-help="tuning_step">Tuning step</label>${sel('tuning_step', f.valid_tuning_steps, r.tuning_step, o => o + ' kHz')}</div>` : ''}
    ${f.valid_skips.length > 1 ? `<div class="prop"><label for="d-skip" data-help="skip">Scan</label>${sel('skip', f.valid_skips, r.skip, o => SKIP[o] ?? o)}</div>` : ''}
    ${h.has_comment ? `<div class="prop"><label for="d-comment" data-help="comment">Comment</label><input id="d-comment" data-d="comment" value="${esc(r.comment || '')}" placeholder="Empty"></div>` : ''}
    ${extras ? `<div class="p-sec">${esc(s?.vendor || '')} ${esc(s?.model || '')} fields</div>${extras}` : ''}
    <div class="actions" style="margin-top:20px">
      <button class="btn sm" data-pact="copy">${ic('copy', 14)}Copy</button>
      <button class="btn sm" data-pact="portable">${ic('copy', 14)}Copy portable</button>
      ${s?.readonly ? '' : `<button class="btn sm danger" data-pact="delete">${ic('trash', 14)}Delete</button>`}
    </div>`}
  </div>`;
  // Read-only lists: show the values, but nothing can be changed here
  if (s?.readonly) {
    p.querySelectorAll('.p-body input, .p-body select').forEach(x => { x.disabled = true; });
    p.querySelector('.p-body .msg.ok')?.remove();
    p.querySelector('.p-body').insertAdjacentHTML('afterbegin', `<div class="msg info">${ic('copy', 15)}<span>${esc(s.stock ? 'Read-only ready-made list. Copy this memory into a radio, or save the list as your own to change it.' : 'Read-only search result. Copy this memory into a radio to use it.')}</span></div>`);
  }
}

export function initPanelEvents() {
  const p = $('#panel');
  p.addEventListener('change', async e => {
    if (S.panel?.t !== 'detail') return;
    const d = docState(S.panel.doc), r = rowBySlot(d, S.panel.slot);
    const el = e.target;
    let patch = null;
    if (el.dataset.d) {
      const k = el.dataset.d;
      if (k === 'freq' || k === 'offset') {
        const hz = parseMHz(el.value);
        if (hz === null || Number.isNaN(hz)) { toast('Enter a frequency in MHz, like 145.500', { kind: 'err' }); el.value = r.empty ? '' : mhz(r[k]); return; }
        patch = { [k]: hz };
      } else patch = { [k]: el.value };
    } else if (el.dataset.x) {
      patch = { extra: { [el.dataset.x]: el.type === 'checkbox' ? el.checked : el.value } };
    }
    if (patch) { await commitEdit(d, r.slot, patch); }
  });
  p.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('input:not([type=checkbox])')) e.target.blur();
  });
  p.addEventListener('click', e => {
    const b = e.target.closest('[data-pact]');
    if (!b || S.panel?.t !== 'detail') return;
    const d = docState(S.panel.doc), r = rowBySlot(d, S.panel.slot);
    const a = b.dataset.pact;
    if (a === 'close') { S.panel = null; render('panel'); return; }
    if (a === 'prev' || a === 'next') return step(d, a === 'next' ? 1 : -1);
    if (a === 'copy') copyRows(d, [r]);
    if (a === 'portable') copyRows(d, [r], { portable: true });
    if (a === 'delete') deleteRows(d, [r]);
  });
}
export function step(d, dir) {
  const i = d.index.get(slotKey(S.panel.slot));
  let j = i;
  do { j += dir; } while (j >= 0 && j < d.rows.length && d.rows[j].empty);
  if (j < 0 || j >= d.rows.length) return;
  S.panel.slot = d.rows[j].slot;
  render('panel');
  focusSlot(d.rows[j].slot);
}
