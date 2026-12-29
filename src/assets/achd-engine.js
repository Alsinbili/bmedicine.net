/* The model behind the congenital heart demo: HeartCircuit's own equations, written again for the browser and checked
   against the app. Chambers and vessels are parts, what joins what is a list. Simulated, for teaching only. */
(() => {
const STEP = 0.0005, TAU = Math.PI * 2, NAMES = ['hole', 'outlet', 'leak', 'lungs', 'stiff', 'squeeze', 'tone', 'fluid', 'airway', 'effort'];
const { min, max, exp, abs, sqrt, cos, pow } = Math;
const usual = () => ({ hole: 1, outlet: 1, leak: 1, lungs: 1, stiff: 1, squeeze: 1, tone: 1, fluid: 0, airway: 0, effort: 0 });
const atrium = p => p.nature === 'rightAtrium' || p.nature === 'leftAtrium', ventricle = p => p.nature === 'rightVentricle' || p.nature === 'leftVentricle';
function activation(s, period) { const peak = .32 * sqrt(period / .8) + .02, end = peak * 1.36; if (s < 0 || s >= end) return 0; return s < peak ? pow(.5 * (1 - cos(Math.PI * s / peak)), .6) : pow(.5 * (1 + cos(Math.PI * (s - peak) / (end - peak))), 1.2); }

class Heart {
  constructor(d) {
    Object.assign(this, d.s); this.paired = !!d.s.paired; if (this.nextV > 1e8) this.nextV = Infinity;
    this.parts = d.parts.map(p => ({ ...p, isA: atrium(p), isV: ventricle(p), left: p.nature === 'leftVentricle' })); this.joins = d.joins.map(j => ({ ...j, way: j.way.slice(), kind: j.way[0] }));
    this.L = this.parts.findIndex(p => p.left); this.R = this.parts.findIndex(p => p.nature === 'rightVentricle'); this.sense = this.ix('Upper arteries');
    this.feeds = {}; this.joins.forEach(j => { if (j.kind === 'valve' && this.parts[j.a].isA && this.parts[j.b].isV) this.feeds[j.a] = j.b; });
  }
  ix(n) { return this.parts.findIndex(p => p.name === n); }
  get rateNow() { return min(210, max(25, this.rate * (1 + .55 * this.reflexes * (.75 * this.prompt + .25 * this.reflex)))); }
  advance() {
    const P = this.parts, J = this.joins, dt = STEP; this.t += dt; const t = this.t, period = 60 / this.rateNow; let began = false;
    if (t >= this.nextA) { this.lastA = t; this.nextA = t + period; this.nextV = t + min(.16, .22 * period); }
    if (t >= this.nextV) { this.last = t; this.nextV = Infinity; began = true; }
    const e = activation(t - this.last - .04, min(period, 1.2)), relaxed = max(0, 1 - e), sa = t - this.lastA - .03, kick = sa < 0 || sa > .15 ? 0 : .5 * (1 - cos(TAU * sa / .15));
    const chest = this.chestRest - this.breathDepth * .5 * (1 - cos(TAU * t / 4.4)), harder = 1 + .35 * this.reflexes * max(this.reflex, -.4);
    let whole = 0; for (const p of P) if (p.isA || p.isV) whole += p.V;
    const around = min(200, exp(min(6, this.sacStiff * (whole - this.sacRoom))) - 1) + chest;
    const free = (v, x) => { const E = v.E * harder * e, still = max(0, 1 - e * min(1, v.E * harder / (v.left ? .9 : .45))), g = v.A * exp(min(9, v.k * (x - v.rest))); return [E * (x - v.rest) + still * (g - v.A), E + still * v.k * g]; };
    if (this.paired) {
      const wall = 45 * min(1, e) + 1.6 * relaxed, a = P[this.L], b = P[this.R]; let l, r;
      for (let i = 0; i < 2; i++) { l = free(a, a.V - this.septum); r = free(b, b.V + this.septum); const m = (wall * this.septum - (l[0] - r[0])) / (wall + l[1] + r[1]); this.septum -= m; l[0] += m * l[1]; r[0] -= m * r[1]; }
      a.p = l[0]; b.p = r[0];
    }
    const drag = .010 + .05 * min(1, e * 4);
    P.forEach((p, i) => {
      if (!p.isV) return; if (!(this.paired && (i === this.L || i === this.R))) p.p = free(p, p.V)[0];
      let into = 0; for (const j of J) if (j.b === i && j.kind === 'valve' && P[j.a].isA) into += max(0, j.q);
      p.p += around + drag * (p.left ? 1 : .5) * into; p.middle += (p.V - p.middle) * dt / 2;
    });
    P.forEach((v, i) => {
      if (v.isV) { v.wide = v.p; return; }
      if (v.isA) {
        let d = 0; const f = this.feeds[i]; if (f !== undefined) { const m = P[f].middle - P[f].V; d = m / sqrt(1 + m * m / 2025); }
        const full = v.V - 8 - v.pull * d; v.p = v.passive * full + kick * v.kick * (full <= 0 ? full : full / (1 + pow(full / 130, 3))) + around + .0006 * max(0, v.V - 90) * (v.V - 90); v.wide = v.p; return;
      }
      v.wide = v.nature === 'artery' ? v.V / v.C : v.nature === 'bodyVein' ? (v.V + 470 * this.reflexes * this.reflex * v.share) / v.C : v.V / v.C + chest; v.p = v.wide;
    });
    for (const j of J) if (j.kind === 'valve') P[j.b].p += j.way[4] * j.q;
    for (const j of J) {
      const a = P[j.a], b = P[j.b], w = j.way;
      switch (j.kind) {
        case 'valve': { const dp = a.p - b.p, area = j.q > 0 || (j.q === 0 && dp > 0) ? w[1] : w[2]; if (area <= .001) { j.q = 0; break; } const loss = 1 / (2500 * area * area), l = w[3] / area, next = (j.q + dt / l * dp) / (1 + dt / l * loss * abs(j.q)); j.q = j.q > 0 && next < 0 && w[2] <= .001 ? 0 : next; break; }
        case 'hole': { const dp = a.p - b.p; j.q = 40 * w[1] * dp / sqrt(abs(dp) + .5); break; }
        case 'tube': if (w[2] > 0) j.q += dt / w[2] * (a.wide - b.wide - w[1] * j.q); else j.q = (a.wide - b.wide) / w[1]; break;
        case 'body': j.q = (a.wide - b.wide) / (this.tone * w[1] / w[2] * (1 + .45 * this.reflexes * this.reflex)); break;
        case 'mixing': j.q = 0; break;
        case 'lung': j.q = (a.wide - b.wide) / w[1];
      }
    }
    const used = this.oxygenUse / 60 / (.0136 * this.haemoglobin);
    for (const j of J) {
      const up = P[j.q >= 0 ? j.a : j.b], down = P[j.q >= 0 ? j.b : j.a], dv = abs(j.q) * dt; let s = up.sat, room = max(down.V, 15);
      if (j.kind === 'body' && j.q > 0) { s = max(.05, s - used * j.way[3] / max(j.q, 12 * j.way[2])); if (down.nature === 'bodyVein') room = 420 * j.way[2]; }
      if (j.kind === 'mixing') { const a = P[j.a], b = P[j.b], x = a.sat - b.sat, m = j.way[1]; a.sat -= m * dt * x / max(a.V, 15); b.sat += m * dt * x / max(b.V, 15); }
      if (j.kind === 'lung') { if (j.q > 0) { s = (1 - this.lungShunt) * .98 + this.lungShunt * s; room = 120; } else s = down.sat; }
      down.sat += dv * (s - down.sat) / room;
    }
    for (const j of J) { P[j.a].V -= j.q * dt; P[j.b].V += j.q * dt; }
    const felt = P[this.sense].p; this.mean += (felt - this.mean) * dt / 2.5; this.lately += (felt - this.lately) * dt / 1.8;
    this.prompt += (max(-.5, min(1, (this.setPoint - this.lately) / 38)) - this.prompt) * dt / 1.2; this.reflex += (max(-.5, min(1, (this.setPoint - this.mean) / 38)) - this.reflex) * dt / 5;
    return began;
  }
  /** How fast the blood goes through a join, m/s, as Doppler would show it. */
  speed(j) {
    if (j.kind === 'valve') return j.q / (100 * max(j.q >= 0 ? j.way[1] : j.way[2], .01));
    if (j.kind === 'hole') { if (j.way[1] <= .001) return 0; const dp = this.parts[j.a].p - this.parts[j.b].p; return (dp < 0 ? -1 : 1) * sqrt(abs(dp)) / 2; }
    return 0;
  }
  /** Sets the running heart to the sliders. `base` is the heart as it was built. */
  take(d, l, base, X) {
    this.joins.forEach((j, i) => {
      const w = base.joins[i].way, n = j.name, hole = l.holes.includes(n), narrow = l.outlet === n ? d.outlet : 1;
      switch (w[0]) {
        case 'hole': j.way[1] = w[1] * (hole ? d.hole : 1) * narrow; break;
        case 'valve': j.way[1] = w[1] * narrow; j.way[2] = w[2] * (l.leak === n ? d.leak : 1); break;
        case 'mixing': j.way[1] = w[1] * min(1.6, d.hole); break;
        case 'tube': { const a = this.parts[j.a].nature; j.way[1] = w[1] * (hole ? 1 / max(.002, d.hole) : 1) * (a === 'bodyVein' || a === 'lungVein' ? 1 - X.open * d.effort : 1); break; }
        case 'lung': j.way[1] = .02 + (max(.02, w[1] * d.lungs) - .02) * (1 - X.open * d.effort * l.reserve * (w[1] * d.lungs > .1 ? .25 : 1));
      }
    });
    this.parts.forEach((p, i) => { if (!p.isV) return; const b = base.parts[i], main = p.name === l.pump; p.E = b.E * (main ? d.squeeze : 1) * (1 + X.squeeze * min(1, b.E / (p.left ? 2.5 : .5)) * d.effort); p.k = b.k * (main ? d.stiff : 1); });
    const s = base.s; this.tone = s.tone * d.tone / (1 + X.vessels * (.35 + .65 * l.reserve) * d.effort); this.rate = s.rate + l.climb * d.effort; this.setPoint = s.setPoint + X.pressure * d.effort; this.oxygenUse = s.oxygenUse * (1 + 7 * d.effort);
    this.breathDepth = s.breathDepth + X.breath * d.effort - (s.breathDepth + 7) * d.airway; this.chestRest = s.chestRest + 5 * d.airway;
    const more = d.fluid + X.blood * d.effort * l.reserve - this.given; if (more) { this.parts.forEach(p => { if (p.nature === 'bodyVein') p.V += more * p.share; }); this.given += more; }
  }
}

/** What was measured over some beats. */
class Read {
  constructor(h) { const p = h.parts.length, j = h.joins.length, f = (n, v) => new Float64Array(n).fill(v); this.P = h.parts.map(x => x.name); this.J = h.joins.map(x => x.name); this.n = 0; this.beats = 0; this.hi = f(p, -99); this.lo = f(p, 999); this.sum = f(p, 0); this.big = f(p, 0); this.small = f(p, 9999); this.ox = f(p, 0); this.gone = f(j, 0); this.came = f(j, 0); this.fast = f(j, 0); }
  add(h) {
    this.n++; h.parts.forEach((p, i) => { if (p.p > this.hi[i]) this.hi[i] = p.p; if (p.p < this.lo[i]) this.lo[i] = p.p; this.sum[i] += p.p; if (p.V > this.big[i]) this.big[i] = p.V; if (p.V < this.small[i]) this.small[i] = p.V; this.ox[i] += p.sat; });
    h.joins.forEach((j, i) => { if (j.q >= 0) this.gone[i] += j.q * STEP; else this.came[i] -= j.q * STEP; const v = h.speed(j); this.fast[i] = max(this.fast[i], j.kind === 'hole' ? abs(v) : v); });
  }
  static together(all) { const r = all[0], o = Object.assign(Object.create(Read.prototype), r); for (const k of ['hi', 'lo', 'sum', 'big', 'small', 'ox', 'gone', 'came', 'fast']) o[k] = r[k].slice(); for (const a of all.slice(1)) { o.n += a.n; o.beats += a.beats; for (let i = 0; i < o.P.length; i++) { o.hi[i] = max(o.hi[i], a.hi[i]); o.lo[i] = min(o.lo[i], a.lo[i]); o.sum[i] += a.sum[i]; o.big[i] = max(o.big[i], a.big[i]); o.small[i] = min(o.small[i], a.small[i]); o.ox[i] += a.ox[i]; } for (let i = 0; i < o.J.length; i++) { o.gone[i] += a.gone[i]; o.came[i] += a.came[i]; o.fast[i] = max(o.fast[i], a.fast[i]); } } return o; }
  has(n) { return this.P.includes(n); }
  get(k, n) { const i = this.P.indexOf(n); return i < 0 ? 0 : this[k][i]; }
  max(n) { return this.get('hi', n); } min(n) { return this.get('lo', n); } most(n) { return this.get('big', n); }
  mean(n) { return this.get('sum', n) / max(this.n, 1); } sat(n) { return this.get('ox', n) / max(this.n, 1); }
  get seconds() { return this.n * STEP; }
  flow(n) { const i = this.J.indexOf(n); return i < 0 ? 0 : (this.gone[i] - this.came[i]) / max(this.seconds, .001) * .06; }
  peak(n) { const i = this.J.indexOf(n); return i < 0 ? 0 : this.fast[i]; }
  leaked(n) { const i = this.J.indexOf(n); return i < 0 || this.gone[i] <= .01 ? 0 : this.came[i] / this.gone[i]; }
  get lungs() { return this.flow('Lungs'); } get body() { return this.flow('Upper body') + this.flow('Lower body'); }
}
function measure(h, settle, beats) { const end = h.t + settle; while (h.t < end) h.advance(); while (!h.advance()); const r = new Read(h); let seen = 0; while (seen < beats) { if (h.advance()) seen++; r.add(h); } r.beats = beats; return r; }

/** The numbers of the page, each read off the running heart; null where the heart does not have the part. */
const VALUE = {
  ratio: r => r.body > .01 ? r.lungs / r.body : 0, lungFlow: r => r.lungs, bodyFlow: r => r.body, output: r => r.flow('Aortic valve') + (r.has('RV') ? 0 : r.flow('Pulmonary valve')),
  aorticSat: r => 100 * r.sat('Aorta'), lungSat: r => 100 * r.sat('PA'), veinSat: r => 100 * (3 * r.sat('SVC') + r.sat('IVC')) / 4, aorta: r => r.max('Aorta'), arm: r => r.max('Upper arteries'), leg: r => r.max('Lower arteries'), armLeg: r => r.max('Upper arteries') - r.max('Lower arteries'),
  lungArtery: r => r.max('PA'), rv: r => r.has('RV') ? r.max('RV') : null, lv: r => r.max('LV'), ra: r => r.mean('RA'), la: r => r.mean('LA'), upperVein: r => r.mean('SVC'), lowerVein: r => r.mean('IVC'), across: r => r.mean('PA') - r.mean('LA'),
  rvSize: r => r.has('RV') ? r.most('RV') : null, lvSize: r => r.most('LV'), gradient: (r, l) => l.outlet ? 4 * r.peak(l.outlet) ** 2 : null, leaked: (r, l) => l.leak ? 100 * r.leaked(l.leak) : null, rate: r => r.seconds > 0 ? r.beats / r.seconds * 60 : 0
};
const PAIR = { aorta: 'Aorta', arm: 'Upper arteries', leg: 'Lower arteries', lungArtery: 'PA' }, FINE = ['ratio', 'lungFlow', 'bodyFlow', 'output', 'ra', 'la', 'upperVein', 'lowerVein', 'across'];
function text(k, r, l) { const v = VALUE[k](r, l); if (v === null) return null; return PAIR[k] ? `${Math.round(r.max(PAIR[k]))}/${Math.round(r.min(PAIR[k]))}` : FINE.includes(k) ? v.toFixed(1) : String(Math.round(v)); }
globalThis.ACHD_ENGINE = { STEP, NAMES, Heart, Read, measure, VALUE, text, usual };
})();
