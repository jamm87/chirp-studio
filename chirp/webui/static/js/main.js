// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Entry point: layout (top bar, sidebar, pages), routing, shortcuts, events.
import { rpc, on, connectEvents } from './api.js';
import { S, render, registerPart, docState, curDoc, summary, pref, setPref, loadState, loadDoc, mergeRows, isList } from './store.js';
import { $, esc, ic, logoMark, mhz, bandsText, debounce, slotKey, storage } from './util.js';
import { initOverlays, toast, showError, showMenu, closeMenu, closePop, closeModal, modalOpen, clearToasts, announce, menuOpen, confirmDialog } from './ui.js';
import * as table from './table.js';
import { openFile, newFile, openStock, saveDoc, exportCsv, closeDoc, setGoDoc } from './files.js';
import { sessionPicker, cableHelp, downloadFlow, uploadFlow, cancelJob, initJobEvents, jobBanners, models } from './radio.js';
import { renderDetail, initPanelEvents, openDetail, step as panelStep } from './panel.js';
import { settingsView, initSettingsEvents } from './settings.js';
import { renderLibrary, initLibraryEvents, loadLibrary, compatibleCount, librarySettings, syncLibrary, listGuide, saveAsList } from './library.js';
import { openPalette, setCommands } from './palette.js';
import { querySource, quickSearch, sourceList, resetSources } from './sources.js';
import { banksView, initBankEvents, loadBanks } from './banks.js';
import { startTour, maybeStartTour, setTourHooks, touring } from './tour.js';
import { locationDialog, locLabel, refreshLocation } from './location.js';
import { initHelp } from './help.js';
import { identifyWizard, UNNAMED } from './identify.js';
import { initI18n, lang, tr } from './i18n.js';
import { radioArt, plot } from './art.js';
import { setupDialog, applyInterface, atLeast, block, SIMPLE_HIDDEN_COLS } from './setup.js';
async function openLocation() {
  await loadLibrary(); await locationDialog(); resetSources();
  try { S.sources = await sourceList(); } catch { /* ignore */ }
  render('side');
}
// Search results: which rows fit the session radio
async function loadFit(d) {
  if (!isList(d.id)) return;
  try { const r = await rpc('doc.fit', { doc: d.id }); d.fit = r.fit; d.fitRadio = r.radio; }
  catch (e) { d.fit = null; }
  render('viewbar', 'table', 'head');
}
async function toggleDevice() {
  const on = pref('device_filter', true) === false;
  await setPref('device_filter', on);
  resetSources();
  render('top', 'viewbar', 'table', 'panel', 'side', 'head');
  const r = S.state.session_radio;
  toast(on ? `${ic('radio', 14)} Showing only what fits ${esc(r ? r.vendor + ' ' + r.model : 'your radio')}` : 'Showing everything, whether or not it fits your radio');
}

// ---- round 2 helpers: copy results into a radio, print, bug report ----------
function targets(excludeId) {
  return (S.state?.docs || []).filter(x => x.doc !== excludeId && !x.readonly);
}
async function copyTo(anchor, d, rows) {
  const t = targets(d.id);
  if (!t.length) return toast('Read your radio or open a file first, then copy these memories into it.', { kind: 'warn' });
  const used = rows.filter(r => !r.empty);
  if (!used.length) return toast('Select some memories first');
  const run = async target => {
    try {
      const res = await rpc('memory.transfer', { doc: d.id, target: target.doc, numbers: used.map(table.numOf) });
      await loadDoc(target.doc, true);
      await loadState(); render('side');
      const n = res.pasted.length;
      toast(`${ic('check', 14)} Copied ${n} ${n === 1 ? 'memory' : 'memories'} into ${esc(target.vendor + ' ' + target.model)}${n ? ` at #${res.pasted[0]}` : ''}${res.problems.length ? ` · ${res.problems.length} skipped` : ''}`,
        { action: { label: 'Show', run: () => goDoc(target.doc) } });
      if (res.problems.length) toast(`${ic('warn', 14)} ${esc(res.problems.slice(0, 3).join('; '))}${res.problems.length > 3 ? '…' : ''}`, { kind: 'warn', ms: 9000 });
    } catch (e) { showError(e); }
  };
  if (t.length === 1) return run(t[0]);
  showMenu(anchor, [{ h: `Copy ${used.length} into…` }, ...t.map(x => ({ l: x.csv ? x.title : `${x.vendor} ${x.model}`, icon: 'radio', run: () => run(x) }))]);
}
async function printDoc(id, numbers = null) {
  try {
    const { html } = await rpc('doc.print_html', { doc: id, numbers });
    let fr = document.getElementById('print-frame');
    if (fr) fr.remove();
    fr = document.createElement('iframe');
    fr.id = 'print-frame';
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { showError(e); } };
    fr.srcdoc = html;
    document.body.appendChild(fr);
  } catch (e) { showError(e); }
}
async function bugReport() {
  const { modal } = await import('./ui.js');
  const notes = await modal(`<div class="modal-h"><h2>Prepare a bug report</h2><p>CHIRP collects the debug log, your settings (passwords and tokens removed) and the open radio image into a zip. Nothing is sent: attach the zip to a new issue on chirpmyradio.com.</p></div>
    <div class="modal-b"><div class="field" style="align-items:start"><label for="bug-notes">What happened?</label><textarea id="bug-notes" rows="5" placeholder="What you did, what you expected, what happened instead"></textarea></div></div>
    <div class="modal-f"><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-ok>Save zip…</button></div>`,
  (el, done) => { el.querySelector('[data-ok]').onclick = () => done(el.querySelector('textarea').value); el.querySelector('[data-x]').onclick = () => done(null); });
  if (notes === null || notes === undefined) return;
  const { browse } = await import('./files.js');
  const path = await browse('save', 'chirp-bug-report.zip');
  if (!path) return;
  try {
    const r = await rpc('bugreport.prepare', { doc: S.route.doc, path, notes });
    toast(`${ic('check', 14)} Saved ${esc(r.path.split(/[\\/]/).pop())}. Attach it to a new issue.`, { ms: 9000, action: { label: 'Open issue page', run: () => window.open('https://www.chirpmyradio.com/projects/chirp/issues/new', '_blank') } });
  } catch (e) { showError(e); }
}
async function rawMemory(d, r) {
  try {
    const { raw } = await rpc('memory.raw', { doc: d.id, number: table.numOf(r) });
    const { modal } = await import('./ui.js');
    modal(`<div class="modal-h"><h2>Raw memory #${esc(table.numOf(r))}</h2><p>What the driver stores for this slot (developer view).</p></div>
      <div class="modal-b"><pre class="prompt-text mono" style="font-size:12px">${esc(raw)}</pre></div>
      <div class="modal-f"><button class="btn primary" data-x>Close</button></div>`, (el, done) => { el.querySelector('[data-x]').onclick = () => done(); }, { cls: 'wide' });
  } catch (e) { showError(e); }
}
table.setExtraRowItems((d, r, rows) => {
  const s = summary(d.id);
  const items = [];
  if (s?.readonly) items.push({ l: `Copy ${rows.length > 1 ? rows.length + ' memories' : 'memory'} into a radio…`, icon: 'copy', run: () => copyTo({ left: innerWidth / 2 - 120, top: innerHeight / 3, bottom: innerHeight / 3 }, d, rows) });
  if (!r.empty && !s?.readonly) items.unshift({ l: rows.length > 1 ? `Identify ${rows.length} frequencies…` : 'Identify this frequency…', icon: 'search', run: () => identifyWizard(d.id, rows.filter(x => !x.empty).map(table.numOf)) });
  if (!r.empty && !s?.readonly && atLeast('pro')) items.push({ l: 'Show raw memory (developer)', icon: 'more', run: () => rawMemory(d, r) });
  return items;
});

// ---- theme / density ---------------------------------------------------------
function applyTheme() {
  const t = pref('theme', 'dark');
  if (t === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  document.documentElement.dataset.density = pref('density', 'comfortable');
  applyInterface();
}
async function setLang(l) { await setPref('lang', l); location.reload(); }
async function cycleTheme() {
  const order = ['system', 'light', 'dark'];
  const next = order[(order.indexOf(pref('theme', 'dark')) + 1) % 3];
  await setPref('theme', next); applyTheme();
  toast(`Theme: ${next === 'system' ? 'follow system' : next}`);
}

// ---- routing --------------------------------------------------------------------
// The session radio is always the radio being edited: opening or switching to
// a radio image makes it the one the library, searches and Identify use.
async function followRadio(id) {
  const s = summary(id), sess = S.state.session_radio;
  if (!s || !s.radio_id || s.csv || s.readonly || sess?.id === s.radio_id) return;
  const prev = sess?.id || null;
  try {
    await rpc('session.set_radio', { id: s.radio_id });
    await loadState(); S.lib.entries = null; render();
    toast(`${ic('radio', 14)} Now working with ${esc(s.vendor)} ${esc(s.model)}, the radio in this file`,
      prev ? { action: { label: 'Undo', run: async () => { await rpc('session.set_radio', { id: prev }); await loadState(); S.lib.entries = null; render(); } } } : {});
  } catch (e) { /* model not in the list: keep the current radio */ }
}

// Names: a radio can have an alias (two radios of the same model), kept per file
function aliases() { return pref('aliases', {}) || {}; }
function docLabel(doc) {
  const a = doc.path && aliases()[doc.path];
  if (a) return a;
  return doc.csv || doc.readonly ? doc.title.replace(/\.csv$/i, '') : `${doc.vendor} ${doc.model}`;
}
const clock = t => { const d = new Date(t * 1000), hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; return d.toDateString() === new Date().toDateString() ? hm : `${d.toLocaleDateString()} ${hm}`; };
// Two open radios with the same name: say which is which (file, or when it was read)
function docHint(doc) {
  const twins = (S.state?.docs || []).filter(x => !x.csv && !x.readonly && docLabel(x) === docLabel(doc));
  if (doc.csv || doc.readonly || twins.length < 2) return '';
  const hint = doc.path ? doc.title : doc.downloaded ? tr(`read at ${clock(doc.downloaded)}`) : tr('not saved');
  const same = twins.filter(x => (x.path ? x.title : x.downloaded ? clock(x.downloaded) : '') === (doc.path ? doc.title : doc.downloaded ? clock(doc.downloaded) : ''));
  return same.length > 1 ? `${hint} (${same.indexOf(doc) + 1})` : hint;
}
const docName = doc => docLabel(doc) + (docHint(doc) ? ` · ${docHint(doc)}` : '');
async function renameDoc(id) {
  const s = summary(id); if (!s) return;
  if (!s.path) return toast('Save this radio to a file first; the name is kept with the file.', { kind: 'warn' });
  const { modal } = await import('./ui.js');
  const cur = aliases()[s.path] || '';
  const v = await modal(`<div class="modal-h"><h2>Name this radio</h2><p>Useful when you have more than one ${esc(s.vendor + ' ' + s.model)}. The name is only shown in CHIRP; leave it empty to use the model.</p></div>
    <div class="modal-b"><div class="field"><label for="alias-in">Name</label><input id="alias-in" maxlength="40" placeholder="${esc(s.vendor + ' ' + s.model)}" value="${esc(cur)}" autofocus></div></div>
    <div class="modal-f"><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-ok>Save name</button></div>`,
  (el, done) => { const i = el.querySelector('input'); i.onkeydown = e => { if (e.key === 'Enter') done(i.value); }; el.querySelector('[data-ok]').onclick = () => done(i.value); el.querySelector('[data-x]').onclick = () => done(null); });
  if (v === null || v === undefined) return;
  const all = { ...aliases() };
  if (v.trim()) all[s.path] = v.trim(); else delete all[s.path];
  await setPref('aliases', all);
  render('side', 'head');
}
// A ready-made list becomes yours (and editable) once saved to your own file
async function saveOwn(id) {
  if (await saveDoc(id, true)) { await loadState(); render(); toast(`${ic('check', 14)} Saved as your own list. You can edit it now.`); }
}
function hiddenSources() { return new Set(pref('hidden_sources', [])); }
function chooseSources(a) {
  const hid = hiddenSources();
  const here = (S.sources || []).filter(x => x.covers);
  const toggle = async id => { hid.has(id) ? hid.delete(id) : hid.add(id); await setPref('hidden_sources', [...hid]); render('side'); setTimeout(() => chooseSources(a), 0); };
  showMenu(a, [{ h: 'Show in the sidebar' }, ...here.map(x => ({ l: x.name, chk: !hid.has(x.id), run: () => toggle(x.id) }))]);
}

// First run: choose the interface, then take the tour
async function firstRun() {
  if (!pref('setup_done', false)) await setupDialog(true);
  maybeStartTour();
}

function goDoc(id, sub = 'mem') {
  if (S.route.doc !== id || S.route.sub !== sub) clearToasts('cell');
  S.route = { view: 'doc', doc: id, sub };
  S.open.add(id); storage.set('openDocs', [...S.open]);
  if (S.panel?.t === 'detail' && S.panel.doc !== id) S.panel = null;
  document.body.classList.remove('side-open');
  const d = docState(id);
  if (sub === 'bank') d.banks = null;   // memories may have changed
  followRadio(id);
  if (!d.loaded) loadDoc(id).then(() => { render(); loadFit(d); }).catch(e => showError(e));
  else if (isList(id) && !d.fit) loadFit(d);
  if (S.panel?.t === 'lib') { S.lib.entries = null; }
  render();
}
setGoDoc(goDoc);
function goHome() { S.route = { view: 'home', doc: null, sub: 'mem' }; render(); }

// ---- top bar ------------------------------------------------------------------------
registerPart('top', () => {
  const r = S.state?.session_radio;
  $('#top').innerHTML = `<button class="iconbtn burger" data-act="burger" aria-label="Menu">${ic('menu', 18)}</button>
    <div class="brand" title="CHIRP Studio: a new interface for CHIRP"><span class="logo">${logoMark(17)}</span>CHIRP<span class="studio">Studio</span></div>
    <button class="sesschip${r ? '' : ' none'}" data-act="session" title="The radio you are working with. The library shows only frequencies it can use.">
      ${ic('radio', 14)}<span class="lbl">Working with</span><b style="font-weight:500">${r ? esc(r.vendor + ' ' + r.model) : 'Choose radio'}</b>${ic('chevd', 13)}</button>
    <button class="sesschip${locLabel() ? '' : ' none'}" data-act="location" title="Where you are. The library shows only frequencies for your area.">
      ${ic('pin', 14)}<span class="lbl">Near</span><b style="font-weight:500">${esc(locLabel() || 'Set location')}</b>${ic('chevd', 13)}</button>
    ${atLeast('standard') ? '' : '<span hidden>'}<button class="switch devswitch" role="switch" aria-checked="${pref('device_filter', true) !== false}" data-act="devfilter" title="On: online searches, results and the library show only what your radio can use. Off: show everything.">${ic('radio', 15)}Only compatible<span class="tr"></span></button>${atLeast('standard') ? '' : '</span>'}
    <span class="spacer"></span>
    ${block('search') ? '' : '<span hidden>'}<button class="search" data-act="palette">${ic('search', 14)}<span>Search and commands</span><kbd>Ctrl K</kbd></button>${block('search') ? '' : '</span>'}
    <button class="iconbtn" data-act="theme" title="Theme (system / light / dark)" aria-label="Change theme">${ic('moon', 16)}</button>`;
});

// ---- sidebar --------------------------------------------------------------------------
registerPart('side', () => {
  const st = S.state; if (!st) return;
  const lib = compatibleCount();
  const count = id => { const d = docState(id); return d.loaded ? d.rows.filter(r => !r.empty).length : ''; };
  const busyOf = doc => doc.busy || Object.values(S.jobs).some(j => j.doc === doc.doc);
  const radios = st.docs.filter(x => !x.csv && !x.readonly), lists = st.docs.filter(x => x.csv || x.readonly);
  let h = `<button class="s-item${S.route.view === 'home' ? ' on' : ''}" data-act="home">${ic('home')}Home</button>
    <div class="s-sec"><div class="s-label">My radios <button data-menu data-act="newmenu" title="Read a radio, open or create" aria-label="Read a radio, open or create">${ic('plus', 14)}</button></div>`;
  if (!radios.length) h += `<div class="s-empty">Read your radio or open a file</div>`;
  // A radio: its name (with the settings button) and, underneath, what it holds
  for (const doc of radios) {
    const on = S.route.doc === doc.doc, op = S.open.has(doc.doc) || on;
    h += `<div class="s-dev${on ? ' cur' : ''}"><button class="s-item s-head" data-act="doc" data-id="${doc.doc}" title="${esc(doc.path || doc.title)}">
      <span class="chev${op ? ' open' : ''}" data-act="twist" data-id="${doc.doc}" aria-label="${op ? 'Fold' : 'Unfold'}">${ic('chev', 13)}</span>${ic(doc.live ? 'wave' : 'radio')}
      <span class="t">${esc(docLabel(doc))}${docHint(doc) ? `<small class="t-hint">${esc(docHint(doc))}</small>` : ''}</span>
      <span class="meta">${busyOf(doc) ? '<span class="spin"></span>' : doc.modified ? '<span class="dot mod" title="Unsaved changes"></span>' : ''}</span></button>
      ${doc.has_settings ? `<button class="s-gear${on && S.route.sub === 'set' ? ' on' : ''}" data-act="sub" data-id="${doc.doc}" data-sub="set" title="Radio settings" aria-label="Settings of ${esc(docName(doc))}">${ic('gear', 15)}</button>` : ''}</div>`;
    if (op) {
      h += `<div class="s-kids"><button class="s-item${on && S.route.sub === 'mem' ? ' on' : ''}" data-act="sub" data-id="${doc.doc}" data-sub="mem">${ic('wave', 15)}Memories<span class="meta">${count(doc.doc)}</span></button>
        ${doc.has_bank && atLeast('standard') ? `<button class="s-item${on && S.route.sub === 'bank' ? ' on' : ''}" data-act="sub" data-id="${doc.doc}" data-sub="bank">${ic('rows', 15)}Banks</button>` : ''}</div>`;
    }
  }
  h += '</div>';
  // Lists you have open: CSV files, ready-made lists and search results
  if (lists.length) {
    h += `<div class="s-sec"><div class="s-label">Open lists</div>`;
    for (const doc of lists) {
      const on = S.route.doc === doc.doc;
      h += `<div class="s-dev"><button class="s-item s-head${on ? ' on' : ''}" data-act="doc" data-id="${doc.doc}" title="${esc(doc.stock ? 'Ready-made list (read-only)' : doc.readonly ? 'Search results (read-only)' : doc.path || doc.title)}">${ic(doc.stock ? 'box' : doc.readonly ? 'globe' : 'file')}
        <span class="t">${esc(docLabel(doc))}</span><span class="meta">${busyOf(doc) ? '<span class="spin"></span>' : doc.modified ? '<span class="dot mod" title="Unsaved changes"></span>' : count(doc.doc)}</span></button>
        <button class="s-gear s-close" data-act="closelist" data-id="${doc.doc}" title="Close" aria-label="Close ${esc(docLabel(doc))}">${ic('x', 14)}</button></div>`;
    }
    h += '</div>';
  }
  const shownSrc = (S.sources || []).filter(x => x.covers && !hiddenSources().has(x.id));
  const showSrc = block('src') && atLeast('standard'), showStock = block('stock') && atLeast('standard'), showLib = block('lib') && atLeast('standard');
  h += `<div class="s-sec"${showLib || showSrc || showStock ? '' : ' hidden'}><div class="s-label">Get frequencies</div>
    ${showLib ? `<div class="s-grp" data-help="src:lib">Your lists</div>
    <button class="s-item${S.panel?.t === 'lib' ? ' on' : ''}" data-act="lib">${ic('book')}Frequency library<span class="meta" title="Fit the session radio">${lib === null ? '' : lib}</span></button>` : ''}
    ${showSrc ? `<div class="s-grp" data-help="src:online">Public databases <span><button data-act="srcchoose" data-menu title="Choose which ones to show" aria-label="Choose which public databases to show">${ic('sliders', 13)}</button><button data-act="srctoggle" aria-label="Show online sources">${ic(S.sideOpen.src === false ? 'chev' : 'chevd', 14)}</button></span></div>
    ${S.sideOpen.src === false ? '' : shownSrc.map(x => `<button class="s-item${x.down ? ' unavail' : ''}" data-act="source" data-id="${esc(x.id)}" title="${esc(x.down ? `${x.name} ${x.down === 'timeout' ? 'did not answer' : 'refused the last search'}. The problem is on its side; you can try again.` : x.info)}">${ic('globe', 15)}<span class="t">${esc(x.name)}</span>${x.down ? '<span class="meta">unavailable</span>' : ''}</button>`).join('')}
    ${S.sideOpen.src === false ? '' : (() => { const other = (S.sources || []).filter(x => !x.covers); if (!other.length) return '';
      return `<button class="s-item faint" data-act="othersrc" style="font-size:12.5px">${ic(S.sideOpen.other ? 'chevd' : 'chev', 13)}Other countries · ${other.length}</button>` +
        (S.sideOpen.other ? other.map(x => `<button class="s-item" data-act="source" data-id="${esc(x.id)}" title="${esc(x.info)} Covers ${esc(x.countries.slice(0, 6).join(', '))}${x.countries.length > 6 ? '…' : ''}">${ic('globe', 15)}<span class="t">${esc(x.name)}</span><span class="meta">${esc(x.countries[0] || '')}</span></button>`).join('') : ''); })()}` : ''}
    ${showStock ? `<div class="s-grp" data-help="src:stock">Ready-made lists <button data-act="stocktoggle" aria-label="Show ready-made lists">${ic(S.sideOpen.stock ? 'chevd' : 'chev', 14)}</button></div>
    ${S.sideOpen.stock ? st.stock.map(n => `<button class="s-item" data-act="stock" data-name="${esc(n)}">${ic('box', 15)}<span class="t">${esc(n)}</span></button>`).join('') : ''}` : ''}</div>
    ${block('recent') ? `<div class="s-sec"><div class="s-label">Recent</div>${st.recent.slice(0, 6).map(p => `<button class="s-item" data-act="recent" data-path="${esc(p)}" aria-label="${esc(p.split(/[\\/]/).pop())}" aria-description="${esc(p)}" title="${esc(p)}">${ic('clock', 15)}<span class="t">${esc(p.split(/[\\/]/).pop())}</span></button>`).join('') || '<div class="s-empty">No recent files</div>'}</div>` : ''}
    <div class="side-foot"><button class="s-item" data-act="interface">${ic('sliders', 15)}Interface</button>${showLib ? `<button class="s-item" data-act="libsettings">${ic('gear', 15)}Library settings</button>` : ''}<button class="s-item" data-act="help" data-menu>${ic('help', 15)}Help</button><button class="s-item" data-act="tour">${ic('target', 15)}Tour of the app</button>
    <button class="s-chirp" data-act="about" title="CHIRP Studio runs on CHIRP: its radio drivers, checks and file formats">${ic('wave', 13)}<span>Built on <b>CHIRP</b></span></button></div>`;
  $('#side').innerHTML = h;
});

// ---- main ----------------------------------------------------------------------------
registerPart('main', () => {
  const m = $('#main');
  const sc = m.querySelector('.page-scroll'); const keep = sc ? sc.scrollTop : 0;
  const focusId = document.activeElement?.id;
  if (S.route.view === 'home' || !S.route.doc) m.innerHTML = homeView();
  else m.innerHTML = docView();
  const sc2 = m.querySelector('.page-scroll'); if (sc2) sc2.scrollTop = keep;
  if (S.route.view === 'doc' && S.route.sub === 'mem') {
    const d = curDoc();
    const el = m.querySelector('.tscroll');
    if (el && d.loaded) table.mountTable(el, d);
  }
  if (focusId) { const f = document.getElementById(focusId); if (f && f.tagName === 'INPUT') { f.focus(); f.setSelectionRange?.(f.value.length, f.value.length); } }
});
registerPart('head', () => {
  const el = $('#page-head');
  if (el && S.route.view === 'doc') { el.outerHTML = headHTML(summary(S.route.doc), curDoc()); drawBar(); }
  else if (S.route.view === 'home') render('main');
});
registerPart('home', () => { if (S.route.view === 'home') render('main'); });
registerPart('viewbar', () => {
  const el = $('#viewbar');
  if (!el || S.route.sub !== 'mem') return;
  const fid = document.activeElement?.id;
  el.outerHTML = viewbarHTML(curDoc());
  drawBar();
  if (fid === 'filterq') { const f = $('#filterq'); f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
});
registerPart('table', () => {
  const d = curDoc();
  if (!d || S.route.sub !== 'mem') return;
  const el = $('#main .tscroll');
  if (el && d.loaded) { const ctx = table.tableCtx(); if (ctx && ctx.el === el) table.refreshTable(); else table.mountTable(el, d); }
});
registerPart('panel', () => {
  const p = $('#panel');
  if (!S.panel) { p.hidden = true; p.innerHTML = ''; return; }
  p.hidden = false;
  if (S.panel.t === 'lib') renderLibrary(p); else renderDetail(p);
});
registerPart('selbar', () => {
  const b = $('#selbar'), d = curDoc();
  const n = d && S.route.sub === 'mem' ? d.sel.size : 0;
  document.body.classList.toggle('has-sel', n > 0);
  if (!n) { b.hidden = true; return; }
  b.hidden = false;
  if (summary(d.id)?.readonly) {
    b.innerHTML = `<span class="n"><span>${n} selected</span>${n <= 4 ? ` <span>(${table.selected(d).map(r => '#' + esc(r.extd_number || r.number)).join(', ')})</span>` : ''}</span><button data-sact="copyto" data-help="sel:copyto" data-menu>${ic('copy', 14)}Copy into a radio</button>
      <button data-sact="copy" data-help="sel:copy">${ic('copy', 14)}Copy</button><button data-sact="export" data-help="sel:export">${ic('export', 14)}Export</button>
      <button data-sact="clear" data-help="sel:clear" aria-label="Clear selection">${ic('x', 14)}</button>`;
    return;
  }
  b.innerHTML = `<span class="n"><span>${n} selected</span>${n <= 4 ? ` <span>(${table.selected(d).map(r => '#' + esc(r.extd_number || r.number)).join(', ')})</span>` : ''}</span>
    <button data-sact="edit" data-help="sel:edit" ${n < 2 ? 'aria-disabled="true"' : ''}>${ic('sliders', 14)}Edit</button>
    <button data-sact="up" data-help="sel:up">${ic('aup', 14)}Up</button><button data-sact="down" data-help="sel:down">${ic('adown', 14)}Down</button>
    <button data-sact="cluster" data-help="sel:cluster" ${n < 2 ? 'aria-disabled="true"' : ''}>${ic('rows', 14)}Cluster</button>
    <button data-sact="sort" data-help="sel:sort" data-menu ${n < 2 ? 'aria-disabled="true"' : ''}>${ic('sort', 14)}Renumber</button>
    <button data-sact="copy" data-help="sel:copy">${ic('copy', 14)}Copy</button><button data-sact="cut" data-help="sel:cut">${ic('cut', 14)}Cut</button>
    <button data-sact="identify" data-help="sel:identify">${ic('search', 14)}Identify</button>
    <button data-sact="export" data-help="sel:export">${ic('export', 14)}Export</button>
    <button data-sact="del" data-help="sel:del">${ic('trash', 14)}Delete</button>
    <button data-sact="clear" data-help="sel:clear" aria-label="Clear selection">${ic('x', 14)}</button>`;
});

// Memories that still have no real name (empty, digits only, "CH 12"…)
function unnamedCount(id) {
  const d = docState(id);
  return d.loaded ? d.rows.filter(r => !r.empty && !r.extd_number && UNNAMED.test(r.name || '')).length : null;
}
const CHIRP_CREDIT = () => `<div class="chirp-credit">${ic('wave', 16)}<span><b>Built on CHIRP.</b> Every radio driver, the memory checks, band plans, ready-made lists and file formats come from CHIRP, the free radio programming software by Dan Smith and the CHIRP contributors. <button class="linkbtn" data-act="about">About CHIRP Studio and CHIRP</button></span></div>`;

// Simple: only your radios, their names and naming them from the databases
// With no radio open yet: the first step, next to the drawing
const homeHero = () => `<div class="hero"><div class="hero-t"><h1>Program your radio</h1>
      <p>Connect your radio with its programming cable and choose <b>Read my radio</b>. Its channels and settings appear here. Your radio does not change, and a copy is kept.</p>
      <div class="actions"><button class="btn primary" data-act="download">${ic('down')}Read my radio</button><button class="btn" data-act="open">${ic('folder')}Open file</button></div></div>
      <div class="hero-a">${radioArt('front')}${radioArt('left')}</div></div>`;

function homeSimple() {
  const st = S.state;
  const radios = st.docs.filter(x => !x.csv && !x.readonly);
  return `<div class="page-scroll"><div class="home">
    ${radios.length ? `<div class="hero small"><div class="hero-t"><h1>Your radios</h1>
      <p>See what each radio holds, give its frequencies a name and let the databases suggest names for the ones you don't recognise.</p></div></div>` : homeHero()}
    ${jobBanners()}
    <div class="home-grid">
      <button class="home-card" data-act="download"><span class="t">${ic('down', 18)}Read my radio</span><small>Brings in its channels and settings over the cable. Your radio does not change.</small></button>
      <button class="home-card" data-act="open"><span class="t">${ic('folder', 18)}Open a saved radio</span><small>A radio file (.img) you saved before.</small></button>
    </div>
    ${radios.length ? `<h2>Open now</h2><div class="list simple-radios" style="margin-bottom:24px">${radios.map(d => { const u = unnamedCount(d.doc), n = docState(d.doc).loaded ? docState(d.doc).rows.filter(r => !r.empty).length : null;
      return `<div class="sr-row"><button data-act="doc" data-id="${d.doc}">${ic('radio', 16)}<span>${esc(docName(d))}</span><small>${n === null ? esc(d.path || 'Not saved yet') : `${n} memories${u ? ` · ${u} without a name` : ''}`}</small></button>
        <button class="btn sm${u ? ' primary' : ''}" data-act="identifydoc" data-id="${d.doc}" title="Suggest names from your lists and the channel plans">${ic('search', 14)}${u ? `Name ${u}` : 'Check names'}</button></div>`; }).join('')}</div>` : ''}
    ${block('recent') && st.recent.length ? `<h2>Recent files</h2><div class="list" style="margin-bottom:24px">${st.recent.filter(p => /\.img$/i.test(p)).slice(0, 6).map(p => `<button data-act="recent" data-path="${esc(p)}" aria-label="${esc(p.split(/[\\/]/).pop())}" aria-description="${esc(p)}">${ic('clock', 16)}<span>${esc(p.split(/[\\/]/).pop())}</span><small>${esc(p)}</small></button>`).join('')}</div>` : ''}
    <p class="faint" style="font-size:12.5px">Need lists, public databases or banks? Choose <button class="linkbtn" data-act="interface">Pro</button> in Interface.</p>
    ${CHIRP_CREDIT()}
  </div></div>`;
}

function homeView() {
  if (!atLeast('standard')) return homeSimple();
  const st = S.state;
  const r = st.session_radio;
  return `<div class="page-scroll"><div class="home">
    ${st.docs.some(x => !x.csv && !x.readonly) ? `<div class="hero small"><div class="hero-t"><h1>Program your radio</h1>
      <p>${r ? `Working with <b>${esc(r.vendor)} ${esc(r.model)}</b>. ` : ''}Read your radio to start, or open a saved file.</p></div></div>`
    : homeHero()}
    ${jobBanners()}
    <div class="home-grid">
      <button class="home-card" data-act="download"><span class="t">${ic('down', 18)}Read my radio</span><small>Brings in its channels and settings over the cable. Your radio does not change.</small></button>
      <button class="home-card" data-act="open"><span class="t">${ic('folder', 18)}Open file</span><small>A radio image (.img) or a CHIRP CSV.</small></button>
      <button class="home-card" data-act="lib"><span class="t">${ic('book', 18)}Frequency library</span><small>Your own frequency lists, filtered for ${r ? esc(r.model) : 'the radio you choose'}.</small></button>
      <button class="home-card" data-act="new"><span class="t">${ic('plus', 18)}New file</span><small>An empty CSV to collect memories and paste into any radio later.</small></button>
    </div>
    ${st.docs.length ? `<h2>Open now</h2><div class="list" style="margin-bottom:24px">${st.docs.map(d => `<button data-act="doc" data-id="${d.doc}">${ic(d.csv ? 'file' : 'radio', 16)}<span>${esc(d.csv ? d.title : docName(d))}</span><small>${esc(d.path || 'Not saved yet')}</small></button>`).join('')}</div>` : ''}
    ${st.recent.length ? `<h2>Recent files</h2><div class="list" style="margin-bottom:24px">${st.recent.map(p => `<button data-act="recent" data-path="${esc(p)}" aria-label="${esc(p.split(/[\\/]/).pop())}" aria-description="${esc(p)}">${ic('clock', 16)}<span>${esc(p.split(/[\\/]/).pop())}</span><small>${esc(p)}</small></button>`).join('')}</div>` : ''}
    ${atLeast('standard') ? `<h2>Where frequencies come from</h2>
    <div class="home-src"><div data-help="src:lib">${ic('book', 16)}<b>Your lists</b><small>Lists you keep yourself: a CSV or Excel file, a link to one (GitHub works). Your own data, not an official register.</small></div><div data-help="src:online">${ic('globe', 16)}<b>Public databases</b><small>RepeaterBook, przemienniki, satellites… searched near you, from the sidebar.</small></div><div data-help="src:stock">${ic('box', 16)}<b>Ready-made lists</b><small>Lists that come with CHIRP (PMR446, marine, calling channels). Open one and copy what you need.</small></div></div>` : ''}
    ${block('stock') && atLeast('standard') ? `<h2>Ready-made lists</h2><div class="list">${st.stock.slice(0, 8).map(n => `<button data-act="stock" data-name="${esc(n)}">${ic('box', 16)}<span>${esc(n)}</span></button>`).join('')}</div>` : ''}
    ${CHIRP_CREDIT()}
  </div></div>`;
}

function headHTML(s, d) {
  const f = d.features;
  const used = d.loaded ? d.rows.filter(r => !r.empty).length : 0;
  const busy = s.busy || Object.values(S.jobs).some(j => j.doc === s.doc);
  const crumb = { set: 'Settings', bank: 'Banks', mem: s.readonly ? 'Results' : 'Memories' }[S.route.sub] || 'Memories';
  if (s.readonly) {
    const sel = d.sel.size;
    return `<div class="page-head" id="page-head">
      <div class="crumbs"><button data-act="home" style="color:inherit">Home</button>${ic('chev', 12)}${s.stock ? 'Ready-made lists' : 'Online sources'}${ic('chev', 12)}${s.stock ? esc(docLabel(s)) : 'Results'}</div>
      <div class="title-row"><div class="r-ico">${ic(s.stock ? 'box' : 'globe', 21)}</div><h1>${esc(docLabel(s))}</h1><span class="status">${s.stock ? 'Read-only ready-made list' : 'Read-only search results'}</span></div>
      <div class="props"><span><b>${used}</b> ${s.stock ? 'frequencies' : 'results'}</span>${d.fit && d.fitRadio ? `<span><b>${Object.values(d.fit).filter(x => x.ok).length}</b> fit your ${esc(d.fitRadio)}</span>` : ''}<span>${s.stock ? 'A reference list that comes with CHIRP. Copy what you want into a radio, or save it as your own list to change it.' : 'Copy what you want into a radio; CHIRP converts and checks each memory for it.'}</span></div>
      <div class="actions">
        <button class="btn primary" data-act="copyto" data-menu>${ic('copy')}${sel ? `Copy ${sel} selected into a radio` : 'Copy all shown into a radio'}</button>
        ${s.source_id ? `<button class="btn" data-act="changesearch" data-id="${esc(s.source_id)}">${ic('sliders')}Change search</button>` : ''}
        ${s.stock ? `<button class="btn" data-act="saveown">${ic('save')}Save as my list…</button>` : ''}
        <button class="btn" data-act="exportdoc">${ic('export')}Export CSV</button>
        <button class="btn" data-act="printdoc">${ic('file')}Print</button>
        <button class="btn ghost" data-act="closedoc">${ic('x')}${s.stock ? 'Close list' : 'Close results'}</button>
      </div>
      ${jobBanners(j => j.kind === 'query')}
      <div class="tabs" role="tablist"><button role="tab" aria-selected="true">${ic('wave', 15)}${s.stock ? 'Frequencies' : 'Results'}</button></div></div>`;
  }
  return `<div class="page-head" id="page-head">
    <div class="crumbs"><button data-act="home" style="color:inherit">Home</button>${ic('chev', 12)}${esc(s.vendor)} ${esc(s.model)}${ic('chev', 12)}${crumb}</div>
    <div class="title-row"><div class="r-ico">${ic(s.live ? 'wave' : s.csv ? 'file' : 'radio', 21)}</div><h1>${esc(docLabel(s))}</h1>${!s.csv && !s.readonly && s.path && aliases()[s.path] ? `<span class="faint" style="font-size:13px">${esc(s.vendor + ' ' + s.model)}</span>` : ''}
      <span class="status${s.modified && !s.live ? ' mod' : ''}" title="${esc(s.path || '')}">${s.live ? '<span class="dot live"></span>Live radio · each edit is written to the radio straight away, and Undo writes the old value back' : s.modified ? `${ic('save', 13)}Unsaved changes` : s.path ? `${ic('file', 13)}${esc(s.title)}` : 'Not saved yet'}</span></div>
    ${f ? `<div class="props"><span><b>${used}</b> of ${s.slots} memories in use</span><span>Bands <b>${esc(bandsText(f.valid_bands))}</b></span>${f.valid_modes.length ? `<span>Modes <b>${esc(f.valid_modes.slice(0, 6).join(', '))}${f.valid_modes.length > 6 ? '…' : ''}</b></span>` : ''}${f.has.has_name ? `<span>Names up to <b>${f.valid_name_length}</b> characters</span>` : ''}${!s.csv && unnamedCount(s.doc) ? `<span><button class="linkbtn" data-act="view" data-v="unnamed" title="Show the memories without a name"><b>${unnamedCount(s.doc)}</b> without a name</button></span>` : ''}</div>` : '<div class="props">Loading…</div>'}
    ${s.downloaded && !s.path ? `<div class="xfer">${ic('down', 14)}<span>Read from the radio at ${clock(s.downloaded)}, not saved to a file yet.</span><button class="linkbtn" data-act="save">Save a copy now</button></div>` : ''}
    ${s.radio_copy ? `<div class="xfer">${ic('save', 14)}<span>What the radio held before was saved at ${clock(s.radio_copy.at)}</span><button class="linkbtn" data-act="recent" data-path="${esc(s.radio_copy.path)}" title="${esc(s.radio_copy.path)}">Open that copy</button></div>` : ''}
    ${s.uploaded ? `<div class="xfer">${ic('check', 14)}<span>Written to the radio at ${clock(s.uploaded.at)}</span>${s.uploaded.copy ? `<button class="linkbtn" data-act="recent" data-path="${esc(s.uploaded.copy)}" title="${esc(s.uploaded.copy)}">Open the copy that was sent</button>` : ''}</div>` : ''}
    <div class="actions">
      ${s.csv ? '' : `<button class="btn primary" data-act="download" title="Bring in what the radio holds: download (Alt D)">${ic('down')}Read radio</button>
      ${s.live ? '' : `<button class="btn" data-act="upload" title="Replace what the radio holds with this: upload (Alt U)" ${busy ? 'disabled' : ''}>${ic('up')}Save to radio</button>`}`}
      ${s.live ? '' : `<button class="btn${s.csv ? ' primary' : ''}" data-act="save" title="Save the file on this computer (Ctrl S)" ${busy ? 'disabled' : ''}>${ic('save')}Save file</button>`}
      ${atLeast('standard') ? `<button class="btn" data-act="addmenu" data-menu title="From your lists, public databases or ready-made lists">${ic('plus')}Add frequencies${ic('chevd', 13)}</button>
      <button class="btn" data-act="identify" title="Guess what the stored frequencies are">${ic('search')}Identify</button>`
      : `<button class="btn" data-act="identify" title="Suggest names from your lists and the channel plans">${ic('search')}Name from the databases</button>`}
      <button class="btn ghost" data-act="docmenu" data-menu aria-label="More actions" title="Save as, import, export, print…">${ic('more')}</button>
      <span class="spacer"></span>
      ${atLeast('standard') ? '' : '<span hidden>'}<button class="switch" role="switch" aria-checked="${S.state.auto_edits}" data-act="auto" title="Fill in repeater offsets, steps and modes from the band plan when you type a frequency. Change the band plan in the ⋯ menu.">${ic('bolt', 15)}Automatic edits<span class="tr"></span></button>${atLeast('standard') ? '' : '</span>'}
    </div>
    ${jobBanners(j => j.doc === s.doc || j.kind === 'download')}
    <div class="tabs" role="tablist"><button role="tab" aria-selected="${S.route.sub === 'mem'}" data-act="sub" data-id="${s.doc}" data-sub="mem">${ic('wave', 15)}Memories</button>
      ${s.has_bank && atLeast('standard') ? `<button role="tab" aria-selected="${S.route.sub === 'bank'}" data-act="sub" data-id="${s.doc}" data-sub="bank">${ic('rows', 15)}Banks</button>` : ''}
      ${s.has_settings ? `<button role="tab" aria-selected="${S.route.sub === 'set'}" data-act="sub" data-id="${s.doc}" data-sub="set">${ic('sliders', 15)}Settings</button>` : ''}</div>
  </div>`;
}

function viewbarHTML(d) {
  const { e, w } = table.issueCounts(d);
  const used = d.rows.filter(r => !r.empty).length;
  return `<div id="viewbar"><div class="viewbar">
    ${isList(d.id) && d.fit && d.fitRadio ? (() => { const ok = Object.values(d.fit).filter(x => x.ok).length, tot = Object.keys(d.fit).length, on = pref('device_filter', true) !== false;
      return `<span class="chip" title="Set by the Only compatible switch at the top">${ic('radio', 14)}${on ? `Showing the ${ok} of ${tot} that fit ${esc(d.fitRadio)}` : `Showing all ${tot} · ${ok} fit ${esc(d.fitRadio)}`}</span>`; })() : ''}
    ${isList(d.id) && !d.fitRadio ? `<button class="btn sm ghost" data-act="session">${ic('radio', 14)}Choose your radio to hide what does not fit</button>` : ''}
    <button class="vtab${d.view === 'all' ? ' on' : ''}" data-act="view" data-v="all">${ic('rows', 14)}All slots</button>
    <button class="vtab${d.view === 'used' ? ' on' : ''}" data-act="view" data-v="used">${ic('check', 14)}In use <span class="n">${used}</span></button>
    ${e + w ? `<button class="vtab${d.view === 'issues' ? ' on' : ''}" data-act="view" data-v="issues" title="Memories this radio would reject or change">${ic(e ? 'err' : 'warn', 14)}<span style="color:var(--${e ? 'err' : 'warn'})">${e ? `${e} to fix` : ''}${e && w ? ' · ' : ''}${w ? `${w} warning${w > 1 ? 's' : ''}` : ''}</span></button>` : ''}
    ${(n => n || d.view === 'dupes' ? `<button class="vtab${d.view === 'dupes' ? ' on' : ''}" data-act="view" data-v="dupes" title="Memories on the same frequency, even with different names">${ic('copy', 14)}Repeated <span class="n">${n}</span></button>` : '')(table.dupes(d).size)}
    ${d.view === 'unnamed' ? `<button class="vtab on" data-act="view" data-v="unnamed">${ic('search', 14)}Unnamed <span class="n">${unnamedCount(d.id)}</span></button>` : ''}
    <span class="spacer"></span>
    <label class="filter${d.queryError ? ' bad' : ''}" title="Filter. Plain text or CHIRP queries">${ic('filter', 15)}<input id="filterq" placeholder="Filter… e.g. freq<144,148>" value="${esc(d.filter)}" autocomplete="off" aria-label="Filter memories"${d.queryError ? ' aria-invalid="true" aria-describedby="filter-msg"' : ''}></label>
    ${d.sort ? `<span class="chip">${ic('sort', 13)}${esc(d.sort.k === 'loc' ? '#' : (table.allColumns(d).find(c => c.k === d.sort.k)?.l || d.sort.k))} ${d.sort.dir > 0 ? '↑' : '↓'}<button data-act="clearsort" aria-label="Clear sort">${ic('x', 13)}</button></span>` : ''}
    <button class="btn sm ghost" data-act="sortmenu" data-menu>${ic('sort', 15)}Sort</button>
    <button class="btn sm ghost" data-act="colmenu" data-menu>${ic('cols', 15)}Columns</button>
    ${summary(d.id)?.readonly ? '' : `<button class="btn sm ghost" data-act="undo" title="Undo (Ctrl Z)" aria-label="Undo">${ic('undo', 15)}</button>
    <button class="btn sm ghost" data-act="redo" title="Redo (Ctrl Y)" aria-label="Redo">${ic('redo', 15)}</button>
    <button class="btn sm primary" data-act="newmem">${ic('plus', 15)}New</button>`}</div>
    ${d.sort ? `<div class="hint">${ic('warn', 14)}This view is sorted. Drag-to-move is paused so slot numbers stay where they are.
      <button class="btn xs ghost" data-act="clearsort">Clear sort</button><button class="btn xs ghost" data-act="renumberview">Renumber memories in this order</button></div>` : ''}
    ${d.filter ? `<div class="hint">${d.queryError ? `<span class="hint-err" id="filter-msg">${ic('err', 14)}<span>${esc(d.queryError)}</span></span>` : `<span>Showing ${d.matched ? d.matched.size : 0} matching.</span>`}<span>Examples:</span> <code data-q='name~"rpt"'>name~"rpt"</code><code data-q="freq<430,440>">freq&lt;430,440&gt;</code><code data-q='mode="NFM"'>mode="NFM"</code><code data-q='tmode IN ["Tone","TSQL"]'>tmode IN ["Tone","TSQL"]</code></div>` : ''}
  </div>`;
}

// What stays at hand over the table when the header has scrolled away
function barHTML(s, d) {
  const busy = s.busy || Object.values(S.jobs).some(j => j.doc === s.doc);
  return `<div id="t-bar" inert><div class="t-bar">
    <button class="t-name" data-act="totop" title="Back to the top">${ic('aup', 15)}<b data-noi18n>${esc(docLabel(s))}</b>${s.modified && !s.live ? '<span class="dot" title="Unsaved changes"></span>' : ''}</button>
    <label class="filter${d.queryError ? ' bad' : ''}" title="${esc(d.queryError || 'Filter. Plain text or CHIRP queries')}">${ic('filter', 15)}<input id="filterq2" placeholder="Filter… e.g. freq<144,148>" value="${esc(d.filter)}" autocomplete="off" aria-label="Filter memories"></label>
    <span class="spacer"></span>
    ${s.readonly ? `<button class="btn sm" data-act="copyto" data-menu>${ic('copy', 15)}<span>${d.sel.size ? `Copy ${d.sel.size} selected into a radio` : 'Copy all shown into a radio'}</span></button>` : `
    ${s.csv || s.live ? '' : `<button class="btn sm" data-act="upload" title="Replace what the radio holds with this: upload (Alt U)" ${busy ? 'disabled' : ''}>${ic('up', 15)}<span>Save to radio</span></button>`}
    ${s.live ? '' : `<button class="btn sm" data-act="save" title="Save the file on this computer (Ctrl S)" ${busy ? 'disabled' : ''}>${ic('save', 15)}<span>Save file</span></button>`}`}
  </div></div>`;
}
function drawBar() {
  const el = $('#t-bar'), d = curDoc(); if (!el || !d) return;
  const inp = $('#filterq2'), had = document.activeElement === inp, at = had && [inp.selectionStart, inp.selectionEnd];
  el.outerHTML = barHTML(summary(d.id), d);
  table.syncStuck(true);
  if (had) { const f = $('#filterq2'); f.focus({ preventScroll: true }); f.setSelectionRange(...at); }
}

function docView() {
  const s = summary(S.route.doc), d = curDoc();
  if (!s) return homeView();
  if (S.route.sub === 'set') return headHTML(s, d) + `<div class="page-scroll">${settingsView(d)}</div>`;
  if (S.route.sub === 'bank') return headHTML(s, d) + `<div class="page-scroll">${banksView(d)}</div>`;
  if (!d.loaded) return headHTML(s, d) + '<div class="tempty"><span class="spin" style="display:inline-block"></span> Reading memories…</div>';
  return `<div class="tscroll page" tabindex="0" aria-label="Memories"><div class="t-in">${barHTML(s, d)}<div class="t-top">${headHTML(s, d)}${viewbarHTML(d)}</div><div class="t-grid"></div></div></div>`;
}

// ---- filter --------------------------------------------------------------------------
const runFilter = debounce(async (d) => {
  if (!d.filter.trim()) { d.matched = null; d.queryError = null; render('viewbar', 'table'); return; }
  try {
    const res = await rpc('memory.query', { doc: d.id, query: d.filter });
    if (res.error) { d.queryError = res.error; } else { d.queryError = null; d.matched = new Set(res.matched.map(slotKey)); }
  } catch (e) { d.queryError = e.message; }
  if (d.queryError) d.matched = null;   // never show an older filter's rows
  announce(d.queryError || `Showing ${d.matched.size} matching.`);
  render('viewbar', 'table');
}, 220);

// ---- menus ----------------------------------------------------------------------------
function docMenu(a) {
  const id = S.route.doc, s = summary(id);
  showMenu(a, [
    ...(s.live ? [{ l: 'Read again from the radio', icon: 'sync', run: async () => { try { await rpc('doc.reread', { doc: id }); await loadDoc(id, true); render('main'); toast(`${ic('check', 14)} Memories read again from the radio`); } catch (e) { showError(e); } } }]
      : [{ l: 'Save as…', icon: 'save', k: 'Ctrl Alt S', run: () => saveDoc(id, true) }]),
    ...(s.csv || s.readonly ? [] : [{ l: 'Name this radio…', icon: 'radio', run: () => renameDoc(id) }]),
    ...(atLeast('standard') ? [{ l: 'Import from another file…', icon: 'import', run: () => importInto() }] : []),
    ...(!atLeast('standard') ? [] : [{ l: `Band plan: ${((S.state.bandplans.find(b => b.enabled) || {}).name || '').replace(/ \(.*\)$/, '')}`, icon: 'map', run: () => setTimeout(() => showMenu(a, [{ h: 'Band plan for automatic edits' }, ...S.state.bandplans.map(b => ({ l: b.name, chk: b.enabled, run: () => setBandplan(b.id) }))]), 0) }]),
    ...(s.readonly ? [] : [{ l: 'Save as my list…', icon: 'book', title: 'Saved as a list in the library: these memories can then be added to any radio.', run: () => saveAsList(id, curDoc().sel.size ? table.selected(curDoc()).map(table.numOf) : []) }]),
    { l: 'Export to CSV…', icon: 'export', k: 'Ctrl E', run: () => exportCsv(id) },
    { l: 'Print…', icon: 'file', k: 'Ctrl P', run: () => printDoc(id) },
    ...(atLeast('pro') ? [{ l: 'Prepare a bug report…', icon: 'warn', run: () => bugReport() }] : []),
    ...(s.live ? [] : [{ l: 'Reload from disk', icon: 'sync', disabled: !s.path, run: async () => { if (s.modified && !await confirmDialog('Discard changes?', 'Reloading drops unsaved edits.', 'Reload', { danger: true })) return; await rpc('file.close', { doc: id, force: true }); await openFile(s.path); } }]),
    { sep: 1 },
    { l: 'Close', icon: 'x', k: 'Ctrl W', run: () => closeDoc(id) },
  ]);
}
function sortMenu(a) {
  const d = curDoc();
  const cols = table.columns(d).filter(c => !c.extra);
  const sel = table.selected(d).filter(r => !r.extd_number && !r.empty);
  showMenu(a, [
    { h: 'Sort this view (slot numbers stay)' },
    { l: 'Slot number', chk: !d.sort || d.sort.k === 'loc', run: () => { d.sort = null; render('viewbar', 'table'); } },
    ...cols.map(c => ({ l: c.l, chk: d.sort?.k === c.k, run: () => { d.sort = { k: c.k, dir: 1 }; render('viewbar', 'table'); } })),
    { sep: 1 },
    { h: 'Renumber memories (changes slot numbers)' },
    { l: `${sel.length > 1 ? 'Selected' : 'All'} by frequency`, icon: 'sort', run: () => table.sortRows(d, sel.length > 1 ? sel : d.rows.filter(r => !r.extd_number && !r.empty), 'freq') },
    { l: `${sel.length > 1 ? 'Selected' : 'All'} by name`, icon: 'sort', run: () => table.sortRows(d, sel.length > 1 ? sel : d.rows.filter(r => !r.extd_number && !r.empty), 'name') },
    { l: 'Cluster selected together', icon: 'rows', disabled: sel.length < 2, run: () => table.clusterRows(d, sel) },
  ]);
}
function colMenu(a) {
  const d = curDoc();
  const hid = table.hiddenCols();
  const toggle = async k => { hid.has(k) ? hid.delete(k) : hid.add(k); await setPref('hidden_cols', [...hid]); render('table'); };
  const extras = table.allColumns(d).filter(c => c.extra);
  showMenu(a, [
    { h: 'Columns' },
    ...table.allColumns(d).filter(c => !c.extra && c.k !== 'freq' && !(!atLeast('standard') && SIMPLE_HIDDEN_COLS.has(c.k))).map(c => ({ l: c.l, chk: !hid.has(c.k), run: () => toggle(c.k) })),
    ...(!atLeast('standard') ? [{ l: 'More columns in Pro (Interface)', icon: 'sliders', run: () => setupDialog() }] : []),
    { sep: 1 },
    ...(extras.length ? [{ l: `Radio-specific fields (${extras.length})`, chk: pref('extras', false), run: async () => { await setPref('extras', !pref('extras', false)); render('table'); } }] : []),
    { l: 'TX frequency instead of duplex/offset', chk: pref('txwf', false), run: async () => { await setPref('txwf', !pref('txwf', false)); render('table'); } },
    { l: 'Compact rows', chk: pref('density') === 'compact', run: async () => { await setPref('density', pref('density') === 'compact' ? 'comfortable' : 'compact'); applyTheme(); render('table'); } },
  ]);
}
function newMenu(a) {
  showMenu(a, [
    { l: 'Read my radio…', icon: 'down', k: 'Alt D', run: () => downloadFlow() },
    { l: 'Open file…', icon: 'folder', k: 'Ctrl O', run: () => openFile() },
    { l: 'New empty file', icon: 'plus', k: 'Ctrl N', run: () => newFile() },
    { sep: 1 }, { h: 'Stock configs' },
    ...S.state.stock.map(n => ({ l: n, icon: 'box', run: () => openStock(n) })),
  ], { filter: true });
}
async function importInto() {
  const d = curDoc(); if (!d) return;
  const before = Object.keys(S.docs);
  const doc = await openFile();
  if (!doc) return;
  goDoc(d.id);
  toast(`Opened ${esc(doc.title)} next to this radio. Select memories there, copy them, and paste here; CHIRP converts them for ${esc(summary(d.id).model)}.`, { ms: 9000, action: { label: 'Show it', run: () => goDoc(doc.doc) } });
}

// ---- commands for the palette -----------------------------------------------------------
setCommands(() => {
  const d = curDoc(), id = S.route.doc, s = id && summary(id);
  const cmds = [
    { g: 'Radio', l: 'Read my radio', kw: 'download descargar import importar leer', i: 'down', k: 'Alt D', run: () => downloadFlow() },
    { g: 'Radio', l: 'Save to radio', kw: 'upload subir write escribir enviar', i: 'up', k: 'Alt U', when: () => s && !s.csv, run: () => uploadFlow(id) },
    { g: 'Radio', l: 'Choose session radio…', i: 'radio', run: () => sessionPicker() },
    { g: 'Library', l: 'Set my location…', kw: 'where am i area zone near ubicación', i: 'pin', run: () => openLocation() },
    { g: 'Radio', l: `${S.state.auto_edits ? 'Turn off' : 'Turn on'} automatic edits`, i: 'bolt', run: () => toggleAuto() },
    ...S.state.bandplans.map(b => ({ g: 'Band plan', l: `Use ${b.name}`, i: 'map', run: () => setBandplan(b.id) })),
    { g: 'File', l: 'Open file…', i: 'folder', k: 'Ctrl O', run: () => openFile() },
    { g: 'File', l: 'New empty file', i: 'plus', run: () => newFile() },
    { g: 'File', l: 'Save file', i: 'save', k: 'Ctrl S', when: () => !!s && !s.live, run: () => saveDoc(id) },
    { g: 'File', l: 'Save as…', i: 'save', when: () => !!s && !s.live, run: () => saveDoc(id, true) },
    { g: 'Library', l: 'Save as my list…', kw: 'my list library csv mi lista', i: 'book', when: () => !!s && !s.readonly, run: () => saveAsList(id) },
    { g: 'Library', l: 'Make your list from the template', kw: 'template plantilla csv excel ai llm prompt', i: 'file', run: () => listGuide() },
    { g: 'File', l: 'Export to CSV…', i: 'export', k: 'Ctrl E', when: () => !!s, run: () => exportCsv(id) },
    { g: 'File', l: 'Close this radio', i: 'x', k: 'Ctrl W', when: () => !!s, run: () => closeDoc(id) },
    ...S.state.stock.map(n => ({ g: 'Ready-made lists', l: n, i: 'box', run: () => openStock(n) })),
    ...S.state.recent.map(p => ({ g: 'Recent files', l: p.split(/[\\/]/).pop(), kw: p, i: 'clock', run: () => openFile(p) })),
    ...(S.sources || []).map(x => ({ g: x.covers ? 'Online sources' : 'Online sources (other countries)', l: `Search ${x.name}${x.located ? ' near me' : ''}`, i: 'globe', run: () => quickSearch(x.id) })),
    ...(S.sources || []).map(x => ({ g: 'Online sources', l: `Search ${x.name} with options…`, i: 'sliders', run: () => querySource(x.id) })),
    { g: 'Radio', l: `${pref('device_filter', true) === false ? 'Show only what fits' : 'Show everything, not only what fits'} my radio`, kw: 'device filter compatible', i: 'radio', run: () => toggleDevice() },
    { g: 'File', l: 'Print…', i: 'file', k: 'Ctrl P', when: () => !!s, run: () => printDoc(id) },
    { g: 'Help', l: 'Prepare a bug report…', i: 'warn', run: () => bugReport() },
    { g: 'Memories', l: 'Identify stored frequencies…', kw: 'recognise guess what is wizard', i: 'search', when: () => s && !s.readonly, run: () => identifyWizard(id) },
    { g: 'View', l: 'Interface: how much to show, sidebar, style…', kw: 'simple pro advanced mode style mono contrast setup', i: 'sliders', run: () => setupDialog() },
    { g: 'Help', l: 'Cable help', kw: 'usb driver port ch340 prolific ftdi cable', i: 'usb', run: () => cableHelp() },
    { g: 'Help', l: 'Take the tour of the interface', kw: 'onboarding guide help', i: 'help', run: () => startTour() },
    { g: 'Help', l: 'Keyboard shortcuts', i: 'search', run: () => shortcuts() },
    { g: 'Help', l: lang() === 'es' ? 'Interface in English' : 'Interfaz en español', kw: 'language idioma english español', i: 'globe', run: () => setLang(lang() === 'es' ? 'en' : 'es') },
    { g: 'Radio', l: 'Banks', i: 'rows', when: () => s && s.has_bank && !s.readonly, run: () => goDoc(id, 'bank') },
    { g: 'Library', l: 'Open frequency library', i: 'book', run: () => openLib() },
    { g: 'Library', l: 'Update the frequency library', kw: 'sync github refresh radio-repo', i: 'sync', run: () => syncLibrary() },
    { g: 'Library', l: 'Library settings…', i: 'gear', run: () => librarySettings() },
    { g: 'View', l: 'Show every slot', i: 'rows', when: () => !!d, run: () => { d.view = 'all'; d.expand = true; render('viewbar', 'table'); } },
    { g: 'View', l: 'Show memories in use', i: 'check', when: () => !!d, run: () => { d.view = 'used'; render('viewbar', 'table'); } },
    { g: 'View', l: 'Show every repeated frequency', kw: 'duplicate duplicates duplicadas same', i: 'copy', when: () => !!d, run: () => { d.view = 'dupes'; render('viewbar', 'table'); } },
    { g: 'View', l: 'Show problems', i: 'warn', when: () => !!d, run: () => { d.view = 'issues'; render('viewbar', 'table'); } },
    { g: 'View', l: 'Toggle TX frequency column', i: 'cols', when: () => !!d, run: async () => { await setPref('txwf', !pref('txwf', false)); render('table'); } },
    { g: 'View', l: 'Toggle compact rows', i: 'rows', run: async () => { await setPref('density', pref('density') === 'compact' ? 'comfortable' : 'compact'); applyTheme(); render('table'); } },
    { g: 'View', l: 'Change theme', i: 'moon', run: () => cycleTheme() },
    { g: 'Memories', l: 'Go to memory…', i: 'search', k: 'Ctrl G', when: () => !!d, run: () => gotoMemory() },
    { g: 'Memories', l: 'Undo', i: 'undo', k: 'Ctrl Z', when: () => !!d, run: () => table.undo(d) },
    { g: 'Memories', l: 'Redo', i: 'redo', k: 'Ctrl Y', when: () => !!d, run: () => table.redo(d) },
    { g: 'Memories', l: 'Renumber all by frequency', i: 'sort', when: () => !!d, run: () => table.sortRows(d, d.rows.filter(r => !r.extd_number && !r.empty), 'freq') },
    ...S.state.docs.map(x => ({ g: 'Go to', l: docName(x), i: x.readonly ? 'globe' : x.csv ? 'file' : 'radio', run: () => goDoc(x.doc) })),
  ];
  // Say where the memories come from: a radio, a CSV list or search results
  const where = s && (s.stock ? `In the list ${docLabel(s)}` : s.readonly ? `Results · ${docLabel(s)}` : s.csv ? `In the list ${docLabel(s)}` : `Memories of ${docLabel(s)}`);
  if (d && d.loaded) for (const r of d.rows) if (!r.empty) cmds.push({ g: where, l: `#${r.extd_number || r.number} ${r.name || ''} · ${mhz(r.freq)}`, i: 'wave', run: () => jumpTo(d, r.slot) });
  return cmds;
});
async function gotoMemory() {
  const d = curDoc(); if (!d) return;
  const n = await new Promise(resolve => {
    import('./ui.js').then(({ modal }) => modal(`<div class="modal-h"><h2>Go to memory</h2></div><div class="modal-b"><div class="field"><label for="goto-n">Number</label><input id="goto-n" autofocus></div></div><div class="modal-f"><button class="btn primary" data-go>Go</button></div>`,
      (el, done) => { const i = el.querySelector('input'); i.onkeydown = e => { if (e.key === 'Enter') done(i.value); }; el.querySelector('[data-go]').onclick = () => done(i.value); }).then(resolve));
  });
  if (n === undefined || n === null || n === '') return;
  const r = d.rows.find(x => String(x.extd_number || x.number) === String(n).trim());
  if (!r) return toast(`No memory ${esc(n)}`, { kind: 'err' });
  jumpTo(d, r.slot);
}
function jumpTo(d, slot) {
  table.revealSlot(d, slot);
  if (S.route.sub !== 'mem' || S.route.doc !== d.id) goDoc(d.id, 'mem');
  else render('viewbar', 'table', 'selbar');
}
async function toggleAuto() {
  await rpc('prefs.set', { auto_edits: !S.state.auto_edits });
  await loadState(); render('head');
  toast(`Automatic edits ${S.state.auto_edits ? 'on: offsets, steps and modes come from the band plan' : 'off'}`);
}
async function setBandplan(id) {
  await rpc('prefs.set', { bandplan: id }); await loadState(); render('head');
  toast(`Band plan: ${esc(S.state.bandplans.find(b => b.id === id)?.name)}`);
}
function openLib() { S.panel = S.panel?.t === 'lib' ? null : { t: 'lib' }; if (S.panel) loadLibrary(); render('panel', 'side'); }

// ---- click handling ----------------------------------------------------------------------
document.addEventListener('click', async e => {
  const q = e.target.closest('code[data-q]');
  if (q) { const d = curDoc(); d.filter = q.dataset.q; runFilter(d); render('viewbar'); return; }
  const sb = e.target.closest('[data-sact]');
  if (sb) return selAction(sb);
  const a = e.target.closest('[data-act]');
  if (!a || a.closest('.t-grid')) return;
  const act = a.dataset.act, d = curDoc();
  switch (act) {
    case 'totop': { const t = $('#main .tscroll'); t.scrollTop = 0; t.focus({ preventScroll: true }); break; }
    case 'burger': document.body.classList.toggle('side-open'); break;
    case 'session': sessionPicker(); break;
    case 'location': openLocation(); break;
    case 'palette': openPalette(); break;
    case 'theme': cycleTheme(); break;
    case 'home': goHome(); break;
    case 'twist': e.stopPropagation(); { const id = a.dataset.id; S.open.has(id) ? S.open.delete(id) : S.open.add(id); storage.set('openDocs', [...S.open]); render('side'); } break;
    case 'doc': goDoc(a.dataset.id); break;
    case 'sub': goDoc(a.dataset.id, a.dataset.sub); break;
    case 'lib': openLib(); break;
    case 'recent': openFile(a.dataset.path); break;
    case 'stock': openStock(a.dataset.name); break;
    case 'stocktoggle': S.sideOpen.stock = !S.sideOpen.stock; render('side'); break;
    case 'libsettings': librarySettings(); break;
    case 'tour': startTour(); break;
    case 'interface': setupDialog(); break;
    case 'help': showMenu(a, [
      { l: 'Take the tour', icon: 'chev', run: () => startTour() },
      { l: 'CHIRP documentation', icon: 'help', run: () => window.open('https://chirpmyradio.com/projects/chirp/wiki', '_blank') },
      { l: 'Cable help', icon: 'usb', run: () => cableHelp() },
      { l: 'Keyboard shortcuts', icon: 'search', run: () => shortcuts() },
      { l: lang() === 'es' ? 'Interface in English' : 'Interfaz en español', icon: 'globe', run: () => setLang(lang() === 'es' ? 'en' : 'es') },
      { l: 'Supported radios', icon: 'radio', run: () => window.open('https://chirpmyradio.com/projects/chirp/wiki/Supported_Radios', '_blank') },
      { sep: 1 },
      { h: 'CHIRP, the project behind it' },
      { l: 'CHIRP website', icon: 'wave', run: () => window.open('https://www.chirpmyradio.com', '_blank') },
      { l: 'CHIRP source code', icon: 'file', run: () => window.open('https://github.com/kk7ds/chirp', '_blank') },
      { sep: 1 },
      { l: 'Prepare a bug report…', icon: 'warn', run: () => bugReport() },
      { l: 'About CHIRP Studio', icon: 'wave', run: () => about() },
    ]); break;
    case 'source': quickSearch(a.dataset.id); break;
    case 'identify': identifyWizard(S.route.doc); break;
    case 'identifydoc': identifyWizard(a.dataset.id); break;
    case 'about': about(); break;
    case 'othersrc': S.sideOpen.other = !S.sideOpen.other; render('side'); break;
    case 'devfilter': toggleDevice(); break;
    case 'changesearch': querySource(a.dataset.id); break;
    case 'srcchoose': e.stopPropagation(); chooseSources(a); break;
    case 'closelist': e.stopPropagation(); closeDoc(a.dataset.id); break;
    case 'rename': renameDoc(S.route.doc); break;
    case 'saveown': saveOwn(S.route.doc); break;
    case 'srctoggle': S.sideOpen.src = S.sideOpen.src === false; render('side'); break;
    case 'addmenu': { const here = (S.sources || []).filter(x => x.covers);
      showMenu(a, [{ h: 'Your lists' }, { l: 'Frequency library', icon: 'book', run: () => openLib() },
        { sep: 1 }, { h: 'Public databases' }, ...here.map(x => ({ l: x.name + (x.down ? ' · unavailable' : ''), icon: 'globe', disabled: false, run: () => quickSearch(x.id) })),
        { l: 'Choose the search options…', icon: 'sliders', run: () => { const f = here.find(x => !x.down) || here[0]; if (f) querySource(f.id); } },
        { sep: 1 }, { h: 'Ready-made lists' }, ...[...S.state.stock].sort((x, y) => !/^(EU|ES) /.test(x) - !/^(EU|ES) /.test(y)).slice(0, 6).map(n => ({ l: n, icon: 'box', run: () => openStock(n) }))]); } break;
    case 'sourcemenu': { const here = (S.sources || []).filter(x => x.covers); showMenu(a, [{ h: 'Search near you, for your radio' }, ...here.map(x => ({ l: x.name, icon: 'globe', run: () => quickSearch(x.id) })), { sep: 1 }, { h: 'Choose the search options' }, ...here.map(x => ({ l: `${x.name}…`, icon: 'sliders', run: () => querySource(x.id) }))]); } break;
    case 'copyto': copyTo(a, d, d.sel.size ? table.selected(d) : table.viewRows(d).filter(x => !x.gap && !x.r.empty).map(x => x.r)); break;
    case 'exportdoc': exportCsv(S.route.doc); break;
    case 'printdoc': printDoc(S.route.doc); break;
    case 'closedoc': closeDoc(S.route.doc); break;
    case 'newmenu': newMenu(a); break;
    case 'download': downloadFlow(); break;
    case 'upload': uploadFlow(S.route.doc); break;
    case 'open': openFile(); break;
    case 'new': newFile(); break;
    case 'save': saveDoc(S.route.doc); break;
    case 'import': importInto(); break;
    case 'docmenu': docMenu(a); break;
    case 'auto': toggleAuto(); break;
    case 'bandplan': showMenu(a, [{ h: 'Band plan for automatic edits' }, ...S.state.bandplans.map(b => ({ l: b.name, chk: b.enabled, run: () => setBandplan(b.id) }))]); break;
    case 'canceljob': cancelJob(a.dataset.id); break;
    case 'view': d.view = a.dataset.v; d.expand = false; if (S.route.sub !== 'mem') goDoc(S.route.doc); else render('viewbar', 'table'); break;
    case 'clearsort': d.sort = null; render('viewbar', 'table'); break;
    case 'renumberview': { const rows = table.viewRows(d).filter(x => !x.gap && !x.r.extd_number).map(x => x.r); const key = d.sort.k; await table.sortRows(d, rows, key === 'loc' ? 'number' : key === 'tone' ? 'rtone' : key, d.sort?.dir < 0); render('viewbar', 'table'); } break;
    case 'sortmenu': sortMenu(a); break;
    case 'colmenu': colMenu(a); break;
    case 'undo': table.undo(d); break;
    case 'redo': table.redo(d); break;
    case 'newmem': { const empty = d.rows.find(x => x.empty && !x.extd_number); if (!empty) return toast('Every memory is in use', { kind: 'err' }); d.view = 'all'; table.revealSlot(d, empty.slot); d.pendingEdit = empty.slot; render('viewbar', 'table'); } break;
  }
});
function selAction(b) {
  const d = curDoc(); if (!d) return;
  if (b.getAttribute('aria-disabled') === 'true') return toast('Select two or more memories first', { kind: 'warn' });
  const rows = table.selected(d);
  const a = b.dataset.sact;
  const nums = rows.filter(r => !r.extd_number).map(r => r.number);
  if (a === 'clear') { d.sel.clear(); render('selbar', 'table'); }
  if (a === 'copyto') return copyTo(b, d, rows);
  if (a === 'identify') return identifyWizard(d.id, rows.filter(x => !x.empty).map(table.numOf));
  if (a === 'edit') return table.bulkEdit(d, rows);
  if (a === 'up') table.moveRows(d, rows, Math.min(...nums) - 1);
  if (a === 'down') table.moveRows(d, rows, Math.max(...nums) + 2);
  if (a === 'cluster') table.clusterRows(d, rows);
  if (a === 'sort') showMenu(b, [{ l: 'By frequency', run: () => table.sortRows(d, rows, 'freq') }, { l: 'By name', run: () => table.sortRows(d, rows, 'name') }, { l: 'By frequency, descending', run: () => table.sortRows(d, rows, 'freq', true) }]);
  if (a === 'copy') table.copyRows(d, rows);
  if (a === 'cut') table.copyRows(d, rows, { cut: true });
  if (a === 'export') exportCsv(d.id, rows.map(table.numOf));
  if (a === 'del') table.deleteRows(d, rows);
}
document.addEventListener('focusin', e => {
  if (e.target.id === 'd-name' && !e.target.parentNode.querySelector('.name-n')) table.nameCounter(e.target, e.target.parentNode);
});
document.addEventListener('input', e => {
  if (e.target.id === 'filterq' || e.target.id === 'filterq2') { const d = curDoc(); d.filter = e.target.value; runFilter(d); }
});

// CHIRP Studio is an interface on top of CHIRP: say so, and its licence
async function about() {
  const { modal } = await import('./ui.js');
  let info = {}; try { info = await rpc('session.about'); } catch { /* the box works without numbers */ }
  const L = (href, t) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`;
  const es = lang() === 'es';
  const T = es ? {
    sub: 'Una nueva interfaz para CHIRP, el programa libre para programar radios.',
    built: 'Basado en CHIRP',
    who: `CHIRP lo empezó Dan Smith (KK7DS) y lo escriben los colaboradores de CHIRP, muchos de ellos radioaficionados que escribieron el driver de su propia radio. Todo lo que habla con una radio viene de CHIRP${info.models ? `: <b>${info.models}</b> modelos de radio` : ''}, además de las comprobaciones de memorias, los planes de bandas, las listas de serie, las consultas a bases de datos en línea y los formatos de imagen y CSV.`,
    adds: '<b>Lo que añade CHIRP Studio</b>: esta interfaz, la biblioteca de frecuencias, Identificar, las búsquedas rápidas cerca de ti y los niveles de interfaz.',
    bugs: `<b>Dónde informar de un problema.</b> Si no se puede leer una radio o guardar en ella, o un ajuste sale mal, es el driver de CHIRP de esa radio: informa ${L('https://www.chirpmyradio.com/projects/chirp/issues', 'al proyecto CHIRP')} con un informe de error del menú Ayuda. Los problemas de esta interfaz no son de CHIRP: no los envíes allí, por favor.`,
    lic: `<b>Licencia.</b> Software libre bajo la ${L('https://www.gnu.org/licenses/gpl-3.0.html', 'Licencia Pública General de GNU v3')}, como CHIRP. Puedes usarlo, estudiarlo, compartirlo y modificarlo; si lo compartes, comparte también el código fuente con la misma licencia.`,
    off: `No es una versión oficial del proyecto CHIRP. "CHIRP" es el nombre de ese proyecto y aquí solo se usa para decir sobre qué está construido. ${L('https://www.chirpmyradio.com', 'chirpmyradio.com')} · ${L('https://github.com/kk7ds/chirp', 'código fuente de CHIRP')}`,
    close: 'Cerrar',
  } : {
    sub: 'A new interface for CHIRP, the free radio programming software.',
    built: 'Built on CHIRP',
    who: `CHIRP was started by Dan Smith (KK7DS) and is written by the CHIRP contributors, many of them radio amateurs who wrote the driver for their own radio. Everything that talks to a radio comes from CHIRP${info.models ? `: <b>${info.models}</b> radio models` : ''}, plus the memory checks, band plans, ready-made lists, online database queries and the image and CSV formats.`,
    adds: '<b>What CHIRP Studio adds</b>: this interface, the frequency library, Identify, quick searches near you and the interface levels.',
    bugs: `<b>Where to report a problem.</b> If a radio cannot be read or saved to, or a setting is wrong, that is the radio's CHIRP driver: report it to ${L('https://www.chirpmyradio.com/projects/chirp/issues', 'the CHIRP project')} with a bug report from the Help menu. Problems with this interface are not CHIRP's: please don't report them there.`,
    lic: `<b>Licence.</b> Free software under the ${L('https://www.gnu.org/licenses/gpl-3.0.html', 'GNU General Public License v3')}, like CHIRP. You can use, study, share and change it; if you share it, share the source code too under the same licence.`,
    off: `Not an official release of the CHIRP project. "CHIRP" is the name of that project, used here only to say what this is built on. ${L('https://www.chirpmyradio.com', 'chirpmyradio.com')} · ${L('https://github.com/kk7ds/chirp', 'CHIRP source code')}`,
    close: 'Close',
  };
  modal(`<div class="about-art">${radioArt('front')}${radioArt('left')}${radioArt('oblique')}</div>
    <div class="modal-h"><h2>CHIRP Studio${info.studio_version ? ` <span class="faint" style="font-weight:450;font-size:15px">${esc(info.studio_version)}</span>` : ''}</h2><p>${T.sub}</p></div>
    <div class="modal-b about" style="line-height:1.55;font-size:13.5px">
      <div class="about-chirp">${ic('wave', 20)}<div><b>${T.built}${info.chirp_version ? ` (${esc(info.chirp_version)})` : ''}</b><p>${T.who}</p></div></div>
      <p>${T.adds}</p><p>${T.bugs}</p><p>${T.lic}</p><p class="faint">${T.off}</p>
    </div>
    <div class="modal-f"><button class="btn primary" data-x>${T.close}</button></div>`, (el, done) => { plot(el.querySelector('.about-art')); el.querySelector('[data-x]').onclick = () => done(); });
}
function shortcuts() {
  import('./ui.js').then(({ modal }) => modal(`<div class="modal-h"><h2>Keyboard shortcuts</h2></div><div class="modal-b"><div class="list">
    ${[['Ctrl K', 'Search and commands'], ['Arrows', 'Move between cells'], ['Enter or type', 'Edit the cell'], ['Space', 'Open memory details'], ['Shift + arrows', 'Select rows'], ['Ctrl ↑ / Ctrl ↓', 'Move selected memories'],
      ['Ctrl C / X / V', 'Copy, cut, paste memories'], ['Delete', 'Delete selected (Shift: shift block up)'], ['Ctrl Z / Ctrl Y', 'Undo / redo'], ['Ctrl S', 'Save file'], ['Ctrl G', 'Go to memory'], ['Alt D / Alt U', 'Read radio / save to radio'], ['Esc', 'Clear selection, close panels']]
      .map(([k, v]) => `<button style="cursor:default"><kbd>${k}</kbd><span>${v}</span></button>`).join('')}</div></div>
    <div class="modal-f"><button class="btn primary" data-x>Close</button></div>`, (el, done) => el.querySelector('[data-x]').onclick = () => done()));
}

// ---- global keys ------------------------------------------------------------------------------
document.addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
  if (mod && k === 'k') { e.preventDefault(); if (!modalOpen()) openPalette(); return; }
  if (modalOpen()) { if (e.key === 'Escape') closeModal(undefined); return; }
  if (e.altKey && k === 'd') { e.preventDefault(); downloadFlow(); return; }
  if (e.altKey && k === 'u' && S.route.doc && !summary(S.route.doc)?.csv) { e.preventDefault(); uploadFlow(S.route.doc); return; }
  if (mod && k === 's') { e.preventDefault(); if (S.route.doc) saveDoc(S.route.doc, e.altKey || e.shiftKey); return; }
  if (mod && k === 'o') { e.preventDefault(); openFile(); return; }
  if (mod && k === 'e' && S.route.doc) { e.preventDefault(); exportCsv(S.route.doc); return; }
  if (mod && k === 'p' && S.route.doc) { e.preventDefault(); printDoc(S.route.doc); return; }
  if (mod && k === 'w' && S.route.doc) { e.preventDefault(); closeDoc(S.route.doc); return; }
  if (mod && k === 'g' && S.route.doc) { e.preventDefault(); gotoMemory(); return; }
  if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && S.panel?.t === 'detail') { e.preventDefault(); panelStep(docState(S.panel.doc), e.key === 'ArrowDown' ? 1 : -1); return; }
  if (typing) return;
  const d = curDoc();
  if (d && mod && k === 'z' && !e.target.classList?.contains('tscroll')) { e.preventDefault(); e.shiftKey ? table.redo(d) : table.undo(d); return; }
  if (d && mod && k === 'y') { e.preventDefault(); table.redo(d); return; }
  if (e.key === 'Escape' && !menuOpen()) { if (S.panel) { S.panel = null; render('panel', 'side'); } return; }
});
// Ctrl+Z inside the table goes through the same handler
document.addEventListener('keydown', e => {
  if (!e.target.classList?.contains('tscroll')) return;
  const d = curDoc(), mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (d && mod && k === 'z') { e.preventDefault(); e.stopPropagation(); e.shiftKey ? table.redo(d) : table.undo(d); }
}, true);

// ---- server events ------------------------------------------------------------------------------
on('library.updated', () => {   // session radio changed: re-check search results
  for (const id of Object.keys(S.docs)) { if (isList(id)) S.docs[id].fit = null; }
  resetSources();
  const d = curDoc(); if (d && isList(d.id)) loadFit(d);
});
on('session.changed', async () => { await loadState(); render('side', 'top'); if (S.route.view === 'home') render('main'); });
on('doc.changed', p => { const s = summary(p.doc); if (s) { s.modified = p.modified; } if (s?.csv && S.docs[p.doc]) { const d = S.docs[p.doc]; d.fit = null; if (S.route.doc === p.doc) loadFit(d); } loadState().then(() => render('side', 'head')); });

// ---- boot -----------------------------------------------------------------------------------------
// Start-up screen: the radio draws itself in while the app loads
const LOGO = () => `<span class="logo">${logoMark(27)}</span>`;
function showSplash() {
  const el = $('#splash');
  el.innerHTML = `<div class="splash-card" role="dialog" aria-label="CHIRP Studio">
    <div class="sp-art">${radioArt('oblique')}</div>
    <div class="sp-side">
      <div class="brand sp-brand">${LOGO()}CHIRP<span class="studio">Studio</span></div>
      <p>The channels of your radio: read them, give them names and save them back.</p>
      <span class="grow"></span>
      <dl class="sp-specs"><dt>Version</dt><dd id="sp-ver">…</dd><dt>Built on</dt><dd id="sp-base">CHIRP</dd><dt>Licence</dt><dd>GPL v3</dd></dl>
      <div class="sp-load"><i></i></div>
      <div class="sp-status"><span id="sp-msg">Loading radio drivers…</span><span>Not an official CHIRP release</span></div>
    </div></div>`;
  el.hidden = false;
  plot(el);
  el.onclick = () => hideSplash(0);
  rpc('session.about').then(i => {
    const v = $('#sp-ver'), b = $('#sp-base');
    if (v) v.textContent = i.studio_version;
    if (b) b.textContent = `CHIRP · ${i.models} radio models`;
  }).catch(() => {});
  return Date.now();
}
async function hideSplash(t0) {
  const el = $('#splash'); if (!el || el.hidden) return;
  const min = matchMedia('(prefers-reduced-motion: reduce)').matches ? 400 : 1900;
  const left = t0 ? min - (Date.now() - t0) : 0;
  if (left > 0) await new Promise(r => setTimeout(r, left));
  el.classList.add('out');
  await new Promise(r => setTimeout(r, 280));
  el.hidden = true; el.innerHTML = ''; el.classList.remove('out');
}

async function boot() {
  const t0 = showSplash();
  initOverlays();
  table.initTableEvents();
  table.setDetailOpener(openDetail);
  initPanelEvents();
  initSettingsEvents();
  initLibraryEvents();
  initJobEvents();
  initBankEvents();
  initHelp();
  sourceList().then(l => { S.sources = l; render('side'); }).catch(() => {});
  on('sources.changed', async () => { resetSources(); try { S.sources = await sourceList(); } catch { /* ignore */ } render('side'); });
  try { await loadState(); } catch (e) { hideSplash(0); document.body.innerHTML = `<div class="tempty">${esc(e.message)}</div>`; return; }
  applyTheme();
  connectEvents();
  initI18n();
  if (S.state.docs.length) goDoc(S.state.docs[0].doc); else render();
  loadLibrary();
  models().catch(() => {});
  setTourHooks({ goDoc, openStock: name => openStock(name, true) });
  const msg = $('#sp-msg'); if (msg) msg.textContent = 'Ready';
  await hideSplash(t0);
  if (!S.state.session_radio && !storage.get('pickerShown', false)) {
    storage.set('pickerShown', true);
    sessionPicker(true).then(firstRun);
  } else firstRun();
  refreshLocation(openLocation);
}
boot();
