// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Command palette (Ctrl+K): every action, open radios and memories.
import { esc, ic } from './util.js';
import { modal, closeModal } from './ui.js';
import { toSpanish } from './i18n.js';

// Commands are found in English and in Spanish, with or without accents
const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const es = new Map();
const spanish = t => { if (!es.has(t)) { if (es.size > 5000) es.clear(); es.set(t, toSpanish(t)); } return es.get(t); };
const hay = c => plain(`${c.l} ${c.g} ${c.kw || ''} ${spanish(c.l)} ${spanish(c.g)}`);

let provider = () => [];
export function setCommands(fn) { provider = fn; }

export function openPalette(initial = '') {
  let act = 0, list = [];
  return modal(`<div class="pal"><input id="pal-q" placeholder="Search commands, radios, memories…" autocomplete="off" aria-label="Command" role="combobox" aria-expanded="true" aria-controls="pal-list" aria-autocomplete="list"><div class="list2" id="pal-list" role="listbox"></div></div>`,
    (el, done) => {
      const inp = el.querySelector('#pal-q'), box = el.querySelector('#pal-list');
      inp.value = initial;
      const draw = () => {
        const words = plain(inp.value).trim().split(/\s+/).filter(Boolean);
        list = provider().filter(c => !c.when || c.when()).filter(c => { if (!words.length) return true; const t = hay(c); return words.every(w => t.includes(w)); }).slice(0, 60);
        act = Math.min(act, Math.max(0, list.length - 1));
        let g = '', h = '';
        list.forEach((c, n) => {
          if (c.g !== g) { g = c.g; h += `<div class="grp">${esc(g)}</div>`; }
          h += `<button class="it${n === act ? ' act' : ''}" id="pal-${n}" data-n="${n}" role="option" tabindex="-1" aria-selected="${n === act}">${ic(c.i || 'chev', 15)}<span>${esc(c.l)}</span>${c.k ? `<span class="k">${esc(c.k)}</span>` : ''}</button>`;
        });
        box.innerHTML = h || '<div class="grp">Nothing matches</div>';
        if (list.length) inp.setAttribute('aria-activedescendant', `pal-${act}`); else inp.removeAttribute('aria-activedescendant');
        box.querySelector('.act')?.scrollIntoView({ block: 'nearest' });
      };
      const run = n => { const c = list[n]; done(); if (c) setTimeout(() => c.run(), 0); };
      inp.addEventListener('input', () => { act = 0; draw(); });
      inp.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); act = Math.min(list.length - 1, act + 1); draw(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); act = Math.max(0, act - 1); draw(); }
        else if (e.key === 'Enter') { e.preventDefault(); run(act); }
        else if (e.key === 'Escape') { e.preventDefault(); done(); }
      });
      box.addEventListener('click', e => { const b = e.target.closest('.it'); if (b) run(+b.dataset.n); });
      draw();
    }, { label: 'Search and commands' });
}
export { closeModal as closePalette };
