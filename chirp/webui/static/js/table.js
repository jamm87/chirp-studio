// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// The memory table: virtualized rows, spreadsheet keyboard navigation,
// inline editing, drag handles and row menus.
import { rpc } from './api.js';
import { S, render, docState, mergeRows, rowBySlot, pref, setPref, summary, loadDoc, isList } from './store.js';
import { $, $$, esc, ic, mhz, parseMHz, pill, pad3, slotKey, storage, bandsText } from './util.js';
import { toast, announce, showError, showMenu, closeMenu, menuOpen, confirmDialog, modal } from './ui.js';
import { powerLabel, tr } from './i18n.js';

const OVERSCAN = 12;
const DUPLEX_LABEL = { '': 'Simplex', '+': '+', '-': '−', split: 'Split', off: 'TX off' };
const SKIP_LABEL = { '': 'No', S: 'Skip', P: 'Priority' };
const DEFAULT_HIDDEN = ['rtone', 'ctone', 'dtcs', 'rx_dtcs', 'dtcs_polarity', 'cross_mode', 'tuning_step'];
const widths = storage.get('colWidths', {});

let ctx = null;  // {d, el, cols, view, rowPx, range}

// ---- columns ----------------------------------------------------------------
export function allColumns(d) {
  const f = d.features, h = f.has;
  const tx = pref('txwf', false);
  const c = [
    { k: 'freq', l: 'Frequency', g: '#', w: 118, type: 'freq', frozen: true },
    h.has_name && { k: 'name', l: 'Name', g: 'Aa', w: 130, type: 'text' },
    ...(tx ? [{ k: 'tx_freq', l: 'TX frequency', g: '#', w: 120, type: 'freq' }]
      : [{ k: 'duplex', l: 'Duplex', g: '±', w: 86, type: 'choice' },
        h.has_offset && { k: 'offset', l: 'Offset', g: '#', w: 104, type: 'freq' }]),
    { k: 'tmode', l: 'Tone mode', g: '◉', w: 104, type: 'choice' },
    { k: 'tone', l: 'Tone', g: '#', w: 100, type: 'tone' },
    { k: 'rtone', l: 'TX tone', g: '#', w: 90, type: 'choice' },
    h.has_ctone && { k: 'ctone', l: 'Tone squelch', g: '#', w: 104, type: 'choice' },
    h.has_dtcs && { k: 'dtcs', l: 'DTCS code', g: '#', w: 92, type: 'choice' },
    h.has_rx_dtcs && { k: 'rx_dtcs', l: 'RX DTCS', g: '#', w: 92, type: 'choice' },
    h.has_dtcs_polarity && { k: 'dtcs_polarity', l: 'DTCS pol.', g: '◉', w: 86, type: 'choice' },
    h.has_cross && { k: 'cross_mode', l: 'Cross mode', g: '◉', w: 120, type: 'choice' },
    h.has_mode && { k: 'mode', l: 'Mode', g: '◉', w: 82, type: 'choice' },
    h.has_tuning_step && { k: 'tuning_step', l: 'Step (kHz)', g: '#', w: 90, type: 'choice' },
    f.valid_power_levels.length && { k: 'power', l: 'Power', g: '◉', w: 90, type: 'choice' },
    f.valid_skips.length > 1 && { k: 'skip', l: 'Skip', g: '☐', w: 76, type: 'choice' },
    h.has_comment && { k: 'comment', l: 'Comment', g: 'Aa', w: 220, type: 'text' },
    ...(d.features.extra_cols || []).map(x => ({ k: 'x:' + x.name, l: x.label, g: '◉', w: 120, type: x.type === 'string' || x.type === 'int' || x.type === 'float' ? 'xtext' : 'choice', extra: x })),
  ].filter(Boolean);
  return c;
}
import { uiLevel, SIMPLE_HIDDEN_COLS } from './setup.js';
import { UNNAMED } from './identify.js';
export function hiddenCols() { return new Set(pref('hidden_cols', DEFAULT_HIDDEN)); }
export function columns(d) {
  const hid = hiddenCols();
  const extras = pref('extras', false);
  const lvl = uiLevel();
  return allColumns(d).filter(c => !hid.has(c.k) && (!c.extra || extras) && !(lvl === 'simple' && SIMPLE_HIDDEN_COLS.has(c.k))).map(c => ({ ...c, w: widths[c.k] || c.w }));
}

function optionsFor(d, k, r) {
  const f = d.features;
  switch (k) {
    case 'duplex': return f.valid_duplexes.map(v => ({ v, l: DUPLEX_LABEL[v] ?? v }));
    case 'tmode': return f.valid_tmodes.map(v => ({ v, l: v || 'None', p: v }));
    case 'rtone': case 'ctone': return f.valid_tones.map(v => ({ v, l: v.toFixed(1) }));
    case 'dtcs': case 'rx_dtcs': return f.valid_dtcs_codes.map(v => ({ v, l: pad3(v) }));
    case 'dtcs_polarity': return f.valid_dtcs_pols.map(v => ({ v, l: v }));
    case 'cross_mode': return f.valid_cross_modes.map(v => ({ v, l: v }));
    case 'mode': return f.valid_modes.map(v => ({ v, l: v, p: v }));
    case 'tuning_step': return f.valid_tuning_steps.map(v => ({ v, l: String(v) }));
    case 'power': return f.valid_power_levels.map(p => ({ v: p.label, l: powerLabel(p.label), p: p.label }));
    case 'skip': return f.valid_skips.map(v => ({ v, l: SKIP_LABEL[v] ?? v }));
    default:
      if (k.startsWith('x:')) {
        const x = r && r.extra && r.extra[k.slice(2)];
        if (!x) return [];
        if (x.type === 'bool') return [{ v: true, l: 'On' }, { v: false, l: 'Off' }];
        return (x.options || []).map(v => ({ v, l: v }));
      }
  }
  return [];
}

export function toneText(r) {
  const t = r.tmode;
  if (t === 'Tone') return r.rtone.toFixed(1);
  if (t === 'TSQL' || t === 'TSQL-R') return r.ctone.toFixed(1);
  if (t === 'DTCS' || t === 'DTCS-R') return 'D' + pad3(r.dtcs) + (r.dtcs_polarity && r.dtcs_polarity !== 'NN' ? ' ' + r.dtcs_polarity : '');
  if (t === 'Cross') return r.cross_mode;
  return '';
}
function toneField(r) {
  const t = r.tmode;
  if (t === 'Tone') return 'rtone';
  if (t === 'TSQL' || t === 'TSQL-R') return 'ctone';
  if (t === 'DTCS' || t === 'DTCS-R') return 'dtcs';
  if (t === 'Cross') return 'cross_mode';
  return null;
}

function cellHTML(d, k, r) {
  switch (k) {
    case 'freq': return `<span class="mono">${mhz(r.freq)}</span>`;
    case 'name': {
      const n = d.features.valid_name_length;
      const name = r.name || '';
      if (!name.trim()) return '<span class="faint">—</span>';
      return name.length > n && !summary(d.id)?.readonly ?esc(name.slice(0, n)) + `<span class="over">${esc(name.slice(n))}</span>` : esc(name);
    }
    case 'duplex': return r.duplex ? esc(DUPLEX_LABEL[r.duplex] ?? r.duplex) : '<span class="faint">—</span>';
    case 'offset': return ['+', '-', 'split'].includes(r.duplex) ? `<span class="mono">${mhz(r.offset)}</span>` : '<span class="faint">—</span>';
    case 'tx_freq': return r.tx_freq === null ? '<span class="faint">TX off</span>' : `<span class="mono${r.tx_freq === r.freq ? ' faint' : ''}">${mhz(r.tx_freq)}</span>`;
    case 'tmode': return pill(r.tmode);
    case 'tone': { const t = toneText(r); return t ? `<span class="mono">${esc(t)}</span>` : '<span class="faint">—</span>'; }
    case 'rtone': case 'ctone': return `<span class="mono">${r[k].toFixed(1)}</span>`;
    case 'dtcs': case 'rx_dtcs': return `<span class="mono">${pad3(r[k])}</span>`;
    case 'mode': return pill(r[k]);
    case 'power': return pill(r[k], '', powerLabel(r[k]));
    case 'skip': return r.skip ? pill(SKIP_LABEL[r.skip] || r.skip) : '';
    case 'comment': return `<span class="faint">${esc(r.comment)}</span>`;
    case 'tuning_step': return esc(r.tuning_step);
    default:
      if (k.startsWith('x:')) {
        const x = r.extra && r.extra[k.slice(2)];
        if (!x) return '<span class="faint">—</span>';
        if (x.type === 'bool') return x.value ? 'On' : '<span class="faint">Off</span>';
        return esc(x.value ?? '');
      }
      return esc(r[k] ?? '');
  }
}

// ---- view rows (filter, sort, collapse empty runs) ----------------------------
export function viewRows(d) {
  let rows = d.rows.map((r, i) => ({ r, i }));
  const v = d.view;
  if (v === 'used' || d.matched || d.sort || v === 'issues' || v === 'unnamed' || v === 'dupes') rows = rows.filter(x => !x.r.empty);
  if (v === 'issues') rows = rows.filter(x => x.r.validation.errors.length || x.r.validation.warnings.length);
  if (v === 'dupes') { const m = dupes(d); rows = rows.filter(x => m.has(slotKey(x.r.slot))); if (!d.sort) rows.sort((a, b) => a.r.freq - b.r.freq || a.i - b.i); }
  if (v === 'unnamed') rows = rows.filter(x => !x.r.extd_number && UNNAMED.test(x.r.name || ''));
  // Search results: hide what does not fit the session radio
  if (d.fit && isList(d.id) && pref('device_filter', true) !== false) rows = rows.filter(x => d.fit[slotKey(x.r.slot)]?.ok !== false);
  if (d.matched) rows = rows.filter(x => d.matched.has(slotKey(x.r.slot)));
  if (d.sort) {
    const { k, dir } = d.sort;
    const key = x => k === 'loc' ? x.i : k === 'tone' ? toneText(x.r) : k === 'power' ? (d.features.valid_power_levels.findIndex(p => p.label === x.r.power)) :
      k.startsWith('x:') ? String(x.r.extra?.[k.slice(2)]?.value ?? '') : typeof x.r[k] === 'string' ? x.r[k].toLowerCase() : x.r[k];
    rows.sort((a, b) => { const A = key(a), B = key(b); return (A < B ? -1 : A > B ? 1 : 0) * dir || a.i - b.i; });
  }
  if (v === 'all' && !d.matched && !d.sort && !d.expand) {
    const out = [];
    for (let k = 0; k < rows.length;) {
      const x = rows[k];
      if (x.r.empty && !x.r.extd_number) {
        let j = k;
        while (j < rows.length && rows[j].r.empty && !rows[j].r.extd_number) j++;
        if (j - k >= 3) { out.push({ gap: true, from: rows[k].r.number, to: rows[j - 1].r.number, count: j - k, i: rows[k].i }); k = j; continue; }
      }
      out.push(x); k++;
    }
    return out;
  }
  return rows;
}
// Memories that receive on the same frequency, whatever they are called.
// Returns slot key -> the other rows. Special channels (VFO, scan limits) do
// not count: they are positions of the radio, not stored channels.
export function dupes(d) {
  const by = new Map(), out = new Map();
  for (const r of d.rows) if (!r.empty && !r.extd_number && r.freq) by.has(r.freq) ? by.get(r.freq).push(r) : by.set(r.freq, [r]);
  for (const g of by.values()) if (g.length > 1) for (const r of g) out.set(slotKey(r.slot), g.filter(x => x !== r));
  return out;
}
// What tells two memories on one frequency apart; empty when only the name does
function dupDiff(a, b) {
  const out = [];
  if ((a.duplex || '') !== (b.duplex || '') || (a.duplex && a.duplex !== 'off' && a.offset !== b.offset)) out.push('transmit');
  if ((a.tmode || '') !== (b.tmode || '') || toneText(a) !== toneText(b)) out.push('tone');
  if (a.mode !== b.mode) out.push('mode');
  return out;
}
const dupText = (r, o) => { const x = dupDiff(r, o); return `#${o.number}${o.name?.trim() ? ' ' + o.name.trim() : ''} (${x.length ? `${tr('different')}: ${x.map(w => tr(w)).join(', ')}` : tr('same settings')})`; };
function dupCell(r, others) {
  const t = (others || []).map(o => dupText(r, o));
  return `<td class="c-prob"><div class="pw"><span class="pt" title="${esc(t.join('\n'))}">${ic('copy', 13)}<span>${esc(t.join(' · '))}</span></span></div></td>`;
}
function dupMenu(anchor, d, r) {
  const others = dupes(d).get(slotKey(r.slot)) || [];
  showMenu(anchor, [{ h: 'Same frequency as' }, ...others.slice(0, 12).map(o => ({ l: dupText(r, o), icon: 'copy', run: () => { revealSlot(d, o.slot); render('viewbar', 'table'); } })),
    ...(d.view === 'dupes' ? [] : [{ sep: 1 }, { l: 'Show every repeated frequency', icon: 'rows', run: () => { d.view = 'dupes'; d.sort = null; render('viewbar', 'table'); } }])]);
}
export function issueCounts(d) {
  let e = 0, w = 0;
  for (const r of d.rows) { if (r.validation?.errors?.length) e++; else if (r.validation?.warnings?.length) w++; }
  return { e, w };
}

// ---- mount & virtual rendering ---------------------------------------------------
export function mountTable(el, d, rowPx = 0) {
  const cols = columns(d);
  const view = viewRows(d);
  const shown = `${d.id}|${d.view}|${d.matched ? d.filter : ''}`, other = ctx && ctx.el === el && ctx.shown !== shown;
  ctx = { d, el, cols, view, rowPx, range: [-1, -1], shown };
  const loc = d.features.memory_bounds;
  ctx.dup = dupes(d);
  const pv = d.view === 'issues' || d.view === 'dupes';
  const total = cols.reduce((a, c) => a + c.w, 48 + 84 + (pv ? 440 : 0));
  const grid = el.querySelector('.t-grid');
  ctx.grid = grid; ctx.gridTop = grid.offsetTop;
  // Another filter or view starts at its first memory
  if (other && el.classList.contains('stuck')) d.scrollTop = grid.offsetTop - BAR;
  grid.parentElement.style.width = `max(100%, ${total}px)`;
  grid.innerHTML = `<table class="db" role="grid" aria-rowcount="${view.length}" style="width:max(100%, ${total}px)">
    <colgroup><col style="width:48px"><col style="width:84px">${cols.map(c => `<col data-k="${c.k}" style="width:${c.w}px">${pv && c.k === 'freq' ? '<col style="width:440px">' : ''}`).join('')}<col style="width:auto"></colgroup>
    <thead><tr><th class="c-gut fz"></th><th class="c-loc fz sortable" data-sort="loc" data-help="loc"><input type="checkbox" class="selall" data-act="selall" aria-label="Select every memory shown">#${d.sort?.k === 'loc' ? (d.sort.dir > 0 ? ' ↑' : ' ↓') : ''}</th>
    ${cols.map(c => `<th class="${c.frozen ? 'fz c-freq ' : ''}sortable" data-sort="${c.k}" data-help="${esc(c.k)}"><span class="thi"><span class="tg">${c.g}</span>${esc(c.l)}${d.sort?.k === c.k ? (d.sort.dir > 0 ? ' ↑' : ' ↓') : ''}</span><span class="rs" data-resize="${c.k}"></span></th>${pv && c.k === 'freq' ? `<th class="c-probh">${d.view === 'dupes' ? 'Same frequency as' : 'Problem'}</th>` : ''}`).join('')}<th></th></tr></thead>
    <tbody id="tb"></tbody></table>
    ${view.length ? '' : `<div class="tempty">${d.matched ? 'No memories match this filter.' : d.view === 'issues' ? 'No problems. Every memory is valid for this radio.' : d.view === 'unnamed' ? 'Every memory has a name.' : d.view === 'dupes' ? 'No repeated frequencies.' : 'No memories yet.'}</div>`}`;
  // Draw for the remembered position first, then restore it: setting
  // scrollTop on an empty body would clamp to 0, and restoring the same
  // value later fires no scroll event.
  const want = d.scrollTop || 0;
  drawRows(true, want);
  el.scrollTop = want;
  if (Math.abs(el.scrollTop - want) > 2) drawRows(true);
  syncStuck();
  if (d.pendingFocus !== undefined && d.pendingFocus !== null) {
    const s = d.pendingFocus; d.pendingFocus = null;
    const edit = d.pendingEdit; d.pendingEdit = null;
    requestAnimationFrame(() => { focusSlot(s, edit !== undefined && edit !== null ? 'freq' : (d.cur?.k || 'freq')); if (edit !== undefined && edit !== null) startEdit(edit, 'freq'); });
  }
}
// Jump to a memory once the table is (re)drawn.
export function revealSlot(d, slot) {
  d.sel.clear(); d.filter = ''; d.matched = null; d.sort = null;
  if (['issues', 'unnamed', 'dupes'].includes(d.view)) d.view = 'all';
  const r = rowBySlot(d, slot);
  if (r && r.empty) d.expand = true;
  if (d.view === 'used' && r && r.empty) d.view = 'all';
  d.expand = true;
  d.pendingFocus = slot;
}
export function refreshTable() {
  if (!ctx || !ctx.el.isConnected) return;
  const sl = ctx.el.scrollLeft;
  ctx.d.scrollTop = ctx.el.scrollTop;
  const rowPx = ctx.rowPx;
  mountTable(ctx.el, ctx.d, rowPx);
  ctx.el.scrollLeft = sl;
}
// The whole page scrolls. Once the radio's header has gone, a thin bar and
// the column names stay at the top, over the rows.
const BAR = 40, THEAD = 35;
export function syncStuck(force = false) {
  if (!ctx || !ctx.grid?.isConnected) return;
  const { el, grid } = ctx;
  // A notice in the header above must not push the rows away
  const grew = grid.offsetTop - ctx.gridTop; ctx.gridTop += grew;
  if (grew && el.classList.contains('stuck')) el.scrollTop = Math.max(el.scrollTop + grew, grid.offsetTop - BAR);
  const on = el.scrollTop > 0 && el.scrollTop >= grid.offsetTop - BAR - 1;
  // Room to stay here when a filter leaves few rows
  grid.style.minHeight = on ? `${el.clientHeight - BAR}px` : '';
  if (!force && el.classList.contains('stuck') === on) return;
  el.classList.toggle('stuck', on);
  const bar = el.querySelector('#t-bar'); if (bar) bar.inert = !on;
}
function measure() {
  const tr = ctx.el.querySelector('tbody tr.row, tbody tr.gap');
  if (tr) ctx.rowPx = tr.getBoundingClientRect().height || 35;
  return ctx.rowPx || (document.documentElement.dataset.density === 'compact' ? 28 : 35);
}
// "Every memory" means the ones this view shows: what a filter hides is
// never selected by surprise
const shownKeys = () => ctx.view.filter(x => !x.gap && !x.r.empty).map(x => slotKey(x.r.slot));
function selectShown(d) {
  const keys = shownKeys(), all = keys.length && keys.every(k => d.sel.has(k));
  d.sel.clear();
  if (!all) keys.forEach(k => d.sel.add(k));
}
function syncSelAll() {
  const c = ctx.el.querySelector('.selall'); if (!c) return;
  const keys = shownKeys(), n = keys.filter(k => ctx.d.sel.has(k)).length;
  c.disabled = !keys.length; c.checked = n > 0 && n === keys.length; c.indeterminate = n > 0 && n < keys.length;
}
export function drawRows(force = false, top = null) {
  if (!ctx) return;
  const { el, view } = ctx;
  if (top === null) syncStuck();
  const rowPx = ctx.rowPx || measure();
  const hdr = THEAD;
  const st = (top === null ? el.scrollTop : top) - ctx.grid.offsetTop;
  const start = Math.min(view.length, Math.max(0, Math.floor((st - hdr) / rowPx) - OVERSCAN));
  const end = Math.max(start, Math.min(view.length, Math.ceil((st + el.clientHeight) / rowPx) + OVERSCAN));
  if (!force && start === ctx.range[0] && end === ctx.range[1]) return;
  ctx.range = [start, end];
  const ncol = ctx.cols.length + 3 + (['issues', 'dupes'].includes(ctx.d.view) ? 1 : 0);
  let h = `<tr class="spacer-row" aria-hidden="true"><td colspan="${ncol}" style="height:${start * rowPx}px"></td></tr>`;
  for (let i = start; i < end; i++) h += rowHTML(view[i], i);
  h += `<tr class="spacer-row" aria-hidden="true"><td colspan="${ncol}" style="height:${(view.length - end) * rowPx}px"></td></tr>`;
  if (!ctx.d.sort && !ctx.d.matched) h += `<tr class="newrow" data-act="newmem"><td class="c-gut fz"></td><td class="c-loc fz">${ic('plus', 14)}</td><td colspan="${ncol - 2}">New memory</td></tr>`;
  const tb = el.querySelector('#tb');
  if (tb) tb.innerHTML = h;
  syncSelAll();
  if (!ctx.rowPx && view.length) { measure(); if (Math.abs(ctx.rowPx - rowPx) > 0.5) drawRows(true, top); }
}
function rowHTML(x, vi) {
  const { d, cols } = ctx;
  const ncol = cols.length + 1;
  if (x.gap) {
    return `<tr class="gap" data-gap="${x.from}" data-vi="${vi}"><td class="c-gut fz"></td><td colspan="${ncol + 1}"><div class="gapin">
      <span>${esc(tr(`Empty #${x.from}–#${x.to} · ${x.count} free`))}</span>
      <button data-act="gapadd" data-slot="${x.from}">${ic('plus', 13)} ${esc(tr(`New memory in #${x.from}`))}</button>
      <button data-act="expand">${esc(tr('Show every slot'))}</button></div></td></tr>`;
  }
  const r = x.r, slot = slotKey(r.slot);
  const sel = d.sel.has(slot), cur = d.cur && slotKey(d.cur.slot) === slot;
  const label = r.extd_number || r.number;
  const gut = `<td class="c-gut fz"><div class="gut">
    <button data-act="addbelow" title="Insert a memory below" aria-label="Insert below">${ic('plus', 15)}</button>
    <button class="handle" data-act="handle" title="Drag to move · click for options" aria-label="Options for memory ${esc(label)}">${ic('grip', 15)}</button></div></td>`;
  let v = r.validation || { errors: [], warnings: [] };
  const fit = d.fit && isList(d.id) ? d.fit[slot] : null;
  if (fit && !fit.ok) v = { errors: [`Does not fit ${d.fitRadio || 'your radio'}: ${fit.reason}`], warnings: [] };
  else if (fit) v = { errors: [], warnings: fit.warn ? [fit.warn] : [] };
  const msgs = v.errors.length ? v.errors : v.warnings, kind = v.errors.length ? 'err' : 'warn';
  const vm = msgs.length ? `<button type="button" class="vmark ${kind}" data-act="problem" title="${esc(msgs.join('\n'))}" aria-label="${esc(`${kind === 'err' ? 'Problem' : 'Warning'} in memory ${label}: ${msgs.join('; ')}`)}">${ic(kind, 13)}</button>` : '';
  const loc = `<td class="c-loc fz">${vm}<label class="locbox"><input type="checkbox" data-act="sel" ${sel ? 'checked' : ''} aria-label="Select memory ${esc(label)}"><span class="num">${esc(label)}</span></label></td>`;
  const cls = `row${sel ? ' sel' : ''}${cur ? ' act' : ''}${r.empty ? ' empty' : ''}${r.extd_number ? ' special' : ''}${d.pending.has(slot) ? ' pending' : ''}${fit && !fit.ok ? ' unfit' : ''}`;
  if (r.empty) {
    return `<tr class="${cls}" data-slot="${esc(slot)}" data-vi="${vi}" aria-rowindex="${vi + 1}">${gut}${loc}<td class="ecell${cur ? ' cur' : ''}" data-k="freq" colspan="${ncol}"><span class="ehint">${r.error ? `<span style="color:var(--err)">${esc(r.error)}</span>` : 'Empty · type a frequency'}</span></td></tr>`;
  }
  const errText = v.errors.join(' ').toLowerCase(), warnText = v.warnings.join(' ').toLowerCase();
  let h = `<tr class="${cls}" data-slot="${esc(slot)}" data-vi="${vi}" aria-rowindex="${vi + 1}">${gut}${loc}`;
  for (const c of cols) {
    const iscur = cur && d.cur.k === c.k;
    const imm = r.immutable && r.immutable.includes(c.k === 'tone' ? toneField(r) : c.k);
    const hint = c.k === 'freq' ? /freq|band|range/ : c.k === 'name' ? /name|char/ : c.k === 'mode' ? /mode /i : c.k === 'tmode' || c.k === 'tone' ? /tone|dtcs/ : c.k === 'power' ? /power/ : c.k === 'offset' || c.k === 'duplex' ? /tx|duplex|offset/ : null;
    const ec = hint && hint.test(errText) ? ' err-cell' : hint && hint.test(warnText) ? ' warn-cell' : '';
    h += `<td data-k="${c.k}" class="${c.frozen ? 'fz c-freq ' : ''}${iscur ? 'cur' : ''}${imm ? ' ro' : ''}${ec}">${cellHTML(d, c.k, r)}${c.k === 'freq' && ctx.dup.has(slot) ? `<button type="button" class="dupn" tabindex="-1" data-act="dup" title="${esc(`${tr('Same frequency as')} ${ctx.dup.get(slot).slice(0, 6).map(o => '#' + o.number).join(', ')}`)}" aria-label="${esc(`${tr('Same frequency as')} ${ctx.dup.get(slot).map(o => '#' + o.number).join(', ')}`)}">×${ctx.dup.get(slot).length + 1}</button>` : ''}</td>`;
    if (c.k === 'freq' && d.view === 'dupes') h += dupCell(r, ctx.dup.get(slot));
    if (c.k === 'freq' && d.view === 'issues') h += probCell(v, msgs, kind);
  }
  return h + '<td></td></tr>';
}
// The reason in words (translated here: the translator leaves table cells alone)
function probCell(v, msgs, kind) {
  if (!msgs.length) return '<td class="c-prob"></td>';
  const fx = (v.fixes || [])[0], t = msgs.map(tr);
  return `<td class="c-prob ${kind}"><div class="pw"><span class="pt" title="${esc(t.join('\n'))}">${ic(kind === 'err' ? 'err' : 'warn', 13)}<span>${esc(t.join(' · '))}</span></span>${fx ? `<button type="button" class="btn xs" data-act="fixit" title="${esc(tr(fx.detail || ''))}">${esc(tr(fx.label))}</button>` : ''}</div></td>`;
}

// ---- helpers --------------------------------------------------------------------
const rowEl = slot => ctx && ctx.el.querySelector(`tr.row[data-slot="${CSS.escape(slotKey(slot))}"]`);
const vIndex = slot => ctx ? ctx.view.findIndex(x => !x.gap && slotKey(x.r.slot) === slotKey(slot)) : -1;
function scrollToVi(vi) {
  if (!ctx) return;
  const rowPx = ctx.rowPx || measure();
  const el = ctx.el, top = ctx.grid.offsetTop + THEAD + vi * rowPx, over = BAR + THEAD;
  // Going up to the first memory brings the radio's header back
  if (top < el.scrollTop + over) el.scrollTop = vi ? top - over : 0;
  else if (top + rowPx > el.scrollTop + el.clientHeight) el.scrollTop = top + rowPx - el.clientHeight;
  drawRows();
}
export function focusSlot(slot, k = 'freq') {
  const d = ctx?.d; if (!d) return;
  d.cur = { slot, k };
  const vi = vIndex(slot);
  if (vi >= 0) scrollToVi(vi);
  drawRows(true);
  ctx.el.focus({ preventScroll: true });
}
function selected(d) {
  if (d.sel.size) return [...d.sel].map(s => rowBySlot(d, s)).filter(Boolean);
  if (d.cur) { const r = rowBySlot(d, d.cur.slot); return r ? [r] : []; }
  return [];
}
const numOf = r => r.extd_number || r.number;
function markModified(d) {
  const s = summary(d.id); if (s && !s.modified) { s.modified = true; render('side', 'head'); }
}
async function mutate(d, method, params, opts = {}) {
  try {
    const res = await rpc(method, { doc: d.id, ...params });
    if (opts.reload) await loadDoc(d.id, true); else mergeRows(d, res.rows);
    markModified(d);
    if (opts.after) opts.after(res);
    render('table', 'panel', 'selbar', 'viewbar');
    if (opts.msg) toast(opts.msg(res), { action: { label: 'Undo', run: () => undo(d) } });
    return res;
  } catch (e) { showError(e); refreshTable(); return null; }
}
export async function undo(d) {
  try {
    const res = await rpc('doc.undo', { doc: d.id });
    if (!res.label) return toast('Nothing to undo');
    mergeRows(d, res.rows); markModified(d);
    render('table', 'panel', 'viewbar');
    toast(`Undid “${esc(res.label)}”`, { action: { label: 'Redo', run: () => redo(d) } });
  } catch (e) { showError(e); }
}
export async function redo(d) {
  try {
    const res = await rpc('doc.redo', { doc: d.id });
    if (!res.label) return toast('Nothing to redo');
    mergeRows(d, res.rows); markModified(d);
    render('table', 'panel', 'viewbar');
    toast(`Redid “${esc(res.label)}”`);
  } catch (e) { showError(e); }
}

// ---- editing --------------------------------------------------------------------
const FIELD_NAMES = { duplex: 'duplex', offset: 'offset', tuning_step: 'tuning step', mode: 'mode', rtone: 'tone', tmode: 'tone mode', name: 'name' };
function fmtAuto(a) {
  const v = x => a.field === 'offset' ? mhz(x) + ' MHz' : a.field === 'duplex' ? (DUPLEX_LABEL[x] ?? x) : x;
  return `${FIELD_NAMES[a.field] || a.field} ${v(a.to)}`;
}
export async function commitEdit(d, slot, patch, opts = {}) {
  const k = slotKey(slot);
  // Say plainly which bands the radio covers instead of the driver's message
  const bands = d.features?.valid_bands || [];
  if (patch.freq && bands.length && !bands.some(([a, b]) => patch.freq >= a && patch.freq < b)) {
    const s = summary(d.id);
    toast(`${ic('err', 14)} ${esc(`${s ? s.model : 'This radio'} does not tune to ${mhz(patch.freq)} MHz.`)} ${esc(`It covers ${bandsText(bands)}.`)}`, { kind: 'err', scope: 'cell', ms: 9000 });
    render('table');
    return null;
  }
  d.pending.add(k); drawRows(true);
  try {
    const res = await rpc('memory.set', { doc: d.id, number: slot, patch, ...(opts.auto === false ? { auto: false } : {}) });
    mergeRows(d, [res.row]);
    d.pending.delete(k);
    if (res.rejected) {
      // Drivers often report the same frequency twice (receive and transmit)
      const seen = new Set(), errs = res.errors.filter(m => { const f = (m.match(/\d+\.\d+/) || [m])[0]; if (seen.has(f)) return false; seen.add(f); return true; });
      const fx = (res.fixes || [])[0];
      toast(`${ic('err', 14)} <b>${esc('Not saved:')}</b><br>${errs.map(m => esc(tr(m))).join('<br>')}`, { kind: 'err', scope: 'cell', ms: fx ? 15000 : 9000, ...(fx ? { action: { label: fx.label, run: () => commitEdit(d, slot, { ...patch, ...fx.patch }) } } : {}) });
    } else {
      markModified(d);
      if (patch.freq) {
        const me = rowBySlot(d, slot), twins = dupes(d).get(k);
        if (me && twins) toast(`${ic('copy', 14)} ${esc(`${mhz(me.freq)} MHz ${tr('is already in')} ${twins.slice(0, 3).map(o => dupText(me, o)).join(', ')}${twins.length > 3 ? '…' : ''}`)}`, { kind: 'warn', scope: 'cell', ms: 9000, action: { label: tr('Show them'), run: () => { d.view = 'dupes'; d.sort = null; render('viewbar', 'table'); } } });
      }
      if (res.auto.length) toast(`${ic('bolt', 14)} Automatic edits: ${esc(res.auto.map(fmtAuto).join(', '))}`, { action: { label: 'Undo', run: () => undo(d) } });
      if (patch.name !== undefined && (res.row.name || '').trimEnd() !== String(patch.name).trimEnd()) toast(`${ic('warn', 14)} ${esc(`Saved as "${(res.row.name || '').trimEnd()}": the radio limits the length or the characters of names.`)}`, { kind: 'warn', ms: 9000 });
      if (res.warnings.length) toast(`${ic('warn', 14)} ${esc(res.warnings.map(tr).join('; '))}`, { kind: 'warn' });
    }
    render('table', 'panel', 'viewbar');
    return res;
  } catch (e) {
    d.pending.delete(k); showError(e); render('table'); return null;
  }
}

// What is wrong with a memory, and the fix when there is a sure one
function problemMenu(anchor, d, r) {
  const v = r.validation || { errors: [], warnings: [] };
  const items = [...v.errors.map(m => ({ h: m })), ...v.warnings.map(m => ({ h: m }))];
  for (const f of v.fixes || []) items.push({ l: `${tr(f.label)}${f.detail ? ` (${tr(f.detail)})` : ''}`, icon: 'check', run: () => commitEdit(d, r.slot, f.patch, { auto: false }) });
  if (d.view !== 'issues') items.push({ sep: 1 }, { l: 'Show every memory to fix', icon: 'warn', run: () => { d.view = 'issues'; render('viewbar', 'table'); } });
  showMenu(anchor, items);
}

// "7/12" while typing a name, so the radio's limit is never a surprise
export function nameCounter(inp, box) {
  const max = inp.maxLength; if (max < 1) return;
  const el = document.createElement('span');
  el.className = 'name-n mono'; el.setAttribute('aria-hidden', 'true'); box.appendChild(el);
  const upd = () => { const n = inp.value.length; el.textContent = `${n}/${max}`; el.classList.toggle('full', n >= max); };
  inp.addEventListener('input', () => { upd(); if (inp.value.length >= max) announce(`Limit reached: ${max} characters`); });
  upd();
}

function startEdit(slot, k, initial = null) {
  const d = ctx.d, r = rowBySlot(d, slot);
  if (!r) return;
  if (summary(d.id)?.readonly) return toast(summary(d.id).stock ? 'This ready-made list is read-only. Copy rows into a radio, or save it as your own list (button at the top) to change it.' : 'These are search results (read-only). Select rows and copy them into a radio.');
  const col = ctx.cols.find(c => c.k === k) || { k: 'freq', type: 'freq' };
  if (r.empty && k !== 'freq') k = 'freq';
  const fieldForImm = k === 'tone' ? toneField(r) : k;
  if (!r.empty && r.immutable?.includes(fieldForImm)) return toast('This field is fixed by the radio for this memory');
  d.cur = { slot, k };
  const td = rowEl(slot)?.querySelector(`td[data-k="${k}"]`);
  if (!td) return;
  let type = r.empty ? 'freq' : col.type;
  if (type === 'tone') {
    const tf = toneField(r);
    if (!tf) return toast('Choose a tone mode first');
    return pick(td, d, r, tf);
  }
  if (type === 'choice') return pick(td, d, r, k);
  const val = r.empty ? '' : k.startsWith('x:') ? (r.extra[k.slice(2)]?.value ?? '') : ['freq', 'offset', 'tx_freq'].includes(k) ? mhz(k === 'offset' && r.duplex === 'split' ? r.offset : r[k]) : (r[k] ?? '');
  td.classList.add('editing');
  const mono = type === 'freq';
  td.innerHTML = `<input class="cell-in${mono ? ' mono' : ''}" aria-label="${esc(col.l || k)}" ${k === 'name' ? `maxlength="${Math.max(d.features.valid_name_length, 1)}"` : ''} spellcheck="false">`;
  const inp = td.firstElementChild;
  inp.value = initial !== null ? initial : val;
  if (r.empty) inp.placeholder = 'MHz, e.g. 145.500';
  if (r.empty) inp.style.maxWidth = '220px';
  if (k === 'name') nameCounter(inp, td);
  inp.focus({ preventScroll: true });
  if (initial === null) inp.select(); else inp.setSelectionRange(inp.value.length, inp.value.length);
  let done = false;
  const finish = async (save, move) => {
    if (done) return; done = true;
    if (save && inp.value !== String(val)) {
      let patch;
      if (mono) {
        const hz = parseMHz(inp.value);
        if (hz === null && !r.empty) { save = false; }
        else if (Number.isNaN(hz) || hz === null) { toast('Enter a frequency in MHz, like 145.500', { kind: 'err' }); refreshTable(); ctx.el.focus(); return; }
        else patch = { [k]: hz };
      } else if (k.startsWith('x:')) patch = { extra: { [k.slice(2)]: inp.value } };
      else patch = { [k]: inp.value };
      if (patch) await commitEdit(d, slot, patch);
    } else render('table');
    ctx.el.focus({ preventScroll: true });
    if (move) moveCursor(move[0], move[1], move[2]);
  };
  inp.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); finish(true, [1, 0]); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    else if (e.key === 'Tab') { e.preventDefault(); finish(true, [0, e.shiftKey ? -1 : 1, true]); }
  });
  inp.addEventListener('blur', () => finish(true));
}

function pick(td, d, r, k) {
  const opts = optionsFor(d, k, r);
  const cur = k.startsWith('x:') ? r.extra[k.slice(2)]?.value : r[k];
  showMenu(td, opts.map(o => ({
    html: o.p ? pill(o.p) : esc(o.l), chk: String(o.v) === String(cur),
    run: () => commitEdit(d, r.slot, k.startsWith('x:') ? { extra: { [k.slice(2)]: o.v } } : { [k]: o.v }).then(() => ctx.el.focus({ preventScroll: true })),
  })), { filter: opts.length > 12, onClose: () => ctx && ctx.el.focus({ preventScroll: true }) });
}

// ---- cursor & selection --------------------------------------------------------------
function moveCursor(dr, dc, edit = false) {
  const d = ctx.d;
  if (!d.cur) { const f = ctx.view.find(x => !x.gap); if (f) focusSlot(f.r.slot); return; }
  let vi = vIndex(d.cur.slot);
  const keys = ctx.cols.map(c => c.k);
  let ci = Math.max(0, keys.indexOf(d.cur.k));
  if (dc) {
    ci += dc;
    if (ci >= keys.length) { ci = 0; dr = 1; } else if (ci < 0) { ci = keys.length - 1; dr = -1; }
  }
  if (dr) {
    let n = vi;
    do { n += dr; } while (n >= 0 && n < ctx.view.length && ctx.view[n].gap);
    if (n >= 0 && n < ctx.view.length) vi = n;
  }
  const x = ctx.view[vi];
  if (!x || x.gap) return;
  d.cur = { slot: x.r.slot, k: keys[ci] };
  scrollToVi(vi); drawRows(true);
  if (edit) startEdit(x.r.slot, keys[ci]);
}
function selectRange(d, a, b) {
  const ia = vIndex(a), ib = vIndex(b);
  if (ia < 0 || ib < 0) return;
  for (let i = Math.min(ia, ib); i <= Math.max(ia, ib); i++) { const x = ctx.view[i]; if (!x.gap && !x.r.empty) d.sel.add(slotKey(x.r.slot)); }
}

// ---- row operations --------------------------------------------------------------------
export async function insertAt(d, slot) {
  const r = rowBySlot(d, slot);
  if (r && r.empty) { d.expand = true; refreshTable(); return focusSlot(slot) || startEdit(slot, 'freq'); }
  const res = await mutate(d, 'memory.insert', { at: slot });
  if (res) { d.expand = d.view === 'all' ? true : d.expand; refreshTable(); focusSlot(slot); startEdit(slot, 'freq'); }
}
export async function deleteRows(d, rows, mode = 'clear') {
  const nums = rows.filter(r => !r.empty || mode !== 'clear').map(numOf);
  if (!nums.length) return;
  const labels = { clear: '', block: ' and shifted the block up', all: ' and shifted everything up' };
  await mutate(d, 'memory.delete', { numbers: nums, mode }, { msg: () => `Deleted ${nums.length} ${nums.length > 1 ? 'memories' : 'memory'}${labels[mode]}` });
  d.sel.clear();
}
export async function moveRows(d, rows, to) {
  if (d.sort || d.view === 'dupes') return toast('Moving is paused while the view is sorted. Clear the sort first.', { kind: 'warn' });
  const nums = rows.filter(r => !r.extd_number).map(r => r.number);
  if (!nums.length) return;
  await mutate(d, 'memory.move', { numbers: nums, to }, {
    after: res => { d.sel = new Set(res.moved_to.map(String)); if (res.moved_to.length) d.cur = { slot: res.moved_to[0], k: d.cur?.k || 'freq' }; },
    msg: res => res.moved_to.length === 1 ? `Moved to #${res.moved_to[0]}` : `Moved ${res.moved_to.length} memories to #${res.moved_to[0]}–#${res.moved_to.at(-1)}`,
  });
}
export async function copyRows(d, rows, opts = {}) {
  if (!rows.length) return;
  try {
    const res = await rpc('memory.copy', { doc: d.id, numbers: rows.map(numOf), portable: !!opts.portable, cut: !!opts.cut });
    try { if (res.text) await navigator.clipboard.writeText(res.text); } catch { /* clipboard blocked */ }
    if (opts.cut) { mergeRows(d, res.rows); markModified(d); render('table', 'viewbar'); }
    toast(opts.portable ? 'Copied in portable format. Paste it into any radio.' : `${opts.cut ? 'Cut' : 'Copied'} ${res.count} ${res.count > 1 ? 'memories' : 'memory'}`);
  } catch (e) { showError(e); }
}
export async function pasteAt(d, slot) {
  let text = null;
  try { text = await navigator.clipboard.readText(); } catch { /* not allowed */ }
  const res = await mutate(d, 'memory.paste', { at: slot, text }, { msg: r => `Pasted ${r.pasted.length} into #${slot}` });
  if (res && res.problems.length) toast(`${ic('warn', 14)} ${esc(res.problems.slice(0, 3).join('; '))}${res.problems.length > 3 ? '…' : ''}`, { kind: 'warn' });
}
export async function sortRows(d, rows, key, reverse = false) {
  const nums = rows.filter(r => !r.extd_number).map(r => r.number);
  await mutate(d, 'memory.sort', { numbers: nums, key, reverse }, { msg: () => `Renumbered ${nums.length} memories by ${key}` });
  d.sort = null;
}
export async function clusterRows(d, rows) {
  const nums = rows.filter(r => !r.extd_number).map(r => r.number);
  if (nums.length < 2) return;
  const lo = Math.min(...nums), hi = Math.max(...nums);
  const all = d.rows.filter(r => !r.extd_number && r.number >= lo && r.number <= hi).map(r => r.number);
  await mutate(d, 'memory.arrange', { numbers: all }, { msg: () => 'Clustered memories together' });
}
// Bulk edit: the same value for one or more fields of every selected memory.
// Each field starts at "keep as it is"; a field whose value is the same in
// every selected memory shows that value as a hint.
export async function bulkEdit(d, rows) {
  rows = rows.filter(r => !r.empty);
  if (rows.length < 2) return toast('Select two or more memories to edit them together');
  const cols = columns(d).filter(c => c.type === 'choice' && !c.extra);
  const fields = cols.map(c => {
    const opts = optionsFor(d, c.k, rows[0]);
    const vals = new Set(rows.map(r => String(r[c.k] ?? '')));
    const same = vals.size === 1 ? opts.find(o => String(o.v) === [...vals][0]) : null;
    return { c, opts, same };
  }).filter(f => f.opts.length > 1);
  if (!fields.length) return toast('Nothing to edit together for this radio');
  const patch = await modal(`<div class="modal-h"><h2>Edit ${rows.length} memories</h2><p>Choose a new value only for what you want to change. The rest stays as it is in each memory.</p></div>
    <div class="modal-b">${fields.map((f, i) => `<div class="field"><label for="be-${i}">${esc(f.c.l)}</label><select id="be-${i}" data-i="${i}">
      <option value="">${f.same ? `Keep (all: ${esc(String(f.same.l))})` : 'Keep (different values)'}</option>${f.opts.map((o, j) => `<option value="${j}">${esc(String(o.l))}</option>`).join('')}</select></div>`).join('')}</div>
    <div class="modal-f"><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-ok>Apply to ${rows.length}</button></div>`,
  (el, done) => {
    el.querySelector('[data-x]').onclick = () => done(null);
    el.querySelector('[data-ok]').onclick = () => {
      const p = {};
      el.querySelectorAll('select[data-i]').forEach(s => { if (s.value !== '') { const f = fields[+s.dataset.i]; p[f.c.k] = f.opts[+s.value].v; } });
      done(p);
    };
  });
  if (!patch || !Object.keys(patch).length) return;
  const res = await mutate(d, 'memory.set_many', { numbers: rows.map(numOf), patch },
    { msg: r => `Changed ${r.rows.length} ${r.rows.length === 1 ? 'memory' : 'memories'}` });
  if (res && res.rejected.length) toast(`${ic('warn', 14)} ${esc(`${res.rejected.length} not changed:`)} ${esc(res.rejected.slice(0, 3).map(x => `#${x.number} ${x.error}`).join('; '))}${res.rejected.length > 3 ? '…' : ''}`, { kind: 'warn', ms: 9000 });
}
async function duplicate(d, r) {
  try {
    await rpc('memory.copy', { doc: d.id, numbers: [numOf(r)] });
    const next = r.number + 1;
    const nr = rowBySlot(d, next);
    if (nr && !nr.empty) await rpc('memory.insert', { doc: d.id, at: next });
    await mutate(d, 'memory.paste', { at: next }, { reload: true, msg: () => `Duplicated into #${next}` });
  } catch (e) { showError(e); }
}

export function rowMenu(anchor, d, r) {
  const rows = d.sel.has(slotKey(r.slot)) && d.sel.size > 1 ? selected(d) : [r];
  const many = rows.length > 1;
  const label = many ? `${rows.length} memories` : `Memory #${numOf(r)}${r.name ? ' · ' + r.name : ''}`;
  const special = !!r.extd_number;
  const extra = extraItems(d, r, rows);
  if (summary(d.id)?.readonly) {
    return showMenu(anchor, [{ h: label }, ...extra,
      { l: 'Open details', icon: 'open', k: 'Space', disabled: many || r.empty, run: () => openDetail(d, r) },
      { l: 'Copy', icon: 'copy', k: 'Ctrl C', disabled: rows.every(x => x.empty), run: () => copyRows(d, rows) },
      { l: 'Copy portable (for another radio)', icon: 'copy', disabled: r.empty, run: () => copyRows(d, [r], { portable: true }) }],
    { onClose: () => ctx && ctx.el.focus({ preventScroll: true }) });
  }
  showMenu(anchor, [
    { h: label },
    many ? { l: `Edit ${rows.length} together…`, icon: 'sliders', run: () => bulkEdit(d, rows) } : { l: 'Open details', icon: 'open', k: 'Space', run: () => openDetail(d, r) },
    { l: 'Insert empty slot above', icon: 'aup', disabled: special, run: () => mutate(d, 'memory.insert', { at: r.number }, { msg: () => `Inserted an empty slot at #${r.number}` }) },
    { l: 'Insert empty slot below', icon: 'adown', disabled: special, run: () => insertAt(d, r.number + 1) },
    { l: 'Duplicate', icon: 'dup', disabled: many || r.empty || special, run: () => duplicate(d, r) },
    { sep: 1 },
    { l: 'Cut', icon: 'cut', k: 'Ctrl X', disabled: rows.every(x => x.empty), run: () => copyRows(d, rows, { cut: true }) },
    { l: 'Copy', icon: 'copy', k: 'Ctrl C', disabled: rows.every(x => x.empty), run: () => copyRows(d, rows) },
    { l: 'Copy portable (for another radio)', icon: 'copy', disabled: r.empty, run: () => copyRows(d, [r], { portable: true }) },
    { l: 'Paste here', icon: 'paste', k: 'Ctrl V', run: () => pasteAt(d, numOf(r)) },
    { sep: 1 },
    { l: 'Move up', icon: 'aup', k: 'Ctrl ↑', disabled: special, run: () => moveRows(d, rows, Math.min(...rows.map(x => x.number)) - 1) },
    { l: 'Move down', icon: 'adown', k: 'Ctrl ↓', disabled: special, run: () => moveRows(d, rows, Math.max(...rows.map(x => x.number)) + 2) },
    ...(many ? [{ l: 'Renumber by frequency', icon: 'sort', run: () => sortRows(d, rows, 'freq') }, { l: 'Renumber by name', icon: 'sort', run: () => sortRows(d, rows, 'name') }, { l: 'Cluster together', icon: 'rows', run: () => clusterRows(d, rows) }] : []),
    { sep: 1 },
    { l: 'Delete', icon: 'trash', k: 'Del', danger: 1, disabled: rows.every(x => x.empty), run: () => deleteRows(d, rows) },
    { l: 'Delete and shift block up', icon: 'trash', danger: 1, disabled: special, run: () => deleteRows(d, rows, 'block') },
    { l: 'Delete and shift all up', icon: 'trash', danger: 1, disabled: special, run: () => deleteRows(d, rows, 'all') },
    ...(extra.length ? [{ sep: 1 }, ...extra] : []),
  ], { onClose: () => ctx && ctx.el.focus({ preventScroll: true }) });
}
let extraItems = () => [];
export function setExtraRowItems(fn) { extraItems = fn; }
let openDetailFn = () => {};
export function setDetailOpener(fn) { openDetailFn = fn; }
function openDetail(d, r) { openDetailFn(d, r); }

// ---- events -------------------------------------------------------------------------
export function initTableEvents() {
  const main = $('#main');
  main.addEventListener('scroll', e => {
    if (e.target.classList?.contains('tscroll') && ctx) { ctx.d.scrollTop = e.target.scrollTop; drawRows(); }
  }, true);
  addEventListener('resize', () => { if (ctx?.el.isConnected) drawRows(); });

  main.addEventListener('click', e => {
    if (!ctx || !e.target.closest('.t-grid')) return;
    const d = ctx.d;
    if (e.target.closest('.selall')) { selectShown(d); render('table', 'selbar'); return; }
    const th = e.target.closest('th[data-sort]');
    if (th && !e.target.closest('[data-resize]')) {
      const k = th.dataset.sort;
      d.sort = d.sort?.k === k ? (d.sort.dir > 0 ? { k, dir: -1 } : null) : { k, dir: 1 };
      render('viewbar', 'table'); return;
    }
    const act = e.target.closest('[data-act]');
    const tr = e.target.closest('tr.row');
    const r = tr && rowBySlot(d, tr.dataset.slot);
    if (act) {
      const a = act.dataset.act;
      if (a === 'sel' && r) {
        e.stopPropagation();
        const k = slotKey(r.slot);
        if (e.shiftKey && d.anchor) selectRange(d, d.anchor, r.slot);
        else { d.sel.has(k) ? d.sel.delete(k) : d.sel.add(k); d.anchor = r.slot; }
        render('table', 'selbar'); return;
      }
      if (a === 'handle' && r) return rowMenu(act, d, r);
      if (a === 'dup' && r) { e.stopPropagation(); return dupMenu(act, d, r); }
      if (a === 'problem' && r) { e.stopPropagation(); return problemMenu(act, d, r); }
      if (a === 'fixit' && r) { e.stopPropagation(); const f = (r.validation?.fixes || [])[0]; if (f) commitEdit(d, r.slot, f.patch, { auto: false }); return; }
      if (a === 'addbelow' && r) return insertAt(d, r.extd_number ? r.number : r.number + 1);
      if (a === 'gapadd') { d.expand = true; refreshTable(); const s = +act.dataset.slot; focusSlot(s); return startEdit(s, 'freq'); }
      if (a === 'expand') { d.expand = true; refreshTable(); return; }
      if (a === 'newmem') {
        const lo = d.features.memory_bounds[0];
        const empty = d.rows.find(x => x.empty && !x.extd_number && (x.number >= lo));
        if (!empty) return toast('Every memory is in use', { kind: 'err' });
        d.expand = true; refreshTable(); focusSlot(empty.slot); return startEdit(empty.slot, 'freq');
      }
      return;
    }
    const td = e.target.closest('td[data-k]');
    if (!td || !r || td.classList.contains('editing')) return;
    const k = td.dataset.k;
    const wasCur = d.cur && slotKey(d.cur.slot) === slotKey(r.slot) && d.cur.k === k;
    if (e.shiftKey && d.cur) { d.sel.clear(); selectRange(d, d.cur.slot, r.slot); render('selbar'); drawRows(true); return; }
    if (e.ctrlKey || e.metaKey) { const s = slotKey(r.slot); d.sel.has(s) ? d.sel.delete(s) : d.sel.add(s); d.anchor = r.slot; render('selbar'); drawRows(true); return; }
    if (d.sel.size) { d.sel.clear(); render('selbar'); }
    d.cur = { slot: r.slot, k }; d.anchor = r.slot;
    drawRows(true);
    ctx.el.focus({ preventScroll: true });
    if (wasCur || r.empty) startEdit(r.slot, k);
  });
  main.addEventListener('dblclick', e => {
    if (!ctx) return;
    const td = e.target.closest('.t-grid td[data-k]'); const tr = td && td.closest('tr.row');
    if (td && tr) startEdit(tr.dataset.slot, td.dataset.k);
  });
  main.addEventListener('contextmenu', e => {
    if (!ctx) return;
    const tr = e.target.closest('.t-grid tr.row');
    if (!tr) return;
    e.preventDefault();
    const r = rowBySlot(ctx.d, tr.dataset.slot);
    if (!ctx.d.sel.has(slotKey(r.slot))) { ctx.d.sel.clear(); render('selbar'); }
    ctx.d.cur = { slot: r.slot, k: e.target.closest('td[data-k]')?.dataset.k || 'freq' };
    drawRows(true);
    rowMenu({ left: e.clientX, top: e.clientY, bottom: e.clientY }, ctx.d, r);
  });

  // column resize
  main.addEventListener('mousedown', e => {
    const rs = e.target.closest('[data-resize]');
    if (!rs || !ctx) return;
    e.preventDefault(); e.stopPropagation();
    const k = rs.dataset.resize, col = ctx.el.querySelector(`col[data-k="${k}"]`);
    const x0 = e.clientX, w0 = col.getBoundingClientRect().width || 100;
    const mv = ev => { col.style.width = Math.max(50, w0 + ev.clientX - x0) + 'px'; };
    const up = ev => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); widths[k] = Math.max(50, Math.round(w0 + ev.clientX - x0)); storage.set('colWidths', widths); refreshTable(); };
    document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
  });

  // keyboard (spreadsheet-style)
  main.addEventListener('keydown', e => {
    if (!ctx || !e.target.classList?.contains('tscroll')) return;
    if (menuOpen()) return;
    const d = ctx.d, mod = e.ctrlKey || e.metaKey;
    const cur = d.cur && rowBySlot(d, d.cur.slot);
    const keyMap = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] };
    if (keyMap[e.key] && !mod) {
      e.preventDefault();
      const prev = d.cur?.slot;
      moveCursor(...keyMap[e.key]);
      if (e.shiftKey && prev !== undefined && d.cur) { if (!d.anchor) d.anchor = prev; d.sel.clear(); selectRange(d, d.anchor, d.cur.slot); render('selbar'); drawRows(true); }
      return;
    }
    if (mod && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const rows = selected(d).filter(x => !x.extd_number);
      if (!rows.length) return;
      const nums = rows.map(x => x.number);
      moveRows(d, rows, e.key === 'ArrowUp' ? Math.min(...nums) - 1 : Math.max(...nums) + 2).then(() => { if (d.cur) scrollToVi(vIndex(d.cur.slot)); });
      return;
    }
    if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); moveCursor((e.key === 'PageDown' ? 1 : -1) * Math.max(1, Math.floor((ctx.el.clientHeight - BAR - THEAD) / (ctx.rowPx || 35)) - 1), 0); return; }
    if (e.key === 'Home' && mod) { e.preventDefault(); const f = ctx.view.find(x => !x.gap); f && focusSlot(f.r.slot, d.cur?.k); return; }
    if (e.key === 'End' && mod) { e.preventDefault(); const f = [...ctx.view].reverse().find(x => !x.gap); f && focusSlot(f.r.slot, d.cur?.k); return; }
    if (!cur) return;
    if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); startEdit(cur.slot, d.cur.k); return; }
    if (e.key === ' ' && !mod) { e.preventDefault(); openDetail(d, cur); return; }
    if (e.key === 'Tab') { e.preventDefault(); moveCursor(0, e.shiftKey ? -1 : 1); return; }
    if (e.key === 'Delete' || (e.key === 'Backspace' && mod)) { e.preventDefault(); deleteRows(d, selected(d), e.shiftKey ? 'block' : 'clear'); return; }
    if (mod && e.key.toLowerCase() === 'c') { e.preventDefault(); copyRows(d, selected(d)); return; }
    if (mod && e.key.toLowerCase() === 'x') { e.preventDefault(); copyRows(d, selected(d), { cut: true }); return; }
    if (mod && e.key.toLowerCase() === 'v') { e.preventDefault(); pasteAt(d, numOf(cur)); return; }
    if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); d.sel.clear(); shownKeys().forEach(k => d.sel.add(k)); render('selbar'); drawRows(true); return; }
    if (e.key === 'Escape') { if (d.sel.size) { d.sel.clear(); render('selbar'); drawRows(true); } return; }
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); const td = rowEl(cur.slot)?.querySelector('td.cur') || rowEl(cur.slot); td && rowMenu(td, d, cur); return; }
    if (e.key.length === 1 && !mod && !e.altKey) {
      const col = ctx.cols.find(c => c.k === d.cur.k);
      if (cur.empty || (col && ['freq', 'text', 'xtext'].includes(col.type))) { e.preventDefault(); startEdit(cur.slot, cur.empty ? 'freq' : d.cur.k, e.key); }
      else if (col) { e.preventDefault(); startEdit(cur.slot, d.cur.k); }
    }
  });

  // drag and drop (rows and library entries)
  let drag = null;
  document.addEventListener('mousedown', e => { const h = e.target.closest('.t-grid .handle'); if (h) h.closest('tr').draggable = true; });
  document.addEventListener('mouseup', () => setTimeout(() => { if (!drag) $$('tr[draggable="true"]').forEach(t => { t.draggable = false; }); }, 0));
  document.addEventListener('dragstart', e => {
    const tr = e.target.closest?.('.t-grid tr.row');
    const li = e.target.closest?.('.lib-item');
    if (tr && tr.draggable && ctx) {
      const d = ctx.d, r = rowBySlot(d, tr.dataset.slot);
      if (!r || r.empty || r.extd_number) { e.preventDefault(); return; }
      const rows = d.sel.has(slotKey(r.slot)) ? selected(d).filter(x => !x.extd_number) : [r];
      drag = { t: 'rows', rows };
      e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'chirp-rows');
      setTimeout(() => rows.forEach(x => rowEl(x.slot)?.classList.add('drag-src')));
    } else if (li && li.draggable) {
      const ids = S.lib.sel.has(li.dataset.id) ? [...S.lib.sel] : [li.dataset.id];
      drag = { t: 'lib', ids };
      e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', 'chirp-lib');
    }
  });
  const clearDrop = () => $$('.drop-above,.drop-below').forEach(x => x.classList.remove('drop-above', 'drop-below'));
  let autoScroll = null;
  document.addEventListener('dragover', e => {
    if (!drag || !ctx) return;
    const sc = e.target.closest?.('.tscroll');
    clearInterval(autoScroll); autoScroll = null;
    if (!sc) { clearDrop(); return; }
    const b = sc.getBoundingClientRect();
    if (e.clientY < b.top + BAR + THEAD + 15) autoScroll = setInterval(() => { sc.scrollTop -= 18; drawRows(); }, 30);
    else if (e.clientY > b.bottom - 40) autoScroll = setInterval(() => { sc.scrollTop += 18; drawRows(); }, 30);
    const tr = e.target.closest('tr.row, tr.gap');
    clearDrop();
    if (!tr) return;
    e.preventDefault();
    const rb = tr.getBoundingClientRect();
    const empty = tr.classList.contains('gap') || tr.classList.contains('empty');
    tr.classList.add(empty && drag.t === 'lib' ? 'drop-above' : (tr.classList.contains('gap') || e.clientY < rb.top + rb.height / 2 ? 'drop-above' : 'drop-below'));
  });
  document.addEventListener('drop', e => {
    clearInterval(autoScroll); autoScroll = null;
    if (!drag || !ctx) return;
    const tr = e.target.closest?.('.t-grid tr.row, .t-grid tr.gap');
    const dd = drag; drag = null;
    if (!tr) { clearDrop(); return; }
    e.preventDefault();
    const above = tr.classList.contains('drop-above');
    clearDrop();
    const d = ctx.d;
    let to, emptyTarget = false;
    if (tr.classList.contains('gap')) { to = +tr.dataset.gap; emptyTarget = true; }
    else { const r = rowBySlot(d, tr.dataset.slot); if (r.extd_number) return; to = r.number + (above ? 0 : 1); emptyTarget = r.empty; if (r.empty) to = r.number; }
    if (dd.t === 'rows') moveRows(d, dd.rows, to);
    else libDropFn(d, dd.ids, to, emptyTarget);
  });
  document.addEventListener('dragend', () => { drag = null; clearInterval(autoScroll); clearDrop(); $$('.drag-src').forEach(x => x.classList.remove('drag-src')); $$('tr[draggable="true"]').forEach(t => { t.draggable = false; }); });
}
let libDropFn = () => {};
export function setLibDrop(fn) { libDropFn = fn; }
export const tableCtx = () => ctx;
export { selected, startEdit, numOf, mutate };
