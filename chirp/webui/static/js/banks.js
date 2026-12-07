// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Banks page: which bank each memory belongs to, bank names, counts.
import { rpc } from './api.js';
import { S, render, docState, summary } from './store.js';
import { $, esc, ic, mhz, tagColor } from './util.js';
import { toast, showError, showMenu } from './ui.js';

export async function loadBanks(d, force = false) {
  if (d.banks && !force) return;
  d.banks = { loading: true };
  try { d.banks = await rpc('bank.get', { doc: d.id }); } catch (e) { d.banks = { error: e.message }; }
  render('main');
}

export function banksView(d) {
  if (!d.banks || d.banks.loading) { loadBanks(d); return '<div class="tempty"><span class="spin" style="display:inline-block"></span> Reading banks…</div>'; }
  const b = d.banks;
  if (b.error) return `<div class="msg err">${ic('err', 15)}${esc(b.error)}</div>`;
  const f = d.bankFilter ?? null;
  const counts = new Map(b.banks.map(x => [x.index, 0]));
  for (const m of b.members) for (const i of m.banks) counts.set(i, (counts.get(i) || 0) + 1);
  const rows = b.members.filter(m => f === null || (f === 'none' ? !m.banks.length : m.banks.includes(f)));
  const name = i => (b.banks.find(x => x.index === i) || {}).name || `#${i}`;
  return `<div class="msg info" style="max-width:820px">${ic('rows', 15)}<span>${b.fixed ? 'This radio has fixed banks: you can see them but not change them.' : b.multi ? 'A memory can be in several banks. Click the bank cell to choose.' : 'Each memory can be in one bank. Click the bank cell to choose.'}</span></div>
    <div class="tags" style="margin:12px 0">
      <button class="pill${f === null ? ' blue on' : ''}" data-bfilter="">All · ${b.members.length}</button>
      <button class="pill${f === 'none' ? ' blue on' : ''}" data-bfilter="none">No bank · ${b.members.filter(m => !m.banks.length).length}</button>
      ${b.banks.map(x => `<button class="pill ${tagColor(x.name)}${f === x.index ? ' on' : ''}" data-bfilter="${x.index}" title="${x.renamable ? 'Double-click to rename' : ''}">${esc(x.name)} · ${counts.get(x.index) || 0}</button>`).join('')}
    </div>
    <div class="tscroll" style="max-height:none;overflow:visible"><table class="db" style="width:100%;min-width:640px;table-layout:auto">
      <thead><tr><th style="width:70px">#</th><th style="width:130px">Frequency</th><th style="width:150px">Name</th><th>Banks</th>${b.indexed ? '<th style="width:90px">Index</th>' : ''}</tr></thead>
      <tbody>${rows.map(m => `<tr class="row"><td class="mono faint">${m.number}</td><td class="mono">${mhz(m.freq)}</td><td>${esc(m.name)}</td>
        <td data-bankcell="${m.number}" style="cursor:${b.fixed ? 'default' : 'pointer'}">${m.banks.length ? m.banks.map(i => `<span class="pill ${tagColor(name(i))}">${esc(name(i))}</span>`).join(' ') : '<span class="faint">—</span>'}</td>
        ${b.indexed ? `<td class="mono">${m.index ?? ''}</td>` : ''}</tr>`).join('') || '<tr><td colspan="5" class="tempty">No memories here.</td></tr>'}</tbody></table></div>`;
}

export function initBankEvents() {
  const main = $('#main');
  main.addEventListener('click', e => {
    const d = S.route.doc && docState(S.route.doc);
    if (!d || S.route.sub !== 'bank' || !d.banks?.banks) return;
    const fb = e.target.closest('[data-bfilter]');
    if (fb) { const v = fb.dataset.bfilter; d.bankFilter = v === '' ? null : v === 'none' ? 'none' : +v; render('main'); return; }
    const cell = e.target.closest('[data-bankcell]');
    if (cell && !d.banks.fixed) {
      const num = +cell.dataset.bankcell, m = d.banks.members.find(x => x.number === num);
      showMenu(cell, [{ h: `Banks for #${num}` }, ...d.banks.banks.map(bk => ({
        l: bk.name, chk: m.banks.includes(bk.index),
        run: () => setBank(d, m, bk.index, !m.banks.includes(bk.index)),
      }))], { filter: d.banks.banks.length > 12 });
    }
  });
  main.addEventListener('dblclick', async e => {
    const d = S.route.doc && docState(S.route.doc);
    const fb = e.target.closest('[data-bfilter]');
    if (!d || !fb || fb.dataset.bfilter === '' || fb.dataset.bfilter === 'none') return;
    const bk = d.banks.banks.find(x => x.index === +fb.dataset.bfilter);
    if (!bk || !bk.renamable) return toast('This radio does not allow renaming banks');
    const { modal } = await import('./ui.js');
    const nm = await modal(`<div class="modal-h"><h2>Rename bank</h2></div><div class="modal-b"><div class="field"><label for="bk-n">Name</label><input id="bk-n" value="${esc(bk.name)}" autofocus></div></div><div class="modal-f"><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-ok>Rename</button></div>`,
      (el, done) => { const i = el.querySelector('input'); i.select(); i.onkeydown = ev => { if (ev.key === 'Enter') done(i.value); }; el.querySelector('[data-ok]').onclick = () => done(i.value); el.querySelector('[data-x]').onclick = () => done(null); });
    if (!nm) return;
    try { const r = await rpc('bank.rename', { doc: d.id, bank: bk.index, name: nm }); bk.name = r.name; markMod(d); render('main'); } catch (err) { showError(err); }
  });
}
function markMod(d) { const s = summary(d.id); if (s) s.modified = true; render('side', 'head'); }
async function setBank(d, m, index, member) {
  try {
    const r = await rpc('bank.set', { doc: d.id, number: m.number, bank: index, member });
    m.banks = r.banks; markMod(d); render('main');
  } catch (e) { showError(e); }
}
