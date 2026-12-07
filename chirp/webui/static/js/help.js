// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Explanations for memory fields, shown as tooltips on column headers and
// on the labels of the details panel. Where it helps, the text adds what
// the open radio supports (its modes, power levels, name length…).
import { S, docState } from './store.js';
import { $, esc, mhz, pad3 } from './util.js';
import { lang, tr } from './i18n.js';

const list = (xs, n = 10) => xs.length > n ? xs.slice(0, n).join(', ') + '…' : xs.join(', ');

const HELP = {
  loc: {
    t: 'Memory slot',
    b: 'The channel number on the radio. Drag a row by its ⋮⋮ handle to move it to another slot.',
  },
  freq: {
    t: 'Frequency',
    b: 'The frequency the radio listens on, in MHz. When Duplex is set, it transmits on a different one (see Offset).',
    radio: f => f.valid_bands?.length && `This radio covers ${f.valid_bands.map(([a, b]) => `${+(a / 1e6).toFixed(3)}–${+(b / 1e6).toFixed(3)}`).join(', ')} MHz.`,
  },
  name: {
    t: 'Name',
    b: 'The label shown on the radio’s display instead of the frequency.',
    radio: f => `This radio allows up to ${f.valid_name_length} characters${f.valid_characters && !/[a-z]/.test(f.valid_characters) ? ', capitals only' : ''}.`,
  },
  duplex: {
    t: 'Duplex',
    b: '<b>Simplex</b>: transmit on the same frequency (talking radio to radio).<br><b>+ / −</b>: transmit above or below by the Offset. This is how you use a repeater.<br><b>Split</b>: transmit on a completely separate frequency.<br><b>TX off</b>: listen only, the radio will not transmit.',
  },
  offset: {
    t: 'Offset',
    b: 'The gap between the listening and transmitting frequencies when Duplex is + or −. Spanish repeaters: <b>0.600 MHz</b> on 2 m and <b>7.600 MHz</b> on 70 cm. With Split, this column holds the transmit frequency instead.',
  },
  tx_freq: {
    t: 'TX frequency',
    b: 'The frequency the radio transmits on. The same as the frequency for simplex; different for repeaters (frequency ± offset).',
  },
  tmode: {
    t: 'Tone mode',
    b: 'A sub-audible tone or code sent with your voice. Repeaters use it to know you want to open them, and it can mute other users on a shared channel.<br><b>None</b>: no tone.<br><b>Tone</b>: sends a CTCSS tone when you transmit; most repeaters need this.<br><b>TSQL</b>: sends the tone and only opens the speaker when it hears the same tone.<br><b>DTCS</b>: the same idea with a digital code.<br><b>Cross</b>: different settings for transmit and receive.',
  },
  tone: {
    t: 'Tone',
    b: 'The CTCSS tone (in Hz) or DTCS code used by the Tone mode. It must match the repeater or the other radios, for example <b>77.0 Hz</b> on many Spanish repeaters. Shows the TX tone for Tone, the squelch tone for TSQL and the code for DTCS.',
  },
  rtone: { t: 'TX tone', b: 'The CTCSS tone sent while you transmit (used by the Tone mode). Repeaters list it as their access tone.' },
  ctone: { t: 'Tone squelch', b: 'The CTCSS tone the radio must hear before it opens the speaker (used by TSQL). Keeps you from hearing other groups on the same frequency.' },
  dtcs: { t: 'DTCS code', b: 'Digital code (also called DCS) sent and/or required, the digital alternative to a CTCSS tone, for example 023.' },
  rx_dtcs: { t: 'RX DTCS code', b: 'The DTCS code required to open the speaker, when it differs from the transmitted one (Cross mode).' },
  dtcs_polarity: { t: 'DTCS polarity', b: 'Normal (N) or reversed (R) code, for transmit and receive. Leave NN unless the repeater says otherwise.' },
  cross_mode: { t: 'Cross mode', b: 'With Tone mode set to Cross: which kind of tone or code is used on transmit → receive, for example Tone→DTCS.' },
  mode: {
    t: 'Mode',
    b: 'How the voice is carried on the signal.<br><b>FM</b>: normal voice for repeaters (25 kHz wide).<br><b>NFM</b>: narrow FM (12.5 kHz), used by PMR446 and newer services.<br><b>AM</b>: airband.<br><b>USB / LSB</b>: single sideband, for HF.<br><b>DV / DMR / DN</b>: digital voice.',
    radio: f => f.valid_modes?.length && `This radio supports ${list(f.valid_modes)}.`,
  },
  tuning_step: { t: 'Tuning step', b: 'The frequency step the radio uses for this channel. It must fit the frequency: 12.5 kHz for PMR446, 25 kHz for airband, 5 or 12.5 kHz for 2 m.' },
  power: {
    t: 'Power',
    b: 'Transmit power. More power reaches further but drains the battery faster and heats the radio, so use the lowest that gets through. Receiving is not affected.',
    radio: f => f.valid_power_levels?.length && `This radio: ${f.valid_power_levels.map(p => p.watts ? `${p.label} (${+p.watts.toFixed(1)} W)` : p.label).join(', ')}.`,
  },
  skip: { t: 'Skip', b: 'What scanning does with this memory. <b>No</b>: scanned normally. <b>Skip</b>: scanning never stops here. <b>Priority</b>: checked more often than the rest.' },
  comment: { t: 'Comment', b: 'Your own note about the channel. It is kept in CHIRP files and CSV; most radios do not store it.' },

  // Where frequencies come from
  'src:lib': { t: 'Your lists', b: 'Frequency lists <b>you</b> keep: a spreadsheet on your computer (CSV or Excel), a link to a CSV on the web (GitHub works). New users start with the open Radio España lists. Set them up in Library settings. Check what you add: it is not an official register.' },
  'src:online': { t: 'Public databases', b: 'Online services such as RepeaterBook or przemienniki. One click searches near your location and only for what your radio supports. The results open as a list you copy from.' },
  'src:stock': { t: 'Ready-made lists', b: 'Lists that come with CHIRP: PMR446, marine, calling channels and more. Open one, select what you need and copy it into your radio.' },

  // Selection bar
  'sel:edit': { t: 'Edit together', b: 'Changes one or more fields (power, mode, tone mode, skip…) in every selected memory at once. Fields you leave on Keep stay as they are. One Ctrl+Z undoes it all.' },
  'sel:up': { t: 'Move up', b: 'Moves the selected memories one slot up; the memory that was above takes their place. Shortcut: Ctrl+↑.' },
  'sel:down': { t: 'Move down', b: 'Moves the selected memories one slot down; the memory that was below takes their place. Shortcut: Ctrl+↓.' },
  'sel:cluster': { t: 'Cluster', b: 'Closes the gaps: every memory between the first and the last selected slot is packed together, one after another and in the same order, and the empty slots move to the end of that range.<br><br>Example: memories in 3, 7 and 12 become 3, 4 and 5. Select at least two memories.' },
  'sel:sort': { t: 'Renumber', b: 'Reorders the selected memories by frequency or name, reusing the same slots. Unlike sorting the view, this really changes which number each memory has on the radio. Select at least two memories.' },
  'sel:copy': { t: 'Copy', b: 'Copies the selected memories. Paste them into another slot or another radio with Ctrl+V; CHIRP converts them for that radio.' },
  'sel:cut': { t: 'Cut', b: 'Copies the selected memories and empties their slots. Paste them elsewhere with Ctrl+V.' },
  'sel:identify': { t: 'Identify', b: 'Guesses what the selected frequencies are (airports, repeaters, PMR channels…) from your library and known channel plans, and offers names for them.' },
  'sel:export': { t: 'Export', b: 'Saves the selected memories to a CSV file you can open in a spreadsheet or import into CHIRP for another radio.' },
  'sel:del': { t: 'Delete', b: 'Empties the selected slots. The other memories keep their numbers. Use the row menu (⋮⋮) to delete and shift the rest up instead. Undo with Ctrl+Z.' },
  'sel:copyto': { t: 'Copy into a radio', b: 'Copies the selected results into one of your open radios, after the last used slot. CHIRP converts each one and tells you which did not fit.' },
  'sel:clear': { t: 'Clear selection', b: 'Unselects every memory. Shortcut: Esc.' },
};

const HELP_ES = {
  loc: { t: 'Posición de memoria', b: 'El número de canal en la radio. Arrastra una fila por su asa ⋮⋮ para moverla a otra posición.' },
  freq: { t: 'Frecuencia', b: 'La frecuencia que escucha la radio, en MHz. Con Dúplex activado, transmite en otra (ver Desplazamiento).',
    radio: f => f.valid_bands?.length && `Esta radio cubre ${f.valid_bands.map(([a, b]) => `${+(a / 1e6).toFixed(3)}–${+(b / 1e6).toFixed(3)}`).join(', ')} MHz.` },
  name: { t: 'Nombre', b: 'El texto que muestra la pantalla de la radio en lugar de la frecuencia.',
    radio: f => `Esta radio admite hasta ${f.valid_name_length} caracteres${f.valid_characters && !/[a-z]/.test(f.valid_characters) ? ', solo mayúsculas' : ''}.` },
  duplex: { t: 'Dúplex', b: '<b>Símplex</b>: transmite en la misma frecuencia (de radio a radio).<br><b>+ / −</b>: transmite por encima o por debajo según el Desplazamiento. Así se usa un repetidor.<br><b>Separada</b>: transmite en otra frecuencia distinta.<br><b>Sin TX</b>: solo escucha, la radio no transmite.' },
  offset: { t: 'Shift (desplazamiento)', b: 'La diferencia entre la frecuencia de escucha y la de transmisión cuando Dúplex es + o −. Repetidores en España: <b>0,600 MHz</b> en 2 m y <b>7,600 MHz</b> en 70 cm. Con Separada, esta columna guarda la frecuencia de transmisión.' },
  tx_freq: { t: 'Frecuencia TX', b: 'La frecuencia en la que transmite la radio. Igual que la de escucha en símplex; distinta en repetidores (frecuencia ± desplazamiento).' },
  tmode: { t: 'Modo de tono', b: 'Un tono o código subaudible que se envía con tu voz. Los repetidores lo usan para saber que quieres abrirlos, y sirve para no oír a otros usuarios del mismo canal.<br><b>Ninguno</b>: sin tono.<br><b>Tone</b>: envía un tono CTCSS al transmitir; lo piden la mayoría de repetidores.<br><b>TSQL</b>: envía el tono y solo abre el altavoz al recibir el mismo tono.<br><b>DTCS</b>: lo mismo con un código digital.<br><b>Cross</b>: ajustes distintos para transmitir y recibir.' },
  tone: { t: 'Tono', b: 'El tono CTCSS (en Hz) o código DTCS que usa el modo de tono. Debe coincidir con el del repetidor o las otras radios, por ejemplo <b>77,0 Hz</b> en muchos repetidores españoles. Muestra el tono TX con Tone, el de silenciador con TSQL y el código con DTCS.' },
  rtone: { t: 'Tono TX', b: 'El tono CTCSS que se envía al transmitir (modo Tone). Los repetidores lo indican como tono de acceso.' },
  ctone: { t: 'Tono de silenciador', b: 'El tono CTCSS que la radio debe recibir para abrir el altavoz (modo TSQL). Evita oír a otros grupos en la misma frecuencia.' },
  dtcs: { t: 'Código DTCS', b: 'Código digital (también llamado DCS) que se envía o se exige, la alternativa digital al tono CTCSS, por ejemplo 023.' },
  rx_dtcs: { t: 'Código DTCS RX', b: 'El código DTCS necesario para abrir el altavoz, cuando es distinto del que se envía (modo Cross).' },
  dtcs_polarity: { t: 'Polaridad DTCS', b: 'Código normal (N) o invertido (R), para transmitir y recibir. Déjalo en NN salvo que el repetidor diga otra cosa.' },
  cross_mode: { t: 'Modo cruzado', b: 'Con el modo de tono en Cross: qué tipo de tono o código se usa al transmitir → al recibir, por ejemplo Tone→DTCS.' },
  mode: { t: 'Modo', b: 'Cómo viaja la voz en la señal.<br><b>FM</b>: voz normal en repetidores (25 kHz).<br><b>NFM</b>: FM estrecha (12,5 kHz), la de PMR446 y servicios nuevos.<br><b>AM</b>: banda aérea.<br><b>USB / LSB</b>: banda lateral, para HF.<br><b>DV / DMR / DN</b>: voz digital.',
    radio: f => f.valid_modes?.length && `Esta radio admite ${list(f.valid_modes)}.` },
  tuning_step: { t: 'Paso', b: 'El salto de frecuencia que usa la radio en este canal. Debe encajar con la frecuencia: 12,5 kHz para PMR446, 25 kHz para banda aérea, 5 o 12,5 kHz en 2 m.' },
  power: { t: 'Potencia', b: 'Potencia de transmisión. Más potencia llega más lejos pero gasta más batería y calienta la radio: usa la mínima que funcione. No afecta a la recepción.',
    radio: f => f.valid_power_levels?.length && `Esta radio: ${f.valid_power_levels.map(p => p.watts ? `${p.label} (${+p.watts.toFixed(1)} W)` : p.label).join(', ')}.` },
  skip: { t: 'Escaneo', b: 'Qué hace el escaneo con esta memoria. <b>No</b>: se escanea normal. <b>Skip</b>: el escaneo nunca se para aquí. <b>Priority</b>: se comprueba más a menudo que el resto.' },
  comment: { t: 'Comentario', b: 'Tu nota sobre el canal. Se guarda en archivos de CHIRP y CSV; la mayoría de radios no la almacenan.' },
  'src:lib': { t: 'Tus listas', b: 'Listas de frecuencias que mantienes <b>tú</b>: una hoja de cálculo en tu ordenador (CSV o Excel), un enlace a un CSV en la web (sirve GitHub). De serie trae las listas abiertas de Radio España. Se configuran en Ajustes de la biblioteca. Comprueba lo que añades: no es un registro oficial.' },
  'src:online': { t: 'Bases públicas', b: 'Servicios online como RepeaterBook o przemienniki. Un clic busca cerca de tu ubicación y solo lo que admite tu radio. Los resultados se abren como una lista de la que copiar.' },
  'src:stock': { t: 'Listas de serie', b: 'Listas que vienen con CHIRP: PMR446, marina, canales de llamada y más. Abre una, elige lo que necesites y cópialo a tu radio.' },
  'sel:edit': { t: 'Editar a la vez', b: 'Cambia uno o más campos (potencia, modo, modo tono, saltar…) en todas las memorias seleccionadas de una vez. Lo que dejes en Mantener no cambia. Un solo Ctrl+Z lo deshace todo.' },
  'sel:up': { t: 'Subir', b: 'Sube las memorias seleccionadas una posición; la de arriba ocupa su lugar. Atajo: Ctrl+↑.' },
  'sel:down': { t: 'Bajar', b: 'Baja las memorias seleccionadas una posición; la de abajo ocupa su lugar. Atajo: Ctrl+↓.' },
  'sel:cluster': { t: 'Agrupar', b: 'Cierra los huecos: las memorias entre la primera y la última seleccionada se juntan una detrás de otra, en el mismo orden, y las posiciones vacías pasan al final de ese tramo.<br><br>Ejemplo: memorias en 3, 7 y 12 pasan a 3, 4 y 5. Selecciona al menos dos.' },
  'sel:sort': { t: 'Renumerar', b: 'Reordena las memorias seleccionadas por frecuencia o nombre, usando las mismas posiciones. A diferencia de ordenar la vista, esto cambia de verdad el número de cada memoria en la radio. Selecciona al menos dos.' },
  'sel:copy': { t: 'Copiar', b: 'Copia las memorias seleccionadas. Pégalas en otra posición u otra radio con Ctrl+V; CHIRP las convierte para esa radio.' },
  'sel:cut': { t: 'Cortar', b: 'Copia las memorias seleccionadas y vacía sus posiciones. Pégalas en otro sitio con Ctrl+V.' },
  'sel:identify': { t: 'Identificar', b: 'Adivina qué son las frecuencias seleccionadas (aeropuertos, repetidores, canales PMR…) a partir de tus listas y de planes de canales conocidos, y propone nombres.' },
  'sel:export': { t: 'Exportar', b: 'Guarda las memorias seleccionadas en un CSV que puedes abrir en una hoja de cálculo o importar en CHIRP para otra radio.' },
  'sel:del': { t: 'Borrar', b: 'Vacía las posiciones seleccionadas. Las demás memorias conservan su número. Para borrar y subir el resto, usa el menú de la fila (⋮⋮). Se deshace con Ctrl+Z.' },
  'sel:copyto': { t: 'Copiar a una radio', b: 'Copia los resultados seleccionados en una de tus radios abiertas, tras la última posición usada. CHIRP convierte cada uno y te dice cuáles no cabían.' },
  'sel:clear': { t: 'Quitar selección', b: 'Deselecciona todas las memorias. Atajo: Esc.' },
};

export function helpHTML(key, features) {
  let h = (lang() === 'es' && HELP_ES[key]) || HELP[key];
  if (!h && key && key.startsWith('x:')) {
    const name = key.slice(2);
    const x = (features?.extra_cols || []).find(c => c.name === name);
    h = { t: x ? x.label : name, b: (lang() === 'es' ? 'Un ajuste propio de este modelo de radio, que aporta su driver de CHIRP.' : 'A setting specific to this radio model, provided by its CHIRP driver.') + (x?.options?.length ? ` ${lang() === 'es' ? 'Opciones' : 'Options'}: ${esc(list(x.options, 8))}.` : '') };
  }
  if (!h) return null;
  const extra = features && h.radio ? h.radio(features) : '';
  return `<b class="tip-t">${esc(h.t)}</b><div>${h.b}</div>${extra ? `<div class="tip-r">${esc(extra)}</div>` : ''}`;
}

// Delegated hover tooltips for any element with data-help="<field>"
let timer = null, current = null;
function tipEl() {
  let el = $('#tip');
  if (!el) { el = document.createElement('div'); el.id = 'tip'; el.className = 'tip'; el.setAttribute('role', 'tooltip'); el.hidden = true; document.body.appendChild(el); }
  return el;
}
function show(target) {
  let html;
  if (target.dataset.help) {
    const d = S.route.doc ? docState(S.route.doc) : null;
    html = helpHTML(target.dataset.help, d?.features);
  } else if (target.dataset.tip) html = esc(tr(target.dataset.tip));
  if (!html) return;
  const el = tipEl();
  el.innerHTML = html;
  el.classList.toggle('short', !target.dataset.help);
  el.hidden = false;
  const r = target.getBoundingClientRect(), w = el.offsetWidth;
  let x = Math.max(12, Math.min(r.left, innerWidth - w - 12));
  let y = r.bottom + 6;
  if (y + el.offsetHeight > innerHeight - 8) y = Math.max(8, r.top - el.offsetHeight - 6);
  el.style.left = x + 'px'; el.style.top = y + 'px';
  target.setAttribute('aria-describedby', 'tip');
}
export function hideTip() {
  clearTimeout(timer); timer = null;
  if (current) current.removeAttribute('aria-describedby');
  current = null;
  const el = $('#tip'); if (el) el.hidden = true;
}
export function initHelp() {
  document.addEventListener('mouseover', e => {
    // Native title tooltips cannot be styled (no width limit, OS colours):
    // move the text to data-tip and show it in our own tooltip instead.
    const n = e.target.closest?.('[title]');
    if (n && !(n instanceof SVGElement)) {
      n.dataset.tip = n.getAttribute('title');
      if (!n.hasAttribute('aria-label') && !n.textContent.trim()) n.setAttribute('aria-label', n.dataset.tip);
      n.removeAttribute('title');
    }
    const t = e.target.closest?.('[data-help],[data-tip]');
    if (t === current) return;
    hideTip();
    if (!t) return;
    current = t;
    timer = setTimeout(() => show(t), 380);
  });
  document.addEventListener('focusin', e => { const t = e.target.closest?.('[data-help]'); if (t) { hideTip(); current = t; show(t); } });
  document.addEventListener('focusout', hideTip);
  document.addEventListener('mousedown', hideTip, true);
  document.addEventListener('scroll', hideTip, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
}
