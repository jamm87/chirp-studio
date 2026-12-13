// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Radio settings page, rendered generically from the driver's RadioSettings.
import { rpc } from './api.js';
import { S, render, docState, summary } from './store.js';
import { $, esc, ic, debounce } from './util.js';
import { toast, showError, confirmDialog } from './ui.js';

let query = '';

export async function loadSettings(d, force = false) {
  if (d.settings && !force) return;
  d.settings = { loading: true };
  try { d.settings = await rpc('settings.get', { doc: d.id }); }
  catch (e) { d.settings = { error: e.message }; }
  render('main');
}

const sid = path => `set-${btoa(unescape(encodeURIComponent(path))).replace(/[^\w]/g, '')}`;
function control(st) {
  return st.values.map((v, i) => {
    const id = `set-${btoa(unescape(encodeURIComponent(st.path))).replace(/[^\w]/g, '')}-${i}`;
    const dis = v.mutable ? '' : 'disabled';
    const attrs = `id="${id}" data-path="${esc(st.path)}" data-i="${i}" data-n="${st.values.length}" ${dis}${st.doc ? ` aria-describedby="${sid(st.path)}-doc"` : ''}${i ? ` aria-label="${esc(`${st.label} ${i + 1}`)}"` : ''}`;
    if (!v.initialized) return `<span class="faint" title="Not set on this radio">Unspecified</span>`;
    switch (v.type) {
      case 'bool': return `<input type="checkbox" ${attrs} ${v.value ? 'checked' : ''}>`;
      case 'list': return `<select ${attrs}>${v.options.map(o => `<option value="${esc(o)}"${o === v.value ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
      case 'int': return `<input type="number" ${attrs} value="${esc(v.value)}" min="${v.min ?? ''}" max="${v.max ?? ''}" step="${v.step || 1}">`;
      case 'float': return `<input type="number" ${attrs} value="${esc(v.value)}" min="${v.min ?? ''}" max="${v.max ?? ''}" step="any">`;
      default: return `<input ${attrs} value="${esc(v.value)}" maxlength="${v.maxlen || 64}">`;
    }
  }).join(' ');
}

function matches(node, q) {
  if (!q) return true;
  if (node.kind === 'setting') return (node.label + ' ' + node.name).toLowerCase().includes(q);
  return node.label.toLowerCase().includes(q) || node.children.some(c => matches(c, q));
}
function renderGroup(d, g, depth) {
  const q = query.toLowerCase();
  const kids = g.children.filter(c => matches(c, q) || (g.label.toLowerCase().includes(q)));
  if (!kids.length) return '';
  let h = '';
  for (const c of kids) {
    if (c.kind === 'group') h += `<h4>${esc(c.label)}</h4>` + renderGroup(d, c, depth + 1);
    else {
      const id = `set-${btoa(unescape(encodeURIComponent(c.path))).replace(/[^\w]/g, '')}-0`;
      h += `<div class="prop"><label for="${id}" title="${esc(c.name)}">${esc(c.label)}</label><div>${control(c)}</div>${d.changedSettings.has(c.path) ? '<span class="changed">Changed</span>' : '<span></span>'}${c.doc ? `<div class="doc" id="${sid(c.path)}-doc">${esc(c.doc)}</div>` : ''}</div>`;
    }
  }
  return h;
}

export function settingsView(d) {
  const s = summary(d.id);
  if (!s.has_settings) return `<div class="tempty">${esc(s.model)} has no editable settings in CHIRP.</div>`;
  if (!d.settings || d.settings.loading) { loadSettings(d); return '<div class="tempty"><span class="spin" style="display:inline-block"></span> Loading settings…</div>'; }
  if (d.settings.error) return `<div class="msg err">${ic('err', 15)}${esc(d.settings.error)}</div>`;
  const groups = d.settings.children.filter(g => g.kind === 'group');
  const loose = d.settings.children.filter(g => g.kind === 'setting');
  if (loose.length) groups.unshift({ kind: 'group', label: 'General', name: '_', path: '/_', children: loose });
  return `<div class="lib-tools" style="max-width:760px"><label class="lib-q">${ic('search', 14)}<input id="set-q" placeholder="Search settings" aria-label="Search settings" value="${esc(query)}"></label>
      ${d.changedSettings.size ? `<span class="chip">${d.changedSettings.size} changed · written when you save to the radio</span>` : ''}</div>
    <div class="set-wrap"><nav class="set-index" aria-label="Setting groups">${groups.filter(g => matches(g, query.toLowerCase())).map((g, i) => `<button data-jump="sg-${i}">${esc(g.label)}</button>`).join('')}</nav>
    <div>${groups.map((g, i) => { const body = renderGroup(d, g, 0); return body ? `<section class="set-grp"><h3 id="sg-${i}">${esc(g.label)}</h3>${body}</section>` : ''; }).join('') || '<p class="faint">No settings match.</p>'}</div></div>`;
}

function findSetting(node, path) {
  for (const c of node.children || []) {
    if (c.path === path) return c;
    if (c.kind === 'group') { const r = findSetting(c, path); if (r) return r; }
  }
  return null;
}

export function initSettingsEvents() {
  const main = $('#main');
  const onQuery = debounce(() => { render('main'); setTimeout(() => { const i = $('#set-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 0); }, 150);
  main.addEventListener('input', e => { if (e.target.id === 'set-q') { query = e.target.value; onQuery(); } });
  main.addEventListener('click', e => {
    const j = e.target.closest('[data-jump]');
    if (j) document.getElementById(j.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  main.addEventListener('change', async e => {
    const el = e.target;
    if (!el.dataset.path) return;
    const d = docState(S.route.doc);
    const st = findSetting(d.settings, el.dataset.path);
    const n = +el.dataset.n, i = +el.dataset.i;
    const value = el.type === 'checkbox' ? el.checked : el.value;
    const values = n > 1 ? st.values.map((v, k) => k === i ? value : null) : value;
    try {
      const res = await rpc('settings.set', { doc: d.id, changes: { [el.dataset.path]: values } });
      if (!res.ok) {
        toast(`${ic('err', 14)} ${esc(Object.values(res.errors).join('; '))}`, { kind: 'err' });
        await loadSettings(d, true); return;
      }
      st.values[i].value = value;
      d.changedSettings.add(el.dataset.path);
      const s = summary(d.id); if (s) s.modified = true;
      if (res.reload && res.tree) d.settings = res.tree;
      render('main', 'side');
    } catch (err) { showError(err); }
  });
}
