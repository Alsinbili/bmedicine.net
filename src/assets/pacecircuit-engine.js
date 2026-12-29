/* The model behind the PaceCircuit demo: the app's own heart and device, written again for the browser one millisecond at a
   time and checked against the app. Left out here: the capsule, the lead-free defibrillator, the leads at the heart's own
   wiring, and the device's memory. Simulated, for teaching only. */
(() => {
const { min, max, abs, exp, sin, cos, round, trunc, PI } = Math;
const EVERY = 4, KEEP = 3500, DEVICES = {
  none: { picture: 'none' }, ventricular: { picture: 'vvi', v: 1, modes: ['VVI'] }, atrial: { picture: 'aai', a: 1, modes: ['AAI'] }, dual: { picture: 'ddd', a: 1, v: 1, modes: ['DDD', 'DDI', 'VVI', 'AAI'] },
  icd: { picture: 'vviicd', v: 1, icd: 1, modes: ['VVI'] }, icdDual: { picture: 'dddicd', a: 1, v: 1, icd: 1, modes: ['DDD', 'DDI', 'VVI', 'AAI'] },
  crt: { picture: 'crtp', a: 1, v: 1, l: 1, modes: ['DDD', 'DDI', 'VVI', 'AAI'] }, crtd: { picture: 'crtd', a: 1, v: 1, l: 1, icd: 1, modes: ['DDD', 'DDI', 'VVI', 'AAI'] } };
const interval = r => round(60000 / max(1, r)), usesA = m => !!m && m !== 'VVI', usesV = m => !!m && m !== 'AAI', last = a => a[a.length - 1];
function usual(g) {
  const s = { mode: (DEVICES[g].modes || ['VVI'])[0], lowerRate: 60, upperRate: 120, hysteresisRate: 60, pacedAV: 200, sensedAV: 170, adaptiveAV: false, pvarp: 250, pvab: 150, pavb: 40, vrp: 250, noisePacing: true, leadSwitch: true, safetyPacing: true, atrialBased: false, modeSwitch: true,
    extraBeatResponse: false, avoidPacing: false, rateResponse: false, sensorRate: 120, atrialOutput: 2.5, ventricularOutput: 2.5, atrialSensitivity: .5, ventricularSensitivity: 2.5, atrialWidth: .4, ventricularWidth: .4, ventricles: 'Both', leftOutput: 2.5, leftWidth: .4, leftFirst: 0, leftTrigger: false,
    vfRate: 200, vfNeed: 30, vtOn: true, vtRate: 170, vtNeed: 30, morphology: true, stability: true, onset: false, compareAV: true, sensedBlank: 125, senseToCoil: false, atpBursts: 3, atpPulses: 8, atpPercent: 88, atpRamp: false, atpCharging: true, firstShock: 35 };
  const d = DEVICES[g]; if (g === 'atrial') s.pvarp = 330; if (d.l) { s.pacedAV = 150; s.sensedAV = 110; s.upperRate = 130; } if (d.icd) { s.ventricularSensitivity = .3; s.lowerRate = g === 'icd' ? 40 : 60; s.hysteresisRate = s.lowerRate; }
  return s;
}
const older = s => Object.assign(s, { vtOn: true, vtRate: 143, vtNeed: 8, vfNeed: 12, morphology: false, stability: false, onset: false, compareAV: false, atpCharging: false });
const least = (at, width, c = .3) => at * (1 + c / max(.05, width)) / (1 + c / .4);

/** The same random numbers as in the app. */
class Dice {
  constructor() { this.s = 0x9E3779B97F4A7C15n; }
  next() { const M = 0xFFFFFFFFFFFFFFFFn; this.s = (this.s + 0x9E3779B97F4A7C15n) & M; let z = this.s; z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & M; z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & M; z ^= z >> 31n; return Number(z >> 11n) / 9007199254740992; }
  pick(r) { return r[0] + trunc(this.next() * (r[1] - r[0] + 1)); }
}
const low = (...a) => { const x = a.filter(v => v !== null && v !== undefined); return x.length ? min(...x) : null; };

/** How the wave reached the two ventricles; times from the start of the beat. */
class Sides {
  constructor(o) { this.right = o.right; this.left = o.left; this.own = o.own; this.block = o.block; }
  copy() { return new Sides(this); }
  get fromRight() { return this.right === null ? null : this.right + 20; }
  get septum() { return low(this.fromRight, this.own); }
  get quick() { return this.block || this.own === null ? null : this.own + 15; }
  get shares() {
    const part = x => min(1, max(0, x)), q = this.quick, s = q === null ? this.septum : this.fromRight;
    if (q !== null) { const a = s === null ? 0 : part((q - s) / 120), b = this.left === null ? 0 : part((q - this.left) / 120); if (a + b < 1) return { septum: a, left: b, bundle: 1 - a - b }; }
    if (this.left === null) return { septum: s === null ? 0 : 1, left: 0, bundle: 0 }; if (s === null) return { septum: 0, left: 1, bundle: 0 };
    const x = part((this.left - s + 120) / 240); return { septum: x, left: 1 - x, bundle: 0 };
  }
  get start() { return low(this.right, this.left, this.own) ?? 0; }
  get atRight() { return low(this.right, this.own, this.left === null ? null : this.left + 120) ?? 0; }
  get atLeft() { const s = this.septum; return low(this.left, this.quick, s === null ? null : s + 120) ?? 0; }
  get end() { const p = this.shares, s = this.septum; if (p.bundle > 0) return max(this.quick ?? 0, this.start + 15, 0); if (p.left === 0) return (s ?? 0) + 120; if (p.septum === 0) return (this.left ?? 0) + 120 + (s === null ? 20 : 0); return (s ?? 0) + 120 * p.septum; }
  get width() { return 75 + .75 * (this.end - this.start); }
  pump(weak) { return 1 - (weak ? .22 : .07) * min(1, max(0, (this.end - this.start - 60) / 60)); }
}

// ---- the shapes of the tracings ----------------------------------------------------------------------------------
const g = (x, at, w) => { const d = (x - at) / w; return abs(d) > 5 ? 0 : exp(-d * d / 2); }, sharp = (x, w) => x < -40 || x > 80 ? 0 : g(x, 4, w * .55) - .75 * g(x, 4 + w * 1.5, w * .7);
const P = { sinus: x => .15 * g(x, 45, 20), extra: x => .11 * g(x, 42, 16) - .03 * g(x, 80, 12), paced: x => .12 * g(x, 58, 22), backward: x => -.16 * g(x, 40, 20), flutter: x => -.20 * g(x, 85, 42) + .07 * g(x, 175, 24), fibrillating: () => 0 };
const narrowQRS = x => -.07 * g(x, 14, 5) + 1.05 * g(x, 36, 9) - .20 * g(x, 58, 8) + .27 * g(x, 285, 42);
function qrs(k, x, share, wide) {
  switch (k) {
    case 'conducted': return wide ? .75 * g(x, 40, 15) + .55 * g(x, 78, 19) - .24 * g(x, 300, 50) : narrowQRS(x);
    case 'paced': return share * (.12 * g(x, 18, 9) - .95 * g(x, 74, 25) - .25 * g(x, 118, 18) + .38 * g(x, 320, 55)) + (1 - share) * narrowQRS(x);
    case 'escape': return .65 * g(x, 48, 19) + .25 * g(x, 92, 18) - .30 * g(x, 310, 55);
    case 'tachycardia': return 1.15 * g(x, 78, 32) - .85 * g(x, 205, 48);
    case 'extra': return 1.45 * g(x, 66, 26) - .42 * g(x, 128, 22) - .46 * g(x, 315, 55);
  } return 0;
}
const narrowO = x => [.75 * g(x, 36, 9) - .08 * g(x, 14, 5) + .2 * g(x, 285, 42), .22 * g(x, 18, 6) - .9 * g(x, 42, 9) + .06 * g(x, 285, 42)], blockO = x => [.9 * g(x, 75, 32) - .25 * g(x, 310, 50), .10 * g(x, 14, 7) - 1.05 * g(x, 78, 32) + .33 * g(x, 310, 50)];
function others(k, x, share, wide) {
  switch (k) {
    case 'conducted': return wide ? blockO(x) : narrowO(x);
    case 'paced': { const a = blockO(x), b = narrowO(x); return [share * a[0] + (1 - share) * b[0], share * a[1] + (1 - share) * b[1]]; }
    case 'escape': return [.5 * g(x, 60, 24) - .2 * g(x, 310, 55), -.6 * g(x, 65, 24) + .2 * g(x, 310, 55)];
    case 'tachycardia': return [-.8 * g(x, 78, 32) + .4 * g(x, 205, 48), .9 * g(x, 78, 32) - .5 * g(x, 205, 48)];
    case 'extra': return [-.7 * g(x, 70, 26) + .25 * g(x, 315, 55), g(x, 68, 26) - .35 * g(x, 315, 55)];
  } return [0, 0];
}
function leads(s, x) {
  const p = s.shares, part = (from, long) => g(x, from + 18 + long / 2, 10 + long * .2); let one = 0, two = 0, v1 = 0;
  if (p.bundle > 0) { const y = x - (s.own ?? 0), q = p.bundle, n = narrowO(y); one += q * n[0]; two += q * narrowQRS(y); v1 += q * n[1]; }
  if (p.septum > 0) { const paced = s.right !== null && s.right + 20 <= (s.own ?? 9999), from = paced ? s.right + 20 : s.own ?? 0, w = part(from, 120 * p.septum), t = g(x, from + 300, 50); one += p.septum * (.95 * w - .26 * t); v1 += p.septum * (.10 * g(x, from + 8, 7) - 1.05 * w + .34 * t); two += p.septum * ((paced ? -.95 : .85) * w + (paced ? .36 : -.24) * t); }
  if (p.left > 0 && s.left !== null) { const w = part(s.left, 120 * p.left), t = g(x, s.left + 310, 50); one += p.left * (-1.15 * w + .3 * t); v1 += p.left * (1.35 * w - .3 * t); two += p.left * (-.35 * w + .15 * t); }
  return [one, two, v1];
}
class Tracings {
  constructor() { for (const k of ['ecg', 'atrial', 'ventricular', 'one', 'vOne', 'left']) this[k] = new Float32Array(KEEP); this.arterial = new Float32Array(KEEP).fill(92); this.head = 0; this.spikes = []; this.crackles = []; this.jolts = []; }
  spike(t, lead, volts, toCan = false) { this.spikes.push({ t, lead, volts, toCan }); if (this.spikes.length > 80) this.spikes.splice(0, 20); }
  crackle(t, size, lead = 'V') { this.crackles.push({ t, size, lead }); if (this.crackles.length > 120) this.crackles.splice(0, 40); }
  sample(t, e, h, chaos, tWave, coil, outside, leftSignal, pressure) {
    let ii = 0, a = 0, v = 0, i = 0, c1 = 0, l = 0;
    for (let n = e.beats.length - 1; n >= 0; n--) {
      const b = e.beats[n], x = t - b.t; if (x > 900) break; const k = b.kind;
      if (!b.v) { const p = P[k](x); ii += p; i += p * (k === 'backward' ? -.4 : .6); c1 += p * .5; a += sharp(x, 8) * h.pWave / 3; continue; }
      let xv = x; const s = b.sides;
      if (s) { const w = leads(s, x); i += w[0]; ii += w[1]; c1 += w[2]; xv = x - s.atRight; l += sharp(x - s.atLeft, 12) * .9 * leftSignal; }
      else { ii += qrs(k, x, b.paced, h.wide); const w = others(k, x, b.paced, h.wide); i += w[0]; c1 += w[1]; l += sharp(x - (k === 'conducted' ? 15 : k === 'extra' || k === 'tachycardia' ? 0 : 100), 12) * .9 * b.size * leftSignal; }
      v += sharp(xv, 11) * b.size * (coil ? h.coilR : h.rWave) / 10 + (k === 'fibrillating' ? 0 : g(x, 290, 45) * tWave / 10);
      if (h.secondHump && k !== 'paced') v += sharp(x - h.secondHump.delay, 9) * h.secondHump.size / 10;
      a += sharp(x - (k === 'paced' ? h.farR.pacedDelay : h.farR.delay), 14) * h.farR.size / 3;
    }
    const s = t / 1000;
    if (h.fibrillation) { c1 += .05 * sin(s * 40.2) + .04 * sin(s * 53 + 1); ii += .045 * sin(s * 39) + .035 * sin(s * 51.3 + 1) + .025 * sin(s * 27.7 + 2); a += (.30 * sin(s * 41) + .22 * sin(s * 57 + 1) + .16 * sin(s * 83 + 2)) * (.7 + .3 * sin(s * 5.1)); }
    if (chaos) { i += .25 * sin(s * 33) + .15 * sin(s * 46 + 1); c1 += .3 * sin(s * 29 + 2) + .18 * sin(s * 41); l += .4 * sin(s * 37 + 1); ii += (.34 * sin(s * 31 + 1.3 * sin(s * 2.1)) + .22 * sin(s * 44.7 + 2) + .13 * sin(s * 20.3 + 1)) * (.75 + .35 * sin(s * 1.7)); }
    for (let n = this.crackles.length - 1; n >= 0; n--) { const c = this.crackles[n], x = t - c.t; if (x > 90) break; if (c.lead === 'V') v += sharp(x, 5) * c.size / 8; else a += sharp(x, 5) * c.size / 3; }
    if (outside === 'diathermy' || outside === 'scanner') { const n = (outside === 'diathermy' ? .42 : .14) * sin(t * 1.9 + 2 * sin(t * .37)) * (.6 + .4 * sin(t * .013)); ii += n; i += n; c1 += n; }
    const j = last(this.jolts); if (j !== undefined && t - j < 900) { const x = t - j; ii += 1.5 * exp(-x / 160); i += 1.2 * exp(-x / 160); c1 += exp(-x / 160); v += 1.2 * exp(-x / 120); }
    const n = this.head; this.one[n] = i; this.vOne[n] = c1; this.left[n] = l; this.ecg[n] = ii; this.atrial[n] = a; this.ventricular[n] = v; this.arterial[n] = pressure; this.head = (n + 1) % KEEP;
  }
}

/** Blood pressure, kept simple: each beat ejects what had time to fill, the vessels let it run off. */
class Pressure {
  constructor() { this.now = 92; this.output = 5; this.mean = 92; this.ejecting = null; this.strokes = []; this.closed = 0; this.lastEject = -9999; this.pumped = 1; }
  atrium(t) { const c = t - this.lastEject < 330 && t - this.lastEject > 20; this.closed += ((c ? 1 : 0) - this.closed) * .12; }
  ventricle(t, rr, pr, wide, fib, standstill, weak, sides) {
    if (standstill) return; const fill = (1 - exp(-max(0, min(rr, 1600) - 180) / 260)) / .957 + .30 * min(1, max(0, (rr - 850) / 900)), kick = !fib && pr >= 60 && pr <= 280;
    const ml = 74 * fill * (kick ? 1 : .76) * (sides ? sides.pump(weak < 1) : !wide ? 1 : weak < 1 ? .80 : .93) * weak; this.pumped = sides ? sides.pump(weak < 1) : 1;
    this.lastEject = t; this.ejecting = { start: t + 60, stroke: ml }; this.strokes.push({ t, ml }); if (this.strokes.length > 24) this.strokes.shift();
  }
  again(s, weak) { const n = s.pump(weak < 1), k = n / this.pumped; this.pumped = n; if (this.ejecting) this.ejecting.stroke *= k; const l = last(this.strokes); if (l) l.ml *= k; }
  step(t) {
    let flow = 0; const e = this.ejecting; if (e && t >= e.start) { const x = (t - e.start) / 270; if (x < 1) flow = e.stroke * PI / 2 * sin(PI * x) / 270; else this.ejecting = null; }
    const slack = max(0, this.closed - .6) / .4;
    this.now += flow * .75 - (this.now - 8) / (1430 * (1 + .9 * min(1, max(-.25, (90 - this.mean) / 40)) * (1 - .7 * slack)) * (1 - .06 * slack)); this.mean += (this.now - this.mean) / 3000;
    if (t % 250 === 0) { let m = 0; for (const s of this.strokes) if (t - s.t < 8000) m += s.ml; this.output += (m * 60 / max(1, min(t, 8000)) - this.output) * .25; }
  }
}

/** The defibrillator's own part: it sorts each interval into a zone, counts, decides, and gives therapy. */
class Defibrillator {
  constructor(t) { Object.assign(this, { lastV: t, vtCount: 0, window: [], intervals: [], shapes: [], episode: false, bursts: 0, shocks: 0, stored: 0, target: null, confirming: false, withheld: null, found: null, state: 'Watching the rhythm', burst: null, seen: 0, quick: 0, confirmFrom: 0, slow: 0, sudden: false, chargingBurst: false, atria: [], zones: [] }); }
  get busy() { return !!this.burst; } get charging() { return this.target !== null && !this.confirming; }
  static zone(i, s) { return i < interval(s.vfRate) ? 'VF' : s.vtOn && i < interval(s.vtRate) ? 'VT' : 'slow'; }
  need(s) { const v = this.episode ? 12 : trunc(s.vfNeed); return { vt: this.episode ? 12 : trunc(s.vtNeed), vf: v, of: trunc(v * 4 / 3) }; }
  get vfCount() { return this.window.filter(Boolean).length; }
  paced(t, s) { if (this.burst) return []; this.note(t - this.lastV, 'slow', true); this.lastV = t; return this.settle(s); }
  atrial(t) { this.atria.push(t); if (this.atria.length > 40) this.atria.shift(); }
  sensed(t, normal, dual, s) {
    if (this.burst) return ['slow', []]; const i = t - this.lastV, z = Defibrillator.zone(i, s); this.lastV = t;
    if (z !== 'slow' && this.vtCount === 0) { const p = this.intervals.slice(-4); this.sudden = !p.length || i < .81 * p.reduce((a, b) => a + b, 0) / p.length; }
    this.note(i, z, normal);
    if (this.confirming) return [z, this.confirm(t, i, s)]; if (this.target !== null) return [z, this.settle(s)]; if (this.shocks >= 6) { this.state = 'All shocks used'; return [z, this.settle(s)]; }
    const n = this.need(s); if (this.window.slice(-n.of).filter(Boolean).length >= n.vf) return [z, this.foundVF(t, s)];
    if (s.vtOn && this.vtCount >= n.vt) {
      const why = this.episode ? null : this.notVT(t, dual, s);
      if (why) { const first = this.withheld === null; this.withheld = why; if (first) { this.state = 'Therapy withheld'; return [z, [['mark', 'SV', `The VT counter is full, but ${why}: called supraventricular, so no therapy.`]]]; } return [z, []]; }
      this.withheld = null; return [z, this.zones.slice(-8).includes('VF') ? this.foundVF(t, s) : this.foundVT(t, s)];
    }
    if (this.vtCount === 0) this.withheld = null; this.state = this.episode ? 'Checking whether it worked' : z === 'slow' ? 'Watching the rhythm' : 'Counting fast intervals'; return [z, this.settle(s)];
  }
  note(i, z, normal) { const put = (a, v, n) => { a.push(v); if (a.length > n) a.shift(); }; put(this.intervals, i, 12); put(this.shapes, normal, 8); put(this.zones, z, 8); put(this.window, z === 'VF', 40); if (z === 'slow') { this.vtCount = 0; this.slow++; } else { this.vtCount++; this.slow = 0; } }
  settle() { if (!this.episode || this.target !== null || this.slow < 8) return []; Object.assign(this, { episode: false, bursts: 0, shocks: 0, chargingBurst: false, withheld: null, window: [], state: 'Watching the rhythm' }); return [['mark', 'EE', 'Eight slow intervals in a row: the episode is over, and the counters start afresh.']]; }
  notVT(t, dual, s) {
    if (dual && s.compareAV) { const from = t - this.intervals.slice(-10).reduce((a, b) => a + b, 0); if (this.atria.filter(a => a > from).length <= 7) return null; }
    if (s.stability && this.uneven >= 2) return 'the intervals are irregular, as in atrial fibrillation'; if (s.onset && !this.sudden) return 'the rate rose gradually, as in sinus tachycardia';
    if (s.morphology && this.shapes.filter(Boolean).length >= 5) return 'the beats look like normally conducted ones'; return null;
  }
  get uneven() { const r = this.intervals; let n = 0; for (let i = max(0, r.length - 8); i < r.length; i++) if (i > 0 && r.slice(max(0, i - 3), i).some(x => abs(x - r[i]) > 30)) n++; return n; }
  foundVT(t, s) { const what = ['mark', 'TD', this.episode ? 'Still in the VT zone after therapy: detected again.' : `${this.vtCount} fast intervals in a row: VT detected.`]; this.episode = true; this.found = 'VT'; if (this.bursts < trunc(s.atpBursts)) this.startBurst(t, s); else this.startCharge(s); return [what]; }
  foundVF(t, s) {
    const n = this.need(s), what = ['mark', 'FD', `${this.window.slice(-n.of).filter(Boolean).length} of the last ${min(this.window.length, n.of)} intervals were in the VF zone, or a fast one was among the last eight: VF therapy starts. The capacitors charge.`];
    this.episode = true; this.found = 'VF'; this.startCharge(s); if (s.atpCharging && this.shocks === 0 && !this.chargingBurst) { this.chargingBurst = true; this.startBurst(t, s); this.state = 'Pacing while charging'; } return [what];
  }
  startBurst(t, s) { const r = this.intervals.slice(-4), mean = r.reduce((a, b) => a + b, 0) / max(1, r.length), gap = max(180, trunc(mean * s.atpPercent / 100) - 10 * this.bursts); this.burst = { left: trunc(s.atpPulses), next: t + gap, gap }; this.bursts++; this.state = `Antitachycardia pacing, burst ${this.bursts}`; }
  startCharge(s) { this.target = this.shocks > 0 ? 35 : min(35, s.firstShock); this.state = 'Charging'; }
  clear(t) { this.vtCount = 0; this.window = []; this.zones = []; this.slow = 0; this.lastV = t; }
  confirm(t, i, s) { if (this.shocks > 0) return this.fire(t); this.seen++; if (i < interval(s.vtOn ? s.vtRate : s.vfRate) + 60) this.quick++; if (this.quick >= 2) return this.fire(t); if (this.seen - this.quick >= 4) return this.callOff(t); return []; }
  fire(t) { const j = this.stored; this.stored = 0; this.target = null; this.confirming = false; this.shocks++; this.clear(t); this.state = `Shock ${this.shocks} given, checking whether it worked`; return [['shock', j]]; }
  callOff(t) { this.target = null; this.confirming = false; this.clear(t); this.state = 'Shock called off'; return [['mark', 'CA', 'The fast rhythm has stopped: four of five intervals were slow. The shock is called off, and the charge is kept for a while.']]; }
  step(t, s) {
    let acts = []; const b = this.burst;
    if (b && t >= b.next) { acts.push(['pulse', `Antitachycardia pacing at ${b.gap} ms, a little faster than the tachycardia, to break its circuit.`]); b.left--; b.gap = max(180, b.gap - (s.atpRamp ? 10 : 0)); b.next = t + b.gap; if (b.left <= 0) { this.burst = null; this.clear(t); this.state = this.target === null ? 'Checking whether it worked' : 'Charging'; } }
    if (this.target !== null && !this.confirming) {
      const goal = this.target; this.stored = min(goal, max(this.stored, 0) + 35 / 8000);
      if (this.stored >= goal) { this.stored = goal; this.confirming = true; this.seen = 0; this.quick = 0; this.confirmFrom = t; this.state = this.shocks === 0 ? 'Charged: is it still fast?' : 'Charged'; acts.push(['mark', 'CE', this.shocks === 0 ? `Charged to ${trunc(goal)} J. The first shock is given only if the rhythm is still fast.` : `Charged to ${trunc(goal)} J. Later shocks in an episode are given without checking again.`]); }
    } else if (this.target === null) this.stored = max(0, this.stored - .00005);
    if (this.confirming && t - this.confirmFrom > 3000) acts = acts.concat(this.shocks > 0 ? this.fire(t) : this.callOff(t)); return acts;
  }
}

// ---- noise from outside, damaged leads ---------------------------------------------------------------------------
const OUTSIDE = { diathermy: { gap: [18, 30], atrial: [1.5, 4], ventricular: [3, 8] }, scanner: { gap: [70, 110], atrial: [1, 3], ventricular: [3, 6] }, muscle: { gap: [60, 180], atrial: [.6, 1.5], ventricular: [2.6, 6] } };
const FAULTS = { sound: {}, broken: { open: 1, noise: 1, round: 1, shows: 1 }, worn: { signal: .5, threshold: 1.6, round: 1, shows: 1 }, moved: { signal: .15, threshold: 5 } };

class Engine {
  constructor(heart, generator, set) {
    this.heart = structuredClone(heart); this.generator = generator; this.d = DEVICES[generator]; this.set = { ...set }; this.exercise = 0; this.t = 0; this.beats = []; this.marks = []; this.spans = []; this.wave = new Tracings(); this.pressure = new Pressure();
    Object.assign(this, { nextSinus: 300, sinusCount: 0, lastA: -9999, lastV: -300, node: -9999, nodeExit: -9999, passed: false, sinceExtra: 0, toV: null, toA: null, far: null, tDue: null, tSeen: -1, nextFlutter: 0, nextFib: 0, fibV: 700, dice: new Dice(), askedV: [], extraWaiting: false, blocked: false, lastAKind: 'sinus', lastVKind: 'conducted',
      attack: null, attackDue: null, nextTachy: 0, tachyBeats: 0, breaking: 0, hastening: 0, noiseNext: 0, runLength: 0, hump: null, shocks: [], effort: 0, icd: new Defibrillator(0), _magnet: false, switched: false, special: false, _outside: null, outsideNext: 0, outsideDice: new Dice(), faults: { A: 'sound', V: 'sound', L: 'sound' }, toCan: { A: false, V: false, L: false },
      noisyA: -9999, noisyV: -9999, noisyUntil: -9999, lastVx: 0, lastVSensed: false, lastAx: -9999, lastAP: -9999, aDue: null, vDue: null, inAV: false, safety: null, atrialSinceV: false, letsThrough: false, crossed: true, missed: [], lookNext: 0, lookGap: 60000, looking: false, pvarpEnd: 0, aBlank: 0, vBlank: 0, vrpEnd: 0, arpEnd: 0, later: null, twitches: [], recent: 0, lastSeenA: -9999, lastSeenV: -9999, peak: 4, aCycle: 0, atrialNoise: 0, trial: null });
    this.restart();
  }
  // What the device is working with now
  get deaf() { return this.special || (this._magnet && !this.d.icd); } get detects() { return !!this.d.icd && !this._magnet && !this.special; } get avoids() { return this.set.avoidPacing && this.set.mode === 'DDD' && !this.d.l && !this.switched && !this.special; }
  get mode() { return this.generator === 'none' ? null : this.switched ? 'DDI' : this.set.mode; } get lowerNow() { const s = this.set; return this._magnet && !this.d.icd && !this.special ? 85 : s.rateResponse ? s.lowerRate + this.effort * max(0, s.sensorRate - s.lowerRate) : s.lowerRate; }
  get lower() { return interval(this.lowerNow); } get upper() { return min(interval(this.set.upperRate), this.lower); } get twoSided() { return !!this.d.l || this.heart.leftBlock || this.heart.weak < 1; }
  short(av) { return !this.set.adaptiveAV || this.aCycle <= 0 ? trunc(av) : trunc(av - 50 * min(1, max(0, (60000 / this.aCycle - 70) / 50))); }
  get pacedAVNow() { return this.short(this.set.pacedAV); } get sensedAVNow() { return this.short(this.set.sensedAV); }
  get magnet() { return this._magnet; } set magnet(m) { if (m === this._magnet) return; this._magnet = m; if (this.special) return; if (this.d.icd) this.icd = new Defibrillator(this.t); else this.restart(); }
  get outside() { return this._outside; } set outside(o) { this._outside = o; this.outsideNext = this.t; }
  startAttack(ms = 1) { if (this.heart.attack) this.attackDue = this.t + ms; }
  extraBeat() { if (this.t - this.lastV < 430) this.askedV.push(this.lastV + 430); else this.extraWaiting = true; }
  restart() {
    const t = this.t; Object.assign(this, { lastVx: t, lastVSensed: false, lastAx: t, lastAP: -9999, inAV: false, vDue: null, safety: null, switched: false, recent: 0, letsThrough: this.set.avoidPacing, crossed: true, missed: [], looking: false, aCycle: 0, later: null, pvarpEnd: t, aBlank: t, vBlank: t, vrpEnd: t, arpEnd: t, peak: 4, icd: new Defibrillator(t), aDue: null });
    for (const s of this.spans) if (s.end > t) s.end = t; const m = this.mode; if (!m) return; if (m === 'AAI') this.aDue = t + this.lower; else if (usesA(m)) this.aDue = t + max(1, this.lower - this.pacedAVNow);
  }
  settingsChanged(old) { const s = this.set, m = this.mode; if (old.mode !== s.mode || old.avoidPacing !== s.avoidPacing || (this.switched && !s.modeSwitch)) return this.restart(); if (this.aDue === null || !m) return; if (this.avoids && this.letsThrough) { this.aDue = max(this.t + 1, this.lastAx + this.lower); return; } this.aDue = m === 'AAI' ? this.lastAx + this.lower : max(this.t + 1, this.lastVx + this.lower - this.pacedAVNow); }
  /** The programmer's threshold test: three pulses at each output, from 2 V downwards. */
  beginTrial(atrial = false) {
    const n = { ...this.set, rateResponse: false, modeSwitch: false, avoidPacing: false, adaptiveAV: false, atrialBased: false }, rate = atrial ? 120 : 130; n.lowerRate = n.hysteresisRate = rate; n.upperRate = max(rate, n.upperRate);
    if (atrial) { n.mode = this.generator === 'atrial' ? 'AAI' : 'DDD'; n.atrialWidth = .4; n.atrialOutput = 2; } else { n.mode = 'VVI'; n.ventricles = 'Right only'; n.leftTrigger = false; n.ventricularWidth = .4; n.ventricularOutput = 2; }
    this.trial = { atrial, log: [], from: this.t }; this.set = n; this.restart();
  }
  get trialVolts() { return max(.25, 2 - .25 * trunc(this.trial.log.length / 3)); } get trialDone() { return this.trial.log.length >= 24; }
  endTrial(back) { const r = this.trial; this.trial = null; this.set = { ...back }; this.restart(); const lost = r.log.find(p => !p.took); r.found = lost && lost.volts < 2 ? lost.volts + .25 : null; return r; }
  beginMRI() { const s = this.set, n = { ...s, rateResponse: false, modeSwitch: false, avoidPacing: false, adaptiveAV: false, atrialBased: false, lowerRate: 80, hysteresisRate: 80, upperRate: max(80, s.upperRate), pacedAV: 100, atrialOutput: 5, ventricularOutput: 5, atrialWidth: 1, ventricularWidth: 1 }; this.special = true; this.set = n; this.restart(); }
  endMRI(back) { this.special = false; this.set = { ...back }; this.restart(); }

  // The leads
  unipolar(l) { return !this.d.icd && this.toCan[l]; } fault(l) { const f = FAULTS[this.faults[l]]; return f.round && this.unipolar(l) ? FAULTS.sound : f; } signal(l) { return this.fault(l).signal ?? 1; }
  least(l) { const h = this.heart; return (l === 'A' ? h.atrialThreshold : l === 'L' ? h.leftThreshold : h.ventricularThreshold) * (this.fault(l).threshold ?? 1); }
  harm(l, f) { this.faults[l] = f; this.noiseNext = this.t; this.atrialNoise = this.t; } arrives(l) { return !this.fault(l).open || this.outsideDice.next() < .35; }
  get rAtLead() { return this.d.icd && this.set.senseToCoil ? this.heart.coilR : this.heart.rWave; }
  lookAtLeads() {
    if (!this.set.leadSwitch || this.d.icd || this.trial || this.special) return;
    for (const l of ['A', 'V', 'L']) if (this.d[l.toLowerCase()] && this.fault(l).shows && !this.unipolar(l)) { const r = this.fault(l).open ? null : 180; this.toCan[l] = true; this.mark('UP', `The ${l === 'A' ? 'atrial' : l === 'L' ? 'left ventricular' : this.d.l ? 'right ventricular' : 'ventricular'} lead's resistance is ${r ? `only ${r} ohms` : 'over 3000 ohms'}. From now on the pulse goes between the tip and the can (unipolar), round the wire to the ring. That helps unless the wire to the tip is the broken one. The lead still has to be looked at.`); }
  }
  disturb(A, V) {
    if (this.generator === 'none') return; const d = this.outsideDice, t = this.t;
    if (this.d.a && this.fault('A').noise && t >= this.atrialNoise) { const s = 1 + 3 * d.next(); A.push(s); this.wave.crackle(t, s, 'A'); this.atrialNoise = t + this.pause(d); }
    const n = this._outside; if (!n || t < this.outsideNext) return; const o = OUTSIDE[n]; this.outsideNext = t + d.pick(o.gap); const x = d.next();
    if (this.d.a && (n !== 'muscle' || this.unipolar('A') || this.faults.A === 'worn')) { const s = o.atrial[0] + x * (o.atrial[1] - o.atrial[0]); A.push(s); this.wave.crackle(t, s, 'A'); }
    if (this.d.v && (n !== 'muscle' || this.unipolar('V') || this.faults.V === 'worn')) { const s = o.ventricular[0] + x * (o.ventricular[1] - o.ventricular[0]); V.push(s); this.wave.crackle(t, s); }
  }
  pause(d) { return d.next() < .04 ? 700 : d.pick([130, 230]); }
  isNoise(atrium) {
    const t = this.t, s = this.set, aai = s.mode === 'AAI', quick = t - (atrium ? this.noisyA : this.noisyV) <= 50; if (atrium) this.noisyA = t; else this.noisyV = t;
    const end = !atrium ? this.vrpEnd : aai ? this.arpEnd : this.pvarpEnd, natural = !atrium ? this.lastVx + trunc(s.vrp) : (aai ? this.lastAx : this.lastVx) + trunc(s.pvarp); if (!quick) return false;
    if (s.noisePacing && !this.d.icd && t < end && t + 50 > end) { if (!atrium) this.vrpEnd = t + 50; else if (aai) this.arpEnd = t + 50; else this.pvarpEnd = t + 50; if (t + 50 > natural + 100) { const fresh = t > this.noisyUntil + 2000; this.noisyUntil = t + 50; if (fresh) this.mark('NR', 'Signals come faster than any heart can beat: the device takes them for noise. It paces at the lower rate without listening until they stop.'); } }
    return true;
  }

  // One millisecond
  run(ms) { for (let i = 0; i < ms; i++) this.step(); }
  step() {
    const t = ++this.t; let A = [], V = []; this.heartActs(A, V); const fa = this.signal('A'), fv = this.signal('V'); if (fa !== 1) A = A.map(x => x * fa); if (fv !== 1) V = V.map(x => x * fv);
    this.disturb(A, V); if (t % 10000 === 0) this.lookAtLeads(); this.effort += min(.00015, max(-.00015, this.exercise - this.effort));
    if (this.generator !== 'none') { this.deviceSenses(A, V); if (this.detects) this.carryOut(this.icd.step(t, this.set)); this.devicePaces(); }
    this.pressure.step(t);
    if (t % EVERY === 0) { let h = this.heart; if (fa !== 1 || fv !== 1) { h = { ...h, pWave: h.pWave * fa, farR: { ...h.farR, size: h.farR.size * fa }, rWave: h.rWave * fv, coilR: h.coilR * fv, secondHump: h.secondHump && { ...h.secondHump, size: h.secondHump.size * fv } }; } this.wave.sample(t, this, h, this.attack?.kind === 'vf', this.tNow * fv, this.d.icd && this.set.senseToCoil, this._outside, this.signal('L'), this.pressure.now); }
    if (t % 2000 === 0) { const old = t - 14000, f = k => { this[k] = this[k].filter(x => x.t >= old); }; f('beats'); f('marks'); this.spans = this.spans.filter(s => s.end >= old); this.askedV = this.askedV.filter(x => x >= t); }
  }

  // The heart
  get sinusNow() { const h = this.heart; if (h.sinus === null) return null; const rest = 60000 / h.sinus, most = 60000 / h.sinusFastest; return round(60000 / (rest + this.effort * max(0, most - rest))); }
  heartActs(A, V) {
    const t = this.t, h = this.heart, k = this.attack?.kind; if (this.attackDue !== null && t >= this.attackDue) { this.attackDue = null; this.beginAttack(); } const fast = () => this.attack?.kind === 'vt' || this.attack?.kind === 'vf'; if (fast()) this.tachycardia(V);
    if (this.fault('V').noise && t >= this.noiseNext && this.generator !== 'none' && this.generator !== 'atrial') { const s = 4 + 9 * this.dice.next(); V.push(s); this.wave.crackle(t, s); this.noiseNext = t + this.pause(this.dice); }
    if (h.fibrillation) { if (t >= this.nextFib) { this.nextFib = t + this.dice.pick([130, 190]); A.push(.8 + .9 * this.dice.next()); this.lastA = t; } if (!fast() && !h.nodeCut && t - this.lastV >= trunc(this.fibV * (1 - .45 * this.effort))) { this.fibV = this.dice.pick(h.fibrillation); this.ventricle('conducted', V); } }
    else if (h.flutter) { if (t >= this.nextFlutter) { this.nextFlutter = t + h.flutter; this.atrium('flutter', A); } }
    else if (h.sinus !== null && t >= this.nextSinus) { this.sinusCount++; this.atrium('sinus', A); if (h.pauseEvery && this.sinusCount % h.pauseEvery === 0) this.nextSinus = t + trunc(this.sinusNow * 5 / 2); }
    if (this.toA !== null && t >= this.toA) { this.toA = null; this.atrium('backward', A); }
    if (this.toV !== null && t >= this.toV) { this.toV = null; if (!fast()) this.ventricle('conducted', V); }
    if (this.askedV.includes(t)) this.ventricle('extra', V); if (h.extraEvery && this.sinceExtra >= h.extraEvery && t - this.lastV === 430) this.ventricle('extra', V);
    if (h.escape !== null && t - this.lastV >= h.escape && this.toV === null) this.ventricle('escape', V);
    if (this.far !== null && t >= this.far) { this.far = null; A.push(h.farR.size); } if (this.tDue !== null && t >= this.tDue) { this.tDue = null; this.tSeen = t; V.push(this.tNow); } if (this.hump !== null && t >= this.hump) { this.hump = null; V.push(h.secondHump?.size ?? 0); }
    if (this.generator !== 'none' && usesV(this.mode) && t >= this.lastAP + 12 && t <= this.lastAP + 28) V.push(this.set.atrialOutput * .9);
  }
  atrium(kind, seen) {
    const t = this.t, h = this.heart; if (t - this.lastA < h.atrialRest && kind !== 'flutter') return false; if (h.fibrillation) return false;
    this.lastA = t; this.lastAKind = kind; this.blocked = this.toV === null; const s = this.sinusNow; if (s !== null) this.nextSinus = t + s; this.beats.push({ t, v: false, kind }); this.pressure.atrium(t); if (kind !== 'paced') seen.push(h.pWave);
    if (kind === 'backward') return true; if (h.pr === null) { if (h.va !== null) this.node = t; return true; } if (this.toV !== null) return true;
    if (h.tiring) { const rested = t - this.nodeExit; if (rested < h.tiring.rest) return true; this.toV = t + h.pr + trunc(h.tiring.gain * exp(-rested / h.tiring.tau)); this.blocked = false; this.node = t; this.nodeExit = this.toV; }
    else if (h.everySecond) { this.passed = !this.passed; if (this.passed && t - this.node >= h.nodeRest) { this.toV = t + h.pr; this.node = t; this.blocked = false; } }
    else if (t - this.node >= h.nodeRest) { this.node = t; this.toV = t + h.pr; this.blocked = false; } return true;
  }
  ventricle(kind, seen, by = 'right') {
    const t = this.t, h = this.heart, fib = !!h.fibrillation; if (t - this.lastV < this.restNow || (this.attack?.kind === 'vf' && kind !== 'fibrillating')) return false; const b = { t, v: true, kind, size: 1, paced: 1, sides: null };
    if (kind === 'paced' && this.toV !== null && this.toV - t < 80) b.paced = max(0, this.toV - t) / 80;
    if (this.twoSided && (kind === 'conducted' || kind === 'paced')) { let due = 0; if (kind === 'paced') { const n = this.toV ?? (!fib || h.nodeCut ? null : this.lastV + trunc(this.fibV * (1 - .45 * this.effort))); due = n === null || n - t < 0 || n - t > 180 ? null : n - t; } b.sides = new Sides({ right: kind === 'paced' && by !== 'left' ? 0 : null, left: kind === 'paced' && by !== 'right' ? 0 : null, own: due, block: h.leftBlock || h.wide }); }
    this.pressure.ventricle(t, t - this.lastV, t - this.lastA, kind !== 'conducted', fib, kind === 'fibrillating', h.weak, b.sides);
    if (this.extraWaiting && kind !== 'extra') { this.extraWaiting = false; this.askedV.push(t + 430); } this.sinceExtra = kind === 'extra' ? 0 : this.sinceExtra + 1; if (kind === 'paced' && fib) this.fibV = this.dice.pick(h.fibrillation);
    this.lastV = t; this.lastVKind = kind; this.toV = null; this.beats.push(b); const r = this.rAtLead; if (kind !== 'paced' && kind !== 'fibrillating') seen.push(kind === 'extra' ? r * 1.2 : r); if (h.secondHump && kind !== 'paced') this.hump = t + h.secondHump.delay;
    if (this.attack?.kind === 'vt') this.paceTheCircuit(kind); this.far = t + (kind === 'paced' ? h.farR.pacedDelay : h.farR.delay); this.tDue = kind === 'fibrillating' ? null : t + 280;
    if (kind !== 'conducted' && t - this.node >= h.nodeRest && h.va !== null) { this.node = t + trunc(h.va / 2); this.toA = t + h.va; } if (kind !== 'conducted' && !fib && h.tiring) this.nodeExit = max(this.nodeExit, t); return true;
  }
  capture(right, left) {
    if (!right && !left) return false; let b = null; for (let i = this.beats.length - 1; i >= 0; i--) if (this.beats[i].v) { b = this.beats[i]; break; }
    if (b && b.sides && this.t - b.t < 180) { const s = b.sides.copy(), x = this.t - b.t; let joined = false; if (left && s.left === null && x < s.atLeft) { s.left = x; joined = true; } if (right && s.right === null && x < s.atRight) { s.right = x; joined = true; } if (joined) { b.sides = s; this.pressure.again(s, this.heart.weak); } return joined; }
    return this.ventricle('paced', [], right && left ? 'both' : left ? 'left' : 'right');
  }
  spikeLeft(volts) { this.wave.spike(this.t, 'L', volts, this.unipolar('L')); if (!this.fault('L').open && volts >= least(this.heart.nerve, this.set.leftWidth, .14)) { this.twitches.push(this.t); if (this.twitches.length > 40) this.twitches.splice(0, 20); } }
  get tNow() { const h = this.heart; return this.d.icd && this.set.senseToCoil ? h.coilT : h.tWave + this.effort * ((h.tWaveAtWork ?? h.tWave) - h.tWave); }
  get restNow() { const a = this.attack; return a && (a.kind === 'vt' || a.kind === 'vf') ? trunc(a.cycle[0] * 6 / 10) : this.heart.ventricularRest; }

  // Fast rhythms
  beginAttack() { const a = this.heart.attack, t = this.t; if (!a || this.attack) return; Object.assign(this, { attack: { ...a }, tachyBeats: 0, breaking: 0, hastening: 0, noiseNext: t, runLength: a.again === null ? 0 : this.dice.pick([8, 10]) }); if (a.kind === 'vt' || a.kind === 'vf') this.nextTachy = max(t, this.lastV + 300); else if (a.kind === 'atrial') { this.heart.fibrillation = a.cycle; this.fibV = this.dice.pick(a.cycle); } else this.faults.V = 'broken'; }
  endAttack() { if (this.attack?.kind === 'atrial') this.heart.fibrillation = null; this.attack = null; this.toV = null; }
  tachycardia(V) {
    const a = this.attack, t = this.t; if (t < this.nextTachy) return; if (a.lasts !== null && this.tachyBeats >= a.lasts) return this.endAttack(); if (a.again !== null && this.tachyBeats >= this.runLength) { this.endAttack(); this.attackDue = t + a.again; return; }
    if (a.kind === 'vf') { const s = .25 + .45 * this.dice.next(); this.ventricle('fibrillating', V); const b = last(this.beats); if (b) b.size = s; V.push(this.rAtLead * s); } else this.ventricle('tachycardia', V); this.tachyBeats++; this.nextTachy = t + this.dice.pick(a.cycle);
  }
  paceTheCircuit(kind) {
    const a = this.attack; if (!a || kind !== 'paced') { this.breaking = 0; this.hastening = 0; return; } this.nextTachy = this.t + this.dice.pick(a.cycle); const v = this.beats.filter(b => b.v), gap = v.length > 1 ? v[v.length - 1].t - v[v.length - 2].t : 9999, mid = (a.cycle[0] + a.cycle[1]) / 2;
    if (gap <= .94 * mid && gap >= a.tooQuick * mid) this.breaking++; else this.breaking = 0; if (gap < a.turnsBelow * mid) this.hastening++;
    if (this.hastening >= 3) { this.attack = { kind: 'vf', cycle: [160, 230], lasts: null, again: null, pulses: 5, tooQuick: 0, turnsBelow: .76 }; this.nextTachy = this.t + 180; this.tachyBeats = 0; } else if (this.breaking >= a.pulses) this.endAttack();
  }
  shock(j) {
    const t = this.t, h = this.heart, a = this.attack; this.shocks.push({ t, joules: j }); this.wave.jolt = t; this.wave.jolts.push(t); const enough = a?.kind === 'vf' ? j >= h.shockThreshold : j >= 5;
    if (a?.kind !== 'brokenLead' && enough) { if (a) this.endAttack(); h.fibrillation = null; h.flutter = null; if (h.sinus === null) { h.sinus = 850; if (h.pr === null) h.pr = 160; } } if (this.attack?.kind === 'vf') this.nextTachy = t + 200;
    Object.assign(this, { lastA: t, lastV: t, toV: null, toA: null, tDue: null, far: null, hump: null, nextSinus: t + 1300 });
  }
  carryOut(acts) {
    for (const a of acts) {
      if (a[0] === 'mark') this.mark(a[1], a[2]);
      else if (a[0] === 'pulse') { this.wave.spike(this.t, 'V', 5); const took = this.ventricle('paced', []); if (took && this.heart.fibrillation) this.fibV = 1000; this.mark('TP', took ? a[1] : a[1] + ' The ventricle did not answer.', false, took); this.newCycle(false, false, true); }
      else { this.mark('CD', `A shock of ${round(a[1])} J between the coil in the ventricle and the can.`); this.shock(a[1]); this.newCycle(false, false, true); this.vBlank = this.t + 520; this.aBlank = this.t + 520; }
    }
  }

  // The device senses
  get ventricularLimit() { return !this.d.icd ? this.set.ventricularSensitivity : max(this.set.ventricularSensitivity, .75 * this.peak * exp(-(this.t - this.lastSeenV) / 450)); }
  deviceSenses(A, V) {
    const m = this.mode, s = this.set; if (!m || this.deaf) return; if (usesA(m) || (this.d.icd && this.d.a)) for (const x of A) if (x >= s.atrialSensitivity && this.t >= this.aBlank) this.icd.atrial(this.t);
    if (usesA(m)) for (const x of A) if (x >= s.atrialSensitivity && this.t >= this.aBlank) this.senseA(); if (usesV(m)) for (const x of V) if (x >= this.ventricularLimit && this.t >= this.vBlank) this.senseV(x);
  }
  senseA() {
    const t = this.t, s = this.set; if (s.mode === 'AAI' ? t < this.arpEnd : t < this.pvarpEnd || this.inAV) if (this.isNoise(true)) return;
    if (s.mode === 'AAI') { if (t < this.arpEnd) return this.mark('AR', 'Seen, but within the refractory period after the last atrial event.'); this.mark('AS', 'A P wave was sensed, so the next pulse waits a full interval.'); return this.newAtrialCycle(); }
    if (s.mode === 'DDD' && s.modeSwitch) {
      this.recent = ((this.recent << 1) | (t - this.lastSeenA < 343 ? 1 : 0)) & 255; let n = 0; for (let x = this.recent; x; x >>= 1) n += x & 1;
      if (n >= 5 && !this.switched) { this.switched = true; this.vDue = null; this.close('av'); this.inAV = false; this.mark('MS', 'Five of the last eight atrial signals came fast: the device stops following the atrium (mode switch to DDI).'); } else if (n <= 1 && this.switched) { this.switched = false; this.mark('SR', 'The atrium has slowed: the device follows it again.'); }
    }
    if (this.lastSeenA > 0) this.aCycle = t - this.lastSeenA; this.lastSeenA = t; this.atrialSinceV = true;
    if (t < this.pvarpEnd) return this.mark('AR', `An atrial signal within the PVARP (${trunc(s.pvarp)} ms after the ventricle): seen, not followed.`);
    if (this.inAV && !(this.avoids && this.vDue === null && this.safety === null && t - this.lastAx >= 250)) return this.mark('AR', 'An atrial signal during the AV delay: the delay already running goes on.');
    this.lastAx = t; this.aDue = null; this.close('wait'); if (this.mode !== 'DDD') return this.mark('AS', 'A P wave was sensed, so no atrial pulse is needed. DDI does not follow it.'); this.inAV = true; const av = this.sensedAVNow;
    if (this.avoids) { const w = this.leave(av); if (w) { this.vDue = w.due; this.aDue = t + this.lower; this.mark('AS', w.why); this.spans.push(w.due !== null ? { kind: 'av', start: t, end: w.due } : { kind: 'wait', start: t, end: t + this.lower }); return; } }
    const planned = t + av, allowed = this.lastVx + this.upper; this.vDue = max(planned, allowed); this.mark('AS', allowed > planned ? `A P wave was sensed. The upper rate holds the ventricular pulse back: AV delay ${allowed - t} ms instead of ${av}.` : `A P wave was sensed: the AV delay of ${av} ms starts.`); this.spans.push({ kind: 'av', start: t, end: this.vDue });
  }
  senseV(size) {
    const t = this.t, s = this.set; if (t < this.vrpEnd) { if (this.isNoise(false)) return; return this.mark('VR', 'Seen, but within the ventricular refractory period.'); } this.lastSeenV = t; this.peak = min(size, 12); let name = 'VS', zone = '', acts = [];
    if (this.detects) { const i = t - this.icd.lastV, normal = this.lastV === t && this.lastVKind === 'conducted', r = this.icd.sensed(t, normal, !!this.d.a, s); acts = r[1]; if (r[0] !== 'slow') { name = r[0] === 'VF' ? 'FS' : 'TS'; zone = `${i} ms since the last one: in the ${r[0]} zone. ${r[0] === 'VF' ? `${this.icd.vfCount} such in the window.` : `${this.icd.vtCount} in a row.`}`; } }
    this.sensedV(name, zone); this.carryOut(acts);
  }
  sensedV(name, zone) {
    const t = this.t, s = this.set;
    if (usesA(this.mode) && t - this.lastAP < 110) {
      if (s.safetyPacing) { if (this.safety === null) { this.safety = this.lastAP + 110; this.vDue = null; this.mark('VR', 'A signal straight after the atrial pulse. It may be that pulse and not a beat, so the device will pace early to be safe.'); } return; }
      if (t - this.lastAP < 40) { this.mark('VS', 'The atrial pulse itself was taken for a ventricular beat (crosstalk): the ventricular pulse is held back.'); return this.newCycle(true); }
    }
    const lone = !this.atrialSinceV && !this.inAV, isT = this.tSeen === t && this.lastV !== t; let helped = '';
    if (this.d.l && s.leftTrigger && s.ventricles !== 'Right only' && name === 'VS' && t - this.lastVx >= 460 && !this.trial) { const works = s.leftOutput >= least(this.least('L'), s.leftWidth) && this.arrives('L'); this.spikeLeft(s.leftOutput); if (works && this.capture(false, true)) helped = ' A left pulse was given at once, so that the left side does not come late.'; }
    this.mark(name, zone ? zone + (isT ? ' This one was a T wave, not a beat.' : '') : isT ? 'The T wave was taken for a beat: the wait starts again too late, and the rate falls.' : 'A ventricular beat was sensed, so the pulse is held back.' + helped);
    const came = this.inAV && this.avoids && this.looking; this.newCycle(true, lone); if (came) { this.letsThrough = true; this.missed = []; this.looking = false; this.aDue = max(t + 1, this.lastAx + this.lower); this.mark('AAI', 'A beat came through the AV node. The device paces only the atrium again, and watches.'); }
  }
  leave() {
    const t = this.t, came = this.crossed; this.crossed = false;
    if (this.letsThrough) { this.missed.push(!came); if (this.missed.length > 4) this.missed.shift(); if (came) return { due: null, why: 'An atrial beat. The ventricle is left to the AV node: no AV delay runs.' }; if (this.missed.filter(Boolean).length >= 2) { this.letsThrough = false; this.lookGap = 60000; this.lookNext = t + this.lookGap; this.mark('DDD', 'Two of the last four atrial beats did not get through: the device goes over to DDD, and looks again in a minute.'); return null; } return { due: t + 80, why: 'The atrial beat before this one did not get through. The device gives one backup pulse, 80 ms from now.' }; }
    if (this.looking) { this.looking = false; this.lookGap = min(this.lookGap * 2, 57600000); this.lookNext = t + this.lookGap; return came ? null : { due: t + 80, why: `Nothing came through: the device stays in DDD, and looks again in ${trunc(this.lookGap / 60000)} minutes.` }; }
    if (t < this.lookNext) return null; this.looking = true; return { due: null, why: 'The device leaves one beat to the AV node, to see whether it conducts again.' };
  }

  // The device paces
  devicePaces() {
    const t = this.t, s = this.set, m = this.mode, p = this.later;
    if (p && t >= p.t) { this.later = null; if (p.left) this.spikeLeft(p.volts); else this.wave.spike(t, 'V', p.volts, this.unipolar('V')); if (p.works) this.capture(!p.left, p.left); }
    if (!m || (this.d.icd && this.icd.busy)) return; const r = this.trial;
    if (this.aDue !== null && t >= this.aDue) {
      if (r && r.atrial) s.atrialOutput = this.trialVolts; const works = s.atrialOutput >= least(this.least('A'), s.atrialWidth) && this.arrives('A'), why = 'No P wave for the whole wait: the atrium is paced.';
      this.aCycle = t - max(this.lastAx, 0); this.lastSeenA = t; this.lastAP = t; this.lastAx = t; this.wave.spike(t, 'A', s.atrialOutput, this.unipolar('A')); const took = works && this.atrium('paced', []);
      this.mark('AP', took ? why : works ? why + ' The atrium was still refractory, or is fibrillating, and did not answer.' : why + (this.fault('A').open ? ' The wire is broken, and this pulse did not arrive.' : ' The output is below the threshold: the atrium does not answer.'), false, took); if (r && r.atrial) r.log.push({ t, volts: s.atrialOutput, took });
      if (m === 'AAI') this.newAtrialCycle(); else { this.aDue = null; this.inAV = true; this.atrialSinceV = true; this.vBlank = t + trunc(s.pavb); this.vDue = t + this.pacedAVNow; if (this.avoids) { const w = this.leave(); if (w) { this.vDue = w.due; this.aDue = t + this.lower; } } this.spans.push(this.vDue !== null ? { kind: 'av', start: t, end: this.vDue } : { kind: 'wait', start: t, end: t + this.lower }); }
    }
    if (!usesV(m)) return; const hyst = s.hysteresisRate < s.lowerRate && this.lastVSensed ? interval(s.hysteresisRate) : this.lower, alone = m === 'VVI' && t >= this.lastVx + hyst, ddi = m === 'DDI' && !this.inAV && t >= this.lastVx + this.lower, after = this.vDue !== null && t >= this.vDue, safe = this.safety === t;
    if (!(alone || ddi || after || safe)) return; if (r && !r.atrial) s.ventricularOutput = this.trialVolts; if (this.d.l) return this.paceBoth(safe, alone, ddi); const works = s.ventricularOutput >= least(this.least('V'), s.ventricularWidth) && this.arrives('V');
    let why = safe ? 'Safety pacing: a pulse 110 ms after the atrial one, in case the signal was not a beat.' : alone ? `No beat for ${t - this.lastVx} ms: the ventricle is paced.` : ddi ? `No beat for ${t - this.lastVx} ms at the lower rate: the ventricle is paced.` : 'The AV delay ended without a beat: the ventricle is paced.';
    this.wave.spike(t, 'V', s.ventricularOutput, this.unipolar('V')); const took = works && this.ventricle('paced', []); if (r && !r.atrial) r.log.push({ t, volts: s.ventricularOutput, took }); if (took && last(this.beats).paced < .9) why += ' The heart\'s own beat arrived at the same time: a fusion beat.';
    if (!works) why += this.fault('V').open ? ' The wire is broken, and this pulse did not arrive.' : ' The output is below the threshold: the ventricle does not answer.'; else if (!took) why += ' The ventricle was still refractory and did not answer.'; this.mark('VP', why, safe, took); this.newCycle(false);
  }
  paceBoth(safe, alone, ddi) {
    const t = this.t, s = this.set, v = s.ventricles, R = 'Right only', L = 'Left only', gap = v === 'Both' ? trunc(s.leftFirst) : 0, right = v !== L && s.ventricularOutput >= least(this.least('V'), s.ventricularWidth) && this.arrives('V'), left = v !== R && s.leftOutput >= least(this.least('L'), s.leftWidth) && this.arrives('L'), nowR = v !== L && gap <= 0, nowL = v !== R && gap >= 0;
    if (nowR) this.wave.spike(t, 'V', s.ventricularOutput, this.unipolar('V')); if (nowL) this.spikeLeft(s.leftOutput); const took = this.capture(right && nowR, left && nowL); if (gap > 0) this.later = { t: t + gap, left: false, volts: s.ventricularOutput, works: right }; else if (gap < 0) this.later = { t: t - gap, left: true, volts: s.leftOutput, works: left };
    if (this.trial && !this.trial.atrial) this.trial.log.push({ t, volts: s.ventricularOutput, took }); let why = safe ? 'Safety pacing, 110 ms after the atrial pulse. ' : alone || ddi ? `No beat for ${t - this.lastVx} ms. ` : 'The AV delay ended without a beat. ';
    why += v === R ? 'Only the right ventricle is paced.' : v === L ? 'Only the left ventricle is paced.' : gap === 0 ? 'Both ventricles are paced together.' : gap > 0 ? `The left ventricle is paced ${gap} ms before the right.` : `The right ventricle is paced ${-gap} ms before the left.`;
    if (v !== R && !left) why += this.fault('L').open ? ' The left wire is broken, and this pulse did not arrive.' : ' The left output is below its threshold, so the left side comes late. The device does not know.'; if (v !== L && !right) why += this.fault('V').open ? ' The right wire is broken, and this pulse did not arrive.' : ' The right output is below its threshold.';
    if ((right || left) && !took && gap === 0) why += ' The ventricle was still refractory and did not answer.'; const b = last(this.beats)?.sides; if (took && b && b.own !== null && b.own <= (b.right ?? 9999) + 20) why += b.shares.bundle > .4 ? ' The heart\'s own beat came at the same time and did most of the work (fusion).' : ' It meets the heart\'s own beat (fusion).';
    this.mark('VP', why, safe, took || (gap !== 0 && (gap > 0 ? right : left))); this.newCycle(false);
  }
  newCycle(sensed, lone = false, therapy = false) {
    const t = this.t, s = this.set; if (!sensed && !therapy && this.detects) this.carryOut(this.icd.paced(t, s)); const conducted = this.inAV; this.crossed = true; this.close('av'); this.close('wait'); this.lastVx = t; this.lastVSensed = sensed; this.inAV = false; this.vDue = null; this.safety = null; this.atrialSinceV = false; if (!sensed) { this.lastSeenV = t; this.peak = 5.3; }
    this.vrpEnd = t + (sensed && this.d.icd ? trunc(s.sensedBlank) : trunc(s.vrp)); this.spans.push({ kind: 'refractory', start: t, end: this.vrpEnd }); const m = this.mode;
    if (!usesA(m)) { this.spans.push({ kind: 'wait', start: t, end: t + (sensed && s.hysteresisRate < s.lowerRate ? interval(s.hysteresisRate) : this.lower) }); return; }
    this.pvarpEnd = t + (lone && sensed && s.extraBeatResponse ? max(400, trunc(s.pvarp)) : trunc(s.pvarp)); this.aBlank = t + trunc(s.pvab); this.spans.push({ kind: 'pvarp', start: t, end: this.pvarpEnd });
    this.aDue = (s.atrialBased || (this.avoids && this.letsThrough)) && conducted ? max(this.lastAx + this.lower, t + 1) : t + max(1, this.lower - this.pacedAVNow); this.spans.push({ kind: 'wait', start: t, end: this.aDue });
  }
  newAtrialCycle() { const t = this.t; this.close('wait'); this.lastAx = t; this.arpEnd = t + trunc(this.set.pvarp); this.aDue = t + this.lower; this.spans.push({ kind: 'pvarp', start: t, end: this.arpEnd }, { kind: 'wait', start: t, end: this.aDue }); }
  close(k) { for (let i = max(0, this.spans.length - 8); i < this.spans.length; i++) if (this.spans[i].kind === k && this.spans[i].end > this.t) this.spans[i].end = this.t; }
  mark(name, why, safety = false, captured = true) { this.marks.push({ t: this.t, name, why, safety, captured }); if (this.onmark) this.onmark(last(this.marks)); }
}
globalThis.PACE_ENGINE = { Engine, DEVICES, usual, older, interval, usesA, usesV, EVERY, KEEP };
})();
