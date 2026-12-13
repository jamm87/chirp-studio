// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// "Where am I": filters library frequencies to the user's area.
//
// An entry is near when it has coordinates within the chosen radius, or
// when its zone (the Zone column of the list) is one of the zones the user
// ticked. National / worldwide zones can always be included. Entries with
// no location information are always shown.
import { S, render, pref, setPref } from './store.js';
import { esc, ic } from './util.js';
import { modal, toast } from './ui.js';
import { tr } from './i18n.js';

// Zones like "Nacional", "Global" or "Madrid/Nacional" cover the whole country
const WIDE = /(^|[\s/])(nacional|national|global|world|worldwide|mundial|internacional|international|todas?|all)($|[\s/])/i;
export const isWide = z => WIDE.test(String(z || '').trim());

export function getLoc() {
  const l = pref('location', null);
  return l && l.on ? l : null;
}

export function distanceKm(a, b) {
  const R = 6371, rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// The town names come from the library, which may still be loading
async function libraryReady() {
  if (!S.lib.entries) await import('./library.js').then(m => m.loadLibrary()).catch(() => {});
  for (let i = 0; i < 100 && S.lib.loading; i++) await new Promise(r => setTimeout(r, 100));
}

// The nearest library entry that says which town it is in
export function nearestPlace(at, max = 30) {
  let best = null, min = max;
  for (const e of S.lib.entries || []) {
    if (!e.place || e.lat === null || e.lat === undefined) continue;
    const d = distanceKm(at, e);
    if (d <= min) { min = d; best = e.place; }
  }
  return best ? best.replace(/ \(.*\)$/, '') : '';
}

// {ok, reason?, near?}
export function locCheck(e, loc = getLoc()) {
  if (!loc) return { ok: true };
  if (e.lat !== null && e.lat !== undefined && e.lon !== null && e.lon !== undefined && loc.lat !== null && loc.lat !== undefined && loc.lat !== '') {
    const d = distanceKm({ lat: +loc.lat, lon: +loc.lon }, e);
    const km = d < 10 ? d.toFixed(1) : Math.round(d);
    return d <= (+loc.radius || 50) ? { ok: true, near: `${km} km away` } : { ok: false, reason: `${km} km away (your limit is ${loc.radius || 50} km)` };
  }
  if (e.zone) {
    if ((loc.zones || []).includes(e.zone)) return { ok: true };
    if (isWide(e.zone) && loc.wide !== false) return { ok: true };
    return { ok: false, reason: `In ${e.zone}, outside your area` };
  }
  return { ok: true, unknown: true };
}

export function zonesInLibrary() {
  const counts = new Map();
  for (const e of S.lib.entries || []) if (e.zone && e.status !== 'not_frequency') counts.set(e.zone, (counts.get(e.zone) || 0) + 1);
  return [...counts.entries()].sort((a, b) => isWide(a[0]) - isWide(b[0]) || b[1] - a[1]);
}

export function locLabel(loc = pref('location', null)) {
  if (!loc || !loc.on) return null;
  return loc.name || (loc.zones && loc.zones[0]) || (loc.lat ? `${(+loc.lat).toFixed(3)}, ${(+loc.lon).toFixed(3)}` : 'My area');
}

function countries() {
  const rb = (S.sources || []).find(x => x.id === 'repeaterbook');
  const f = rb && rb.fields.find(x => x.name === 'country');
  return (f && f.options) || ['Spain', 'Portugal', 'France', 'Italy', 'Germany', 'United Kingdom', 'United States'];
}

// Version 0.1 could save the first country of the list by mistake, next to
// coordinates that are nowhere near it
const wrongCountry = l => l.country === 'Albania' && typeof l.lat === 'number' && !(l.lat > 39.5 && l.lat < 42.8 && l.lon > 19 && l.lon < 21.2);

// At start: repair a place saved wrong, and follow the computer when it moves.
// The position is only read if it was allowed before, so this never asks.
export async function refreshLocation(review) {
  const old = pref('location', null);
  if (!old || !old.on || typeof old.lat !== 'number') return;
  await libraryReady();
  let loc = old;
  if (wrongCountry(old)) loc = { ...old, country: S.state.locale_country || 'Spain', name: nearestPlace(old), zones: [], detected: true };
  if (loc.detected && navigator.geolocation) {
    const may = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null);
    const at = may?.state === 'granted' && await new Promise(r => navigator.geolocation.getCurrentPosition(p => r({ lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4) }), () => r(null), { timeout: 10000 }));
    if (at && distanceKm(at, loc) > 10) loc = { ...loc, ...at, name: nearestPlace(at), zones: [] };
  }
  if (loc === old || pref('location', null) !== old) return;
  await setPref('location', loc);
  render('top', 'panel', 'side');
  toast(`${ic('pin', 14)} Location updated: ${esc(locLabel(loc))}. Check that it is right and pick your area.`, { ms: 12000, action: { label: 'Review', run: review } });
}

export async function locationDialog() {
  const cur = pref('location', null) || {};
  // Older versions saved the translated name ("España"): find the original
  const known = countries(), country = [wrongCountry(cur) ? null : cur.country, S.state.locale_country, 'Spain'].map(n => n && known.find(c => c === n || tr(c) === n)).find(Boolean);
  const zones = zonesInLibrary();
  const local = zones.filter(([z]) => !isWide(z));
  const wide = zones.filter(([z]) => isWide(z));
  const hasCoords = (S.lib.entries || []).some(e => e.lat !== null && e.lat !== undefined);
  const res = await modal(`<div class="modal-h"><h2>${ic('pin', 18)} Where are you?</h2>
      <p>CHIRP shows the library frequencies for your area, so you only add what you can actually hear or use from there.</p></div>
    <div class="modal-b">
      <div class="field"><label for="loc-name">Place</label><input id="loc-name" value="${esc(cur.name || '')}" placeholder="e.g. Madrid"></div>
      <div class="field"><label for="loc-country">Country</label><select id="loc-country">${known.map(c => `<option value="${esc(c)}"${c === country ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      ${local.length ? `<div class="field" style="align-items:start"><label>Your area</label><div>
        <div class="tags" style="margin:0">${local.map(([z, n]) => `<button type="button" class="pill${(cur.zones || []).includes(z) ? ' blue on' : ''}" data-zone="${esc(z)}">${esc(z)} · ${n}</button>`).join('')}</div>
        <div class="faint" style="font-size:12px;margin-top:4px">Zones from the Zone column of your lists. Pick the ones you are in or can reach.</div></div></div>` : ''}
      ${wide.length ? `<div class="field"><label></label><label style="display:flex;gap:8px;align-items:center;color:var(--fg)"><input type="checkbox" id="loc-wide" ${cur.wide === false ? '' : 'checked'} style="width:auto;height:auto">Also show ${wide.map(([z, n]) => `${esc(z)} (${n})`).join(' and ')}</label></div>` : ''}
      <p class="p-sec" style="margin-top:16px">Coordinates <span style="text-transform:none;font-weight:400">(optional)</span></p>
      <div class="field"><label for="loc-lat">Latitude</label><input id="loc-lat" value="${esc(cur.lat ?? '')}" placeholder="40.7270" inputmode="decimal"></div>
      <div class="field"><label for="loc-lon">Longitude</label><input id="loc-lon" value="${esc(cur.lon ?? '')}" placeholder="-3.9489" inputmode="decimal"></div>
      <div class="field"><label for="loc-radius">Within</label><select id="loc-radius">${[10, 25, 50, 75, 100, 150, 250].map(r => `<option value="${r}"${(+cur.radius || 50) === r ? ' selected' : ''}>${r} km</option>`).join('')}</select></div>
      <div class="field"><label></label><div><button type="button" class="btn sm" data-detect>${ic('target', 14)}Use my current location</button> <span class="faint" id="loc-msg" style="font-size:12.5px"></span></div></div>
      <div class="faint" style="font-size:12px;line-height:1.5">${hasCoords ? 'Entries with coordinates are filtered by distance.' : 'None of your library entries has coordinates yet, so the area above does the filtering. Add Latitude and Longitude columns to your list to filter by distance.'} The coordinates are also used to fill in online searches (RepeaterBook, przemienniki). Entries with no location at all are always shown.</div>
    </div>
    <div class="modal-f">${cur.on ? '<button class="btn ghost" data-off>Turn off</button>' : ''}<span class="spacer"></span><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-ok>Save location</button></div>`,
  (el, done) => {
    const sel = new Set(cur.zones || []);
    let found4 = cur.detected ? `${cur.lat},${cur.lon}` : '';
    el.addEventListener('click', e => {
      const z = e.target.closest('[data-zone]');
      if (z) { const v = z.dataset.zone; sel.has(v) ? sel.delete(v) : sel.add(v); z.classList.toggle('on'); z.classList.toggle('blue'); if (!el.querySelector('#loc-name').value && sel.size === 1) el.querySelector('#loc-name').placeholder = v; }
      if (e.target.closest('[data-detect]')) {
        const msg = el.querySelector('#loc-msg');
        if (!navigator.geolocation) { msg.textContent = 'Not available here. Type the coordinates.'; return; }
        msg.textContent = 'Locating…';
        navigator.geolocation.getCurrentPosition(async p => {
          el.querySelector('#loc-lat').value = p.coords.latitude.toFixed(4);
          el.querySelector('#loc-lon').value = p.coords.longitude.toFixed(4);
          const found = `Found (±${Math.round(p.coords.accuracy)} m)`;
          // Somewhere else: the old town and areas no longer apply
          const at = { lat: p.coords.latitude, lon: p.coords.longitude };
          if (cur.lat !== null && cur.lat !== undefined && distanceKm(at, { lat: +cur.lat, lon: +cur.lon }) < 5 && cur.detected) { msg.textContent = found; return; }
          el.querySelector('#loc-name').value = '';
          await libraryReady();
          if (!el.querySelector('#loc-name').value) el.querySelector('#loc-name').value = nearestPlace(at);
          found4 = `${+at.lat.toFixed(4)},${+at.lon.toFixed(4)}`;
          const had = sel.size;
          sel.clear(); el.querySelectorAll('[data-zone]').forEach(b => b.classList.remove('on', 'blue'));
          msg.textContent = found;
          if (had) msg.textContent += '. Check the place and pick your area again.';
        }, err => { msg.textContent = err.code === 1 ? 'Permission denied. Type the coordinates.' : 'Could not get your location. Type the coordinates.'; }, { timeout: 10000 });
      }
      if (e.target.closest('[data-x]')) done(null);
      if (e.target.closest('[data-off]')) done({ ...cur, on: false });
      if (e.target.closest('[data-ok]')) {
        const num = id => { const v = el.querySelector(id).value.trim().replace(',', '.'); return v === '' ? null : +v; };
        const lat = num('#loc-lat'), lon = num('#loc-lon');
        if ((lat === null) !== (lon === null) || (lat !== null && (Number.isNaN(lat) || Number.isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180))) {
          el.querySelector('#loc-msg').textContent = 'Enter both latitude and longitude, in decimal degrees.'; return;
        }
        if (!sel.size && lat === null) { el.querySelector('#loc-msg').textContent = 'Pick your area or enter coordinates.'; return; }
        done({ on: true, detected: found4 === `${lat},${lon}`, name: el.querySelector('#loc-name').value.trim(), country: el.querySelector('#loc-country').value, zones: [...sel], wide: el.querySelector('#loc-wide') ? el.querySelector('#loc-wide').checked : true, lat, lon, radius: +el.querySelector('#loc-radius').value });
      }
    });
  }, { cls: 'wide' });
  if (!res) return;
  await setPref('location', res);
  render('top', 'panel', 'side');
  toast(res.on ? `${ic('pin', 14)} Showing frequencies near ${esc(locLabel(res))}` : 'Location filter off. The library shows every area.');
}
