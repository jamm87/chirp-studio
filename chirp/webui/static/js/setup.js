// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Interface setup: how much the screen shows (Simple or Pro),
// which blocks the sidebar has, and the visual style. Shown on first run and
// any time from "Interface" at the bottom of the sidebar. None of the levels
// costs anything; they only change how much is on screen.
import { S, pref, setPref, render } from './store.js';
import { esc, ic } from './util.js';
import { modal } from './ui.js';

// Two levels. 'standard' (an earlier middle level) now means Pro, so older
// settings and atLeast('standard') checks keep working.
export const LEVELS = ['simple', 'pro'];
const RANK = { simple: 0, standard: 1, pro: 1 };
export const uiLevel = () => { const v = pref('ui_level', 'pro'); return v === 'simple' ? 'simple' : 'pro'; };
export const atLeast = l => RANK[uiLevel()] >= (RANK[l] ?? 1);
const BLOCK_DEFAULTS = { lib: true, src: true, stock: true, recent: true, search: true };
export const block = k => { const b = pref('ui_blocks', null) || {}; return b[k] ?? BLOCK_DEFAULTS[k] ?? true; };
// Two styles: the default one and high contrast. Older saved choices
// ('notion', 'mono') are the default one now.
export const uiStyle = () => pref('ui_style', 'default') === 'contrast' ? 'contrast' : 'default';

// Columns a Simple view leaves out (the memory keeps them; Pro and
// Pro shows them)
export const SIMPLE_HIDDEN_COLS = new Set(['rtone', 'ctone', 'dtcs', 'rx_dtcs', 'dtcs_polarity', 'cross_mode', 'tuning_step', 'skip']);

export function applyInterface(level = uiLevel(), style = uiStyle()) {
  const r = document.documentElement;
  r.dataset.level = level;
  if (style !== 'contrast') delete r.dataset.style; else r.dataset.style = style;
}

const LEVEL_INFO = {
  simple: ['Simple', 'Just your radios: see what they hold, name the frequencies and let the databases suggest names. The essential columns only.'],
  pro: ['Pro', 'Everything: your frequency lists and library, public databases, ready-made lists, banks, band plan and automatic edits, every tone field and the developer tools.'],
};
const STYLE_INFO = {
  default: ['Default', 'Soft greys and an amber accent, like a radio display.'],
  contrast: ['High contrast', 'Black text, strong borders and a thicker focus ring.'],
};
const BLOCKS = [['lib', 'Frequency library', 'book'], ['src', 'Public databases', 'globe'], ['stock', 'Ready-made lists', 'box'], ['recent', 'Recent files', 'clock'], ['search', 'Search box in the top bar (Ctrl K always works)', 'search']];

// Show a choice on the page behind the dialog without saving it yet
function preview(c, blocks) {
  if (S.state) {
    S.state.prefs.ui_level = c.level; S.state.prefs.ui_style = c.style;
    if (blocks) S.state.prefs.ui_blocks = blocks;
  }
  applyInterface(c.level, c.style);
  render('top', 'side', 'main');
}

export async function setupDialog(first = false) {
  const before = { level: uiLevel(), style: uiStyle(), blocks: pref('ui_blocks', null) };
  const card = (name, key, [t, d], on) => `<label class="setup-card${on ? ' on' : ''}"><input type="radio" name="${name}" value="${key}"${on ? ' checked' : ''}><b>${esc(t)}</b><small>${esc(d)}</small></label>`;
  const res = await modal(`<div class="modal-h"><h2>${first ? 'Welcome to CHIRP Studio' : 'Interface'}</h2><p>Choose what you want to see. You can change it any time from <b>Interface</b>, at the bottom left.</p></div>
    <div class="modal-b">
      <p class="p-sec">How much to show</p>
      <div class="setup-grid two">${LEVELS.map(k => card('lvl', k, LEVEL_INFO[k], k === before.level)).join('')}</div>
      <p class="faint" style="font-size:12.5px;margin:6px 0 0">None of these costs anything: they only change how much the screen shows. Your memories keep every field either way.</p>
      <p class="p-sec">In the sidebar</p>
      <div class="setup-blocks">${BLOCKS.map(([k, l, i]) => `<label class="id-opt"><input type="checkbox" data-block="${k}"${block(k) ? ' checked' : ''}>${ic(i, 15)}<span>${esc(l)}</span></label>`).join('')}</div>
      <p class="p-sec">Style</p>
      <div class="setup-grid two">${Object.keys(STYLE_INFO).map(k => card('sty', k, STYLE_INFO[k], k === before.style)).join('')}</div>
      ${first ? `<label class="id-opt" style="margin-top:10px"><input type="checkbox" data-loc checked>${ic('pin', 15)}<span>${esc('Set my location next, so public databases search around me')}</span></label>` : ''}
    </div>
    <div class="modal-f">${first ? '<button class="btn ghost" data-skip>Skip, use Pro</button>' : '<button class="btn ghost" data-x>Cancel</button>'}<button class="btn primary" data-ok>${first ? 'Start' : 'Save'}</button></div>`,
  (el, done) => {
    // Preview: the page behind changes as you pick
    const cur = () => ({ level: el.querySelector('[name=lvl]:checked').value, style: el.querySelector('[name=sty]:checked').value });
    el.addEventListener('change', e => {
      if (e.target.name === 'lvl' || e.target.name === 'sty') {
        el.querySelectorAll(`[name=${e.target.name}]`).forEach(x => x.closest('.setup-card').classList.toggle('on', x.checked));
        preview(cur(), null);
      }
      if (e.target.dataset.block) {
        const blocks = {}; el.querySelectorAll('[data-block]').forEach(x => { blocks[x.dataset.block] = x.checked; });
        preview(cur(), blocks);
      }
    });
    el.addEventListener('click', e => {
      if (e.target.closest('[data-x]')) done(null);
      if (e.target.closest('[data-skip]')) done({ level: 'pro', style: 'default', blocks: { ...BLOCK_DEFAULTS }, loc: false });
      if (e.target.closest('[data-ok]')) {
        const blocks = {}; el.querySelectorAll('[data-block]').forEach(x => { blocks[x.dataset.block] = x.checked; });
        done({ ...cur(), blocks, loc: !!el.querySelector('[data-loc]')?.checked });
      }
    });
  }, { cls: 'wide', dismissable: !first });
  if (!res) {
    if (S.state) { S.state.prefs.ui_level = before.level; S.state.prefs.ui_style = before.style; S.state.prefs.ui_blocks = before.blocks; }
    applyInterface(before.level, before.style); render();
    return false;
  }
  await setPref('ui_level', res.level);
  await setPref('ui_style', res.style);
  await setPref('ui_blocks', res.blocks);
  await setPref('setup_done', true);
  applyInterface();
  render();
  if (res.loc) { const { locationDialog } = await import('./location.js'); await locationDialog(); render(); }
  return true;
}
