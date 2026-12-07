// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Application state. Modules mutate S and call render() / renderPart().
import { rpc } from './api.js';
import { slotKey, storage } from './util.js';

export const S = {
  state: null,            // session.state from the server
  models: null,           // session.models (lazy)
  route: { view: 'home', doc: null, sub: 'mem' },
  docs: {},               // per open document UI data
  panel: null,            // {t:'detail', doc, slot} | {t:'lib'}
  jobs: {},               // job_id -> progress
  lib: { entries: null, sources: [], hasToken: false, q: '', group: 'Categoría', showBad: false, tags: new Set(), sel: new Set(), loading: false, estado: null },
  open: new Set(storage.get('openDocs', [])),
  sideOpen: { stock: false },
};

const parts = {};
let queued = new Set();
export function registerPart(name, fn) { parts[name] = fn; }
export function render(...names) {
  const list = names.length ? names : Object.keys(parts);
  list.forEach(n => queued.add(n));
  requestAnimationFrame(flush);
}
function flush() {
  if (!queued.size) return;
  const list = [...queued];
  queued = new Set();
  for (const n of list) {
    try { parts[n] && parts[n](); } catch (e) { console.error('render', n, e); }
  }
}

export function docState(id) {
  if (!S.docs[id]) {
    S.docs[id] = {
      id, features: null, rows: [], index: new Map(), loaded: false, loading: false,
      sel: new Set(), anchor: null, cur: null, view: 'all', filter: '', matched: null,
      queryError: null, sort: null, expand: false, settings: null, changedSettings: new Set(),
      scrollTop: 0, pending: new Set(),
    };
  }
  return S.docs[id];
}
export const curDoc = () => S.route.doc ? docState(S.route.doc) : null;
export const summary = id => (S.state?.docs || []).find(d => d.doc === id);
export const pref = (k, d) => {
  const v = S.state?.prefs?.[k];
  return v === null || v === undefined ? d : v;
};
export async function setPref(k, v) {
  if (S.state) S.state.prefs[k] = v;
  try { await rpc('prefs.set', { [k]: v }); } catch (e) { console.warn(e); }
}

export async function loadState() {
  S.state = await rpc('session.state');
  for (const d of S.state.docs) docState(d.doc);
  for (const id of Object.keys(S.docs)) if (!summary(id)) delete S.docs[id];
  if (S.route.doc && !summary(S.route.doc)) S.route = { view: 'home', doc: null, sub: 'mem' };
  return S.state;
}

export async function loadDoc(id, force = false) {
  const d = docState(id);
  if (d.loading || (d.loaded && !force)) return d;
  d.loading = true;
  try {
    const [features, list] = await Promise.all([
      d.features && !force ? Promise.resolve(d.features) : rpc('doc.features', { doc: id }),
      rpc('memory.list', { doc: id }),
    ]);
    d.features = features;
    setRows(d, list.rows);
    d.loaded = true;
  } finally { d.loading = false; }
  return d;
}

export function setRows(d, rows) {
  d.rows = rows;
  d.index = new Map(rows.map((r, i) => [slotKey(r.slot), i]));
}
export function mergeRows(d, rows) {
  for (const r of rows || []) {
    const i = d.index.get(slotKey(r.slot));
    if (i === undefined) continue;
    d.rows[i] = r;
    d.pending.delete(slotKey(r.slot));
  }
}
export const rowBySlot = (d, slot) => d.rows[d.index.get(slotKey(slot))];
// Lists (CSV files, ready-made lists, search results) are checked against
// the session radio; a radio image is the radio itself.
export const isList = id => { const s = summary(id); return !!s && (s.readonly || s.csv); };
