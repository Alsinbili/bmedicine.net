/* The PaceCircuit demo (29 Dec 2026): the app's model runs in the page (pacecircuit-engine.js); this file draws the monitor
   and the beating heart and works the controls. The heart pictures are whole BioRender figures with their credit. Nothing is
   loaded from elsewhere and nothing is saved. */
(() => {
const root = document.getElementById('pc-demo'), D = window.PACECIRCUIT_DATA, M = window.PACE_ENGINE;
if (!root || !D || !M) return;
const $ = s => root.querySelector(s), { Engine, DEVICES, usual, older, usesA, usesV, EVERY, KEEP } = M, TAU = Math.PI * 2, { min, max, sin, cos, round } = Math;
const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif', INK = { A: '#3378DB', V: '#CC2938', L: '#854DD1' }, GLOW = { A: '#6DB6FF', V: '#FF8A97', L: '#C9A2FF', ecg: '#3DF58B', bp: '#FF5C52', text: '#C8D3DE' }, DECIDES = ['TD', 'FD', 'CE', 'CD', 'CA', 'SV', 'EE', 'MS', 'SR', 'NR', 'UP', 'AAI', 'DDD'];
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };

// ---- the patient, the device and what is going on -----------------------------------------------------------------
let e, person, device, base, speed = 1, running = !matchMedia('(prefers-reduced-motion: reduce)').matches, chosen = null, names = true, log = [], said = 0, held = 0, tab = 'settings', result = '';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function start(id, dev, change, attackIn = 2500) {
  person = D.patients.find(p => p.id === id); device = dev; base = usual(dev); if (change) change(base); e = new Engine(person.heart, device, base); log = []; result = ''; chosen = null; held = 0; said = 0;
  e.run(9000); e.onmark = heard; e.startAttack(attackIn); if (!running) e.run(3000); loadScene(); tell(); panel();
}
function heard(m) {
  if (m.name === 'AR' || m.name === 'VR') return; const decides = DECIDES.includes(m.name), now = performance.now(); if (decides) { log.unshift({ ...m }); log.length = min(log.length, 12); if (tab === 'log') drawLog(); }
  if (chosen || (!decides && now < held) || (!decides && now - said < 2200)) return; if (decides) held = now + 7000; said = now; reason(m);
}
function reason(m) { const b = $('#pc-why'); b.replaceChildren(el('b', m.name), ` ${D.marks[m.name] || ''} ${m.why}`); b.dataset.side = ['AS', 'AP', 'AR'].includes(m.name) ? 'A' : DECIDES.includes(m.name) ? 'D' : 'V'; }
function program(k, v) { stopSpecial(); const old = { ...e.set }; base[k] = v; if (k === 'lowerRate') base.hysteresisRate = v; if (k === 'upperRate' && v < base.lowerRate) base.lowerRate = base.hysteresisRate = v; e.set = { ...base }; e.settingsChanged(old); }
function stopSpecial() { if (e.trial) endTest(); if (e.special) e.endMRI(base); }
function endTest() {
  const r = e.endTrial(base), lost = r.log.find(p => !p.took), chamber = r.atrial ? 'atrium' : 'ventricle';
  result = !lost ? `The ${chamber} answered down to ${r.log.length ? r.log[r.log.length - 1].volts.toFixed(2) : '2.00'} V.` : r.found ? `The ${chamber} stopped answering at ${lost.volts.toFixed(2)} V, so the threshold is ${r.found.toFixed(2)} V. Twice that, ${(2 * r.found).toFixed(2)} V, is a usual margin.` : `The ${chamber} did not answer at 2.00 V.`; if (tab === 'tests') panel();
}

// ---- the heart: the picture beats and lights up as the wave crosses it --------------------------------------------
const VERT = 'attribute vec2 a; varying vec2 u; void main() { u = vec2(a.x * .5 + .5, .5 - a.y * .5) * vec2(1000., 750.); gl_Position = vec4(a, 0., 1.); }';
const FRAG = `precision highp float; varying vec2 u; uniform sampler2D scene, over, map, wires; uniform vec3 atrial; uniform vec2 ventricular; uniform float node; uniform vec2 squeeze; uniform vec4 waveA, waveV, waveL; uniform vec3 tintA, tintV, tintL; uniform float quiver, quiverV, time;
vec3 shine(vec3 c, vec2 z) {
  float core = 0., halo = 0.;
  for (int i = 0; i < 17; i++) {
    float n = float(i), ring = i == 0 ? 0. : (i < 9 ? 5. : 10.), turn = n * .785398 + (i < 9 ? 0. : .39); vec3 m = texture2D(wires, z + ring * vec2(cos(turn), sin(turn)) / vec2(1000., 750.)).rgb;
    float t = m.r, xa = atrial.x - (atrial.z > .5 ? abs(.53 - t) : t), xv = ventricular.x - t, ga = xa < 0. ? 0. : atrial.y * exp(-xa * 1.1), gv = xv < 0. ? 0. : ventricular.y * exp(-xv * .75);
    float g = max(m.g * ga, m.b * max(gv, t < .055 ? node : 0.)); if (i == 0) core = g; else halo += g * (i < 9 ? .085 : .04);
  }
  return mix(mix(c, vec3(.98, .80, .22), clamp(halo * 1.1, 0., .8)), vec3(1.), clamp(core * 1.4, 0., 1.));
}
void main() {
  vec2 at = vec2(clamp(u.x / 1000., .001, .999) * .5, u.y / 750.); vec2 move = texture2D(map, at + vec2(.5, 0.)).rg;
  float shake = quiver * (sin(time * 41. + u.x * .11) + sin(time * 53. + u.y * .13)) * .12; vec2 ca = u.x < 250. ? vec2(125., 459.) : vec2(369., 377.), cv = vec2(323., 563.);
  vec2 q = u + (u - ca) * .085 * (squeeze.x + shake) * move.r + (u - cv) * vec2(.085, .10) * (squeeze.y + quiverV * (.30 + .16 * (sin(time * 37. + u.x * .06) + sin(time * 29. + u.y * .07)))) * move.g;
  vec2 z = q / vec2(1000., 750.); vec3 c = texture2D(scene, z).rgb; if (atrial.y + ventricular.y + node > 0.) c = shine(c, z); vec4 o = texture2D(over, z); c = o.rgb + c * (1. - o.a);
  vec2 tissue = texture2D(map, vec2(clamp(q.x / 1000., .001, .999) * .5, q.y / 750.)).rg;
  float da = distance(q, waveA.xy) - waveA.z, dv = distance(q, waveV.xy) - waveV.z, dl = distance(q, waveL.xy) - waveL.z;
  float ga = waveA.w * (da > 0. ? exp(-da * da / 260.) : .35 + .65 * exp(-da * da / 1500.)), gv = waveV.w * (dv > 0. ? exp(-dv * dv / 320.) : .35 + .65 * exp(-dv * dv / 2600.)), gl = waveL.w * (dl > 0. ? exp(-dl * dl / 320.) : .35 + .65 * exp(-dl * dl / 2600.));
  if (waveL.w > 0.) { if (dl > dv && waveV.w > 0.) gl *= exp(-(dl - dv) / 14.); else gv *= exp(-(dv - dl) / 14.); }
  float f = quiver * smoothstep(.35, 1., sin(u.x * .07 + time * 19.) * sin(u.y * .08 - time * 23.) + .35 * sin((u.x + u.y) * .05 + time * 31.)), fv = quiverV * smoothstep(.30, 1., sin(u.x * .045 + time * 17.) * sin(u.y * .05 - time * 21.) + .4 * sin((u.x - u.y) * .035 + time * 27.));
  vec3 light = tintA * max(ga, .8 * f) * tissue.r + tintV * max(gv, .85 * fv) * tissue.g + tintL * gl * tissue.g;
  c += light * .62 * (.55 + .9 * dot(c, vec3(.33))); gl_FragColor = vec4(min(c, vec3(1.)), 1.);
}`;
const heart = $('#pc-heart'), top = $('#pc-top'), over = document.createElement('canvas'), oc = over.getContext('2d'); over.width = 1000; over.height = 750;
let gl = null, U = {}, T = {}, pictures = {}, scene = null, lost = false;
function setUp() {
  try { gl = heart.getContext('webgl', { alpha: false, antialias: false }); } catch { gl = null; } if (!gl) return; const p = gl.createProgram();
  for (const [kind, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); gl = null; return; } gl.attachShader(p, s); }
  gl.linkProgram(p); gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  ['scene', 'over', 'map', 'wires'].forEach((n, i) => { T[n] = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, T[n]); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(n === 'scene' ? [255, 255, 255, 255] : [0, 0, 0, 0])); gl.uniform1i(gl.getUniformLocation(p, n), i); });
  for (const n of ['squeeze', 'waveA', 'waveV', 'waveL', 'tintA', 'tintV', 'tintL', 'quiver', 'quiverV', 'time', 'atrial', 'ventricular', 'node']) U[n] = gl.getUniformLocation(p, n); if (pictures.map) put('map', pictures.map); if (scene) put('scene', scene); loadWires();
}
function put(n, source) { if (!gl) return; gl.activeTexture(gl.TEXTURE0 + ['scene', 'over', 'map', 'wires'].indexOf(n)); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, n === 'over'); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); }
const picture = (n, then) => { if (pictures[n]) return then(pictures[n]); const i = new Image(); i.onload = () => { pictures[n] = i; then(i); }; i.src = root.dataset.img + n + '.png'; };
function loadScene() { loadWires(); const n = 'heart-' + DEVICES[device].picture, want = device; picture(n, i => { if (device === want) { scene = i; put('scene', i); ask(); } }); }
function loadWires() { if (!e) return; const n = e.heart.leftBlock ? 'wires-noleft' : 'wires'; picture(n, i => { if (n === (e.heart.leftBlock ? 'wires-noleft' : 'wires')) { put('wires', i); ask(); } }); }
heart.addEventListener('webglcontextlost', ev => { ev.preventDefault(); lost = true; }); heart.addEventListener('webglcontextrestored', () => { lost = false; setUp(); ask(); });

const SINUS = [93, 421], NODE = [174, 460], TIP = [333, 671], SITE = { left: [428, 655], right: [205, 640], outflow: [251, 440] };
const measured = new Map();
function trim(p, f) { let m = measured.get(p); if (!m) { m = [0]; for (let i = 1; i < p.length; i++) m.push(m[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); measured.set(p, m); } const L = m[m.length - 1] * f, o = [p[0]]; for (let i = 1; i < p.length; i++) { if (m[i] <= L) { o.push(p[i]); continue; } const k = (L - m[i - 1]) / (m[i] - m[i - 1]); o.push([p[i - 1][0] + k * (p[i][0] - p[i - 1][0]), p[i - 1][1] + k * (p[i][1] - p[i - 1][1])]); break; } return o; }
function trace(c, p, col, w) { c.beginPath(); p.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q[0], q[1])); c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.stroke(); }
const disc = (c, p, r, fill, edge, w = 1.2) => { c.beginPath(); c.arc(p[0], p[1], r, 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } if (edge) { c.strokeStyle = edge; c.lineWidth = w; c.stroke(); } };
const lastOf = (a, f) => { for (let i = a.length - 1; i >= 0; i--) if (f(a[i])) return a[i]; return null; };
function squeeze(x, delay, rise, hold, fall) { const y = x - delay; if (y <= 0) return 0; if (y < rise) return sin(y / rise * Math.PI / 2); if (y < rise + hold) return 1; const z = (y - rise - hold) / fall; return z >= 1 ? 0 : (1 + cos(z * Math.PI)) / 2; }

// where the impulse is in the conduction system, with the app's times
function impulse() {
  const a = e.t - e.lastA, v = e.t - e.lastV, h = e.heart, o = { a: [0, 0, 0], v: [0, 0], node: 0, stopped: false };
  if (!h.fibrillation) { if (['sinus', 'extra', 'backward'].includes(e.lastAKind) && a < 500) o.a = [a / 110, 1, e.lastAKind === 'backward' ? 1 : 0]; if (!e.blocked && h.pr !== null && e.lastAKind !== 'backward' && a > 55 && v > a && a < 700) o.node = 1; o.stopped = h.pr === null || (e.blocked && e.lastAKind !== 'backward' && a > 55); }
  if (e.lastVKind === 'conducted' && v < 500) o.v = [v / 75, 1]; return o;
}
function drawExtras(c, now) {
  const bar = (p, q) => { trace(c, [p, q], '#fff', 9); trace(c, [p, q], '#A33040', 5.5); }; if (e.heart.leftBlock) bar([321, 594], [341, 579]); if (now.stopped) bar([204, 477], [208, 447]);
  const k = e.heart.attack; if (!k || k.kind !== 'vt') return; const [x, y] = SITE[k.site] || SITE.left; c.fillStyle = 'rgba(224,214,199,.75)'; c.beginPath(); c.ellipse(x, y, 27, 14, 0, 0, TAU); c.fill(); if (e.attack?.kind !== 'vt') return;
  const v = lastTwo(), f = min(1, (e.t - e.lastV) / v) * TAU, arc = (a, b, col, w) => { c.beginPath(); c.ellipse(x, y, 46, 31, 0, a, b); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.stroke(); };
  arc(0, TAU, 'rgba(0,0,0,.4)', 6); arc(f - 1.9, f, 'rgba(250,204,56,.35)', 9); arc(f - 1, f, 'rgba(250,204,56,.7)', 6); arc(f - .3, f, '#fff', 5);
}
const lastTwo = () => { const b = e.beats.filter(b => b.v).slice(-2); return b.length > 1 ? max(200, b[1].t - b[0].t) : 400; };
function drawLeads(c) {
  const ways = D.leads[DEVICES[device].picture], crt = !!DEVICES[device].l; if (!ways) return;
  const pulse = (line, x, ok) => { const f = 1 - x / 320, r = 8 + 26 * x / 320; trace(c, line, `rgba(255,255,255,${.9 * f})`, 3); trace(c, line, `rgba(255,214,10,${.35 * f})`, 12); disc(c, line[line.length - 1], r, null, ok ? `rgba(255,214,10,${f})` : `rgba(142,142,147,${f})`, 4); };
  for (const [k, line] of Object.entries(ways)) {
    if (k === 'L' || (k === 'V' && crt)) { const s = lastOf(e.wave.spikes, s => s.lead === k); if (s && e.t - s.t < 320) { const b = lastOf(e.beats, b => b.v)?.sides; pulse(line, e.t - s.t, b ? (k === 'L' ? b.left : b.right) !== null : k === 'V'); continue; } } if (k === 'L') continue;
    const m = lastOf(e.marks, m => !(crt && m.name === 'VP') && (k === 'A' ? ['AP', 'AS'] : ['VP', 'VS', 'TS', 'FS', 'TP']).includes(m.name)); if (!m || e.t - m.t >= 320) continue; const x = e.t - m.t;
    if (['AP', 'VP', 'TP'].includes(m.name)) pulse(line, x, m.captured); else { const q = trim(line, max(.02, 1 - min(1, x / 200))).pop(); disc(c, q, 17, INK[k] + '59'); disc(c, q, 10, INK[k]); disc(c, q, 5, '#fff'); }
  }
  if (e.faults.V === 'broken' && ways.V) { const q = trim(ways.V, .16).pop(); disc(c, q, 11, '#fff', '#CC2938', 3); trace(c, [[q[0] - 5, q[1] - 5], [q[0] + 5, q[1] + 5]], '#CC2938', 3); trace(c, [[q[0] - 5, q[1] + 5], [q[0] + 5, q[1] - 5]], '#CC2938', 3); }
}
function fit(canvas, d = min(2.5, devicePixelRatio || 1)) { const W = min(2400, canvas.clientWidth), H = min(1800, canvas.clientHeight), w = round(W * d), h = round(H * d); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } return [W, H, d]; }
function drawHeart() {
  const now = impulse(); oc.clearRect(0, 0, 1000, 750); drawExtras(oc, now); drawLeads(oc);
  const a = e.t - e.lastA, v = e.t - e.lastV, fib = !!e.heart.fibrillation, vf = e.attack?.kind === 'vf', shock = e.shocks[e.shocks.length - 1], jolt = shock ? max(0, 1 - (e.t - shock.t) / 450) : 0, S = [min(1, 1), 0], [W, H, d] = fit(heart); S[0] = fib ? 0 : squeeze(a, 20, 90, 20, 130); S[1] = vf ? 0 : squeeze(v, 35, 150, 90, 190);
  if (gl && !lost) {
    const s = lastOf(e.beats, b => b.v)?.sides, own = [1, .8, .3], glow = (x, life) => x < 0 || x > life ? 0 : Math.pow(1 - x / life, 1.3), site = SITE[e.heart.attack?.site] || SITE.left, tip = D.leads[DEVICES[device].picture]?.L?.slice(-1)[0] || [481, 614];
    const fromA = { paced: [185, 427], backward: NODE, flutter: [120, 490] }[e.lastAKind] || SINUS, fromV = { paced: TIP, extra: [437, 495], escape: [330, 612], tachycardia: site, fibrillating: site }[e.lastVKind] || [312, 577], mine = s ? (s.right !== null ? s.right <= (s.own ?? 9999) : s.own === null) : null, begun = s ? min(s.right ?? 9999, s.own ?? 9999) : 0;
    const fast = s ? (s.block || s.own === null || mine ? 1.4 : 3) : e.lastVKind === 'conducted' && !e.heart.wide ? 3 : 1.7, from = !s ? fromV : mine ? TIP : [312, 577], x = v - begun, y = s && s.left !== null ? v - s.left : -1;
    put('over', over); gl.viewport(0, 0, heart.width, heart.height); gl.uniform2f(U.squeeze, S[0], S[1]); gl.uniform4f(U.waveA, ...fromA, a * 3.4, fib ? 0 : glow(a, 230)); gl.uniform4f(U.waveV, ...from, jolt > 0 ? 900 : x * fast, vf ? 0 : max(jolt, glow(x, 360))); gl.uniform4f(U.waveL, ...tip, y * 1.4, glow(y, 360)); gl.uniform3f(U.atrial, ...now.a); gl.uniform2f(U.ventricular, ...now.v); gl.uniform1f(U.node, now.node);
    gl.uniform3f(U.tintA, ...(e.lastAKind === 'paced' ? [.45, .72, 1] : own)); gl.uniform3f(U.tintV, ...((mine ?? e.lastVKind === 'paced') ? [1, .55, .75] : own)); gl.uniform3f(U.tintL, .72, .5, 1); gl.uniform1f(U.quiver, fib ? 1 : 0); gl.uniform1f(U.quiverV, vf ? 1 : 0); gl.uniform1f(U.time, e.t % 100000 / 1000); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  } else if (!gl) { const c = heart.getContext('2d'); if (c) { c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, heart.width, heart.height); if (scene) c.drawImage(scene, 0, 0, heart.width, heart.height); c.drawImage(over, 0, 0, heart.width, heart.height); } }
  // names, the shock and the charge lie over the picture and do not move
  const [w, h, dd] = fit(top), c = top.getContext('2d'), k = w / 1000, small = w < 520; c.setTransform(dd, 0, 0, dd, 0, 0); c.clearRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle';
  const tag = (s, x, y, size, back = 'rgba(0,0,0,.55)', ink = '#fff') => { c.font = `600 ${size}px ${FONT}`; const l = c.measureText(s).width + 12, X = min(w - l / 2 - 2, max(l / 2 + 2, x * k)); c.beginPath(); c.roundRect(X - l / 2, y * k - size * .75, l, size * 1.5, size * .75); c.fillStyle = back; c.fill(); c.fillStyle = ink; c.fillText(s, X, y * k + .5); };
  if (jolt > 0 && D.leads[DEVICES[device].picture]?.V) { c.lineCap = 'round'; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(270 * k, 600 * k); for (let j = 1; j <= 7; j++) c.lineTo((270 + 435 * j / 7) * k, (600 - 300 * j / 7 + (j < 7 ? 34 * sin(i * 2.3 + j * 1.9 + e.t / 23) : 0)) * k); c.strokeStyle = `rgba(255,190,40,${jolt * .8})`; c.lineWidth = 5 * k + 1; c.stroke(); } }
  const G = DEVICES[device], size = small ? 10.5 : max(11.5, 14.5 * k); if (names) { const n = [['Sinus node', 62, 392], ['AV node', 232, 488], ['Right ventricle', 262, 622], ['Left ventricle', 388, 572]]; if (!small) n.push(['Right atrium', 104, 545], ['Left atrium', 384, 398], ['Superior vena cava', 90, 150], ['Aorta', 246, 208]); if (device !== 'none') n.push([G.icd ? 'Defibrillator' : 'Pacemaker', 775, G.icd ? 318 : 306]); if (G.l) n.push(['Left lead', 562, 540]); if (G.l && !small) n.push(['Coronary sinus', 390, 472]); if (G.icd && !small) n.push(['Shock coil', 98, 612]); if (e.heart.attack?.kind === 'vt') n.push(['Scar', 505, 690]); for (const [s, x, y] of n) tag(s, x, y, size); }
  if (e.icd.charging && G.icd) tag(`Charging ${Math.floor(e.icd.stored)} J`, 775, 470, size + 3, '#FF9F0A', '#1A1A1A'); if (e.magnet) tag('Magnet over the device', 775, 510, size + 1, '#303F4E'); if (e.special) tag('MRI mode', 775, 510, size + 1, '#303F4E');
}

// ---- the tracings ------------------------------------------------------------------------------------------------
const strip = $('#pc-strip'); let where = [];
function drawStrip() {
  const [W, H, d] = fit(strip), c = strip.getContext('2d'), small = W < 560, SPAN = small ? 4500 : 8000, L = small ? 62 : 92, now = e.t, x = t => L + (t - now + SPAN) / SPAN * (W - L - 8), m = e.set.mode, G = DEVICES[device], on = device !== 'none', fs = small ? 10.5 : 12; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
  const rows = e.twoSided ? [['one', 1.2], ['ecg', 1.2], ['vOne', 1.2]] : [['ecg', 1.7]]; if (on && usesA(m)) rows.push(['atrial', .75]); if (on && usesV(m)) { rows.push(['ventricular', .85]); if (G.l) rows.push(['left', .75]); } if (on) rows.push(['marks', .85], ['spans', 1]); rows.push(['arterial', 1]);
  const total = rows.reduce((a, r) => a + r[1], 0); let y = 0; c.lineCap = 'butt'; for (let t = Math.ceil((now - SPAN) / 200) * 200; t <= now; t += 200) { const s = t % 1000 === 0; c.beginPath(); c.moveTo(x(t), 0); c.lineTo(x(t), H); c.strokeStyle = `rgba(130,170,205,${s ? .26 : .10})`; c.lineWidth = s ? .9 : .6; c.stroke(); }
  const text = (s, X, Y, col, align = 'left', size = fs, weight = 600) => { c.font = `${weight} ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, X, Y); };
  for (const [row, share] of rows) {
    const h = H * share / total, mid = y + h / 2;
    const plot = (data, zero, gain, col, w) => { const n = SPAN / EVERY, newest = Math.floor(e.t / EVERY) * EVERY; c.beginPath(); let first = true; for (let i = n; i >= 1; i--) { const X = x(newest - (i - 1) * EVERY); if (X < L) continue; const Y = zero - data[(e.wave.head - i + KEEP) % KEEP] * gain; if (first) c.moveTo(X, Y); else c.lineTo(X, Y); first = false; } c.strokeStyle = col; c.lineWidth = w; c.lineJoin = 'round'; c.stroke(); };
    const spikes = (lead, zero, up, down) => { for (const s of e.wave.spikes) { if (lead && s.lead !== lead) continue; const X = x(s.t); if (X < L) continue; const f = .35 + .65 * min(1, s.volts / 2.5); c.beginPath(); c.moveTo(X, zero + down * f); c.lineTo(X, zero - up * f * (!lead && s.toCan ? 1.7 : 1)); c.strokeStyle = GLOW[s.lead]; c.lineWidth = 1.6; c.stroke(); } };
    if (row === 'ecg' || row === 'one' || row === 'vOne') { const z = y + h * { ecg: .60, one: .52, vOne: .48 }[row]; plot(e.wave[row], z, h * .36, GLOW.ecg, 2); spikes(null, z, h * .32, h * .06); text({ ecg: 'II', one: 'I', vOne: 'V1' }[row] && (small ? 'Lead ' : 'ECG lead ') + { ecg: 'II', one: 'I', vOne: 'V1' }[row], 4, mid, GLOW.ecg); }
    else if (row === 'atrial') { plot(e.wave.atrial, mid, h * .42, GLOW.A, 1.3); spikes('A', mid, h * .44, h * .44); text(small ? 'Atrium' : 'Atrial lead', 4, mid, GLOW.A); }
    else if (row === 'ventricular') { plot(e.wave.ventricular, mid, h * .42, GLOW.V, 1.3); spikes('V', mid, h * .44, h * .44); text(G.l ? 'Right lead' : small ? 'Ventricle' : 'Ventr. lead', 4, mid, GLOW.V); }
    else if (row === 'left') { plot(e.wave.left, mid, h * .42, GLOW.L, 1.3); spikes('L', mid, h * .44, h * .44); text('Left lead', 4, mid, GLOW.L); }
    else if (row === 'marks') { text('Markers', 4, mid, GLOW.text); where = [y, h]; marks(c, x, L, y, h, text, small); }
    else if (row === 'spans') { text('Timers', 4, mid, GLOW.text); for (const s of e.spans) { const a = max(L, x(s.start)), b = x(min(now, s.end)); if (b <= a) continue; const [r, col, name] = { wait: [0, '#8793A0', usesA(m) && m !== 'AAI' ? 'Wait, then atrial pulse' : 'Wait for a beat'], av: [1, '#6BA1ED', 'AV'], pvarp: [1, '#F2AD38', m === 'AAI' ? 'Refractory' : 'PVARP'], refractory: [2, '#E08085', 'VRP'] }[s.kind], Y = y + h * (.06 + .31 * r); c.beginPath(); c.roundRect(a, Y, b - a, h * .26, 2.5); c.fillStyle = col; c.fill(); if (b - a > name.length * 5.6 + 2 && h * .26 > 9) text(name, (a + b) / 2, Y + h * .135, '#1A1A1A', 'center', 9.5, 500); } }
    else { const f = h * .9 / 150, z = y + h * .95; plot(e.wave.arterial, z, f, GLOW.bp, 2); text(small ? 'BP' : 'Pressure', 4, mid, GLOW.bp); for (const v of [40, 80, 120]) text(String(v), L - 4, z - v * f, '#93A1AF', 'right', 9.5, 400); }
    y += h; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.strokeStyle = 'rgba(160,190,215,.16)'; c.lineWidth = .7; c.stroke();
  }
  const upright = (t, col, w, dash) => { const X = x(t); if (X < L) return; c.beginPath(); c.moveTo(X, 0); c.lineTo(X, H); c.strokeStyle = col; c.lineWidth = w; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]); }; for (const s of e.shocks) upright(s.t, 'rgba(255,149,0,.85)', 3); if (chosen) upright(chosen.t, '#FFC24D', 1.5, [5, 3]);
  if (e.trial) e.trial.log.forEach((p, i) => { if (i % 3 === 0 && x(p.t) > L) text(p.volts.toFixed(2) + ' V', x(p.t), 9, '#FFC24D', 'left', 12, 700); }); strip.at = { x, L };
}
function marks(c, x, L, y, h, text, small) {
  const A = n => ['AS', 'AP', 'AR'].includes(n), main = e.marks.filter(m => !DECIDES.includes(m.name) && m.name !== 'AR' && m.name !== 'VR'), before = {}, fs = small ? 10 : 11.5;
  for (const m of e.marks) {
    if (DECIDES.includes(m.name)) continue; const up = A(m.name), X = x(m.t), r = m.name === 'AR' || m.name === 'VR', col = up ? GLOW.A : GLOW.V, Y = up ? y + h * .19 : y + h * .82; c.globalAlpha = r ? .6 : 1;
    if (X > L) { c.beginPath(); c.moveTo(X, y + h / 2); c.lineTo(X, up ? y + h * .36 : y + h * .64); c.strokeStyle = col; c.lineWidth = 1.4; c.stroke(); if (!r || !main.some(n => A(n.name) === up && Math.abs(x(n.t) - X) < 17)) text(m.name, X, Y, col, 'center', r ? 9.5 : fs, r ? 400 : 700); } c.globalAlpha = 1; if (r) continue;
    if (!up || !usesV(e.set.mode)) { const b = before[up]; if (b !== undefined) { const mid = (x(b) + X) / 2; if (mid > L + 14 && X - x(b) > 58) text(String(m.t - b), mid, Y, '#93A1AF', 'center', 10, 400); } } before[up] = m.t;
  }
  let edge = 0; for (const m of e.marks) { if (!DECIDES.includes(m.name)) continue; const X = x(m.t); if (X < L + 10) continue; const at = max(X, edge + 14), w = m.name.length > 2 ? 32 : 25; edge = at + w / 2; c.beginPath(); c.roundRect(at - w / 2, y + h * .04, w, 15, 4); c.fillStyle = m.name === 'CD' || m.name === 'FD' ? '#B3202A' : m.name === 'MS' || m.name === 'SR' ? '#2B66BD' : m.name === 'TD' || m.name === 'CE' ? '#A85F00' : '#2F6B45'; c.fill(); text(m.name, at, y + h * .04 + 8, '#fff', 'center', 10.5, 700); }
}
strip.addEventListener('click', ev => {
  if (!strip.at) return; const X = ev.clientX - strip.getBoundingClientRect().left; let best = null, far = 26; for (const m of e.marks) { const X0 = strip.at.x(m.t), d = Math.abs(X0 - X) - (DECIDES.includes(m.name) ? 6 : 0); if (X0 > strip.at.L && d < far) { far = d; best = m; } }
  chosen = best; if (best) { reason(best); if (running) go(false); } ask();
});

// ---- the panel beside the heart -----------------------------------------------------------------------------------
const per = v => `${v} /min`, ms = v => `${v} ms`, volt = v => `${(+v).toFixed(2)} V`, mv = v => `${(+v).toFixed(1)} mV`;
function dials() {
  const G = DEVICES[device], a = usesA(base.mode), v = usesV(base.mode), o = [['lowerRate', 'Lowest rate', 30, 120, 5, per]];
  if (a && v) o.push(['upperRate', 'Upper rate', 90, 180, 5, per], ['pacedAV', 'AV delay after a paced P', 80, 300, 10, ms], ['sensedAV', 'AV delay after a sensed P', 60, 300, 10, ms], ['pvarp', 'PVARP (atrial refractory time)', 150, 400, 10, ms]);
  if (a) o.push(['atrialOutput', 'Atrial output', .25, 5, .25, volt], ['atrialSensitivity', 'Atrial sensitivity', .2, 4, .1, mv]); if (v) o.push(['ventricularOutput', G.l ? 'Right output' : 'Ventricular output', .25, 5, .25, volt], ['ventricularSensitivity', 'Ventricular sensitivity', G.icd ? .3 : .5, G.icd ? 2 : 12, G.icd ? .1 : .5, mv]); if (G.l && v) o.push(['leftOutput', 'Left output', .25, 5, .25, volt], ['leftFirst', 'Left before right', -80, 80, 10, ms]);
  if (G.icd) o.push(['vfRate', 'VF zone from', 180, 250, 5, per], ['vfNeed', 'VF beats to count', 12, 60, 6, x => x], ['vtRate', 'VT zone from', 110, 175, 5, per], ['vtNeed', 'VT beats to count', 8, 60, 4, x => x], ['atpBursts', 'Pacing bursts for VT', 0, 6, 1, x => x], ['atpPercent', 'Pacing interval', 70, 97, 1, x => x + '% of the VT'], ['firstShock', 'First shock', 5, 35, 5, x => x + ' J']); return o;
}
function toggles() { const G = DEVICES[device], a = usesA(base.mode), v = usesV(base.mode), o = [['rateResponse', 'Rate response']]; if (base.mode === 'DDD') { o.push(['modeSwitch', 'Mode switch']); if (!G.l) o.push(['avoidPacing', 'Avoid ventricular pacing']); } if (a && v) o.push(['safetyPacing', 'Safety pacing']); if (G.icd) { o.push(['vtOn', 'VT zone'], ['stability', 'Check regularity'], ['morphology', 'Compare shape']); if (G.a) o.push(['compareAV', 'Compare A and V']); } return o; }
const button = (text, act, on, off) => { const b = el('button', text); b.type = 'button'; if (on !== undefined) b.setAttribute('aria-pressed', String(!!on)); if (off) b.disabled = true; b.addEventListener('click', () => { act(); ask(); }); return b; };
function keys() {
  const K = $('#pc-keys'), at = K.contains(document.activeElement) ? document.activeElement.textContent : null, k = e.heart.attack, again = f => () => { f(); go(true); panel(); }; K.replaceChildren(button('Extra beat', again(() => e.extraBeat())));
  if (k) K.append(button(k.button.toLowerCase().replace(/^./, x => x.toUpperCase()).replace(/\b(vt|vf|af)\b/gi, x => x.toUpperCase()), again(() => e.startAttack()))); K.append(button('Exercise', again(() => { e.exercise = e.exercise ? 0 : 1; }), e.exercise > 0));
  if (device !== 'none') { K.append(button('Magnet', again(() => { stopSpecial(); e.magnet = !e.magnet; }), e.magnet), button('MRI mode', again(() => { if (e.trial) endTest(); if (e.special) e.endMRI(base); else e.beginMRI(); }), !!e.special), button('Diathermy', again(() => { if (e.trial) endTest(); e.outside = e.outside ? null : 'diathermy'; }), !!e.outside)); if (DEVICES[device].v) K.append(button('Broken lead', again(() => { if (e.trial) endTest(); e.harm('V', e.faults.V === 'broken' ? 'sound' : 'broken'); }), e.faults.V === 'broken')); }
  if (at) [...K.children].find(b => b.textContent === at)?.focus();
}
function panel() {
  keys();
  const P = $('#pc-panel'), G = DEVICES[device], keep = P.contains(document.activeElement) ? document.activeElement.textContent : null; root.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === tab))); P.replaceChildren();
  if (tab === 'settings') {
    if (device === 'none') { P.append(el('p', 'There is no device. Choose one above, or press one of the examples.', 'pc-note')); return; }
    if (G.modes.length > 1) { const s = el('div', undefined, 'hc-seg pc-modes'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', 'Mode'); for (const m of G.modes) s.append(button(m, () => { program('mode', m); panel(); }, base.mode === m)); P.append(s); } else P.append(el('p', `Mode ${base.mode}`, 'pc-note'));
    const rack = el('div', undefined, 'pc-dials'); P.append(rack); for (const [k, name, lo, hi, step, f] of dials()) { const l = el('label', undefined, 'pc-dial'), out = el('output', f(base[k])), i = el('input'); Object.assign(i, { type: 'range', min: lo, max: hi, step }); i.value = base[k]; i.setAttribute('aria-valuetext', String(f(base[k]))); i.addEventListener('input', () => { program(k, +i.value); out.textContent = f(+i.value); i.setAttribute('aria-valuetext', out.textContent); ask(); }); const s = el('span', name); s.append(out); l.append(s, i); rack.append(l); }
    const t = el('div', undefined, 'pc-buttons'); for (const [k, name] of toggles()) t.append(button(name, () => { program(k, !base[k]); panel(); }, base[k])); P.append(t);
    const r = el('div', undefined, 'pc-buttons'); r.append(button('Usual settings', () => { reprogram(usual(device)); })); if (G.icd) r.append(button('Older settings (about 2000)', () => { reprogram(older(usual(device))); })); P.append(r);
  } else if (tab === 'tests') {
    const busy = e.attack || e.outside || e.magnet || e.special || device === 'none';
    if (device === 'none') P.append(el('p', 'There is no device to test. Choose one above.', 'pc-note')); else { P.append(el('p', 'Three pulses at each output, from 2 V downwards, until the heart stops answering.', 'pc-note')); const t = el('div', undefined, 'pc-buttons'), able = !e.heart.fibrillation && !e.heart.flutter; for (const [k, n] of [['v', 'Ventricle'], ['a', 'Atrium']]) if (G[k]) t.append(button(n, () => { stopSpecial(); result = 'The test is running. The device goes back to its own settings by itself.'; e.beginTrial(k === 'a'); go(true); panel(); }, undefined, busy || (k === 'a' && !able) || !!e.trial)); P.append(t); if (busy) P.append(el('p', 'Not possible during a fast rhythm, noise, a magnet or MRI mode.', 'pc-note')); }
    if (result) { const p = el('p', result, 'pc-result'); p.setAttribute('role', 'status'); P.append(p); }
  } else { P.append(el('p', DEVICES[device].icd ? '' : 'Decisions of the device appear here, newest first.', 'pc-note'), el('ol')); if (G.icd) P.firstChild.id = 'pc-state'; P.lastChild.id = 'pc-log'; drawLog(); }
  if (keep) [...P.querySelectorAll('button')].find(b => b.textContent === keep)?.focus();
}
function reprogram(s) { stopSpecial(); const old = { ...e.set }; base = s; e.set = { ...base }; e.settingsChanged(old); panel(); }
const clock = t => `${Math.floor(t / 60000)}:${String(Math.floor(t / 1000) % 60).padStart(2, '0')}`;
function drawLog() { const o = $('#pc-log'); if (!o) return; o.replaceChildren(...log.map(m => { const li = el('li'); li.append(el('b', `${clock(m.t)} ${m.name}`), ' ' + m.why); return li; })); if (!log.length) o.append(el('li', 'No decision so far.')); }
function tell() { $('#pc-patient').value = person.id; $('#pc-device').value = device; $('#pc-title').textContent = $('#pc-name').textContent = person.name; $('#pc-line').textContent = person.line; $('#pc-story').textContent = person.what; $('#pc-signs').replaceChildren(...person.look.map(s => el('li', s))); $('#pc-kind').textContent = D.devices[device][1]; $('#pc-why').textContent = device === 'none' ? 'No device: this is the heart on its own.' : 'The device is listening.'; delete $('#pc-why').dataset.side; }
let counted = 0;
function numbers(now) {
  if (now - counted < 400) return; counted = now; const v = e.beats.filter(b => b.v && b.t > max(e.t - 8000, e.shocks.length ? e.shocks[e.shocks.length - 1].t : 0)), vf = e.attack?.kind === 'vf', set = (id, s) => { const n = $(id); if (n.textContent !== s) n.textContent = s; }; set('#pc-rate', vf ? 'VF' : v.length > 1 ? String(round(60000 * (v.length - 1) / (v[v.length - 1].t - v[0].t))) : '0');
  let hi = 0, lo = 999; for (let i = 1; i <= 500; i++) { const p = e.wave.arterial[(e.wave.head - i + KEEP) % KEEP]; hi = max(hi, p); lo = min(lo, p); } set('#pc-bp', `${round(hi)}/${round(lo)}`); set('#pc-out', e.pressure.output.toFixed(1)); set('#pc-paced', device === 'none' ? 'none' : v.length ? `${round(100 * v.filter(b => b.kind === 'paced').length / v.length)}%` : '0%');
  const rate = v.length > 1 ? 60000 * (v.length - 1) / (v[v.length - 1].t - v[0].t) : 0, shock = e.shocks[e.shocks.length - 1], G = DEVICES[device], [word, level] = shock && e.t - shock.t < 4000 ? ['Shock given', 2] : e.icd.charging && G.icd ? [`Charging ${Math.floor(e.icd.stored)} J`, 2] : vf ? ['Ventricular fibrillation', 2] : e.attack?.kind === 'vt' ? ['Ventricular tachycardia', 2] : e.trial ? ['Threshold test', 1] : e.special ? ['MRI mode', 1] : e.magnet ? ['Magnet on the device', 1] : e.outside ? ['Outside noise', 1] : rate < 45 ? ['Rate low', 2] : rate > 150 ? ['Rate high', 2] : ['', 0]; set('#pc-alarm', word); $('#pc-alarm').dataset.level = level;
  const s = $('#pc-state'); if (s) s.textContent = e.icd.state + '.'; set('#pc-mode', e.special || (e.magnet && !DEVICES[device].icd) ? 'Paces without listening' : e.switched ? 'DDI (mode switch)' : device === 'none' ? 'No device' : base.mode);
}

// ---- examples -----------------------------------------------------------------------------------------------------
const TRY = [
  ['Complete block, no device', 'complete', 'none', null, 'The atria and the ventricles beat on their own. The ventricles manage about 35 a minute.'],
  ['The same with one lead', 'complete', 'ventricular', null, 'VVI brings the rate back. The atria are not followed, so the P waves drift through the beats.'],
  ['The same with two leads', 'complete', 'dual', null, 'DDD follows each P wave with a ventricular pulse. Compare the pressure with one lead.'],
  ['Output too low', 'complete', 'dual', s => { s.ventricularOutput = .5; }, 'The pulses are given, but the ventricle does not answer. Raise the ventricular output under Settings.'],
  ['A loop with itself', 'backward', 'dual', null, 'An extra beat travels back to the atria, the device follows it, and the loop goes on. Raise the PVARP to 300 ms to end it.', () => e.extraBeat()],
  ['Mode switch in flutter', 'flutter', 'dual', null, 'The device has noticed the flutter and no longer follows it: DDI at the lowest rate. Turn Mode switch off to see what following does, then on again.'],
  ['CRT in left bundle branch block', 'leftblock', 'crt', null, 'Both ventricles are paced together. Lower the left output to 0.5 V and watch leads I and V1.'],
  ['VT ended by pacing', 'vt', 'icdDual', null, 'The device counts the fast beats (TS), detects VT (TD) after about 13 seconds and paces a little faster than the circuit (TP).'],
  ['VF and the shock', 'vf', 'icd', null, 'Counting, charging, a check that it is still fast, then the shock (CD). It takes about 17 seconds, as the text of the markers explains.'],
  ['Treated in error', 'fastaf', 'icd', older, 'Fast atrial fibrillation with the settings of about the year 2000: after about 15 seconds the device takes it for VT and paces (TP). Press Usual settings to compare.']];
TRY.forEach((t, i) => { const b = button(t[0], () => { start(t[1], t[2], t[3]); if (t[5]) t[5](); $('#pc-tip').textContent = t[4]; mark(i); if (!running) go(true); }, false); b.dataset.try = i; $('#pc-try').append(b); });
function mark(i) { root.querySelectorAll('[data-try]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.try === i))); }
const people = $('#pc-patient'); for (const g of [...new Set(D.patients.map(p => p.group))]) { const o = document.createElement('optgroup'); o.label = g; D.patients.filter(p => p.group === g).forEach(p => { const x = el('option', p.name); x.value = p.id; o.append(x); }); people.append(o); }
for (const [k, d] of Object.entries(D.devices)) { const x = el('option', d[0]); x.value = k; $('#pc-device').append(x); }
const choose = () => { start(people.value, $('#pc-device').value); mark(-1); $('#pc-tip').textContent = 'Tap a marker on the tracing to stop it and read why the device wrote it.'; ask(); }; people.addEventListener('change', choose); $('#pc-device').addEventListener('change', choose);

// ---- running ------------------------------------------------------------------------------------------------------
let last = 0, seen = true, asked = false, carry = 0;
function go(on) { running = on; if (on) chosen = null; $('#pc-run').textContent = on ? 'Freeze' : 'Run'; ask(); }
const ask = () => { if (!asked) { asked = true; requestAnimationFrame(frame); } };
function frame(now) {
  asked = false; const dt = last ? min(60, now - last) : 16; last = now; if (running) { carry += dt * speed; const n = Math.floor(carry); carry -= n; const fast = !!e.attack; e.run(n); if (e.trial && (e.trialDone || e.trial.log.filter(p => !p.took).length >= 2)) endTest(); if (fast !== !!e.attack) panel(); }
  drawHeart(); drawStrip(); numbers(now); if (seen && running) ask(); else last = 0;
}
root.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return; const press = (k, v) => root.querySelectorAll(`[data-${k}]`).forEach(x => x.setAttribute('aria-pressed', String(x.dataset[k] === v)));
  if (b.dataset.speed) { speed = +b.dataset.speed; press('speed', b.dataset.speed); } if (b.dataset.tab) { tab = b.dataset.tab; panel(); } if (b.id === 'pc-run') go(!running); if (b.id === 'pc-names') { names = !names; b.setAttribute('aria-pressed', String(names)); } ask();
});
new IntersectionObserver(q => { seen = q[q.length - 1].isIntersecting; if (seen) ask(); }).observe(root); new ResizeObserver(ask).observe(root);
setUp(); picture('map', i => { put('map', i); ask(); }); root.classList.add('ready'); start('complete', 'dual'); mark(2); $('#pc-tip').textContent = TRY[2][4]; go(running);
root.demo = { get engine() { return e; }, get webgl() { return !!gl; } };
})();
