// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Small helpers shared by every module.
const P = {
  down: '<path d="M12 4v11m0 0l-4-4m4 4l4-4M5 19h14"/>', up: '<path d="M12 16V5m0 0L8 9m4-4l4 4M5 19h14"/>',
  import: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M12 10v7m-3-3l3 3 3-3"/>', export: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M12 17v-7m-3 3l3-3 3 3"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>', filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  sort: '<path d="M7 4v16m0 0l-3-3m3 3l3-3M17 20V4m0 0l-3 3m3-3l3 3"/>', cols: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M10 5v14M14 5v14"/>',
  book: '<path d="M5 5.5A2.5 2.5 0 017.5 3H19v15H7.5A2.5 2.5 0 005 20.5z"/><path d="M5 20.5A2.5 2.5 0 017.5 18H19v3H7.5"/>',
  radio: '<rect x="7" y="7" width="10" height="14" rx="2"/><path d="M9 7V3M10 11h4M10 14h4M10 17h1"/>', file: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/>',
  folder: '<path d="M3 6h6l2 2h10v11H3z"/>', save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h8V3M8 21v-7h8v7"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  chev: '<path d="M9 6l6 6-6 6"/>', chevd: '<path d="M6 9l6 6 6-6"/>', chevl: '<path d="M15 6l-6 6 6 6"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  more: '<circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/>',
  grip: '<g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></g>',
  plus: '<path d="M12 5v14M5 12h14"/>', globe: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c3 3 3 13 0 16M12 4c-3 3-3 13 0 16"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>', box: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>',
  moon: '<path d="M20 14.5A8 8 0 119.5 4a6.5 6.5 0 0010.5 10.5z"/>', open: '<path d="M14 4h6v6M20 4l-8 8M18 14v6H4V6h6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>', trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  aup: '<path d="M12 19V5m-5 5l5-5 5 5"/>', adown: '<path d="M12 5v14m-5-5l5 5 5-5"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', map: '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z"/><path d="M9 4v14M15 6v14"/>',
  sync: '<path d="M20 12a8 8 0 01-14 5.3M4 12a8 8 0 0114-5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>', warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  okc: '<circle cx="12" cy="12" r="8.5"/><path d="M8.3 12.3l2.6 2.6 4.8-5.2"/>', errx: '<circle cx="12" cy="12" r="8.5"/><path d="M9.3 9.3l5.4 5.4M14.7 9.3l-5.4 5.4"/>', info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11.2v5M12 7.7v.5"/>',
  err: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v5M12 16v.5"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M14 11v6M11 14h6M16 8V4H4v12h4"/>',
  cut: '<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M8 15L18 4M16 15L6 4"/>', paste: '<rect x="6" y="5" width="12" height="16" rx="2"/><path d="M9 5V3h6v2"/>',
  home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>', wave: '<path d="M3 12c2-5 4-5 6 0s4 5 6 0 4-5 6 0"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.5 9.5a2.5 2.5 0 015 .5c0 1.7-2.5 2-2.5 3.5M12 17v.5"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>', redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
  rows: '<path d="M4 6h16M4 12h16M4 18h16"/>', gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  link: '<path d="M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1"/>', usb: '<path d="M12 3v15M8 7l4-4 4 4M7 12v2l5 3 5-3v-2"/><circle cx="12" cy="20" r="1.5"/>',
};
// The CHIRP Studio mark: a handheld radio with its channels on the display.
// Small sizes get a solid display: two lines inside it would run together.
export const logoMark = (s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8.5 7.25V2.25"/><rect x="5.5" y="7.25" width="13" height="15" rx="3"/>${s > 22 ? '<rect x="8.5" y="10.2" width="7" height="6.2" rx="1" stroke-width="1.4"/><path d="M10.4 12.3h3.2M10.4 14.4h2" stroke-width="1.1"/>' : '<rect x="8.9" y="10.6" width="6.2" height="4.8" rx=".8" fill="currentColor" stroke="none"/>'}<path d="M9.75 19h4.5" stroke-width="1.7"/></svg>`;
export const ic = (n, s = 16) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Frequencies travel as integer Hz; the UI shows MHz like CHIRP does.
export function mhz(hz) {
  if (hz === null || hz === undefined || hz === '') return '';
  let [a, b] = (hz / 1e6).toFixed(6).split('.');
  b = b.replace(/0+$/, '');
  while (b.length < 3) b += '0';
  return a + '.' + b;
}
export function parseMHz(text) {
  const s = String(text).trim().replace(',', '.');
  if (!s) return null;
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(s)) return NaN;
  return Math.round(parseFloat(s) * 1e6);
}
export const bandsText = bands => (bands || []).map(([a, b]) => `${+(a / 1e6).toFixed(3)}–${+(b / 1e6).toFixed(3)}`).join(', ') + ' MHz';
export const pad3 = n => String(n).padStart(3, '0');
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const slotKey = n => String(n);

const PCOL = { FM: 'blue', NFM: 'teal', WFM: 'grey', AM: 'orange', NAM: 'orange', USB: 'purple', LSB: 'purple', CW: 'brown', RTTY: 'brown', DIG: 'grey', DV: 'pink', DN: 'pink', DMR: 'red', Auto: 'grey',
  Tone: 'green', TSQL: 'purple', DTCS: 'orange', Cross: 'pink', 'TSQL-R': 'purple', 'DTCS-R': 'orange', S: 'grey', P: 'yellow' };
export function pill(v, extra = '', label = v) {
  if (v === '' || v === null || v === undefined) return '<span class="faint">—</span>';
  let c = PCOL[v];
  if (!c && /w$/i.test(v)) { const w = parseFloat(v); c = w >= 5 ? 'red' : w >= 2 ? 'yellow' : 'grey'; }
  if (!c && /high/i.test(v)) c = 'red';
  if (!c && /mid/i.test(v)) c = 'yellow';
  return `<span class="pill ${c || ''} ${extra}">${esc(label)}</span>`;
}
export const TAG_COLORS = ['blue', 'purple', 'green', 'teal', 'orange', 'pink', 'yellow', 'brown', 'red'];
export function tagColor(s) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return TAG_COLORS[h % TAG_COLORS.length]; }
export const storage = {
  get(k, d) { try { const v = localStorage.getItem('chirp.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('chirp.' + k, JSON.stringify(v)); } catch { /* ignore */ } },
};
