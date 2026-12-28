/* The HeartCircuit demo (28 Dec 2026). The circuit is the app's own drawing, redrawn for a canvas; the beats in
   heartcircuit-beats.js were recorded from the app's model. Nothing is loaded from elsewhere and nothing is saved. */
(() => {
const root = document.getElementById('hc-demo'), hearts = window.HEARTCIRCUIT_BEATS;
if (!root || !hearts) return;
const $ = s => root.querySelector(s), TAU = Math.PI * 2, N = hearts[0].beat.LV.length;
const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif', SERIF = 'Georgia, "Times New Roman", serif';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;

// ---- the running heart -------------------------------------------------------------------------------------------
let goal = 0, w = 0, t = 0, phase = 0, running = !matchMedia('(prefers-reduced-motion: reduce)').matches, speed = 0.5, names = 'body';
const passed = {}, FLOWS = ['qT', 'qP', 'qM', 'qA', 'qArch', 'qV', 'qLV', 'qB', 'qC'];
FLOWS.forEach(k => passed[k] = 0);
const at = (h, k, ph) => { const x = ph * N, i = Math.floor(x) % N, a = hearts[h].beat[k]; return mix(a[i], a[(i + 1) % N], x - Math.floor(x)); };
const val = (k, ph = phase) => w === 0 ? at(0, k, ph) : w === 1 ? at(1, k, ph) : mix(at(0, k, ph), at(1, k, ph), w);
const of = (part, k) => mix(hearts[0][part][k], hearts[1][part][k], w), period = () => mix(hearts[0].T, hearts[1].T, w);

// ---- colours -----------------------------------------------------------------------------------------------------
const rgb = h => [h >> 16 & 255, h >> 8 & 255, h & 255], css = (c, a = 1) => `rgba(${c.map(Math.round).join()},${a})`;
const blend = (a, b, x) => a.map((v, i) => mix(v, b[i], clamp(x, 0, 1)));
function Blood(s) { const x = (s - 0.72) / 0.23; return { main: blend(rgb(0x5236b8), rgb(0xd61e1e), x), light: blend(rgb(0x7762dc), rgb(0xed5148), x), dark: blend(rgb(0x1e1260), rgb(0x7a0a0a), x) }; }
const HEX = h => css(rgb(h)), INK = HEX(0x1f2433), SOFT = HEX(0x4a4f5c), DARKG = HEX(0x1c5e14), MIDG = HEX(0x3d9e2e), ROD = HEX(0x2a3fd0), RODEDGE = HEX(0x121e7a);
const BODY = [[0, 0x227119], [.22, 0x4baf3b], [.42, 0x8fe07a], [.62, 0x4baf3b], [1, 0x206b17]], METAL = [[0, 0x9da3a8], [.45, 0xeceef0], [.7, 0xd3d7da], [1, 0x8f959b]];

// ---- drawing kit -------------------------------------------------------------------------------------------------
let c, lettering = 1;
const grad = (x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, h]) => g.addColorStop(o, typeof h === 'number' ? HEX(h) : h)); return g; };
const across = (r, s) => grad(r.x, 0, r.x + r.w, 0, s), down = (r, s) => grad(0, r.y, 0, r.y + r.h, s);
const fluid = (r, b) => grad(r.x, r.y, r.x + r.w, r.y + r.h, [[0, css(b.light)], [.5, css(b.main)], [1, css(blend(b.main, b.dark, .35))]]);
const R = (x, y, w, h) => ({ x, y, w, h });
function round(r, q) { q = Math.min(q, r.w / 2, r.h / 2); c.beginPath(); c.moveTo(r.x + q, r.y); c.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, q); c.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, q); c.arcTo(r.x, r.y + r.h, r.x, r.y, q); c.arcTo(r.x, r.y, r.x + r.w, r.y, q); c.closePath(); }
function box(r, q, fill, edge, lw = 2) { round(r, q); c.fillStyle = fill; c.fill(); if (edge) { c.strokeStyle = edge; c.lineWidth = lw; c.stroke(); } }
function rect(x, y, w, h, fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); }
function line(x0, y0, x1, y1, col, lw) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineCap = 'round'; c.strokeStyle = col; c.lineWidth = lw; c.stroke(); c.lineCap = 'butt'; }
function dot(x, y, r, fill, edge, lw = 1.2) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); if (edge) { c.strokeStyle = edge; c.lineWidth = lw; c.stroke(); } }
function words(s, x, y, size, o = {}) { c.font = `${o.serif ? 'italic ' : ''}${o.weight || 400} ${size * (o.fixed ? 1 : lettering)}px ${o.serif ? SERIF : FONT}`; c.textAlign = o.align || 'center'; c.textBaseline = 'middle'; c.fillStyle = o.color || SOFT; c.fillText(s, x, y); }
function route(p, q = 14) { c.beginPath(); c.moveTo(...p[0]); for (let i = 1; i < p.length - 1; i++) c.arcTo(...p[i], ...p[i + 1], Math.min(q, Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) / 2, Math.hypot(p[i][0] - p[i + 1][0], p[i][1] - p[i + 1][1]) / 2)); c.lineTo(...p[p.length - 1]); }
function pipe(p, lw, b, o = {}) {
  route(p, o.radius === undefined ? 14 : o.radius); const z = p[p.length - 1];
  [['dark', lw], ['main', lw - 3], ['light', lw * .27]].forEach(([k, l]) => { c.strokeStyle = o.to ? grad(p[0][0], p[0][1], z[0], z[1], [[0, css(b[k])], [1, css(o.to[k])]]) : css(b[k]); c.lineWidth = l; c.stroke(); });
}
function arrows(p, moved, flow, o = {}) {
  const spacing = o.spacing || 51, margin = o.margin === undefined ? 12 : o.margin, size = o.size || 1, strength = Math.min(1, Math.abs(flow) / 90);
  if (strength < .03) return;
  c.lineWidth = 2.6 * size; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = css(flow < 0 ? rgb(0xffe14d) : [255, 255, 255], .25 + .7 * strength);
  let s0 = 0; const d = (flow < 0 ? -1 : 1) * size;
  for (let i = 0; i < p.length - 1; i++) {
    const [ax, ay] = p[i], [bx, by] = p[i + 1], l = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / l, uy = (by - ay) / l;
    let s = (moved * 1.9 - s0) % spacing; if (s < 0) s += spacing;
    for (; s <= l; s += spacing) if (s >= margin && s <= l - margin) {
      const x = ax + ux * s, y = ay + uy * s;
      c.beginPath(); c.moveTo(x + (-4.5 * ux + 6.5 * uy) * d, y + (-4.5 * uy - 6.5 * ux) * d); c.lineTo(x + 3 * ux * d, y + 3 * uy * d); c.lineTo(x + (-4.5 * ux - 6.5 * uy) * d, y + (-4.5 * uy + 6.5 * ux) * d); c.stroke();
    }
    s0 += l;
  }
  c.lineCap = 'butt'; c.lineJoin = 'miter';
}
const knob = (x, y, r = 7.5) => { dot(x, y, r, ROD, RODEDGE); dot(x, y, r * .5, '#fff'); };
function valve(x, y, along, width, open, narrowed = 0, size = 1) {
  c.save(); c.translate(x, y); c.rotate(along * Math.PI / 180);
  if (narrowed > .02) { const jaw = width / 2 * Math.min(.86, narrowed); [-1, 1].forEach(s => { c.beginPath(); c.moveTo(-15, s * width / 2); c.lineTo(-4, s * (width / 2 - jaw)); c.lineTo(4, s * (width / 2 - jaw)); c.lineTo(15, s * width / 2); c.closePath(); c.fillStyle = HEX(0xd9d2c0); c.fill(); c.strokeStyle = HEX(0x8a6420); c.lineWidth = 1.2; c.stroke(); }); }
  c.rotate(Math.PI / 2 * (1 - open)); const half = Math.min(12.5 * size, width / 2 + 1) * (1 - .6 * narrowed);
  c.beginPath(); c.ellipse(0, 0, half, 4.6 * size, 0, 0, TAU); c.fillStyle = HEX(0xe8b95a); c.fill(); c.strokeStyle = HEX(0x8a6420); c.lineWidth = 1.3; c.stroke();
  dot(0, 0, 3.5 * size, HEX(0xf0c86a)); c.restore();
}
function gauge(x, y, p, full, sx, sy) {
  const Q = 26, a = d => -d * Math.PI / 180;
  line(x, y, sx, sy, HEX(0x8c949e), 5); dot(x, y, Q, HEX(0x5f6670)); dot(x, y, Q - 3, HEX(0xfafaf3));
  [[225, 140, 0x3faa35], [140, 60, 0xe6b84a], [60, -45, 0xd8282a]].forEach(([f, g, h]) => { c.beginPath(); c.arc(x, y, Q - 6.5, a(f), a(g)); c.strokeStyle = HEX(h); c.lineWidth = 3.2; c.stroke(); });
  for (let i = 0; i < 9; i++) { const z = a(225 - i * 33.75); line(x + 11 * Math.cos(z), y + 11 * Math.sin(z), x + 15 * Math.cos(z), y + 15 * Math.sin(z), HEX(0x2b2f36), 1.2); }
  const z = a(225 - 270 * clamp(p / full, -.03, 1.02)); line(x, y, x + 17 * Math.cos(z), y + 17 * Math.sin(z), HEX(0xd0201e), 2.4); dot(x, y, 3.6, '#222');
}
function atrium(r, volume, b) {
  box(r, 16, across(r, BODY), DARKG, 2.5);
  const m = R(r.x + 24, r.y + 32, r.w - 47, r.h - 48), h = m.h * (1 - Math.exp(-Math.max(5, volume) / 75)), top = m.y + m.h - h, x = r.x + r.w / 2;
  rect(m.x, m.y, m.w, m.h, HEX(0x206b17)); rect(m.x, top, m.w, h, fluid(m, b)); rect(x - 3.5, top - 58, 7, 50, ROD);
  const d = R(m.x - 2, top - 11, m.w + 4, 11); box(d, 3, down(d, [[0, 0xeef0f2], [1, 0x9da3a8]]), HEX(0x7d848b), 1); knob(x, top - 58);
}
function pistonPump(r, volume, b) {
  const m = R(r.x + 27.5, r.y + 30, r.w - 55, r.h - 37); box(r, 14, across(r, BODY), DARKG, 2.5); rect(m.x, m.y, m.w, m.h, HEX(0x206b17));
  const h = 165 * (1 - Math.exp(-Math.max(8, volume) / 162)), top = m.y + h, x = m.x + m.w / 2;
  rect(m.x, m.y, m.w, h, fluid(m, b)); rect(x - 8.5, top + 58, 17, 32, ROD);
  const p = R(m.x + 1.5, top, m.w - 3, 62); box(p, 2, across(p, METAL), HEX(0x7d848b), 1);
  [9, 15, 21].forEach(d => line(p.x, top + d, p.x + p.w, top + d, HEX(0x8a9097), 2)); dot(x, top + 40, 9, MIDG, DARKG, 1.5); knob(x, top + 88, 11);
}
function radialPump(x, y, Q, volume, b, wall) {
  const r = Math.min(Q * .76, Q * .545 * Math.cbrt(Math.max(8, volume) / 120)) * (1 - .08 * wall);
  let g = c.createRadialGradient(x, y, 0, x, y, Q); [0x8fe07a, 0x55c143, 0x3fa52f].forEach((h, i) => g.addColorStop(i / 2, HEX(h))); dot(x, y, Q, g, DARKG, 2.5 + 6 * wall);
  for (let i = 0; i < 8; i++) {
    c.save(); c.translate(x, y); c.rotate((22.5 + 45 * i) * Math.PI / 180);
    rect(0, -15, Q - 1, 30, 'rgba(46,138,34,.55)'); rect(r + 32, -3.5, 49, 7, ROD);
    const p = R(r - 6, -15, 38, 30); box(p, 3, down(p, [[0, 0x9da3a8], [.45, 0xeceef0], [1, 0x8f959b]]), HEX(0x7d848b), 1);
    [4, 8, 12].forEach(d => line(r + d, -14, r + d, 14, HEX(0x8a9097), 1.6)); dot(r + 21, 0, 5.5, MIDG, DARKG, 1); knob(r + 81, 0); c.restore();
  }
  g = c.createRadialGradient(x - r * .2, y - r * .24, 0, x - r * .2, y - r * .24, r * 1.25); g.addColorStop(0, css(b.light)); g.addColorStop(.5, css(b.main)); g.addColorStop(1, css(blend(b.main, b.dark, .3))); dot(x, y, r, g, css(b.dark), 1.5);
  return r;
}
function dome(r) { c.beginPath(); c.moveTo(r.x, r.y + r.h); c.lineTo(r.x, r.y + r.w / 2); c.arc(r.x + r.w / 2, r.y + r.w / 2, r.w / 2, Math.PI, 0); c.lineTo(r.x + r.w, r.y + r.h); c.closePath(); }
function airChamber(r, level, b) {
  const q = R(r.x + 7, r.y + 7, r.w - 14, r.h - 14), top = q.y + q.h - q.h * clamp(level, .05, .95), mid = r.x + r.w / 2;
  dome(r); c.fillStyle = HEX(0xe9ebef); c.fill(); c.strokeStyle = HEX(0x8c949e); c.lineWidth = 3; c.stroke(); dome(q); c.fillStyle = HEX(0xe7f3fa); c.fill();
  c.save(); dome(q); c.clip(); rect(q.x, top, q.w, q.y + q.h - top, fluid(q, b));
  if (top - q.y > 38) [0, 9].forEach(d => { const y = q.y + 26 + d; c.beginPath(); c.moveTo(mid - 17, y); for (let i = 0; i < 4; i++) { const x = mid - 17 + 8.5 * i; c.quadraticCurveTo(x + 4.25, y + (i % 2 ? 6 : -6), x + 8.5, y); } c.strokeStyle = HEX(0x5aa6d6); c.lineWidth = 2.4; c.stroke(); });
  c.restore();
}
function tank(r, level, b) {
  box(r, 40, across(r, [[0, 0xc6ccd4], [.36, 0xf6f7f9], [1, 0xb5bac0]]), HEX(0x8c949e), 3);
  const q = R(r.x + 8, r.y + 8, r.w - 16, r.h - 16), y = q.y + q.h - q.h * clamp(level, .04, .98); c.save(); round(q, 32); c.clip(); rect(q.x, y, q.w, q.y + q.h - y, fluid(q, b)); c.restore();
  [r.x - 27, r.x + r.w + 9].forEach(x => { const k = R(x, r.y + r.h * .55, 18, 79); box(k, 9, across(k, [[0, 0x3d9e2e], [.45, 0x8fe07a], [1, 0x3d9e2e]]), DARKG, 2); });
}
function exchanger(r, from, to, tubes, thick, body) {
  box(r, body ? r.h / 2 : 14, HEX(body ? 0xfbf1ec : 0xeef0f3), HEX(body ? 0xd8b7aa : 0x9aa3ad), 3); const cap = body ? 18 : 26, x0 = r.x + 9 + cap, x1 = r.x + r.w - 9 - cap;
  for (let k = 0; k < tubes; k++) { const y = r.y + r.h * (k + .62) / (tubes + .24); c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.strokeStyle = grad(x0, 0, x1, 0, [[0, css(from.main)], [.5, css(blend(from.main, to.main, .5))], [1, css(to.main)]]); c.lineWidth = thick; c.stroke(); }
  box(R(r.x + 9, r.y + 6, cap, r.h - 12), Math.min(12, cap / 2), css(from.main), css(from.dark)); box(R(x1, r.y + 6, cap, r.h - 12), Math.min(12, cap / 2), css(to.main), css(to.dark));
}
function throttle(x, y, opening, turn, b) {
  line(x, y - 18, x, y - 30, HEX(0x8a6420), 3); c.beginPath(); c.ellipse(x, y - 31, 16, 6, 0, 0, TAU); c.strokeStyle = HEX(0xc9963a); c.lineWidth = 3; c.stroke();
  const a = turn * Math.PI * 1.5; line(x - 15 * Math.cos(a), y - 31 - 5 * Math.sin(a), x + 15 * Math.cos(a), y - 31 + 5 * Math.sin(a), HEX(0xc9963a), 2);
  const r = R(x - 23, y - 18, 46, 36); box(r, 8, across(r, [[0, 0x3d9e2e], [.35, 0x8fe07a], [1, 0x2e8a22]]), DARKG); const h = Math.max(2, 26 * Math.min(1, opening)); rect(r.x, y - h / 2, r.w, h, css(b.main));
}

// ---- the circuit -------------------------------------------------------------------------------------------------
const FRAME = R(80, 150, 1160, 900);
function fit(canvas) { const d = Math.min(3, devicePixelRatio || 1), W = Math.min(2400, canvas.clientWidth), H = Math.min(2400, canvas.clientHeight); if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); } c = canvas.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H); return [W, H]; }
function drawCircuit() {
  const [W, H] = fit($('#hc-circuit')), k = Math.min(W / FRAME.w, H / FRAME.h), small = W < 560; lettering = small ? 1.4 : 1;
  c.translate((W - FRAME.w * k) / 2, (H - FRAME.h * k) / 2); c.scale(k, k); c.translate(-FRAME.x, -FRAME.y);
  const v = {}; ['RA', 'RV', 'LA', 'LV', 'Ao', 'tank', 'pRA', 'pRV', 'pPA', 'pLA', 'pLV', 'pAo'].concat(FLOWS).forEach(n => v[n] = val(n));
  const B = {}; ['vein', 'RA', 'RV', 'PA', 'PV', 'LA', 'LV', 'Ao'].forEach(n => B[n] = Blood(of('sat', n))); const wall = of('look', 'wall'), b = names === 'body';
  round(R(402, 353, 623, 470), 40); c.setLineDash([10, 8]); c.strokeStyle = HEX(0x9aa3ad); c.lineWidth = 2; c.stroke(); c.setLineDash([]);
  exchanger(R(626, 227, 345, 91), B.PA, B.PV, 7, 5, false);
  for (let x = 687; x <= 910; x += 55.7) { const col = css(rgb(0x6bb3da), .75); line(x, 190, x, 210, col, 3); c.beginPath(); c.moveTo(x - 6, 208); c.lineTo(x, 219); c.lineTo(x + 6, 208); c.fillStyle = col; c.fill(); }
  tank(R(135, 779, 165, 254), (v.tank - 60) / 1150, B.vein);
  const venous = [[217, 781], [217, 347.5], [443.5, 347.5], [443.5, 392]]; pipe(venous, 23, B.vein); arrows(venous, passed.qV, v.qV);
  atrium(R(420, 388, 105, 111), v.RA, B.RA); pistonPump(R(447, 525, 227, 194), v.RV, B.RV);
  const inR = [[472.5, 498], [472.5, 558]], outR = [[648, 558], [648, 316]]; pipe(inR, 22, B.RA, { to: B.RV }); arrows(inR, passed.qT, v.qT, { spacing: 26, margin: 6 }); pipe(outR, 20, B.PA); arrows(outR, passed.qP, v.qP, { margin: 20 });
  const back = [[952, 316], [952, 358.5], [884, 358.5], [884, 392]]; pipe(back, 20, B.PV); arrows(back, passed.qLV, v.qLV, { spacing: 40 });
  atrium(R(800, 388, 105, 111), v.LA, B.LA); const cavity = radialPump(848, 643, 115, v.LV, B.LV, wall);
  const inL = [[850, 498], [850, 643 - cavity + 5]], outL = [[848 + cavity - 5, 644], [1052, 644]]; pipe(inL, 20, B.LA); arrows(inL, passed.qM, v.qM, { spacing: 26, margin: 6 }); pipe(outL, 30, B.Ao); arrows(outL, passed.qA, v.qA, { spacing: 40, margin: 10 });
  const trunk = [[1126, 644], [1201.5, 644], [1201.5, 1030]]; airChamber(R(1048, 517, 80, 151), (v.Ao - 20) / 130, B.Ao); pipe(trunk, 30, B.Ao, { radius: 18 }); arrows(trunk, passed.qArch, v.qArch);
  // the beds of the body
  const res = of('look', 'bodyR'); pipe([[375, 849], [375, 1028]], 20, B.vein, { radius: 0 }); const header = [[375, 882], [300, 882]]; pipe(header, 20, B.vein); arrows(header, passed.qB, v.qB, { spacing: 36 });
  [857.5, 938.5, 1019.5].forEach(y => { exchanger(R(838, y - 25.5, 210, 51), B.vein, B.Ao, 4, 4.5, true); const out = [[838, y], [375, y]], feed = [[1200, y], [1048, y]]; pipe(out, 17, B.vein); arrows(out, passed.qB, v.qB); pipe(feed, 22, B.Ao, { radius: 0 }); throttle(1127, y, Math.min(1, .55 / Math.sqrt(res)), Math.log(res), B.Ao); arrows(feed, passed.qB, v.qB, { spacing: 38 }); });
  valve(337, 882, 180, 20, v.qB > 5 ? .7 : .2);
  // the coronary arteries
  pipe([[1022, 652], [1022, 796], [940, 796]], 11, B.Ao); pipe([[940, 796], [848, 796], [848, 757]], 11, B.Ao); pipe([[848, 796], [690, 796], [690, 690], [672, 690]], 11, B.Ao);
  const thin = { spacing: 34, margin: 8, size: .7 }; arrows([[1022, 660], [1022, 796], [848, 796]], passed.qC * 6, v.qC * 12, thin); arrows([[848, 796], [690, 796], [690, 700]], passed.qC * 6, v.qC * 12, thin);
  const open = q => q > 2 ? Math.min(1, .45 + q / 120) : 0;
  valve(472.5, 512, 90, 22, open(v.qT)); valve(648, 530, 90, 20, open(v.qP)); valve(850, 512, 90, 20, open(v.qM)); valve(980, 644, 0, 30, open(v.qA), of('look', 'nAortic'), 1.15); valve(217, 703, -90, 23, v.qV > 5 ? .7 : .2);
  // the wiring
  const yellow = HEX(0xe0a800), T = period(), tv = phase * T, ta = ((phase * T - of2('atrial')) % T + T) % T, bus = [[580, 454], [580, 503], [718, 503], [718, 566]];
  route(bus, 8); c.setLineDash([9, 4]); c.strokeStyle = yellow; c.lineWidth = 3.5; c.stroke(); c.setLineDash([]); line(676, 566, 764, 566, yellow, 3.5); line(525, 410, 562, 397, yellow, 3);
  if (tv < .10) { const g = css(rgb(0xffe14d), 1 - tv / .12); route(bus, 8); c.strokeStyle = g; c.lineWidth = 9; c.stroke(); line(676, 566, 764, 566, g, 9); }
  if (ta < .12) dot(580, 392, 27, css(rgb(0xffe14d), .8 * (1 - ta / .12)));
  dot(580, 392, 18, HEX(0x5f6670)); dot(580, 392, 15, HEX(0xfafaf3)); const turn = ta / T * TAU; line(580, 392, 580 + 11 * Math.sin(turn), 392 - 11 * Math.cos(turn), HEX(0xd0201e), 2.4); dot(580, 392, 2.6, '#222'); line(580, 410, 580, 430, yellow, 3.5);
  box(R(562, 428, 36, 26), 5, HEX(0xffd34d), HEX(0x8a6420), 2); words('AV', 580, 441.5, 15, { fixed: true, weight: 700, color: '#222' });
  // gauges, with the pressures of the beat
  gauge(386.4, 449.6, v.pRA, 80, 420, 449.6); gauge(401.4, 629.6, v.pRV, 80, 447, 629.6); gauge(707.5, 422.5, v.pPA, 80, 657, 422.5); gauge(944.4, 440.6, v.pLA, 80, 904, 440.6); gauge(982, 557.5, v.pLV, 240, 934, 588); gauge(1088.6, 479.6, v.pAo, 240, 1088.6, 518);
  const n = k => Math.round(of('app', k)), num = (s, x, y, align) => words(s, x, y, 21, { weight: 700, color: INK, align });
  num(n('raMean'), small ? 376 : 386, 491); num(n('rvPeak') + '/' + n('rvEDP'), small ? 392 : 401, 672); small ? num(n('paMax') + '/' + n('paMin'), 712, 469) : num(n('paMax') + '/' + n('paMin'), 737, 432, 'left'); num(n('laMean'), 975, 452, 'left'); num(n('lvPeak') + '/' + n('lvEDP'), 1040, small ? 516 : 520, 'right'); num(n('aoMax') + '/' + n('aoMin'), 1122, 480, 'left');
  // names
  [[857.5, 'Brain'], [938.5, 'Kidneys'], [1019.5, 'Muscle']].forEach(([y, s]) => words(s, 826, y + 24, small ? 19 : 24, { serif: true, color: INK, align: 'right' }));
  const s = small ? 17 : 19, tag = (a, m, x, y, o = {}) => words(b ? a : m, x, y, (o.size || s) * (small && !o.fixed ? 1.18 : 1), o);
  tag('Right atrium', 'Receiver tank', 414, 402, { align: 'right' }); tag('Right ventricle', 'Piston pump', 560, 541, { size: small ? 12 : 17, weight: 600, color: HEX(0x103a0a) }); tag('Pulmonary artery', 'Low-pressure line', 666, 372, { size: small ? 12 : s, align: 'left' });
  tag('Lungs', 'Gas exchanger', 616, 262, { align: 'right' }); tag('Left atrium', 'Receiver tank', 914, 402, { align: 'left' }); const f = { size: cavity * .31, fixed: true, weight: 600, color: 'rgba(255,255,255,.95)' };
  tag('Left', 'Radial', 848, 643 - cavity * .19, f); tag('ventricle', 'pump', 848, 643 + cavity * .19, f); tag('Aorta', 'Air chamber', 1088, 440); tag('Arterioles', 'Throttles', 1127, 806); tag('Veins', 'Storage tank', 217, 803, { weight: 600, color: INK }); if (!small) tag('Coronary arteries', 'Fuel line', 682, 811, { size: 17, align: 'right' });
}
const of2 = k => mix(hearts[0][k], hearts[1][k], w);

// ---- the tracings: they sweep across, as on a monitor -----------------------------------------------------------
const SPAN = 4.1, GAP = .22, TOP = 200, STEP = .006, RED = HEX(0xd61e1e), BLACK = HEX(0x1f2433), AMBER = HEX(0xa85f00), GREEN = HEX(0x1d7a3c);
let trace = [];
const record = () => trace.push([t, val('pLV'), val('pAo'), val('pLA'), val('ecg'), val('qA')]);
function drawTrace() {
  const [W, H] = fit($('#hc-trace')), small = W < 560, L = 40, X = W - 10, ecgY = 34, top = 58, bottom = H - 14, fs = small ? 12 : 13, y = p => bottom - (bottom - top) * p / TOP, x = q => L + (X - L) * ((q % SPAN) / SPAN);
  [0, 50, 100, 150, 200].forEach(p => { c.beginPath(); c.moveTo(L, y(p)); c.lineTo(X, y(p)); c.strokeStyle = '#E6EAEF'; c.lineWidth = 1; c.stroke(); c.font = `${fs}px ${FONT}`; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillStyle = '#4A5562'; c.fillText(p, L - 7, y(p)); });
  const live = trace.filter(s => s[0] > t - SPAN + GAP), cut = live.findIndex((s, i) => i && x(s[0]) < x(live[i - 1][0])), runs = cut < 0 ? [live] : [live.slice(0, cut), live.slice(cut)];
  runs.forEach(r => {
    if (r.length < 2) return;
    c.fillStyle = 'rgba(255,159,10,.28)'; let open = [];
    const shade = () => { if (open.length > 1) { c.beginPath(); open.forEach((s, i) => c[i ? 'lineTo' : 'moveTo'](x(s[0]), y(s[1]))); open.slice().reverse().forEach(s => c.lineTo(x(s[0]), y(s[2]))); c.closePath(); c.fill(); } open = []; };
    r.forEach(s => s[1] > s[2] + 1 && s[5] > 2 ? open.push(s) : shade()); shade();
    const plot = (i, col, lw, f) => { c.beginPath(); r.forEach((s, j) => c[j ? 'lineTo' : 'moveTo'](x(s[0]), f(s[i]))); c.strokeStyle = col; c.lineWidth = lw; c.lineJoin = 'round'; c.stroke(); };
    plot(4, GREEN, 1.6, e => ecgY - e * 20); plot(3, AMBER, 2, y); plot(2, BLACK, 2, y); plot(1, RED, 2.2, y);
  });
  const px = x(t); [[1, RED], [2, BLACK], [3, AMBER]].forEach(([i, col]) => dot(px, y([0, val('pLV'), val('pAo'), val('pLA')][i]), 3.4, col));
}

// ---- the pressure-volume loop -----------------------------------------------------------------------------------
function drawLoop() {
  const [W, H] = fit($('#hc-loop')), L = 42, X = W - 10, top = 14, bottom = H - 40, VMAX = 150, x = v => L + (X - L) * v / VMAX, y = p => bottom - (bottom - top) * p / TOP;
  c.font = `13px ${FONT}`; c.fillStyle = '#4A5562'; c.lineWidth = 1; c.strokeStyle = '#E6EAEF'; c.textBaseline = 'middle';
  [0, 50, 100, 150, 200].forEach(p => { c.beginPath(); c.moveTo(L, y(p)); c.lineTo(X, y(p)); c.stroke(); c.textAlign = 'right'; c.fillText(p, L - 7, y(p)); });
  [0, 50, 100, 150].forEach(v => { c.textAlign = v === VMAX ? 'right' : 'center'; c.fillText(v, x(v) + (v === VMAX ? 4 : 0), bottom + 14); }); c.textAlign = 'right'; c.fillText('Volume, mL', X, bottom + 31);
  const loop = f => { c.beginPath(); for (let i = 0; i <= N; i++) { const [v, p] = f((i % N) / N); c[i ? 'lineTo' : 'moveTo'](x(v), y(p)); } c.lineJoin = 'round'; };
  if (w > .02) { loop(q => [at(0, 'LV', q), at(0, 'pLV', q)]); c.setLineDash([5, 5]); c.strokeStyle = '#7C8794'; c.lineWidth = 1.8; c.stroke(); c.setLineDash([]); }
  loop(q => [val('LV', q), val('pLV', q)]); c.strokeStyle = RED; c.lineWidth = 2.6; c.stroke(); dot(x(val('LV')), y(val('pLV')), 5.5, RED, '#fff', 2);
}

// ---- words and numbers ------------------------------------------------------------------------------------------
const STORY = [
  ['Normal heart', 'Two pumps in series drive one closed circuit', 'The right pump sends blood through the lungs at low pressure. The left pump sends the same volume round the body at high pressure.', ['Left ventricle and aorta reach the same peak.', 'Both pumps move the same volume in each beat.', 'Atrial pressures are low.']],
  ['Aortic stenosis, severe', 'Narrowed left outlet valve', 'The left pump must build more pressure than the aorta receives. The wall thickens to do it.', ['A gap between left ventricular and aortic pressure, shaded on the tracing.', 'The aortic pressure rises slowly.', 'A tall loop.']]];
const NUMBERS = [['Heart rate', '/min', a => a.rate.toFixed(0)], ['Output', 'L/min', a => a.output.toFixed(1)], ['LV pressure', 'mmHg', a => a.lvPeak.toFixed(0) + '/' + a.lvEDP.toFixed(0)], ['Aorta', 'mmHg', a => a.aoMax.toFixed(0) + '/' + a.aoMin.toFixed(0)], ['Mean gradient', 'mmHg', a => a.gradient.toFixed(0)], ['Valve area', 'cm²', a => a.area.toFixed(1)], ['Left atrium', 'mmHg', a => a.laMean.toFixed(0)], ['Ejection fraction', '%', a => a.ef.toFixed(0)]];
function tell() {
  const [title, machine, story, signs] = STORY[goal]; $('#hc-title').textContent = title; $('#hc-machine').textContent = machine; $('#hc-story').textContent = story;
  $('#hc-signs').replaceChildren(...signs.map(s => { const li = document.createElement('li'); li.textContent = s; return li; }));
  $('#hc-numbers').replaceChildren(...NUMBERS.map(([name, unit, f]) => { const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd'), b = document.createElement('b'); dt.textContent = name; b.textContent = f(hearts[goal].app); dd.append(b, ' ' + unit); if (goal) { const s = document.createElement('span'); s.textContent = 'normal ' + f(hearts[0].app); dd.append(s); } d.append(dt, dd); return d; }));
  $('#hc-key').hidden = !goal;
}

// ---- running ----------------------------------------------------------------------------------------------------
function advance(dt) { for (; dt > 0; dt -= STEP) { const h = Math.min(STEP, dt); FLOWS.forEach(k => passed[k] += val(k) * h); t += h; phase = (phase + h / period()) % 1; record(); } }
function draw() { drawCircuit(); drawTrace(); drawLoop(); }
let last = 0, seen = true, asked = false;
const ask = () => { if (!asked) { asked = true; requestAnimationFrame(frame); } };
function frame(now) {
  asked = false; const gone = last ? (now - last) / 1000 : 0, dt = Math.min(.05, gone), ease = Math.max(.01, Math.min(.5, gone) / .9); last = now;
  if (w !== goal) w = goal > w ? Math.min(goal, w + ease) : Math.max(goal, w - ease);
  if (running) { advance(dt * speed); const from = trace.findIndex(s => s[0] > t - SPAN); if (from > 200) trace = trace.slice(from); }
  draw(); if (seen && (running || w !== goal)) ask(); else last = 0;
}
function press(group, value) { root.querySelectorAll(`[data-${group}]`).forEach(b => b.setAttribute('aria-pressed', String(b.dataset[group] === String(value)))); }
root.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.heart) { goal = +b.dataset.heart; press('heart', goal); tell(); }
  if (b.dataset.speed) { speed = +b.dataset.speed; press('speed', b.dataset.speed); }
  if (b.dataset.names) { names = b.dataset.names; press('names', names); }
  if (b.id === 'hc-run') { running = !running; b.textContent = running ? 'Pause' : 'Play'; }
  ask();
});
new IntersectionObserver(q => { seen = q[q.length - 1].isIntersecting; if (seen) ask(); }).observe(root);
new ResizeObserver(ask).observe(root);
$('#hc-run').textContent = running ? 'Pause' : 'Play'; root.classList.add('ready'); tell(); advance(SPAN * 1.62); ask();
})();
