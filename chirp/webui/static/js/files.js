// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Opening and saving files: native dialog in the desktop window, an in-app
// file browser when running in a normal browser.
import { rpc } from './api.js';
import { S, render, loadState, docState, summary } from './store.js';
import { esc, ic } from './util.js';
import { modal, closeModal, toast, showError, confirmDialog } from './ui.js';

const OPEN_EXTS = ['.img', '.csv', '.dat', '.chirp', '.icf', '.tsv', '.eeprom', '.vx6', '.vx7', '.vx8', '.d7', '.dfx', '.hmk', '.bin', '.ev', '.ndf'];

async function browse(mode, defaultName = '', exts = OPEN_EXTS) {
  const r = await rpc('file.dialog', { mode, default: defaultName });
  if (!r.unsupported) return r.path;
  return new Promise(resolve => {
    let cwd = null;
    const draw = async (el, dir) => {
      let res;
      try { res = await rpc('fs.list', { dir, exts: mode === 'open' ? exts : [] }); } catch (e) { showError(e); return; }
      cwd = res.dir;
      el.querySelector('#fb-path').textContent = res.dir;
      el.querySelector('#fb-list').innerHTML = `<button data-dir="${esc(res.parent)}">${ic('chevl', 15)} ..</button>` +
        res.entries.map(x => x.dir ? `<button data-dir="${esc(res.dir + res.sep + x.name)}">${ic('folder', 15)}${esc(x.name)}</button>`
          : `<button data-file="${esc(res.dir + res.sep + x.name)}" data-name="${esc(x.name)}">${ic('file', 15)}${esc(x.name)}<small>${Math.round(x.size / 1024)} KB</small></button>`).join('');
    };
    modal(`<div class="modal-h"><h2>${mode === 'open' ? 'Open a file' : 'Save as'}</h2><p class="mono" id="fb-path" style="font-size:12px"></p></div>
      <div class="modal-b"><div class="picker-list" id="fb-list"></div>
      ${mode === 'save' ? `<div class="field"><label for="fb-name">File name</label><input id="fb-name" value="${esc(defaultName)}"></div>` : ''}</div>
      <div class="modal-f"><button class="btn ghost" data-x>Cancel</button>${mode === 'save' ? '<button class="btn primary" data-ok>Save</button>' : ''}</div>`,
    (el, done) => {
      draw(el, null);
      el.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.dir !== undefined) return draw(el, b.dataset.dir);
        if (b.dataset.file) { if (mode === 'open') return done(b.dataset.file); el.querySelector('#fb-name').value = b.dataset.name; }
        if (b.hasAttribute('data-x')) done(null);
        if (b.hasAttribute('data-ok')) { const n = el.querySelector('#fb-name').value.trim(); if (n) done(cwd + (cwd.includes('\\') ? '\\' : '/') + n); }
      });
    }, { cls: 'wide' }).then(v => resolve(v || null));
  });
}

export async function openFile(path = null) {
  try {
    path = path || await browse('open');
    if (!path) return null;
    const doc = await rpc('file.open', { path });
    await loadState();
    goDoc(doc.doc);
    return doc;
  } catch (e) { showError(e); return null; }
}
export async function newFile() {
  try { const doc = await rpc('file.new'); await loadState(); goDoc(doc.doc); } catch (e) { showError(e); }
}
export async function openStock(name, quiet = false) {
  try {
    const doc = await rpc('file.open_stock', { name }); await loadState(); goDoc(doc.doc);
    if (!quiet) toast(`Opened “${esc(name)}”. Copy memories from it into your radio.`);
    return doc;
  } catch (e) { showError(e); return null; }
}
export async function saveDoc(id, as = false) {
  const s = summary(id);
  if (!s) return false;
  if (s.live) { toast('A live radio keeps every edit as you make it, so there is nothing to save. For a copy on disk, use Export to CSV.'); return true; }
  try {
    let res = as ? { needs_path: true, suggested: s.path ? s.path.split(/[\\/]/).pop() : s.title } : await rpc('file.save', { doc: id });
    if (res.needs_path) {
      const path = await browse('save', res.suggested || s.title);
      if (!path) return false;
      res = await rpc('file.save', { doc: id, path });
    }
    await loadState(); render();
    toast(`${ic('check', 14)} Saved ${esc(res.title)}`);
    return true;
  } catch (e) { showError(e, 'Could not save'); return false; }
}
export async function exportCsv(id, numbers = []) {
  const s = summary(id);
  const path = await browse('save', (s?.title || 'memories').replace(/\.\w+$/, '') + '.csv');
  if (!path) return;
  try { const r = await rpc('file.export_csv', { doc: id, path, numbers }); toast(`Exported ${r.count} memories to ${esc(path.split(/[\\/]/).pop())}`); } catch (e) { showError(e); }
}
export async function closeDoc(id) {
  const s = summary(id);
  try {
    let r = await rpc('file.close', { doc: id });
    if (r.unsaved) {
      const ans = await confirmDialog('Close without saving?', `${s.title} has changes that are not saved.`, 'Save', { cancel: 'Cancel', extra: '<button class="btn danger" data-v="discard">Discard changes</button>' });
      if (ans === 'discard') r = await rpc('file.close', { doc: id, force: true });
      else if (ans === true) { if (!await saveDoc(id)) return; r = await rpc('file.close', { doc: id }); }
      else return;
    }
    delete S.docs[id];
    if (S.route.doc === id) S.route = { view: 'home', doc: null, sub: 'mem' };
    if (S.panel?.doc === id) S.panel = null;
    await loadState(); render();
  } catch (e) { showError(e); }
}

let goDocFn = () => {};
export function setGoDoc(fn) { goDocFn = fn; }
export function goDoc(id, sub = 'mem') { goDocFn(id, sub); }
export { browse };
