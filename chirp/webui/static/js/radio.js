// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Session radio picker, download/upload flows and transfer progress.
import { rpc, on } from './api.js';
import { S, render, loadState, summary, docState, pref, setPref } from './store.js';
import { esc, ic, bandsText, storage } from './util.js';
import { modal, closeModal, toast, showError, confirmDialog } from './ui.js';
import { goDoc } from './files.js';

export async function models() {
  if (!S.models) S.models = await rpc('session.models');
  return S.models;
}
const label = m => `${m.vendor} ${m.model}${m.variant ? ' ' + m.variant : ''}`;

// The radios this person uses: the session radio, the ones open now, the
// ones picked recently and the last one downloaded. They head every list.
function myRadioIds() {
  return [...new Set([S.state.session_radio?.id, ...(S.state.docs || []).map(d => d.radio_id),
    ...storage.get('recentRadios', []), pref('last_model')].filter(Boolean))];
}
// A searchable model list used by the session picker and the download dialog.
// With `collapse` the list opens only while you use the search box.
function modelPicker(el, list, selectedId, onPickModel, collapse = false) {
  let isOpen = true;
  const open = v => { if (!collapse && !v) return; isOpen = v; box.style.display = v ? '' : 'none'; inp.setAttribute('aria-expanded', String(v)); };
  const onPick = m => { open(false); onPickModel(m); };
  const inp = el.querySelector('.mp-q'), box = el.querySelector('.picker-list');
  const mine = myRadioIds().map(id => list.find(m => m.id === id)).filter(Boolean);
  inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-controls', 'mp-list'); inp.setAttribute('aria-autocomplete', 'list'); inp.setAttribute('aria-label', 'Search models');
  box.id = 'mp-list'; box.setAttribute('role', 'listbox'); box.setAttribute('aria-label', 'Radio models');
  let act = 0, shown = [];
  const mark = () => {
    const bs = [...box.querySelectorAll('button[data-id]')];
    bs.forEach((b, i) => { b.classList.toggle('act', i === act); b.setAttribute('aria-selected', String(i === act)); });
    if (bs[act]) inp.setAttribute('aria-activedescendant', bs[act].id); else inp.removeAttribute('aria-activedescendant');
    bs[act]?.scrollIntoView({ block: 'nearest' });
  };
  const btn = (m, i) => `<button type="button" data-id="${esc(m.id)}" id="mp-${i}" role="option" tabindex="-1">${ic(m.live ? 'wave' : 'radio', 15)}<span>${esc(label(m))}</span>${m.live ? '<small>live</small>' : ''}</button>`;
  const draw = () => {
    const q = inp.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const match = m => q.every(w => label(m).toLowerCase().includes(w));
    const top = mine.filter(match), rest = list.filter(m => match(m) && !top.includes(m)).slice(0, 200);
    shown = [...top, ...rest];
    act = Math.max(0, shown.findIndex(m => m.id === selectedId));
    box.innerHTML = (top.length ? `<div class="pk-h">Your radios</div>${top.map((m, i) => btn(m, i)).join('')}<div class="pk-h">All radios</div>` : '') +
      rest.map((m, i) => btn(m, i + top.length)).join('') ||
      '<div class="tempty" style="padding:20px">No model matches. Try the vendor name.</div>';
    mark();
  };
  inp.addEventListener('input', () => { selectedId = null; open(true); draw(); });
  inp.addEventListener('focus', () => { open(true); mark(); });
  inp.addEventListener('blur', () => open(false));
  box.addEventListener('mousedown', e => e.preventDefault());   // keep the focus, and the list, while clicking
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!isOpen) return open(true);
      act = Math.max(0, Math.min(shown.length - 1, act + (e.key === 'ArrowDown' ? 1 : -1)));
      mark();
    }
    if (e.key === 'Enter' && isOpen && shown[act]) { e.preventDefault(); onPick(shown[act]); }
  });
  box.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) onPick(list.find(m => m.id === b.dataset.id)); });
  draw();
  open(!collapse);
}

export async function sessionPicker(first = false) {
  let list;
  try { list = await models(); } catch (e) { return showError(e); }
  const cur = S.state.session_radio;
  const recent = storage.get('recentRadios', []).map(id => list.find(m => m.id === id)).filter(Boolean);
  const fromDocs = (S.state.docs || []).map(d => list.find(m => m.id === d.radio_id)).filter(Boolean);
  const cards = [...new Map([...(cur ? [list.find(m => m.id === cur.id)] : []), ...fromDocs, ...recent].filter(Boolean).map(m => [m.id, m])).values()].slice(0, 6);
  let ports = [];
  try { ports = (await rpc('radio.ports')).ports.filter(p => p.usb); } catch { /* ignore */ }
  const result = await modal(`<div class="modal-h"><h2>Which radio are you working with?</h2>
    <p>CHIRP shows only the library frequencies this radio can use: its bands, modes, tones and name length. You can change it any time from the top bar.</p></div>
    <div class="modal-b">
      ${ports.length ? `<div class="msg info">${ic('usb', 15)}<span>Cable detected on <b>${esc(ports[0].label)}</b>. Pick the radio and you can read it straight away.</span></div>` : ''}
      ${cards.length ? `<div class="sess-grid">${cards.map(m => `<button class="sess-card${cur && cur.id === m.id ? ' act' : ''}" data-pick="${esc(m.id)}"><span class="t">${ic('radio', 17)}${esc(m.vendor)} ${esc(m.model)}</span><small>${esc(m.variant || (fromDocs.includes(m) ? 'Open now' : 'Used recently'))}</small></button>`).join('')}</div>` : ''}
      <label class="lib-q" style="margin-bottom:8px">${ic('search', 14)}<input class="mp-q" placeholder="Search ${list.length} supported radios, e.g. UV-5R, Quansheng, FT-60" autofocus></label>
      <div class="picker-list"></div>
    </div>
    <div class="modal-f">${cur ? '<button class="btn ghost" data-clear>No session radio</button>' : '<button class="btn ghost" data-clear>Skip, show everything</button>'}<span class="spacer"></span><button class="btn ghost" data-x>Cancel</button></div>`,
  (el, done) => {
    modelPicker(el, list, cur?.id, m => done({ id: m.id }));
    el.addEventListener('click', e => {
      const c = e.target.closest('[data-pick]'); if (c) done({ id: c.dataset.pick });
      if (e.target.closest('[data-clear]')) done({ id: null });
      if (e.target.closest('[data-x]')) done(undefined);
    });
  }, { cls: 'wide', dismissable: !first });
  if (result === undefined) return;
  await setSessionRadio(result.id);
  if (result.id && ports.length) {
    const m = list.find(x => x.id === result.id);
    const go = await confirmDialog('Read your radio now?', `This brings in the channels and settings of your ${label(m)}. The radio does not change.`, 'Read radio', { cancel: 'Not now' });
    if (go) downloadFlow({ modelId: result.id, port: ports[0].device });
  }
}
export async function setSessionRadio(id) {
  try {
    await rpc('session.set_radio', { id });
    if (id) storage.set('recentRadios', [id, ...storage.get('recentRadios', []).filter(x => x !== id)].slice(0, 6));
    await loadState();
    S.lib.entries = null;
    render();
    const r = S.state.session_radio;
    toast(r ? `${ic('radio', 14)} Working with ${esc(r.vendor)} ${esc(r.model)}. The library shows only what fits it.` : 'No session radio. The library shows every frequency.');
  } catch (e) { showError(e); }
}

// Numbered driver instructions ("1 - Turn off…", "2. Connect…") as a real list
function steps(text) {
  let h = '', li = [];
  const flush = () => { if (li.length) h += `<ol>${li.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`; li = []; };
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*(\d+)\s*[-.):]\s*(.+)$/);
    if (m && +m[1] === li.length + 1) li.push(m[2]);
    else if (li.length && line.trim() && /^\s/.test(line)) li[li.length - 1] += ' ' + line.trim();
    else { flush(); if (line.trim()) h += `<p>${esc(line)}</p>`; }
  }
  flush();
  return `<div class="prompt-text steps">${h}</div>`;
}

// ---- prompts --------------------------------------------------------------------
async function showPrompts(p, op, title) {
  const parts = [];
  if (p.experimental) parts.push(`<div class="msg warn">${ic('warn', 15)}<div><b>Experimental driver.</b> ${esc(p.experimental)}${op === 'download' ? '<p style="margin:8px 0 0">When the reading ends, use <b>Save a copy now</b> on the radio page.</p>' : ''}</div></div>`);
  if (p.info) parts.push(`<div class="prompt-text">${esc(p.info)}</div>`);
  const pre = op === 'download' ? p.pre_download : p.pre_upload;
  if (pre) parts.push(`<p style="margin:12px 0 6px;font-weight:600">Before you start</p>${steps(pre)}`);
  if (!parts.length) return true;
  return confirmDialog(title, parts.join(''), op === 'download' ? 'Start reading' : 'Start saving', { html: true });
}

// ---- cable help -----------------------------------------------------------------
// Says whether a cable is plugged in without its driver (Windows can tell),
// and where each chip maker keeps the driver.
function cableHTML(c) {
  const chip = id => c.chips.find(x => x.id === id);
  const links = c.system === 'linux' ? '<p>Linux already includes the cable drivers. If the port is listed but cannot be opened, add your user to the dialout group and sign in again.</p>'
    : `<p>The driver depends on the chip in the cable. Windows and macOS usually have it already. If yours is missing, get it from the maker of the chip:</p>
    <ul class="cable-chips">${c.chips.map(x => `<li><b>${esc(x.name)}</b><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(`${x.maker} driver`)}</a></li>`).join('')}</ul>`;
  const found = c.broken.map(b => { const x = chip(b.chip); return `<div class="msg warn">${ic('warn', 15)}<div><b>${esc(b.no_driver ? `Your cable (${x.name} chip) is plugged in, but its driver is missing.` : `Your cable (${x.name} chip) is plugged in, but Windows cannot use it.`)}</b><p>${b.no_driver ? 'Install the driver, unplug the cable and plug it in again.' : b.chip === 'pl2303' ? 'It is often a copy of the Prolific chip, which recent drivers reject. The surest fix is a cable with an FTDI or CH340 chip.' : 'Unplug it and try another USB port. If it stays the same, reinstall the driver.'}</p>${x.url ? `<a class="btn sm" href="${esc(x.url)}" target="_blank" rel="noopener">${ic('link', 13)}${esc(`${x.maker} driver`)}</a>` : ''}</div></div>`; }).join('');
  // With the culprit known, the general advice would only bury it
  return found || `<ol><li>Push the plug all the way into the radio. With many radios it needs a firm push.</li><li>Plug the cable straight into the computer, not into a hub.</li>${c.system === 'windows' ? '<li>Wait a minute with internet on: Windows often installs the driver by itself.</li>' : ''}</ol>
    ${links}
    <p>Cable chips that are cheap copies are a common cause of trouble. <a href="${esc(c.guide)}" target="_blank" rel="noopener">CHIRP’s cable guide</a></p>`;
}
const portOptions = (ports, port, none) => ports.map(p => `<option value="${esc(p.device)}"${p.device === port ? ' selected' : ''}>${esc(p.label)}</option>`).join('') || `<option value="">${none}</option>`;
const cableBox = () => `<details class="cable"><summary>Is your cable not listed?</summary><div class="cable-b"></div><button type="button" class="btn sm" data-ports>${ic('sync', 13)}Look again</button></details>`;
// Wires the help under a port list: opens it when there is no cable, and
// "Look again" refreshes the list without leaving the dialog.
async function mountCableBox(el, select, ports, none) {
  const box = el.querySelector('.cable'), go = el.querySelector('[data-go]');
  const draw = async list => {
    let c;
    try { c = await rpc('radio.cables'); } catch { return; }
    if (!box.isConnected) return;
    box.querySelector('.cable-b').innerHTML = cableHTML(c);
    if (c.broken.length || !list.some(p => p.usb)) box.open = true;
  };
  box.querySelector('[data-ports]').addEventListener('click', async () => {
    let r;
    try { r = await rpc('radio.ports'); } catch (e) { return showError(e); }
    const known = new Set([...select.options].map(o => o.value)), fresh = r.ports.find(p => p.usb && !known.has(p.device));
    select.innerHTML = portOptions(r.ports, fresh?.device || select.value, none);
    go.disabled = !select.value;
    if (fresh) { box.open = false; toast(`${ic('usb', 14)} Cable detected on ${esc(fresh.label)}`); select.focus(); }
    else if (!r.ports.some(p => p.usb)) toast('Still no cable found', { kind: 'warn' });
    await draw(fresh ? r.ports : []);
    if (fresh) box.open = false;
  });
  draw(ports);
}
export async function cableHelp() {
  let c;
  try { c = await rpc('radio.cables'); } catch (e) { return showError(e); }
  await modal(`<div class="modal-h"><h2>Cable help</h2></div><div class="modal-b cable">${cableHTML(c)}</div><div class="modal-f"><span class="spacer"></span><button class="btn primary" data-x autofocus>Close</button></div>`,
    (el, done) => el.addEventListener('click', e => { if (e.target.closest('[data-x]')) done(); }), { cls: 'wide' });
}

// ---- download -------------------------------------------------------------------
const NO_PORT = 'No serial ports found. Connect the cable';
export async function downloadFlow(opts = {}) {
  let list, ports;
  try { [list, ports] = await Promise.all([models(), rpc('radio.ports')]); } catch (e) { return showError(e); }
  const sess = S.state.session_radio;
  // The radio you are working with comes first; the last model downloaded
  // is only a fallback (it may be a different radio).
  let modelId = opts.modelId || sess?.id || pref('last_model') || null;
  let port = opts.port || ports.last_port || ports.ports[0]?.device || '';
  if (!opts.modelId || !opts.port) {
    const res = await modal(`<div class="modal-h"><h2>Read my radio</h2><p>Brings in its channels and settings. Your radio does not change, and a copy of what was read is kept.</p></div>
      <div class="modal-b">
        <div class="field"><label for="dl-port">Cable / port</label><select id="dl-port">${portOptions(ports.ports, port, NO_PORT)}</select></div>
        ${cableBox()}
        <div class="field" style="align-items:start"><span class="flabel">Radio model</span><div><label class="lib-q" style="margin-bottom:6px">${ic('search', 14)}<input class="mp-q" placeholder="Search models"></label><div class="picker-list" style="max-height:30vh"></div></div></div>
        <p class="faint" id="dl-sel" style="margin:6px 0 0;font-size:13px"></p>
      </div>
      <div class="modal-f"><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-go ${!port ? 'disabled' : ''}>${ic('down', 15)}Read radio</button></div>`,
    (el, done) => {
      const sel = el.querySelector('#dl-sel');
      const show = () => { const m = list.find(x => x.id === modelId); sel.innerHTML = m ? `Model: <b>${esc(label(m))}</b>${sess && m.id !== sess.id ? ` <span style="color:var(--warn)">· ${esc('Not the radio you are working with')} (${esc(label(sess))})</span>` : ''}` : 'Pick the radio model.'; };
      modelPicker(el, list, modelId, m => { modelId = m.id; show(); el.querySelectorAll('.picker-list button').forEach(b => b.classList.toggle('act', b.dataset.id === m.id)); }, true);
      show();
      mountCableBox(el, el.querySelector('#dl-port'), ports.ports, NO_PORT);
      el.addEventListener('click', e => {
        if (e.target.closest('[data-x]')) done(null);
        if (e.target.closest('[data-go]')) { port = el.querySelector('#dl-port').value; if (!modelId) return toast('Pick the radio model first', { kind: 'err' }); done(true); }
      });
    }, { cls: 'wide' });
    if (!res) return;
  }
  try {
    const prep = await rpc('radio.prepare', { model_id: modelId });
    if (!await showPrompts(prep.prompts, 'download', `Read the ${prep.vendor} ${prep.model}`)) return;
    storage.set('recentRadios', [modelId, ...storage.get('recentRadios', []).filter(x => x !== modelId)].slice(0, 6));
    const job = await rpc('radio.download', { model_id: modelId, port });
    S.jobs[job.job_id] = { job_id: job.job_id, kind: 'download', title: `${prep.vendor} ${prep.model}`, pct: 0, msg: 'Connecting…', port };
    render('head', 'home');
  } catch (e) { showError(e); }
}

// ---- upload ----------------------------------------------------------------------
export async function uploadFlow(docId) {
  const s = summary(docId);
  if (!s) return;
  const d = docState(docId);
  let ports;
  try { ports = await rpc('radio.ports'); } catch (e) { return showError(e); }
  const used = d.rows.filter(r => !r.empty).length;
  const errs = d.rows.filter(r => r.validation?.errors?.length);
  const changed = d.changedSettings.size;
  let ch = null;
  try { ch = await rpc('doc.changes', { doc: docId }); } catch { /* summary is optional */ }
  const nums = xs => esc(xs.slice(0, 10).map(n => '#' + n).join(', ') + (xs.length > 10 ? '…' : ''));
  const lines = ch ? [
    ch.added.length ? `<li><b>${ch.added.length}</b> ${ch.added.length === 1 ? 'new memory' : 'new memories'}: ${nums(ch.added)}</li>` : '',
    ch.edited.length ? `<li><b>${ch.edited.length}</b> ${ch.edited.length === 1 ? 'memory changed' : 'memories changed'}: ${nums(ch.edited)}</li>` : '',
    ch.cleared.length ? `<li><b>${ch.cleared.length}</b> ${ch.cleared.length === 1 ? 'memory emptied' : 'memories emptied'}: ${nums(ch.cleared)}</li>` : '',
    changed ? `<li><b>${changed}</b> ${changed === 1 ? 'setting changed' : 'settings changed'}</li>` : '',
  ].filter(Boolean) : [];
  const res = await modal(`<div class="modal-h"><h2>Save to the radio</h2><p>${esc(s.vendor)} ${esc(s.model)}. Everything the radio holds now is replaced with what you see here.</p></div>
    <div class="modal-b">
      <p class="p-sec">What will change</p>
      ${lines.length ? `<ul class="ul-sum">${lines.join('')}</ul>${ch && !ch.complete ? '<p class="faint" style="font-size:12.5px">Only the most recent edits are listed.</p>' : ''}`
        : `<p class="faint" style="margin:0 0 8px">No edits since you opened it: the radio gets the same memories it had.</p>`}
      <div class="msg info">${ic('rows', 15)}<span>In total, <b>${used}</b> of ${s.slots} memories in use</span></div>
      ${errs.length ? `<div class="msg err">${ic('err', 15)}<span>${errs.length} ${errs.length > 1 ? 'memories have' : 'memory has'} problems: #${errs.slice(0, 8).map(r => esc(r.extd_number || r.number)).join(', #')}${errs.length > 8 ? '…' : ''}. The radio may reject or change them.</span></div>` : ''}
      <div class="field"><label for="ul-port">Cable / port</label><select id="ul-port">${portOptions(ports.ports, ports.last_port, NO_PORT)}</select></div>
      ${cableBox()}
      <label class="id-opt"><input type="checkbox" id="ul-backup"${pref('upload_backup', true) === false ? '' : ' checked'}><span><b>Save what the radio holds first</b><br><small class="faint">Reads the whole radio before writing, so it takes longer. If it cannot be read, nothing is written. Untick it if your radio has to be put in clone mode by hand for each transfer.</small></span></label>
    </div>
    <div class="modal-f"><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-go ${ports.ports.length ? '' : 'disabled'}>${ic('up', 15)}Save to radio</button></div>`,
  (el, done) => {
    mountCableBox(el, el.querySelector('#ul-port'), ports.ports, NO_PORT);
    el.addEventListener('click', e => {
      if (e.target.closest('[data-x]')) done(null);
      if (e.target.closest('[data-go]')) done({ port: el.querySelector('#ul-port').value, backup: el.querySelector('#ul-backup').checked });
    });
  });
  if (!res) return;
  try {
    const prep = await rpc('radio.prepare', { doc: docId });
    if (!await showPrompts(prep.prompts, 'upload', `Save to the ${prep.vendor} ${prep.model}`)) return;
    const job = await rpc('radio.upload', { doc: docId, ...res });
    if (res.backup !== pref('upload_backup', true)) setPref('upload_backup', res.backup);
    S.jobs[job.job_id] = { job_id: job.job_id, kind: 'upload', title: s.title, pct: 0, msg: 'Connecting…', doc: docId };
    render('head', 'side');
  } catch (e) { showError(e); }
}

export async function cancelJob(id) {
  try { await rpc('job.cancel', { job_id: id }); } catch { /* ignore */ }
  delete S.jobs[id];
  render('head', 'home', 'side');
  toast('Transfer cancelled', { kind: 'warn' });
}

export function initJobEvents() {
  on('job.progress', p => {
    const j = S.jobs[p.job_id] || (S.jobs[p.job_id] = { job_id: p.job_id, kind: p.kind, title: p.title });
    Object.assign(j, { pct: p.pct, msg: p.msg });
    const bar = document.querySelector(`[data-job="${p.job_id}"]`);
    if (bar) {
      bar.querySelector('.bar i').style.width = p.pct + '%';
      bar.querySelector('.pct').textContent = Math.round(p.pct) + '%';
      bar.querySelector('.jmsg').textContent = p.msg || '';
    } else render('head', 'home');
  });
  on('job.done', async p => {
    const j = S.jobs[p.job_id]; delete S.jobs[p.job_id];
    await loadState();
    if (p.kind === 'query') {
      goDoc(p.doc.doc);
      toast(`${ic('check', 14)} ${p.count} results from ${esc(j?.title || 'the source')}. Select rows and copy them into a radio.`);
    } else if (p.kind === 'download') {
      goDoc(p.doc.doc);
      toast(`${ic('check', 14)} Read from the ${esc(p.doc.vendor)} ${esc(p.doc.model)}. A copy was kept. Save the file when you are done.`,
        { ms: 12000, action: { label: 'Identify frequencies', run: () => import('./identify.js').then(m => m.identifyWizard(p.doc.doc)) } });
    } else {
      const d = docState(p.doc.doc); d.changedSettings.clear();
      toast(`${ic('check', 14)} Saved to the ${esc(p.doc.vendor)} ${esc(p.doc.model)}`, { ms: 30000 });
    }
    render();
  });
  on('job.failed', p => {
    const j = S.jobs[p.job_id]; delete S.jobs[p.job_id];
    render('head', 'home', 'side');
    const q = p.kind === 'query';
    modal(`<div class="modal-h"><h2>${q ? 'Search failed' : p.kind === 'upload' ? 'Could not save to the radio' : 'Could not read the radio'}</h2></div>
      <div class="modal-b"><div class="msg err">${ic('err', 15)}<span>${esc(p.error)}</span></div>${p.before_write ? `<p><b>Nothing was written to the radio.</b> What it holds could not be saved first. You can try again, or untick that option before saving to the radio.</p>` : ''}
      <p style="color:var(--fg2);line-height:1.5;margin:10px 0 0">${q ? 'Check your internet connection and the search options. Some sources limit how often you can query them.' : 'Check that the radio is on, the volume is up, the cable is fully inserted and the right model and port are selected.'}${p.link ? ` <a href="${esc(p.link)}" target="_blank" rel="noopener">More information</a>` : ''}</p></div>
      <div class="modal-f"><button class="btn ghost" data-x>Close</button>${q ? '' : '<button class="btn ghost" data-cable>Cable help</button>'}${p.kind === 'download' ? '<button class="btn primary" data-retry>Try again</button>' : ''}</div>`,
    (el, done) => el.addEventListener('click', e => { if (e.target.closest('[data-x]')) done(); if (e.target.closest('[data-cable]')) { done(); cableHelp(); } if (e.target.closest('[data-retry]')) { done(); downloadFlow(); } }));
  });
}
export function jobBanners(filter = () => true) {
  return Object.values(S.jobs).filter(filter).map(j => `<div class="banner" data-job="${j.job_id}">${ic(j.kind === 'upload' ? 'up' : 'down')}
    <span><b>${j.kind === 'upload' ? 'Saving to the radio' : j.kind === 'query' ? 'Searching' : 'Reading your radio'}</b> ${esc(j.title || '')} · <span class="jmsg">${esc(j.msg || '')}</span>${j.kind === 'upload' ? ' · <span>Do not turn it off</span>' : ''}</span>
    <span class="bar"><i style="width:${j.pct || 0}%"></i></span><span class="pct">${Math.round(j.pct || 0)}%</span>
    <button class="btn sm ghost" data-act="canceljob" data-id="${j.job_id}">Cancel</button></div>`).join('');
}
export async function radioInfo(id) {
  try { return await rpc('session.radio_info', { id }); } catch { return null; }
}
export { label as modelLabel, bandsText };
