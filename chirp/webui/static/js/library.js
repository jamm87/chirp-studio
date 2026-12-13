// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Frequency library: lists of frequencies (spreadsheets or JSON, on this
// computer or on the web), filtered by the session radio and the location.
// New users start with the open lists of the Radio España project.
import { rpc, on } from './api.js';
import { S, render, docState, summary, loadDoc, curDoc, pref } from './store.js';
import { $, esc, ic, mhz, pill, tagColor, debounce } from './util.js';
import { toast, showError, modal } from './ui.js';
import { lang } from './i18n.js';
import { sessionPicker } from './radio.js';
import { setLibDrop } from './table.js';
import { getLoc, locCheck, locLabel, locationDialog } from './location.js';

// An entry can be added when it fits the radio and is in the user's area.
// Only follow web links; a javascript: URL in the data would run code
const safeUrl = u => /^https?:\/\//i.test(String(u || '')) ? u : null;
const fits = e => (pref('device_filter', true) === false || e.status !== 'incompatible') && e.status !== 'not_frequency' && locCheck(e).ok;

const L = S.lib;
const GROUPS = { 'Categoría': 'Category', 'Zona': 'Area', 'Banda': 'Band', 'Estado': 'Status', '': 'No grouping', source: 'Source' };

export async function loadLibrary(force = false) {
  if (L.loading || (L.entries && !force)) return;
  L.loading = true; render('panel');
  try {
    const d = curDoc();
    const [src, res] = await Promise.all([rpc('library.sources'), rpc('library.entries', d ? { compare_doc: d.id } : {})]);
    L.sources = src.sources; L.repoPage = src.repo_page; L.missingDefaults = src.defaults_missing;
    L.entries = res.entries; L.filtered = res.filtered;
    // A list that was never downloaded (the default lists, on first use)
    if (!L.autoSync && src.sources.some(x => !x.fetched_at)) { L.autoSync = true; L.loading = false; return syncLibrary(true); }
  } catch (e) { L.error = e.message; }
  L.loading = false;
  render('panel', 'side');
}
export function compatibleCount() {
  if (!L.entries) return null;
  return L.entries.filter(fits).length;
}

function tagVal(e, group) {
  if (group === 'source') return e.source_name;
  const t = e.tags.find(x => x.group === group);
  return t ? t.value : null;
}

export function renderLibrary(p) {
  if (!L.entries && !L.loading) loadLibrary();
  const sess = S.state.session_radio;
  const d = curDoc(), ds = d && summary(d.id);
  const all = L.entries || [];
  const freqs = all.filter(e => e.status !== 'not_frequency');
  const loc = getLoc();
  const radioOk = freqs.filter(e => e.status !== 'incompatible').length;
  const nearN = freqs.filter(e => locCheck(e, loc).ok).length;
  const okN = freqs.filter(fits).length;
  const q = L.q.toLowerCase();
  let list = freqs.filter(e => fits(e) &&
    (!L.estado || e.tags.some(t => t.group === 'Estado' && t.value === L.estado)) &&
    (!L.tags.size || [...L.tags].every(t => e.tags.some(x => x.value === t))) &&
    (!q || (e.title + ' ' + mhz(e.freq) + ' ' + e.tags.map(t => t.value).join(' ') + ' ' + (e.notes || '') + ' ' + (e.place || '')).toLowerCase().includes(q)));
  list.sort((a, b) => !fits(a) - !fits(b) || a.freq - b.freq);
  const groups = new Map();
  for (const e of list) {
    const g = L.group ? (tagVal(e, L.group) || 'Other') : '';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(e);
  }
  const tagCounts = new Map();
  for (const e of freqs) for (const t of e.tags) if (['Categoría', 'Zona', 'Banda', 'Tipo'].includes(t.group)) tagCounts.set(t.value, (tagCounts.get(t.value) || 0) + 1);
  const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(x => x[0]);
  const estados = [...new Set(freqs.flatMap(e => e.tags.filter(t => t.group === 'Estado').map(t => t.value)))];
  const src = L.sources[0];
  const synced = src && src.fetched_at ? new Date(src.fetched_at * 1000) : null;
  const target = d && ds ? `${ds.vendor} ${ds.model}` : null;

  p.innerHTML = `<div class="p-head">${ic('book', 15)}<span class="t">Frequency library</span><span class="spacer"></span>
    <button class="iconbtn" data-lact="settings" title="Library settings" aria-label="Library settings">${ic('gear', 15)}</button>
    <button class="iconbtn" data-lact="close" aria-label="Close">${ic('x')}</button></div>
  <div class="p-body">
    <div class="lib-src"><span class="n">${ic('book', 15)}</span><div style="min-width:0;flex:1"><b>${esc(L.sources.map(s => s.name).join(' · ') || 'Not set up')}</b>
      <small>${freqs.length} frequencies${synced ? ' · saved ' + synced.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : ''}</small>
      ${L.sources.some(x => x.default) ? `<small>From the open project <a href="${esc(L.repoPage || '')}" target="_blank" rel="noopener">Radio España (radio-repo)</a></small>` : ''}</div>
      <button class="iconbtn" data-lact="sync" title="Update the library from its sources" aria-label="Sync">${ic('sync', 15)}</button></div>
    ${sess ? `<div class="compat">${ic('radio', 15)}<span>Radio <b>${esc(sess.vendor)} ${esc(sess.model)}</b>: ${radioOk} of ${freqs.length} fit</span>
        <button class="btn xs ghost" data-lact="radio">Change</button></div>`
    : `<div class="compat">${ic('radio', 15)}<span>No session radio, so frequencies are not checked against a radio.</span><span class="spacer"></span><button class="btn xs" data-lact="radio">Choose radio</button></div>`}
    ${loc ? `<div class="compat">${ic('pin', 15)}<span>Near <b>${esc(locLabel(loc))}</b>: ${nearN} of ${freqs.length} in your area</span>
        <button class="btn xs ghost" data-lact="loc">Change</button></div>`
    : `<button class="compat" data-lact="loc" style="width:100%;text-align:left;border-style:dashed;background:none">${ic('pin', 15)}<span>Set where you are to see only the frequencies for your area</span></button>`}
    ${(() => { const hidR = pref('device_filter', true) !== false ? freqs.filter(e => e.status === 'incompatible').length : 0;
      const hidL = freqs.filter(e => (pref('device_filter', true) === false || e.status !== 'incompatible') && !locCheck(e, loc).ok).length;
      return `<p class="lib-count" style="margin:0"><b style="color:var(--fg)">${okN}</b> ready to add${hidR || hidL ? ` · hidden: ${[hidR ? `${hidR} that do not fit your radio` : '', hidL ? `${hidL} outside your area` : ''].filter(Boolean).join(', ')}` : ''}</p>
      ${hidR ? `<p class="faint" style="font-size:12.5px;margin:2px 0 0">To see them anyway, turn off <b>Only compatible</b> at the top.</p>` : ''}`; })()}
    ${!d ? `<div class="msg info">${ic('radio', 15)}<span>Read your radio or open a file to add these frequencies to it.</span></div>` : ''}
    <div class="lib-tools"><label class="lib-q">${ic('search', 14)}<input id="lib-q" placeholder="Search name, frequency, tag" value="${esc(L.q)}"></label>
      <select class="sel-sm" id="lib-group" aria-label="Group by">${Object.entries(GROUPS).map(([k, v]) => `<option value="${esc(k)}"${L.group === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
    ${estados.length ? `<div class="tags">${estados.map(t => `<button class="pill ${tagColor(t)}${L.estado === t ? ' on' : ''}" data-estado="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
    <div class="tags">${topTags.map(t => `<button class="pill ${tagColor(t)}${L.tags.has(t) ? ' on' : ''}" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}</div>
    ${L.loading ? '<p class="lib-count"><span class="spin" style="display:inline-block;vertical-align:-2px"></span> Loading…</p>' : ''}
    ${L.error ? `<div class="msg err">${ic('err', 15)}${esc(L.error)}</div>` : ''}
    ${!L.loading && !freqs.length ? emptyHTML() : `<div class="lib-own">${ic('file', 14)}<span>Add your own frequencies:</span><button class="linkbtn" data-lact="guide">make your list from the template</button></div>`}
    <p class="lib-count">${list.length} shown${d ? ' · drag onto the table, or select and add' : ''}</p>
    ${L.sel.size && d ? `<div class="actions" style="margin-bottom:8px"><button class="btn sm primary" data-lact="addsel">${ic('plus', 14)}Add ${L.sel.size} to ${esc(ds.model)}</button><button class="btn sm ghost" data-lact="clearsel">Clear</button></div>` : ''}
    ${[...groups.entries()].map(([g, items]) => {
      const okItems = items.filter(e => fits(e) && !e.on_radio.length);
      return (g ? `<div class="lib-grp"><span>${esc(g)}</span><span class="n">${items.length}</span><span class="spacer"></span>${d && okItems.length > 1 ? `<button class="btn xs ghost" data-addgrp="${esc(g)}">${ic('plus', 13)}Add ${okItems.length}</button>` : ''}</div>` : '') +
        items.map(e => itemHTML(e, d)).join('');
    }).join('')}
  </div>`;
}
function itemHTML(e, d) {
  const lc = locCheck(e);
  const radioBad = e.status === 'incompatible';
  const bad = radioBad || !lc.ok;
  const mode = e.memory ? e.memory.mode : e.mode;
  const tone = e.tmode ? (e.tmode === 'DTCS' ? 'D' + String(e.dtcs).padStart(3, '0') : (e.tmode === 'TSQL' ? e.ctone : e.rtone)?.toFixed?.(1)) : '';
  const tags = e.tags.filter((t, i, a) => t.group !== 'Estado' && t.group !== 'Mode' && a.findIndex(x => x.value === t.value) === i).slice(0, 3);
  return `<div class="lib-item${bad ? ' bad' : ''}" draggable="${!radioBad && !!d}" data-id="${esc(e.id)}">
    <span class="grip">${ic('grip', 15)}</span>
    <input type="checkbox" aria-label="Select ${esc(e.title)}" data-lsel="${esc(e.id)}" ${L.sel.has(e.id) ? 'checked' : ''} ${radioBad || !d ? 'disabled' : ''}>
    <div style="min-width:0"><div class="l1"><span class="nm">${safeUrl(e.url) ? `<a href="${esc(safeUrl(e.url))}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">${esc(e.title)}</a>` : esc(e.title)}</span><span class="mono faint">${mhz(e.freq)}</span></div>
      <div class="l2">${pill(mode)}${e.tmode ? pill(e.tmode) + `<span class="mono">${esc(tone)}</span>` : ''}${e.duplex && e.duplex !== 'off' ? `<span class="mono">${e.duplex === 'split' ? 'TX ' + mhz(e.offset) : esc(e.duplex) + mhz(e.offset)}</span>` : ''}${e.rx_only ? '<span class="pill">RX only</span>' : ''}${tags.map(t => `<span class="pill ${tagColor(t.value)}">${esc(t.value)}</span>`).join('')}</div>
      ${radioBad ? `<div class="why err">${ic('err', 13)}${esc(e.reasons[0] || 'Not compatible')}</div>` : ''}
      ${(() => { const pl = e.place ? `<b class="lib-place">${esc(e.place)}</b>` : ''; const sep = pl ? '<span class="faint"> · </span>' : '';
        return !lc.ok ? `<div class="why err">${ic('pin', 13)}${pl}${sep}<span>${esc(lc.reason)}</span></div>` : lc.near ? `<div class="why info">${ic('pin', 13)}${pl}${sep}<span>${esc(lc.near)}</span></div>` : pl ? `<div class="why info">${ic('pin', 13)}${pl}</div>` : ''; })()}
      ${(() => { if (bad) return ''; const short = e.warnings.filter(w => /^Name shortened/.test(w)); const real = e.warnings.filter(w => !/^Name shortened/.test(w));
        return (real.length ? `<div class="why warn">${ic('warn', 13)}${esc(real.join(' · '))}</div>` : '') + (short.length ? `<div class="why" style="color:var(--fg3)">${esc(short[0].replace('Name shortened to', 'Stored as'))}</div>` : ''); })()}
      ${e.on_radio.length ? `<div class="why info">${ic('check', 13)}Already on the radio in #${e.on_radio.slice(0, 3).join(', #')}</div>` : ''}</div>
    <button class="btn xs" data-ladd="${esc(e.id)}" ${radioBad || !d ? 'disabled' : ''} aria-label="Add ${esc(e.title)}">${ic('plus', 13)}Add</button></div>`;
}

export async function addEntries(d, ids, at = null) {
  if (!d) return toast('Open a radio first', { kind: 'err' });
  try {
    const res = await rpc('library.add', { doc: d.id, ids, at });
    await loadDoc(d.id, true);
    const s = summary(d.id); if (s) s.modified = true;
    L.sel.clear();
    await loadLibrary(true);
    render('main', 'side');
    const n = res.pasted.length;
    toast(`${ic('check', 14)} Added ${n} ${n === 1 ? 'memory' : 'memories'}${n ? ` at #${res.pasted[0]}` : ''}${res.skipped.length ? ` · ${res.skipped.length} skipped` : ''}`,
      { action: { label: 'Undo', run: async () => { await rpc('doc.undo', { doc: d.id }); await loadDoc(d.id, true); loadLibrary(true); render('main'); } } });
    if (res.problems.length) toast(`${ic('warn', 14)} ${esc(res.problems.slice(0, 2).join('; '))}`, { kind: 'warn' });
  } catch (e) { showError(e); }
}

// What an empty library says: what it is, and three ways to fill it
function emptyHTML() {
  return `<div class="lib-empty"><b>Your frequency library is empty</b>
    <p>It holds the frequencies you might want on your radios: from a list you keep, or from the open Radio España lists. CHIRP Studio shows only those your radio can use and, if you set where you are, those for your area.</p>
    <div class="lib-empty-acts">
      ${L.missingDefaults?.length ? `<button class="btn sm primary" data-lact="defaults">${ic('globe', 14)}Add the Radio España lists</button>` : ''}
      <button class="btn sm" data-lact="guide">${ic('file', 14)}Make your list from the template</button>
      <button class="btn sm ghost" data-lact="settings">${ic('folder', 14)}Add a file or a link</button></div></div>`;
}

const PROFILES = [['auto', 'Detect automatically'], ['table', 'Spreadsheet (columns by name)'], ['chirp-csv', 'CHIRP CSV columns'],
  ['radio-repo', 'Radio España list (JSON)'], ['ure', 'URE repeaters (JSON)']];
const LIST_EXTS = ['.csv', '.xlsx', '.xlsm', '.tsv', '.json'];
// Your lists: a spreadsheet on this computer (CSV or Excel), or a link to a
// CSV, Excel or JSON file on the web (GitHub links work as they are).
async function settingsDialog(state = null) {
  let src;
  try { src = await rpc('library.sources'); } catch (e) { return showError(e); }
  const rows = state ? state.rows : src.sources.length ? src.sources.map(x => ({ ...x, url: x.url || x.path || '' })) : [{ name: '', url: '', profile: 'auto' }];
  const read = el => [...el.querySelectorAll('.srcrow')].map(r => ({ name: r.querySelector('[name=n]').value.trim(), url: r.querySelector('[name=ds]').value.trim(), profile: r.querySelector('[name=p]').value, id: r.dataset.id || undefined, default: r.dataset.default === '1' || undefined }));
  const res = await modal(`<div class="modal-h"><h2>Your frequency lists</h2><p>A list is a spreadsheet on this computer (CSV or Excel) or a link to a CSV, Excel or JSON file on the web. CHIRP Studio reads the columns by their names (Frequency, Name, Mode, Offset, Tone, Comment… in English or Spanish).</p></div>
    <div class="modal-b">
      <div id="lib-rows">${rows.map((x, i) => srcRow(x, i)).join('')}</div>
      <div class="actions" style="margin:6px 0 10px"><button class="btn sm" data-addfile>${ic('folder', 14)}Add a file from this computer…</button><button class="btn sm ghost" data-addrow>${ic('link', 14)}Add a link</button>
        ${src.defaults_missing.length ? `<button class="btn sm ghost" data-defaults>${ic('globe', 14)}Add the Radio España lists</button>` : ''}</div>
      <p class="faint" style="font-size:12.5px;line-height:1.5">No list yet? <button class="linkbtn" data-guide>Download the template and see how to fill it</button>. A GitHub link like <code>github.com/&lt;user&gt;/&lt;repo&gt;/blob/main/lista.csv</code> works as it is. Files on this computer are read again each time you update the library, so you can keep editing them in Excel.</p>
    </div>
    <div class="modal-f"><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-save>Save and update</button></div>`,
  (el, done) => el.addEventListener('click', e => {
    if (e.target.closest('[data-addrow]')) { el.querySelector('#lib-rows').insertAdjacentHTML('beforeend', srcRow({ name: '', url: '', profile: 'auto' }, el.querySelectorAll('.srcrow').length)); el.querySelector('.srcrow:last-child [name=ds]').focus(); }
    if (e.target.closest('[data-addfile]')) done({ browse: true, rows: read(el) });
    if (e.target.closest('[data-defaults]')) done({ defaults: true, rows: read(el) });
    if (e.target.closest('[data-guide]')) done({ guide: true });
    if (e.target.closest('[data-del]')) e.target.closest('.srcrow').remove();
    if (e.target.closest('[data-x]')) done(null);
    if (e.target.closest('[data-save]')) done({ sources: read(el).filter(x => x.url) });
  }), { cls: 'wide' });
  if (!res) return;
  if (res.guide) return listGuide();
  if (res.defaults) return settingsDialog({ rows: [...res.rows.filter(x => x.url), ...src.defaults_missing.map(x => ({ ...x }))] });
  if (res.browse) {
    // The file picker is its own dialog: close this one, pick, come back
    const { browse } = await import('./files.js');
    const path = await browse('open', '', LIST_EXTS);
    const rows2 = res.rows.filter(x => x.url || x.name);
    if (path) rows2.push({ name: '', url: path, profile: 'auto' });
    return settingsDialog({ rows: rows2.length ? rows2 : [{ name: '', url: '', profile: 'auto' }] });
  }
  try {
    await rpc('library.config', res);
    toast('Library settings saved');
    await syncLibrary();
  } catch (e) { showError(e); }
}
function srcRow(x, i) {
  const local = x.url && !/^https?:/i.test(x.url) && /[\\/]/.test(x.url);
  return `<div class="srcrow field" style="grid-template-columns:1fr 2fr 1.3fr auto"${x.id && x.default ? ` data-id="${esc(x.id)}" data-default="1"` : ''}><input name="n" placeholder="Name (optional)" value="${esc(x.name)}" aria-label="List name">
    <label class="lib-q" style="height:32px" title="${esc(x.url || '')}">${ic(local ? 'file' : 'link', 14)}<input name="ds" placeholder="File or web link" value="${esc(x.url || '')}" aria-label="File or link"></label>
    <select name="p" aria-label="Layout">${PROFILES.map(([v, l]) => `<option value="${v}"${(x.profile || 'auto') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <button class="iconbtn" data-del aria-label="Remove">${ic('x', 14)}</button></div>`;
}
async function syncLibrary(quiet = false) {
  if (!quiet) toast(`${ic('sync', 14)} Updating the library…`);
  try {
    const r = await rpc('library.refresh', {});
    if (!quiet) toast(`${ic('check', 14)} Updated ${r.refreshed.reduce((a, x) => a + x.count, 0)} entries`);
  } catch (e) { if (!quiet) showError(e); else L.error = e.message; }
  loadLibrary(true);
}

// ---- making your own list ------------------------------------------------------
const COLS = {
  en: [['Frequency', 'In MHz with a dot: 145.500. Required.'], ['Name', 'What the radio shows. Most radios keep 6 to 12 characters.'],
    ['Mode', 'FM, NFM, AM, USB… Empty means FM.'], ['Duplex', 'For repeaters only: + or - (or split).'], ['Offset', 'Repeater shift in MHz: 0.6 on 2 m, 7.6 on 70 cm.'],
    ['Tone', 'CTCSS tone in Hz, e.g. 88.5. Empty if none.'], ['Comment', 'Anything that helps you remember it.'], ['Category', 'Groups it in the library: Amateur, Aviation, PMR446…'],
    ['Zone', 'Town or area, used by the location filter.'], ['Latitude / Longitude', 'Optional: decimal degrees, for the distance filter.'], ['Link', 'Optional web page.']],
  es: [['Frecuencia', 'En MHz con punto: 145.500. Obligatoria.'], ['Nombre', 'Lo que muestra la radio. Casi todas guardan de 6 a 12 caracteres.'],
    ['Modo', 'FM, NFM, AM, USB… Vacío es FM.'], ['Duplex', 'Solo repetidores: + o - (o split).'], ['Desplazamiento', 'Separación del repetidor en MHz: 0.6 en 2 m, 7.6 en 70 cm.'],
    ['Tono', 'Subtono CTCSS en Hz, p. ej. 88.5. Vacío si no tiene.'], ['Comentario', 'Lo que te ayude a recordarla.'], ['Categoría', 'Agrupa en la biblioteca: Radioaficionados, Aeronáutica, PMR446…'],
    ['Zona', 'Población o zona; la usa el filtro de ubicación.'], ['Latitud / Longitud', 'Opcional: grados decimales, para filtrar por distancia.'], ['Enlace', 'Opcional: una página web.']],
};
const HEAD = { en: 'Frequency,Name,Mode,Duplex,Offset,Tone,Comment,Category,Zone,Latitude,Longitude,Link', es: 'Frecuencia,Nombre,Modo,Duplex,Desplazamiento,Tono,Comentario,Categoría,Zona,Latitud,Longitud,Enlace' };
const REPO = 'https://raw.githubusercontent.com/jamm87/radio-repo/main/data/';
function prompts(es) {
  const cols = es ? `Devuélvelo como CSV separado por comas con estas columnas, en este orden: ${HEAD.es}. Frecuencia en MHz con punto decimal; Nombre de 12 caracteres como máximo; Modo FM, NFM o AM; Duplex + o - y Desplazamiento en MHz solo en repetidores; Tono = subtono CTCSS en Hz. No inventes datos: si no sabes algo, deja la celda vacía.`
    : `Return it as comma separated CSV with these columns, in this order: ${HEAD.en}. Frequency in MHz with a decimal point; Name at most 12 characters; Mode FM, NFM or AM; Duplex + or - and Offset in MHz only for repeaters; Tone = CTCSS tone in Hz. Do not make anything up: leave a cell empty if you do not know it.`;
  return es ? [
    ['Lo que se oye desde mi ciudad', `Usa estas listas abiertas de frecuencias de España: ${REPO}frecuencias.json y ${REPO}repetidores_balizas_ure.json. Elige las que probablemente se puedan escuchar desde [TU CIUDAD] con un walkie de mano: repetidores cercanos, aeropuertos y servicios de la zona y canales de uso libre. ${cols}`],
    ['Arreglar un CSV que no encaja', `Este CSV de frecuencias no tiene el formato que necesito. ${cols} Convierte las frecuencias a MHz si vienen en kHz o Hz. No cambies ninguna frecuencia; si una fila es dudosa, dilo en Comentario.\n\n[PEGA AQUÍ TU CSV]`],
    ['Pasar una lista de una web o un PDF', `Convierte esta lista de frecuencias (copiada de una web, un PDF o un documento) en una tabla. ${cols}\n\n[PEGA AQUÍ EL TEXTO]`],
    ['Revisar mi lista para mi radio', `Revisa esta lista para una radio [MARCA Y MODELO]. Dime qué frecuencias quedan fuera de sus bandas, qué nombres pasan de [N] caracteres, qué filas están repetidas y qué repetidores no tienen subtono o desplazamiento. No cambies nada sin decirlo.\n\n[PEGA AQUÍ TU CSV]`],
  ] : [
    ['What I can hear from my town', `Use these open frequency lists for Spain: ${REPO}frecuencias.json and ${REPO}repetidores_balizas_ure.json. Pick the ones I can probably hear from [YOUR TOWN] with a handheld radio: nearby repeaters, local airports and services, and licence-free channels. ${cols}`],
    ['Fix a CSV that does not fit', `This frequency CSV is not in the layout I need. ${cols} Convert frequencies to MHz if they are in kHz or Hz. Do not change any frequency; if a row looks wrong, say so in Comment.\n\n[PASTE YOUR CSV HERE]`],
    ['Turn a web page or PDF into a list', `Turn this list of frequencies (copied from a web page, a PDF or a document) into a table. ${cols}\n\n[PASTE THE TEXT HERE]`],
    ['Check my list for my radio', `Check this list for a [MAKE AND MODEL] radio. Tell me which frequencies are outside its bands, which names are longer than [N] characters, which rows are repeated and which repeaters have no tone or offset. Do not change anything without saying so.\n\n[PASTE YOUR CSV HERE]`],
  ];
}
export async function listGuide() {
  const es = lang() === 'es', P = prompts(es), C = COLS[es ? 'es' : 'en'];
  const T = es ? { h: 'Haz tu lista de frecuencias', p: 'Una lista es una hoja de cálculo con una fila por frecuencia. Rellénala a mano o con ayuda de un asistente de IA, y añádela a la biblioteca.', s1: '1. Descarga la plantilla', s1b: 'Trae las columnas que entiende CHIRP Studio y cinco filas de ejemplo. Borra las que no quieras.', csv: 'Plantilla CSV', xlsx: 'Plantilla Excel', s2: '2. Rellénala', s2b: 'En Excel, LibreOffice o Google Sheets. O pídeselo a un asistente de IA (ChatGPT, Claude, Gemini…) copiando una de estas peticiones:', copy: 'Copiar', warn: 'Un asistente puede equivocarse: revisa lo que te devuelva antes de pasarlo a la radio, y escucha antes de transmitir.', s3: '3. Añádela a la biblioteca', s3b: 'Guarda el archivo y añádelo desde aquí. Si lo sigues editando, al actualizar la biblioteca se vuelve a leer.', add: 'Añadir el archivo a la biblioteca…', cols: 'Columnas', close: 'Cerrar', fname: 'plantilla-frecuencias' }
    : { h: 'Make your frequency list', p: 'A list is a spreadsheet with one row per frequency. Fill it in by hand or with an AI assistant, then add it to the library.', s1: '1. Download the template', s1b: 'It has the columns CHIRP Studio understands and five example rows. Delete the ones you do not want.', csv: 'CSV template', xlsx: 'Excel template', s2: '2. Fill it in', s2b: 'In Excel, LibreOffice or Google Sheets. Or ask an AI assistant (ChatGPT, Claude, Gemini…) by copying one of these requests:', copy: 'Copy', warn: 'An assistant can get things wrong: check what it gives you before putting it on the radio, and listen before you transmit.', s3: '3. Add it to the library', s3b: 'Save the file and add it from here. If you keep editing it, it is read again each time you update the library.', add: 'Add the file to the library…', cols: 'Columns', close: 'Close', fname: 'frequency-template' };
  const res = await modal(`<div class="modal-h"><h2>${T.h}</h2><p>${T.p}</p></div>
    <div class="modal-b guide">
      <p class="p-sec">${T.s1}</p><p>${T.s1b}</p>
      <div class="actions"><button class="btn sm" data-tpl="csv">${ic('down', 14)}${T.csv}</button><button class="btn sm" data-tpl="xlsx">${ic('down', 14)}${T.xlsx}</button></div>
      <details><summary>${T.cols}</summary><dl class="cols">${C.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></details>
      <p class="p-sec">${T.s2}</p><p>${T.s2b}</p>
      ${P.map(([t, x], i) => `<details class="prompt"><summary>${esc(t)}</summary><pre id="pr-${i}">${esc(x)}</pre><button class="btn xs" data-copy="${i}">${ic('copy', 13)}${T.copy}</button></details>`).join('')}
      <p class="faint" style="font-size:12.5px">${T.warn}</p>
      <p class="p-sec">${T.s3}</p><p>${T.s3b}</p>
    </div>
    <div class="modal-f"><button class="btn ghost" data-x>${T.close}</button><button class="btn primary" data-addfile>${ic('folder', 14)}${T.add}</button></div>`,
  (el, done) => el.addEventListener('click', async e => {
    const t = e.target.closest('[data-tpl]'), c = e.target.closest('[data-copy]');
    if (c) {
      const text = P[+c.dataset.copy][1];
      try { await navigator.clipboard.writeText(text); toast(es ? 'Copiado. Pégalo en tu asistente y cambia lo que va entre corchetes.' : 'Copied. Paste it into your assistant and fill in the parts in brackets.'); }
      catch { const r = document.createRange(); r.selectNodeContents(el.querySelector('#pr-' + c.dataset.copy)); getSelection().removeAllRanges(); getSelection().addRange(r); }
    }
    if (t) done({ tpl: t.dataset.tpl });
    if (e.target.closest('[data-addfile]')) done({ add: true });
    if (e.target.closest('[data-x]')) done(null);
  }), { cls: 'wide' });
  if (!res) return;
  const { browse } = await import('./files.js');
  if (res.tpl) {
    const path = await browse('save', `${T.fname}.${res.tpl}`);
    if (path) {
      try {
        const out = path.toLowerCase().endsWith('.' + res.tpl) ? path : `${path}.${res.tpl}`;
        await rpc('library.template', { path: out, lang: es ? 'es' : 'en' });
        toast(`${ic('check', 14)} ${esc(es ? `Plantilla guardada: ${out.split(/[\\/]/).pop()}` : `Template saved: ${out.split(/[\\/]/).pop()}`)}`, { ms: 8000 });
      } catch (err) { showError(err); }
    }
    return listGuide();
  }
  if (res.add) {
    const path = await browse('open', '', LIST_EXTS);
    if (!path) return;
    let src; try { src = await rpc('library.sources'); } catch (err) { return showError(err); }
    const keep = src.sources.map(({ fetched_at, count, ...x }) => ({ ...x, url: x.url || x.path }));
    try { await rpc('library.config', { sources: [...keep, { name: '', url: path, profile: 'auto' }] }); await syncLibrary(); } catch (err) { showError(err); }
  }
}

// A radio's memories, kept as a list in the library
export async function saveAsList(docId, numbers = []) {
  const s = summary(docId); if (!s) return;
  const { browse } = await import('./files.js');
  const path = await browse('save', `${s.vendor} ${s.model} - ${lang() === 'es' ? 'mi lista' : 'my list'}.csv`);
  if (!path) return;
  try {
    const out = /\.csv$/i.test(path) ? path : path + '.csv';
    const r = await rpc('library.from_doc', { doc: docId, path: out, numbers });
    toast(`${ic('check', 14)} ${esc(`Saved ${r.count} memories as a list and added it to the library.`)}`, { ms: 8000, action: { label: 'Open library', run: () => { S.panel = { t: 'lib' }; render('panel', 'side'); } } });
  } catch (e) { showError(e); }
}

export function initLibraryEvents() {
  const p = $('#panel');
  const onQ = debounce(() => { render('panel'); setTimeout(() => { const i = $('#lib-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 0); }, 120);
  p.addEventListener('input', e => { if (e.target.id === 'lib-q') { L.q = e.target.value; onQ(); } });
  p.addEventListener('change', e => {
    if (e.target.id === 'lib-group') { L.group = e.target.value; render('panel'); }
    if (e.target.dataset.lsel) { const id = e.target.dataset.lsel; e.target.checked ? L.sel.add(id) : L.sel.delete(id); render('panel'); }
  });
  p.addEventListener('click', e => {
    if (S.panel?.t !== 'lib') return;
    const b = e.target.closest('[data-lact],[data-tag],[data-estado],[data-ladd],[data-addgrp]');
    if (!b) return;
    const d = curDoc();
    if (b.dataset.tag) { L.tags.has(b.dataset.tag) ? L.tags.delete(b.dataset.tag) : L.tags.add(b.dataset.tag); return render('panel'); }
    if (b.dataset.estado) { L.estado = L.estado === b.dataset.estado ? null : b.dataset.estado; return render('panel'); }
    if (b.dataset.ladd) return addEntries(d, [b.dataset.ladd]);
    if (b.dataset.addgrp !== undefined) {
      const ids = (L.entries || []).filter(x => fits(x) && !x.on_radio.length && (tagVal(x, L.group) || 'Other') === b.dataset.addgrp).map(x => x.id);
      return addEntries(d, ids);
    }
    const a = b.dataset.lact;
    if (a === 'close') { S.panel = null; render('panel', 'side'); }
    if (a === 'radio') sessionPicker();
    if (a === 'loc') locationDialog();
    if (a === 'sync') syncLibrary();
    if (a === 'settings') settingsDialog();
    if (a === 'guide') listGuide();
    if (a === 'defaults') rpc('library.add_defaults').then(() => syncLibrary()).catch(showError);
    if (a === 'addsel') addEntries(d, [...L.sel]);
    if (a === 'clearsel') { L.sel.clear(); render('panel'); }
  });
  on('library.updated', () => { L.entries = null; loadLibrary(true); });
  setLibDrop((d, ids, to, emptyTarget) => addEntries(d, ids, to));
}
export { settingsDialog as librarySettings, syncLibrary };
