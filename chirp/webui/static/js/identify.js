// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Guided identification: "what are these frequencies I stored?"
// 1) pick memories, 2) say where you heard them, 3) review suggestions and
// apply a name (and repeater offset/tone) to each memory.
import { rpc } from './api.js';
import { S, render, docState, summary, pref, loadDoc } from './store.js';
import { esc, ic, mhz, tagColor } from './util.js';
import { modal, toast, showError } from './ui.js';
import { zonesInLibrary, isWide, locLabel } from './location.js';
import { tr } from './i18n.js';

export const UNNAMED = /^\s*$|^[\d\s.,\-]+$|^(ch|mem|m|canal|chan)\s*-?\d+$/i;

function memLabel(r) { return `#${esc(r.extd_number || r.number)} · ${mhz(r.freq)} ${esc(r.mode || '')}${r.name && r.name.trim() ? ' · ' + esc(r.name) : ''}`; }

export async function identifyWizard(docId, preselect = null) {
  const s = summary(docId);
  if (!s || s.readonly) return toast('Open a radio to identify its memories');
  const d = docState(docId);
  if (!d.loaded) await loadDoc(docId);
  const used = d.rows.filter(r => !r.empty);
  if (!used.length) return toast('This radio has no memories yet. Download from it first.');
  const sel = new Set(preselect && preselect.length ? preselect.map(String) : used.filter(r => !r.extd_number && UNNAMED.test(r.name || '')).map(r => String(r.extd_number || r.number)));
  if (!sel.size && !preselect) used.filter(r => !r.extd_number).forEach(r => sel.add(String(r.number)));

  // Came from a selection in the table: that is the choice, so start at "where"
  const given = !!(preselect && preselect.length);
  const total = given ? 2 : 3;
  const keyOf = r => String(r.extd_number || r.number);

  // ---- step 1: which memories (skipped when they come selected) -----------
  const pick = async () => {
  // the chosen ones first, so a selection far down the list is in sight
  const list = used.slice().sort((a, b) => sel.has(keyOf(b)) - sel.has(keyOf(a)));
  return modal(`<div class="modal-h"><div class="tour-step">${given ? 'Change the selection' : 'Step 1 of 3'}</div><h2>${ic('search', 18)} What did you store?</h2>
      <p>${given ? 'The memories you selected in the table are ticked and listed first.' : 'Pick the memories you want to identify. Unnamed ones are selected for you.'}</p></div>
    <div class="modal-b"><div class="lib-tools"><span class="lib-count" id="id-count" style="margin:0"></span><span class="spacer"></span>
      <button class="btn xs ghost" data-all>All</button><button class="btn xs ghost" data-unnamed>Unnamed</button><button class="btn xs ghost" data-none>None</button></div>
      <div class="picker-list" style="max-height:48vh">${list.map(r => { const k = keyOf(r); return `<label class="id-row"><input type="checkbox" data-k="${esc(k)}" ${sel.has(k) ? 'checked' : ''}><span class="mono faint" style="width:44px">#${esc(k)}</span><span class="mono">${mhz(r.freq)}</span><span class="pill">${esc(r.mode)}</span><span class="${UNNAMED.test(r.name || '') ? 'faint' : ''}">${esc((r.name || '').trim() || 'no name')}</span></label>`; }).join('')}</div></div>
    <div class="modal-f"><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-next>${given ? 'Done' : 'Next'} ${ic('chev', 14)}</button></div>`,
  (el, done) => {
    const count = () => { el.querySelector('#id-count').textContent = `${sel.size} selected`; };
    const setAll = pred => { el.querySelectorAll('[data-k]').forEach(c => { const r = used.find(x => String(x.extd_number || x.number) === c.dataset.k); c.checked = pred(r); c.checked ? sel.add(c.dataset.k) : sel.delete(c.dataset.k); }); count(); };
    count();
    el.addEventListener('change', e => { const k = e.target.dataset.k; if (k) { e.target.checked ? sel.add(k) : sel.delete(k); count(); } });
    el.addEventListener('click', e => {
      if (e.target.closest('[data-all]')) setAll(() => true);
      if (e.target.closest('[data-none]')) setAll(() => false);
      if (e.target.closest('[data-unnamed]')) setAll(r => !r.extd_number && UNNAMED.test(r.name || ''));
      if (e.target.closest('[data-x]')) done(null);
      if (e.target.closest('[data-next]')) { if (!sel.size) return toast('Pick at least one memory', { kind: 'err' }); done(true); }
    });
  }, { cls: 'wide' });
  };
  if (!given && !await pick()) return;

  // ---- step 2: where ----------------------------------------------------
  const loc = pref('location', null);
  const hasLoc = loc && loc.on;
  const zones = zonesInLibrary().filter(([z]) => !isWide(z));
  // What is being identified, in one line, with a way to change it
  const chosenLine = () => {
    const rows = used.filter(r => sel.has(keyOf(r)));
    const what = rows.length === 1 ? memLabel(rows[0])
      : `${rows.length} memories: ${rows.slice(0, 4).map(r => '#' + esc(keyOf(r))).join(', ')}${rows.length > 4 ? '…' : ''}`;
    return `<div class="id-chosen"><span>${what}</span><button type="button" class="btn xs ghost" data-change>Change</button></div>`;
  };
  let where, prev = null, res, choice, named, applied;
  for (;;) {   // Back in the results returns here
  for (;;) {
  where = await modal(`<div class="modal-h"><div class="tour-step">Step ${total - 1} of ${total}</div><h2>${ic('pin', 18)} Where did you hear them?</h2>
      <p>Local stations (airports, repeaters, services) depend on where you were listening, so this narrows the guesses a lot.</p>${chosenLine()}</div>
    <div class="modal-b">
      <label class="id-opt"><input type="radio" name="w" value="location" ${hasLoc ? 'checked' : 'disabled'}><span><b>Near ${esc(locLabel(loc) || 'my location')}</b>${hasLoc ? (loc.lat !== null && loc.lat !== undefined ? ` · within ${loc.radius || 50} km` : '') : ' · set a location in the top bar first'}</span></label>
      <label class="id-opt"><input type="radio" name="w" value="zone" ${!hasLoc && zones.length ? 'checked' : ''} ${zones.length ? '' : 'disabled'}><span><b>In another area</b></span></label>
      <div class="tags" id="id-zones" style="margin:0 0 6px 28px">${zones.map(([z, n]) => `<button type="button" class="pill" data-zone="${esc(z)}">${esc(z)} · ${n}</button>`).join('')}</div>
      <label class="id-opt"><input type="radio" name="w" value="coords"><span><b>Somewhere else</b> (coordinates)</span></label>
      <div style="display:flex;gap:8px;margin:0 0 8px 28px;flex-wrap:wrap"><input id="id-lat" placeholder="Latitude" class="sel-sm" style="width:120px"><input id="id-lon" placeholder="Longitude" class="sel-sm" style="width:120px"><select id="id-rad" class="sel-sm">${[10, 25, 50, 100, 200].map(r => `<option value="${r}"${r === 50 ? ' selected' : ''}>${r} km</option>`).join('')}</select></div>
      <label class="id-opt"><input type="radio" name="w" value="anywhere" ${!hasLoc && !zones.length ? 'checked' : ''}><span><b>I don't know / anywhere</b></span></label>
    </div>
    <div class="modal-f">${given ? '' : '<button class="btn ghost" data-change style="margin-right:auto">Back</button>'}<button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-next>Identify ${sel.size} ${ic('chev', 14)}</button></div>`,
  (el, done) => {
    const zsel = new Set(prev?.zones || []);
    if (prev) {               // keep the answer given before going back
      el.querySelector(`input[value=${prev.zones ? 'zone' : prev.lat !== undefined ? 'coords' : prev}]`).checked = true;
      el.querySelectorAll('[data-zone]').forEach(z => { if (zsel.has(z.dataset.zone)) z.classList.add('blue', 'on'); });
      if (prev.lat !== undefined) { el.querySelector('#id-lat').value = prev.lat; el.querySelector('#id-lon').value = prev.lon; el.querySelector('#id-rad').value = prev.radius; }
    }
    el.addEventListener('click', e => {
      const z = e.target.closest('[data-zone]');
      if (z) { const v = z.dataset.zone; zsel.has(v) ? zsel.delete(v) : zsel.add(v); z.classList.toggle('blue'); z.classList.toggle('on'); el.querySelector('input[value=zone]').checked = true; }
      if (e.target.closest('[data-x]')) done(null);
      if (e.target.closest('[data-change]')) done('change');
      if (e.target.closest('[data-next]')) {
        const v = el.querySelector('input[name=w]:checked')?.value || 'anywhere';
        if (v === 'zone') { if (!zsel.size) return toast('Pick an area', { kind: 'err' }); return done({ zones: [...zsel], name: [...zsel].join(', ') }); }
        if (v === 'coords') {
          const lat = parseFloat(el.querySelector('#id-lat').value.replace(',', '.')), lon = parseFloat(el.querySelector('#id-lon').value.replace(',', '.'));
          if (Number.isNaN(lat) || Number.isNaN(lon)) return toast('Enter latitude and longitude', { kind: 'err' });
          return done({ lat, lon, radius: +el.querySelector('#id-rad').value, name: 'there' });
        }
        done(v);
      }
    });
    el.addEventListener('focusin', e => { if (e.target.id === 'id-lat' || e.target.id === 'id-lon') el.querySelector('input[value=coords]').checked = true; });
  }, { cls: 'wide' });
  if (where !== 'change') break;
  if (!await pick() && !given) return;   // from the table, Cancel also comes back to "where"
  if (!sel.size) return;
  }
  if (!where) return;
  prev = where;

  // ---- step 3: results ----------------------------------------------------
  try { res = await rpc('identify', { doc: docId, numbers: [...sel], where }); } catch (e) { return showError(e); }
  choice = new Map();   // number -> candidate index (or -1 to skip)
  // Pre-select the best guess only when it names a specific station or channel
  named = c => !!(c.apply && (c.apply.name || '').trim());
  const strong = c => named(c) && !c.band && !c.far && c.score >= (c.personal ? 75 : 60);
  for (const r of res.results) choice.set(String(r.number), r.candidates.findIndex(strong));
  const radioS = summary(docId);
  applied = await modal(`<div class="modal-h"><div class="tour-step">Step ${total} of ${total}</div><h2>${ic('check', 18)} It could be…</h2>
      <p>Best guesses first, with the reasons. Pick one per memory, or leave it as it is. Strong matches are pre-selected.</p>
      <p class="faint" style="font-size:12.5px">Guesses from your library come from your own lists, not from an official register: check them before relying on them.</p></div>
    <div class="modal-b" id="id-results">${res.results.map(r => resultHTML(r, choice.get(String(r.number)))).join('') || '<p class="faint">Nothing to identify.</p>'}</div>
    <div class="modal-f"><label style="display:flex;gap:8px;align-items:center;font-size:13px;color:var(--fg2);margin-right:auto"><input type="checkbox" id="id-rpt" checked>Also set repeater offset and tone</label>
      <button class="btn ghost" data-back>Back</button><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-apply>Apply</button></div>`,
  (el, done) => {
    const upd = () => { const n = res.results.filter(r => { const i = choice.get(String(r.number)); return i >= 0 && named(r.candidates[i]); }).length; el.querySelector('[data-apply]').textContent = n ? `Name ${n} ${n === 1 ? 'memory' : 'memories'}` : 'Close'; };
    upd();
    el.addEventListener('change', e => {
      const t = e.target;
      if (t.name && t.name.startsWith('c-')) { choice.set(t.name.slice(2), +t.value); upd(); }
    });
    el.addEventListener('click', e => {
      if (e.target.closest('[data-x]')) done(null);
      if (e.target.closest('[data-back]')) done('back');
      if (e.target.closest('[data-apply]')) done({ rpt: el.querySelector('#id-rpt').checked });
    });
  }, { cls: 'wide id-modal' });
  if (applied !== 'back') break;
  }
  if (!applied) return;
  let ok = 0, bad = [];
  for (const r of res.results) {
    const i = choice.get(String(r.number));
    if (i === undefined || i < 0) continue;
    const c = r.candidates[i];
    const patch = { name: c.apply.name, comment: c.personal ? c.apply.comment : tr(c.apply.comment) };
    if (applied.rpt) for (const k of ['duplex', 'offset', 'tmode', 'rtone', 'ctone']) if (c.apply[k] !== undefined && c.apply[k] !== null) patch[k] = c.apply[k];
    try {
      const out = await rpc('memory.set', { doc: docId, number: r.number, patch });
      if (out.rejected) bad.push(`#${r.number}: ${out.errors.join('; ')}`); else ok++;
    } catch (e) { bad.push(`#${r.number}: ${e.message}`); }
  }
  await loadDoc(docId, true);
  const sm = summary(docId); if (sm && ok) sm.modified = true;
  render('main', 'side', 'panel');
  toast(`${ic('check', 14)} Named ${ok} ${ok === 1 ? 'memory' : 'memories'} on the ${esc(radioS.vendor + ' ' + radioS.model)}. Ctrl+Z undoes them one by one.`, { ms: 7000 });
  if (bad.length) toast(`${ic('warn', 14)} ${esc(bad.slice(0, 3).join(' · '))}`, { kind: 'warn', ms: 9000 });
}

function resultHTML(r, chosen) {
  const k = String(r.number);
  const head = `<div class="id-head"><span class="mono">#${esc(k)}</span><b class="mono">${mhz(r.freq)}</b><span class="pill">${esc(r.mode)}</span><span class="faint">${esc((r.name || '').trim() || 'no name')}</span></div>`;
  if (!r.candidates.length) return `<div class="id-card">${head}<p class="faint" style="margin:6px 0 0">No idea yet: nothing in your library or the channel plans is close to this frequency.</p></div>`;
  return `<div class="id-card">${head}
    ${r.candidates.map((c, i) => `<label class="id-cand${c.far ? ' far' : ''}"><input type="radio" name="c-${esc(k)}" value="${i}" ${chosen === i ? 'checked' : ''}>
      <span class="id-score" title="Match score"><i style="width:${c.score}%;background:${c.score >= 75 ? 'var(--ok)' : c.score >= 50 ? 'var(--warn)' : 'var(--fg3)'}"></i></span>
      <span class="id-body"><span class="id-t">${esc(c.personal ? c.title : tr(c.title))}</span>
        <span class="id-meta"><span class="faint">${c.personal ? 'Your list · ' : ''}${esc(c.source)}${c.freq !== r.freq ? ' · ' + esc(c.freq_text) + ' MHz' : ''}</span>${c.tags.map(t => `<span class="pill ${tagColor(t)}">${esc(t)}</span>`).join('')}</span>
        <span class="id-why">${esc(c.reasons.map(tr).join(' · '))}</span>
        ${c.notes ? `<span class="id-notes">${esc(c.notes)}</span>` : ''}
        <span class="id-apply faint">Will set name “${esc(c.apply.name || '')}”${c.apply.duplex ? `, ${esc(c.apply.duplex)}${mhz(c.apply.offset)} MHz` : ''}${c.apply.rtone ? `, tone ${c.apply.rtone}` : ''}</span></span>
      <span class="id-pct">${c.score}%</span></label>`).join('')}
    <label class="id-cand skip"><input type="radio" name="c-${esc(k)}" value="-1" ${chosen === -1 ? 'checked' : ''}><span class="id-body"><span class="id-t faint">${esc(tr('Leave it as it is'))}</span></span></label></div>`;
}
