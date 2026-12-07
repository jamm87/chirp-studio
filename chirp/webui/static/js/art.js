// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
//
// The house illustration: a generic handheld radio drawn as a technical
// sheet, in one fine line. It does not copy any commercial model.
// Every view is projected from the same small 3D model, in millimetres:
// x to the right, y up, z away from the keypad. Parts are convex, so the
// hull of their projected points is their outline; filled with the paper
// colour and drawn from back to front, they hide what is behind them.
// plot() draws the radio in, like a pen plotter, unless the user prefers
// less motion.

const RAD = Math.PI / 180;
const D = 33, Z = 17;              // body depth; where the front shell meets the battery
const f2 = n => n.toFixed(2);

function hull(pts) {
  const s = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = list => { const h = []; for (const p of list) { while (h.length >= 2 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } return h.slice(0, -1); };
  return half(s).concat(half(s.reverse()));
}
// Outline of the body seen from the front, shrunk by i: wider at the top
function outline(i, y0 = 0, y1 = 112, z = 0) {
  const pts = [], w = y => 26.6 + 2.4 * y / 112 - i, b = y0 + i, t = y1 - i;
  const rt = Math.max(1.5, (y1 > 100 ? 8 : 1.5) - i), rb = Math.max(1.5, (y0 < 10 ? 9 : 1.5) - i);
  const c = (sx, cy, r, a0) => { for (let a = 0; a <= 90; a += 9) { const t2 = (a0 + a) * RAD; pts.push([sx * (w(cy) - r) + r * Math.cos(t2), cy + r * Math.sin(t2), z]); } };
  c(1, t - rt, rt, 0); c(-1, t - rt, rt, 90); c(-1, b + rb, rb, 180); c(1, b + rb, rb, 270);
  return pts;
}
// Rounded rectangle on a side of the body (y up, z deep) at a given x
const pad = (x, y0, y1, z0, z1, r) => [[y1, z1, 0], [y0, z1, 90], [y0, z0, 180], [y1, z0, 270]].flatMap(([y, z, a0]) => [0, 18, 36, 54, 72, 90].map(a => { const t = (a0 + a) * RAD; return [x, y + (y === y1 ? -r : r) + r * Math.cos(t), z + (z === z1 ? -r : r) + r * Math.sin(t)]; }));
const ring = (cx, cz, y, r) => Array.from({ length: 48 }, (_, i) => [cx + r * Math.cos(i * 7.5 * RAD), y, cz + r * Math.sin(i * 7.5 * RAD)]);

function draw(yaw, pitch) {
  const s = Math.sin(yaw * RAD), c = Math.cos(yaw * RAD), sp = Math.sin(pitch * RAD), cp = Math.cos(pitch * RAD);
  const box = [1e9, 1e9, -1e9, -1e9];
  const pr = ([x, y, z]) => { const p = [x * c + z * s, -(y * cp + (z * c - x * s) * sp)]; box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]); box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]); return p; };
  const faces = ([x, y, z]) => (z * c - x * s) * cp - y * sp < -.02;       // does this normal look at us?
  const path = (pts, close) => pts.map((p, i) => { const q = pr(p); return `${i ? 'L' : 'M'}${f2(q[0])} ${f2(q[1])}`; }).join('') + (close ? 'Z' : '');
  const ln = (pts, cls = 'd', close = false) => `<path d="${path(pts, close)}" class="${cls}"/>`;
  const solid = (pts, cls = 'o') => `<path d="${hull(pts.map(pr)).map((q, i) => `${i ? 'L' : 'M'}${f2(q[0])} ${f2(q[1])}`).join('')}Z" class="${cls} fillp"/>`;
  // The part of a ring round a vertical axis that we can see
  const arc = (cx, cz, y, r, cls = 'd') => {
    const n = ring(cx, cz, y, r), v = n.map(p => faces([(p[0] - cx) / r, 0, (p[2] - cz) / r])), k = v.findIndex((x, i) => x && !v[(i + 47) % 48]);
    return k < 0 ? '' : ln(Array.from({ length: 48 }, (_, i) => (k + i) % 48).filter(i => v[i]).map(i => n[i]), cls);
  };
  const tube = (cx, cz, y0, y1, r0, r1, cls = 'o') => solid([...ring(cx, cz, y0, r0), ...ring(cx, cz, y1, r1)], cls) + (pitch ? ln(ring(cx, cz, y1, r1), 'd', true) : '');
  const ribs = (cx, cz, y0, y1, r0, r1, step, cls = 'h') => { let g = ''; for (let a = 0; a < 360; a += step) { const n = [Math.cos(a * RAD), 0, Math.sin(a * RAD)]; if (faces(n)) g += ln([[cx + r0 * n[0], y0, cz + r0 * n[2]], [cx + r1 * n[0], y1, cz + r1 * n[2]]], cls); } return g; };

  // A flat drawing placed on a face of the body: plain shapes, projected by a matrix
  const R = (x, y, w, h, r, k = 'd') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${k}"/>`;
  const T = (x, y, size, t, k = 't', anchor = 'middle', extra = '') => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" class="${k}"${extra}>${t}</text>`;
  const onFront = g => `<g transform="matrix(${f2(c)} ${(s * sp).toFixed(4)} 0 ${f2(cp)} 0 0)">${g}</g>`;
  const onSide = (x, g) => { const o = pr([x, 0, 0]); return `<g transform="matrix(${s.toFixed(4)} ${(-c * sp).toFixed(4)} 0 ${cp.toFixed(4)} ${f2(o[0])} ${f2(o[1])})">${g}</g>`; };

  const right = faces([1, 0, 0]), left = faces([-1, 0, 0]), front = faces([0, 0, -1]);
  let g = '';

  // belt clip, behind everything: hinge and blade
  if (!front || left || right) {
    g += solid([-6, 6].flatMap(x => [80, 92].flatMap(y => [D, D + 5].map(z => [x, y, z]))));
    g += solid([-6, 6].flatMap(x => [[90, D + 5], [92, D + 7], [89, D + 7.5], [30, D + 3.6], [30, D + 2.2]].map(([y, z]) => [x, y, z])));
  }
  // battery: same width as the body, a hair narrower in depth, rounded at the back
  g += solid([...outline(0, 2, 85.6, Z), ...outline(0, 2, 85.6, D - 5), ...outline(1, 2, 86.6, D - 2), ...outline(3.4, 2, 89, D)]);
  // chassis above the battery
  g += solid([...outline(0, 86.2, 112, Z), ...outline(0, 86.2, 112, D - 5), ...outline(1, 85.2, 112, D - 2), ...outline(3.4, 82.8, 112, D)]);
  // front shell, with a soft edge round the keypad face
  g += solid([...outline(2.2, 0, 112, 0), ...outline(.6, 0, 112, 1.6), ...outline(0, 0, 112, 4), ...outline(0, 0, 112, Z)]);

  if (right || left) {
    const sx = right ? 27.8 : -27.8;
    let d = '';
    for (let y = 12; y <= 56; y += 4) d += R(Z + 3.2, -y - 1, 7, 1.8, .9, 'h');           // grip
    d += R(Z + 3.7, -82, 6, 5, 1.2, 'd') + `<path d="M${Z + 5.2} -79.5h3" class="h"/>`;      // battery latch
    g += onSide(sx, d);
  }
  if (right) {       // SP/MIC cover: a rubber flap with its screw
    g += solid([...pad(28, 62, 88, 3.6, 14.4, 2.6), ...pad(30, 62, 88, 3.6, 14.4, 2.6)]);
    g += onSide(30, R(4.8, -86.8, 8.4, 23.6, 1.6, 'h') + `<circle cx="9" cy="-83.5" r="1.5" class="d"/><path d="M8 -83.5h2" class="h"/>` + T(9, -75.5, 3.2, 'SP') + T(9, -67.5, 3.2, 'MIC'));
  }
  if (left) {        // push to talk and the two keys under it
    const key = (a, b, h) => solid([...pad(-27.6, a, b, 3.6, 13.8, 2.8), ...pad(-27.6 - h, a, b, 3.6, 13.8, 2.8)]);
    g += key(60, 88, 3) + key(50, 58, 2) + key(40, 48, 2);
    let d = ''; for (let y = 65; y <= 70; y += 2.5) d += `<path d="M-11.5 ${-y}h5.4" class="h"/>`;
    const o = pr([-30.6, 0, 0]);
    g += `<g transform="matrix(${(-s).toFixed(4)} ${(c * sp).toFixed(4)} 0 ${cp.toFixed(4)} ${f2(o[0])} ${f2(o[1])})">${d}${T(-8.8, -78, 3.4, 'PTT')}${T(-8.8, -52.8, 2.6, 'F')}${T(-8.8, -42.8, 2.6, 'MON')}</g>`;
  }

  if (front) {
    g += ln(outline(2.2, 0, 112, 0), 'd', true);
    // the display under its window
    let d = R(-23, -106, 46, 27, 3, 'o') + R(-20.5, -103.5, 41, 22, 1.6, 'a');
    d += T(-18.5, -98.6, 3, 'CH 012', 'ta', 'start') + T(18.5, -98.6, 3, 'FM  H', 'ta', 'end') + T(0, -89.4, 8.6, '145.500', 'ta');
    d += `<path d="M-18 -84.2v-.8M-16.6 -84.2v-1.5M-15.2 -84.2v-2.2M-13.8 -84.2v-2.9" class="a"/>` + R(13, -87, 5, 2.6, .5, 'a');
    // loudspeaker slots between two soft keys
    for (let r = 0; r < 5; r++) for (let k = 0; k < 4 - (r % 4 === 0 ? 1 : 0); k++) { const n = 4 - (r % 4 === 0 ? 1 : 0); d += R(f2(-n * 2.7 + k * 5.4 + .4), f2(-74.5 + r * 3), 4.6, 1.3, .65, 'd'); }
    d += R(-23, -74.4, 9.6, 5.6, 2.8) + R(13.4, -74.4, 9.6, 5.6, 2.8) + T(-18.2, -70.7, 2.3, 'VFO') + T(18.2, -70.7, 2.3, 'A/B') + R(-23, -66.4, 9.6, 5.6, 2.8) + R(13.4, -66.4, 9.6, 5.6, 2.8) + T(-18.2, -62.7, 2.3, 'BAND') + T(18.2, -62.7, 2.3, 'CALL');
    // keypad: four rows of four
    const keys = [['MENU'], ['▲'], ['▼'], ['EXIT'], ['1'], ['2', 'ABC'], ['3', 'DEF'], ['*', 'SCAN'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'], ['0'], ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'], ['#', 'LOCK']];
    d += R(-23.6, -56.4, 47.2, 44.6, 3, 'h');
    keys.forEach(([a, b], i) => {
      const x = -22.4 + (i % 4) * 11.4, y = -55 + Math.floor(i / 4) * 10.8;
      d += R(f2(x), f2(y), 10.6, 8.8, 2, 'd') + `<path d="M${f2(x + 1.6)} ${f2(y + 7.6)}h7.4" class="h"/>`;
      d += a.length > 1 ? T(f2(x + 5.3), f2(y + 5.2), 2.7, a) : T(f2(x + (b ? 2.9 : 5.3)), f2(y + 6), 4.4, a) + (b ? T(f2(x + 7.3), f2(y + 5.4), 1.9, b) : '');
    });
    d += `<circle cx="0" cy="-7.6" r=".8" class="d"/>` + T(13, -6.6, 2, 'VHF / UHF');
    g += onFront(d);
  }

  // top: antenna, lamp and volume knob, farthest first
  const antenna = () => {
    const x = -16.5, z = 15.5;
    let a = tube(x, z, 112, 114.5, 8, 7.6) + tube(x, z, 114.5, 118, 5, 5) + tube(x, z, 118, 146, 6.2, 5.2);
    a += ribs(x, z, 121, 133, 6.1, 5.7, 24) + arc(x, z, 119.6, 6.15) + arc(x, z, 135, 5.6) + arc(x, z, 137, 5.5);
    const tip = Array.from({ length: 7 }, (_, i) => ring(x, z, 221 + 2.6 * Math.sin(i * 15 * RAD), Math.max(.05, 2.7 * Math.cos(i * 15 * RAD)))).flat();
    return a + solid([...ring(x, z, 146, 4.6), ...tip]) + arc(x, z, 150, 4.5, 'h') + arc(x, z, 216, 2.75, 'h');
  };
  const knob = () => {
    const x = 14.5, z = 15.5;
    let k = tube(x, z, 112, 113.6, 9.4, 9) + tube(x, z, 113.6, 128, 7.9, 7.3);
    k += ribs(x, z, 116, 126.2, 7.85, 7.35, 12) + arc(x, z, 115.2, 7.88);
    if (pitch) k += ln(ring(x, z, 128, 5.9), 'h', true) + ln([[x, 128, z - 6.6], [x, 128, z - 2.6]], 'a');
    else if (front) k += ln([[x, 125.8, z - 7.4], [x, 120.5, z - 7.6]], 'a');
    return k;
  };
  const lamp = () => tube(0, 14, 112, 113.4, 3.2, 2.9, 'a');
  g += right ? antenna() + lamp() + knob() : knob() + lamp() + antenna();
  return [g, box];
}

const ANGLES = { front: [0, 0], right: [90, 0], left: [-90, 0], oblique: [38, 24] };

// The radio as an <svg> string; `label` is its accessible name
export function radioArt(view = 'oblique', label = '') {
  const [g, [x0, y0, x1, y1]] = draw(...(ANGLES[view] || ANGLES.oblique));
  return `<svg class="art" viewBox="${f2(x0 - 2)} ${f2(y0 - 2)} ${f2(x1 - x0 + 4)} ${f2(y1 - y0 + 4)}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${g}</svg>`;
}

// Draw the radio in, line by line. Skipped when the user prefers less motion.
export function plot(root) {
  const svgs = root ? root.querySelectorAll('svg.art') : [];
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  svgs.forEach(svg => {
    svg.querySelectorAll('path, rect, circle').forEach(s => s.setAttribute('pathLength', '1'));
    svg.classList.remove('plot'); void svg.getBoundingClientRect(); svg.classList.add('plot');
  });
}
