// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Online sources (RepeaterBook, przemienniki, satellites…): a form built
// from each source's field schema; results open as a read-only radio.
import { rpc } from './api.js';
import { S, render } from './store.js';
import { esc, ic } from './util.js';
import { modal, toast, showError } from './ui.js';
import { goDoc, closeDoc } from './files.js';

let cache = null;
export async function sourceList() {
  if (!cache) cache = (await rpc('source.list')).sources;
  return cache;
}

function fieldHTML(f, v, values) {
  const id = 'sq-' + f.name;
  let opts = f.options;
  if (f.options_by) {
    const [dep, table] = Object.entries(f.options_by)[0];
    opts = table[values[dep]] || f.fallback || [];
  }
  const hidden = f.show_if && Object.entries(f.show_if).some(([k, want]) => values[k] !== want);
  let ctl;
  switch (f.type) {
    case 'select': ctl = `<select id="${id}" name="${esc(f.name)}" ${opts.length ? '' : 'disabled'}>${opts.map(o => `<option value="${esc(o)}"${String(o) === String(v) ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`; break;
    case 'bool': ctl = `<label style="display:flex;gap:8px;align-items:center;color:var(--fg)"><input type="checkbox" id="${id}" name="${esc(f.name)}" ${v ? 'checked' : ''} style="width:auto;height:auto">${esc(f.label)}</label>`; break;
    case 'multi': ctl = `<div class="tags" style="margin:0">${opts.map(o => `<button type="button" class="pill${(v || []).includes(o) ? ' blue on' : ''}" data-multi="${esc(f.name)}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>`; break;
    default: ctl = `<input id="${id}" name="${esc(f.name)}" type="${f.type === 'number' ? 'number' : f.type === 'password' ? 'password' : 'text'}" value="${esc(v ?? '')}" placeholder="${esc(f.placeholder || '')}" autocomplete="off">`;
  }
  return `<div class="field" ${hidden ? 'hidden' : ''} style="${f.type === 'multi' ? 'align-items:start' : ''}"><label for="${id}">${f.type === 'bool' ? '' : esc(f.label)}</label><div>${ctl}${f.hint ? `<div class="faint" style="font-size:12px;margin-top:3px">${esc(f.hint)}</div>` : ''}</div></div>`;
}

export function resetSources() { cache = null; }

// One click: search near the top-bar location, for the session radio.
export async function quickSearch(id, again = false) {
  let list;
  try { list = await sourceList(); } catch (e) { return showError(e); }
  const src = list.find(x => x.id === id);
  if (!src) return;
  // Results from this source are already open: show them instead of a copy
  const open = (S.state.docs || []).find(x => x.readonly && x.source_id === id);
  if (open && !again) {
    goDoc(open.doc);
    toast(`${esc(src.name)}: these are the results you already have open.`, { action: { label: 'Search again', run: async () => { await closeDoc(open.doc); quickSearch(id, true); } } });
    return;
  }
  try {
    const res = await rpc('source.quick', { id });
    if (res.needs_form) {
      if (res.needs_location) {
        toast(`${ic('pin', 14)} Tell CHIRP where you are, then ${esc(src.name)} searches around you.`);
        const { locationDialog } = await import('./location.js');
        await locationDialog();
        cache = null;
        const { getLoc } = await import('./location.js');
        const l = getLoc();
        if (l && l.lat !== null && l.lat !== undefined) return quickSearch(id);
      }
      return querySource(id);
    }
    const what = [res.place && `near ${res.place}`, res.device && S.state.session_radio && `for ${S.state.session_radio.model}`].filter(Boolean).join(' ');
    S.jobs[res.job_id] = { job_id: res.job_id, kind: 'query', title: `${src.name}${what ? ' ' + what : ''}`, pct: 0, msg: 'Connecting…' };
    render('head', 'home');
  } catch (e) { showError(e); }
}

export async function querySource(id) {
  let list;
  cache = null;
  try { list = await sourceList(); } catch (e) { return showError(e); }
  const src = list.find(x => x.id === id);
  if (!src) return;
  // The server already merged the top-bar location and radio into values
  const values = {};
  for (const f of src.fields) values[f.name] = src.values[f.name] ?? f.default ?? (f.type === 'multi' ? [] : f.type === 'bool' ? false : f.type === 'select' ? (f.options || [])[0] : '');
  const radio = S.state.session_radio;
  const limited = src.fields.some(f => f.limited) && radio;
  const res = await modal(`<div class="modal-h"><h2>${ic('globe', 18)} ${esc(src.name)}</h2><p>${esc(src.info)} <a href="${esc(src.link)}" target="_blank" rel="noopener">${esc(src.link.replace(/^https?:\/\//, ''))}</a></p>
      ${limited ? `<div class="msg info" style="margin-top:8px">${ic('radio', 15)}<span>Only the bands and modes your <b>${esc(radio.vendor)} ${esc(radio.model)}</b> supports are offered. Turn off <b>Only compatible</b> in the top bar to see them all.</span></div>` : ''}</div>
    <div class="modal-b" id="sq-form"></div>
    <div class="modal-f"><span class="faint" style="font-size:12.5px;margin-right:auto">Results open as a read-only list you can copy into a radio.</span><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-go>${ic('search', 15)}Search</button></div>`,
  (el, done) => {
    const form = el.querySelector('#sq-form');
    const draw = () => { form.innerHTML = src.fields.length ? src.fields.map(f => fieldHTML(f, values[f.name], values)).join('') : '<p class="faint">No options. Press Search to fetch the list.</p>'; };
    draw();
    form.addEventListener('change', e => {
      const n = e.target.name; if (!n) return;
      values[n] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (src.fields.some(f => f.options_by || f.show_if)) {
        for (const f of src.fields) if (f.options_by) { const [dep, t] = Object.entries(f.options_by)[0]; const opts = t[values[dep]] || f.fallback || []; if (!opts.includes(values[f.name])) values[f.name] = opts[0]; }
        draw();
      }
    });
    form.addEventListener('input', e => { if (e.target.name && e.target.type !== 'checkbox' && e.target.tagName === 'INPUT') values[e.target.name] = e.target.value; });
    form.addEventListener('click', e => {
      const b = e.target.closest('[data-multi]'); if (!b) return;
      const arr = values[b.dataset.multi] = values[b.dataset.multi] || [];
      const i = arr.indexOf(b.dataset.v); i >= 0 ? arr.splice(i, 1) : arr.push(b.dataset.v);
      b.classList.toggle('on'); b.classList.toggle('blue');
    });
    el.addEventListener('click', e => { if (e.target.closest('[data-x]')) done(null); if (e.target.closest('[data-go]')) done(true); });
    el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); done(true); } });
  }, { cls: 'wide' });
  if (!res) return;
  try {
    const job = await rpc('source.query', { id, values });
    S.jobs[job.job_id] = { job_id: job.job_id, kind: 'query', title: src.name, pct: 0, msg: 'Connecting…' };
    cache = null;
    render('head', 'home');
  } catch (e) { showError(e); }
}
