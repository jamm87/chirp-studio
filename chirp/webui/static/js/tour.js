// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Guided tour: spotlights one part of the interface at a time and
// explains it. Runs once after the first launch; Help › Take the tour, the
// Home page and Ctrl+K start it again.
import { S, render, curDoc, summary, loadState, pref, setPref } from './store.js';
import { $, esc, ic } from './util.js';
import { closeMenu, closePop, closeModal, modalOpen } from './ui.js';
import { lang } from './i18n.js';

let hooks = { goDoc: () => {}, openStock: async () => {}, closeLib: () => {} };
export function setTourHooks(h) { hooks = { ...hooks, ...h }; }

const SAMPLE = 'EU LPD and PMR Channels';
const isMac = /Mac/.test(navigator.platform);
const K = k => `<kbd>${k}</kbd>`;

// Make sure a radio is open on its Memories page for the table steps.
async function needDoc() {
  if (!S.state.docs.length) {
    const name = S.state.stock.includes(SAMPLE) ? SAMPLE : S.state.stock[0];
    await hooks.openStock(name, true);
  }
  const d = curDoc();
  if (!d || S.route.view !== 'doc' || S.route.sub !== 'mem') hooks.goDoc((d || {}).id || S.state.docs[0].doc, 'mem');
}

const STEPS = [
  { title: 'Welcome to CHIRP', center: true,
    body: `This short tour shows where everything is: about two minutes, 14 stops.<br><br>
      Move with ${K('→')} and ${K('←')}, or the buttons. ${K('Esc')} closes the tour; you can take it again from <b>Tour of the app</b>, bottom left.` },
  { sel: '.sesschip', title: 'The radio you are working with', place: 'bottom',
    body: 'Pick the radio you have in your hands for this session. CHIRP uses it to filter the frequency library: you only see frequencies that radio can use (bands, modes, tones, name length). Change it any time here.' },
  { sel: '#side .s-sec', title: 'Your radios', place: 'right', before: needDoc,
    body: 'The radios you read or open. Under each one, its <b>Memories</b> (and <b>Banks</b> when the radio has them); the gear next to the name opens its <b>Settings</b>. A blue dot means unsaved changes. CSV files, ready-made lists and search results go under <b>Open lists</b>.' },
  { sel: '#page-head .actions', title: 'Radio actions, always in view', place: 'bottom', before: needDoc,
    body: `<b>Read radio</b> brings in what it holds over the cable (the radio does not change). <b>Save to radio</b> writes it back, after a summary of what will change. <b>Add frequencies</b> brings them from your lists, public databases or ready-made lists. <b>Save file</b> keeps it on this computer. Shortcuts: ${K('Alt D')}, ${K('Alt U')}, ${K('Ctrl S')}.` },
  { sel: '#page-head [data-act="auto"]', title: 'Automatic edits', place: 'bottom', before: needDoc,
    body: 'When you type a frequency, CHIRP fills in the repeater offset, tuning step and mode from the band plan (IARU Region 1 in Spain; change it in the ⋯ menu). Each automatic change shows a message with <b>Undo</b>.' },
  { sel: '.tscroll tbody tr.row:not(.empty)', title: 'Each row is a memory', place: 'bottom', before: needDoc,
    hover: true,
    body: 'Hover a row: the <b>⋮⋮</b> handle on the left lets you drag it to another slot (the rest shift), and clicking it opens every action: insert, duplicate, copy, delete and shift up… The <b>+</b> inserts a memory below.' },
  { sel: '.tscroll tbody tr.row:not(.empty) td[data-k="freq"]', title: 'Edit like a spreadsheet', place: 'bottom', before: needDoc,
    body: `Click a cell to select it, then type or press ${K('Enter')} to edit. ${K('Tab')} and the arrows move around. Problems the radio would reject are underlined in red. ${K('Space')} opens every field of the memory in a side panel.` },
  { sel: '#viewbar .viewbar', title: 'Views and filter', place: 'bottom', before: needDoc,
    body: '<b>All slots</b> shows empty slots too (long runs are collapsed); <b>In use</b> only shows used memories. If some memory has a problem, a red counter appears to list them. The filter understands plain text or queries like <code>freq&lt;144,148&gt;</code>.' },
  { sel: '#viewbar [data-act="sortmenu"]', title: 'Sort without surprises', place: 'bottom', before: needDoc,
    body: '<b>Sort this view</b> only changes the order you see (slot numbers stay). <b>Renumber memories</b> really moves them into new slots. Under <b>Columns</b> you can show more fields, use a TX frequency column or compact rows.' },
  { sel: '.top [data-act="location"]', title: 'Where you are', place: 'bottom',
    body: 'Tell CHIRP your area (the zones in your frequency library) or your coordinates. The library then shows only frequencies near you, and online searches start around that point.' },
  { sel: '#side [data-act="lib"]', title: 'Your frequency library', place: 'right',
    body: 'The first of three places to get frequencies: the lists <b>you</b> keep: a CSV or Excel file, a link to one (set them up in <b>Library settings</b>). They are your own data, not an official register. Open it and drag entries onto the table or press <b>Add</b>; entries that do not fit the session radio are hidden, or greyed out with the reason.' },
  { sel: '#side .s-sec:has([data-act="source"])', title: 'Search online', place: 'right',
    body: 'The other two: <b>Public databases</b> (RepeaterBook, przemienniki, satellites…) searched near you, and <b>Ready-made lists</b> that come with CHIRP. Results open as a read-only list; select what you want and use <b>Copy into a radio</b>. CHIRP converts each memory and tells you which ones did not fit.' },
  { sel: '.top .search', title: 'Everything from the keyboard', place: 'bottom',
    body: `${K(isMac ? '⌘ K' : 'Ctrl K')} opens search and commands: every action, every open radio and every memory by name or frequency.` },
  { title: 'You are ready', center: true,
    body: `A good start: <b>read your radio</b>, add a few frequencies from the library and <b>save to the radio</b>. Everything can be undone with ${K('Ctrl Z')}.<br><br>
      The tour is always under <b>Help › Take the tour</b>, and <b>Help › Keyboard shortcuts</b> lists every shortcut.` },
];

// Spanish texts, same order as STEPS
const STEPS_ES = [
  { title: 'Bienvenido a CHIRP', body: `Este recorrido corto enseña dónde está todo: unos dos minutos, 14 paradas.<br><br>
      Avanza con ${K('→')} y ${K('←')}, o con los botones. ${K('Esc')} cierra el recorrido; puedes repetirlo desde <b>Tour por la aplicación</b>, abajo a la izquierda.` },
  { title: 'La radio con la que trabajas', body: 'Elige la radio que tienes en la mano. CHIRP la usa para filtrar: solo ves frecuencias que esa radio puede usar (bandas, modos, tonos, largo del nombre). Al abrir o leer otra radio, pasa a ser esta automáticamente.' },
  { title: 'Tus radios', body: 'Las radios que lees o abres. Debajo de cada una, sus <b>Memorias</b> (y <b>Bancos</b> si la radio los tiene); el engranaje junto al nombre abre sus <b>Ajustes</b>. Un punto azul indica cambios sin guardar. Los CSV, listas de serie y resultados de búsqueda van en <b>Listas abiertas</b>.' },
  { title: 'Acciones de la radio, siempre a la vista', body: `<b>Leer radio</b> trae lo que tiene por el cable (la radio no cambia). <b>Guardar en la radio</b> lo escribe de vuelta, tras mostrarte qué va a cambiar. <b>Guardar archivo</b> lo deja en este ordenador. <b>Añadir frecuencias</b> las trae de tus listas, de bases públicas o de listas de serie. Atajos: ${K('Alt D')}, ${K('Alt U')}, ${K('Ctrl S')}.` },
  { title: 'Ajustes automáticos', body: 'Al escribir una frecuencia, CHIRP rellena el desplazamiento del repetidor, el paso y el modo según el plan de bandas (IARU Región 1 en España; se cambia en el menú ⋯). Cada cambio automático muestra un aviso con <b>Deshacer</b>.' },
  { title: 'Cada fila es una memoria', body: 'Pasa el ratón por una fila: el asa <b>⋮⋮</b> de la izquierda sirve para arrastrarla a otra posición (las demás se desplazan), y al hacer clic abre todas las acciones: insertar, duplicar, copiar, borrar… El <b>+</b> inserta una memoria debajo.' },
  { title: 'Edita como en una hoja de cálculo', body: `Haz clic en una celda y escribe, o pulsa ${K('Intro')} para editar. ${K('Tab')} y las flechas te mueven. Lo que la radio rechazaría sale subrayado en rojo. ${K('Espacio')} abre todos los campos de la memoria en un panel lateral.` },
  { title: 'Vistas y filtro', body: '<b>Todas</b> muestra también las posiciones vacías (los tramos largos se pliegan); <b>En uso</b> solo las ocupadas. Si alguna memoria tiene un problema, aparece un contador rojo. El filtro entiende texto libre o consultas como <code>freq&lt;144,148&gt;</code>.' },
  { title: 'Ordenar sin sorpresas', body: '<b>Ordenar la vista</b> solo cambia el orden que ves (los números se quedan). <b>Renumerar</b> sí cambia las posiciones. En <b>Columnas</b> puedes mostrar más campos, usar una columna de frecuencia TX o filas compactas.' },
  { title: 'Dónde estás', body: 'Dile a CHIRP tu zona (las zonas de tus listas) o tus coordenadas. La biblioteca mostrará solo frecuencias cercanas y las búsquedas online empezarán alrededor de ese punto.' },
  { title: 'Tu biblioteca de frecuencias', body: 'El primero de los tres sitios de donde sacar frecuencias: las listas que mantienes <b>tú</b>: un CSV o Excel, un enlace a uno (se configuran en <b>Ajustes de la biblioteca</b>). Son datos tuyos, no un registro oficial. Arrastra entradas a la tabla o pulsa <b>Añadir</b>; lo que no cabe en tu radio se oculta.' },
  { title: 'Buscar online', body: 'Los otros dos: <b>Bases públicas</b> (RepeaterBook, przemienniki, satélites…) buscadas cerca de ti, y las <b>Listas de serie</b> que trae CHIRP. Los resultados se abren como lista de solo lectura; elige lo que quieras y usa <b>Copiar a una radio</b>.' },
  { title: 'Todo desde el teclado', body: `${K(isMac ? '⌘ K' : 'Ctrl K')} abre la búsqueda y los comandos: todas las acciones, todas las radios abiertas y cada memoria por nombre o frecuencia.` },
  { title: 'Ya estás listo', body: `Un buen comienzo: <b>lee tu radio</b>, añade unas cuantas frecuencias de la biblioteca y <b>guárdalas en la radio</b>. Todo se puede deshacer con ${K('Ctrl Z')}.<br><br>
      El recorrido está siempre en <b>Ayuda › Hacer el recorrido</b>, y <b>Ayuda › Atajos de teclado</b> lista todos los atajos.` },
];

let idx = 0, active = false, openedSample = null;

function el() { return $('#tour'); }
function ensureRoot() {
  if (!el()) {
    const root = document.createElement('div');
    root.id = 'tour';
    root.innerHTML = '<div class="tour-spot"></div><div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-t"></div>';
    document.body.appendChild(root);
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-tour]');
      if (b) { const a = b.dataset.tour; if (a === 'next') go(idx + 1); else if (a === 'back') go(idx - 1); else end(a === 'done'); }
    });
  }
  return el();
}
async function waitFor(sel, ms = 2500) {
  const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    const n = document.querySelector(sel);
    if (n && n.getBoundingClientRect().width) return n;
    await new Promise(r => setTimeout(r, 60));
  }
  return null;
}

async function go(i, dir = i >= idx ? 1 : -1) {
  if (i < 0) return go(0, 1);
  if (i >= STEPS.length) return end(true);
  idx = i;
  const step = STEPS[i];
  closeMenu(); closePop();
  if (step.before) { try { await step.before(); } catch (e) { console.warn(e); } }
  const root = ensureRoot();
  root.querySelectorAll('.tour-hover').forEach(x => x.classList.remove('tour-hover'));
  document.querySelectorAll('.tour-hover').forEach(x => x.classList.remove('tour-hover'));
  let target = step.sel ? await waitFor(step.sel) : null;
  if (step.sel && !target) return go(i + dir, dir);   // skip what is not on screen
  if (target) target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (target && step.hover) target.classList.add('tour-hover');
  draw(step, target);
}

function draw(step, target) {
  const root = ensureRoot(), spot = root.querySelector('.tour-spot'), card = root.querySelector('.tour-card');
  const n = STEPS.length, i = idx;
  const es = lang() === 'es', txt = es ? STEPS_ES[i] : step;
  card.innerHTML = `<div class="tour-step">${i + 1} ${es ? 'de' : 'of'} ${n}</div>
    <h3 id="tour-t">${esc(txt.title)}</h3><p>${txt.body}</p>
    <div class="tour-dots" aria-hidden="true">${STEPS.map((_, k) => `<i class="${k === i ? 'on' : k < i ? 'seen' : ''}"></i>`).join('')}</div>
    <div class="tour-f">${i === n - 1 ? '' : `<button class="btn sm ghost" data-tour="skip">${es ? 'Saltar recorrido' : 'Skip tour'}</button>`}<span class="spacer"></span>
      ${i ? `<button class="btn sm" data-tour="back">${ic('chevl', 14)}${es ? 'Atrás' : 'Back'}</button>` : ''}
      <button class="btn sm primary" data-tour="${i === n - 1 ? 'done' : 'next'}" autofocus>${i === 0 ? (es ? 'Empezar' : 'Start') : i === n - 1 ? (es ? 'Terminar' : 'Finish') : (es ? 'Siguiente' : 'Next')}${i === n - 1 ? '' : ic('chev', 14)}</button></div>`;
  root.classList.toggle('center', !target);
  if (!target) {
    spot.style.cssText = 'left:50%;top:50%;width:0;height:0';
    card.style.cssText = '';
  } else {
    const r = target.getBoundingClientRect(), pad = 6;
    const box = { l: Math.max(4, r.left - pad), t: Math.max(4, r.top - pad), w: Math.min(innerWidth - 8, r.width + pad * 2), h: Math.min(innerHeight - 8, r.height + pad * 2) };
    spot.style.cssText = `left:${box.l}px;top:${box.t}px;width:${box.w}px;height:${box.h}px`;
    const cw = Math.min(380, innerWidth - 24), ch = card.offsetHeight || 220;
    let x, y;
    const place = step.place || 'bottom';
    if (place === 'right' && box.l + box.w + cw + 16 < innerWidth) { x = box.l + box.w + 14; y = box.t; }
    else if (place === 'bottom' && box.t + box.h + ch + 16 < innerHeight) { x = box.l; y = box.t + box.h + 12; }
    else if (box.t - ch - 12 > 0) { x = box.l; y = box.t - ch - 12; }
    else { x = box.l + box.w + 14; y = box.t; }
    x = Math.max(12, Math.min(x, innerWidth - cw - 12));
    y = Math.max(12, Math.min(y, innerHeight - ch - 12));
    card.style.cssText = `left:${x}px;top:${y}px;width:${cw}px`;
  }
  card.querySelector('[autofocus]')?.focus({ preventScroll: true });
}

export function startTour() {
  if (active) return;
  if (modalOpen()) closeModal(undefined);
  active = true; idx = 0;
  document.body.classList.add('touring');
  ensureRoot().hidden = false;
  go(0);
}
function end(finished) {
  active = false;
  document.body.classList.remove('touring');
  document.querySelectorAll('.tour-hover').forEach(x => x.classList.remove('tour-hover'));
  const root = el(); if (root) root.hidden = true;
  setPref('tour_done', true);
  if (!finished) import('./ui.js').then(({ toast }) => toast('Tour closed. Take it again any time from Tour of the app, bottom left.'));
}
export function maybeStartTour() { if (!pref('tour_done', false)) setTimeout(startTour, 400); }
export const touring = () => active;

document.addEventListener('keydown', e => {
  if (!active) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); end(false); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopImmediatePropagation(); go(idx + 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopImmediatePropagation(); go(idx - 1); }
}, true);
window.addEventListener('resize', () => { if (active) go(idx); });
