// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Menus, popovers, modals and toasts.
import { tr } from './i18n.js';
import { $, esc, ic } from './util.js';

// ---- toasts -------------------------------------------------------------
export function toast(html, opts = {}) {
  const el = document.createElement('div');
  if (opts.scope) el.dataset.scope = opts.scope;
  // An icon at the start of the message says what kind it is
  const msg = document.createElement('div'); msg.innerHTML = html;
  const own = msg.firstChild?.nodeName === 'svg' && msg.firstChild;
  if (own) own.remove();
  const kind = opts.kind || (own && own.innerHTML.includes('M5 12.5l4.5') ? 'ok' : 'info');
  const icon = { ok: 'okc', warn: 'warn', err: 'errx' }[kind];
  if (own) { own.setAttribute('width', 22); own.setAttribute('height', 22); }
  el.className = 'toast ' + kind;
  el.setAttribute('data-noi18n', '');
  el.innerHTML = (icon ? ic(icon, 22) : own ? own.outerHTML : ic('info', 22)) + `<div class="t-b">${toastText(msg)}</div>` +
    (opts.action ? `<button class="act">${esc(tr(opts.action.label))}</button>` : '') +
    `<button class="x" aria-label="${esc(tr('Dismiss'))}">` + ic('x', 16) + '</button>';
  if (opts.action) el.querySelector('.act').onclick = () => { opts.action.run(); el.remove(); };
  el.querySelector('.x').onclick = () => el.remove();
  const box = $('#toasts');
  box.appendChild(el);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => el.remove(), opts.ms || (opts.action ? 7000 : opts.kind === 'err' ? 9000 : 4000));
  return el;
}
// Title and description: the first sentence, and the rest. The text is
// translated whole, before it is split.
function toastText(msg) {
  const w = document.createTreeWalker(msg, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) n.nodeValue = tr(n.nodeValue);
  const b = msg.firstElementChild;
  if (b && b.nodeName === 'B' && !msg.firstChild.nodeValue?.trim()) {
    b.remove();
    return `<b>${b.innerHTML.replace(/:$/, '')}</b><p>${msg.innerHTML.trim().replace(/^<br>/, '')}</p>`;
  }
  const t = msg.innerHTML.trim(), cut = t.match(/^(.{3,90}?[^.\d]\.|[^:]{3,40}:) (?=[\p{Lu}¿«“"\d])/u);
  return cut ? `<b>${cut[1].replace(/[.:]$/, '')}</b><p>${t.slice(cut[0].length)}</p>` : `<b>${t.replace(/([^.])\.$/, '$1')}</b>`;
}
// For screen readers: say something that is only visible elsewhere
export function announce(text) { const el = $('#live'); if (el) el.textContent = tr(text); }
// Messages about one cell make no sense once you leave that view
export function clearToasts(scope) { document.querySelectorAll(`#toasts [data-scope="${scope}"]`).forEach(x => x.remove()); }
export function showError(e, prefix = '') {
  console.error(e);
  toast(esc((prefix ? prefix + ': ' : '') + (e && e.message ? e.message : e)), { kind: 'err' });
}

// ---- menu ---------------------------------------------------------------
let menuItems = [];
let menuClose = null;
export function showMenu(anchor, items, opts = {}) {
  const el = $('#menu');
  closePop();
  menuItems = items;
  menuClose = opts.onClose || null;
  const filt = opts.filter ? '<div class="mf"><input id="menu-filter" placeholder="Type to filter…" autocomplete="off"></div>' : '';
  el.innerHTML = filt + '<div class="mlist">' + renderItems(items) + '</div>';
  el.hidden = false;
  place(el, anchor);
  if (opts.filter) {
    const inp = el.querySelector('#menu-filter');
    inp.focus();
    inp.oninput = () => {
      const q = inp.value.toLowerCase();
      el.querySelectorAll('.mi').forEach(b => { b.hidden = q && !b.textContent.toLowerCase().includes(q); });
    };
    inp.onkeydown = e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); const f = [...el.querySelectorAll('.mi:not([hidden]):not([disabled])')][0]; f && f.focus(); }
      if (e.key === 'Enter') { e.preventDefault(); const f = [...el.querySelectorAll('.mi:not([hidden]):not([disabled])')][0]; f && f.click(); }
    };
    const cur = el.querySelector('.mi .chk svg');
    if (cur) cur.closest('.mi').scrollIntoView({ block: 'center' });
  } else {
    const cur = el.querySelector('.mi.cur') || el.querySelector('.mi:not([disabled])');
    cur && cur.focus({ preventScroll: false });
  }
}
function renderItems(items) {
  return items.map((it, n) => it.sep ? '<div class="sep"></div>' : it.h ? `<div class="mh">${esc(it.h)}</div>` :
    `<button class="mi${it.danger ? ' danger' : ''}${it.chk ? ' cur' : ''}" role="menuitem" data-n="${n}" ${it.disabled ? 'disabled' : ''}>` +
    (it.chk !== undefined ? `<span class="chk">${it.chk ? ic('check', 14) : ''}</span>` : it.icon ? ic(it.icon, 15) : '') +
    `<span>${it.html || esc(it.l)}</span>${it.k ? `<span class="k">${esc(it.k)}</span>` : ''}</button>`).join('');
}
export function place(el, anchor) {
  const b = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : anchor;
  const w = el.offsetWidth, h = el.offsetHeight;
  let x = b.left, y = (b.bottom ?? b.top) + 4;
  if (x + w > innerWidth - 8) x = Math.max(8, innerWidth - w - 8);
  if (y + h > innerHeight - 8) y = Math.max(8, (b.top ?? y) - h - 4);
  el.style.left = x + 'px'; el.style.top = y + 'px';
}
export function closeMenu() {
  const el = $('#menu');
  if (el.hidden) return;
  el.hidden = true;
  const fn = menuClose; menuClose = null;
  fn && fn();
}
export const menuOpen = () => !$('#menu').hidden;

// ---- popover ------------------------------------------------------------
export function showPop(anchor, html, mount) {
  closeMenu();
  const el = $('#pop');
  el.innerHTML = html;
  el.hidden = false;
  place(el, anchor);
  mount && mount(el);
  return el;
}
export function closePop() { $('#pop').hidden = true; }

// ---- modal --------------------------------------------------------------
let modalResolve = null;
let opener = null;          // where the focus goes back when the dialog closes
function trapTab(e) {       // Tab stays inside the dialog
  if (e.key !== 'Tab') return;
  const f = [...e.currentTarget.querySelectorAll('button,input,select,textarea,a[href],[tabindex="0"]')].filter(x => !x.disabled && x.tabIndex >= 0 && x.offsetParent);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}
export function modal(html, mount, opts = {}) {
  closeMenu(); closePop();
  const bg = $('#modal');
  if (bg.hidden) opener = document.activeElement;
  bg.innerHTML = `<div class="modal ${opts.cls || ''}" role="dialog" aria-modal="true">${html}</div>`;
  const dlg = bg.firstElementChild, h2 = dlg.querySelector('h2');
  if (h2) { h2.id = 'modal-title'; dlg.setAttribute('aria-labelledby', 'modal-title'); }
  else dlg.setAttribute('aria-label', opts.label || 'CHIRP Studio');
  dlg.addEventListener('keydown', trapTab);
  bg.hidden = false;
  bg.dataset.dismiss = opts.dismissable === false ? '0' : '1';
  return new Promise(resolve => {
    modalResolve = resolve;
    mount && mount(bg.firstElementChild, v => closeModal(v));
    const f = bg.querySelector('[autofocus]') || bg.querySelector('input,select,button.primary,button');
    f && f.focus();
  });
}
export function closeModal(value) {
  const bg = $('#modal');
  if (bg.hidden) return;
  bg.hidden = true; bg.innerHTML = '';
  if (opener && opener.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
  const r = modalResolve; modalResolve = null;
  r && r(value);
}
export const modalOpen = () => !$('#modal').hidden;

export function confirmDialog(title, text, okLabel = 'OK', opts = {}) {
  return modal(`<div class="modal-h"><h2>${esc(title)}</h2></div>
    <div class="modal-b">${opts.html ? text : `<p style="margin:0;line-height:1.5;color:var(--fg2)">${esc(text)}</p>`}</div>
    <div class="modal-f">${opts.extra || ''}<button class="btn ghost" data-v="0">${esc(opts.cancel || 'Cancel')}</button>
    <button class="btn ${opts.danger ? 'primary danger' : 'primary'}" data-v="1" autofocus>${esc(okLabel)}</button></div>`,
  (el, done) => { el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) done(b.dataset.v); }); })
    .then(v => v === '1' ? true : v === undefined ? false : v === '0' ? false : v);
}

// Global wiring: menu clicks, keyboard, outside clicks.
export function initOverlays() {
  $('#menu').addEventListener('click', e => {
    e.stopPropagation();
    const b = e.target.closest('.mi');
    if (!b || b.disabled) return;
    const it = menuItems[+b.dataset.n];
    closeMenu();
    it.run && it.run();
  });
  $('#menu').addEventListener('keydown', e => {
    const bs = [...$('#menu').querySelectorAll('.mi:not([disabled]):not([hidden])')];
    const k = bs.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); bs[(k + 1) % bs.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); bs[(k - 1 + bs.length) % bs.length]?.focus(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); }
    if (e.key === 'Tab') closeMenu();
  });
  $('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal' && $('#modal').dataset.dismiss === '1') closeModal(undefined); });
  document.addEventListener('mousedown', e => {
    if (!e.target.closest('#menu') && !e.target.closest('[data-menu]')) closeMenu();
    if (!e.target.closest('#pop') && !e.target.closest('[data-pop]')) closePop();
  }, true);
  window.addEventListener('resize', () => { closeMenu(); closePop(); });
}
