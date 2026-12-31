// WHY: one matrix, three questions. Where does it rest (DC)? How does it lean (AC)? How does it move (transient)?
import { DEVICES } from './devices.js';

export class Circuit {
  constructor(parts) {
    this.parts = parts; this.index = new Map([['GND', -1]]); let n = 0;
    for (const p of parts) for (const nd of p.nodes) if (!this.index.has(nd)) this.index.set(nd, n++);
    this.n = n; this.src = parts.filter(p => p.type === 'V'); this.size = n + this.src.length;
    this.src.forEach((s, k) => { s.row = n + k; s.at = this.index.get(s.nodes[0]); });
    this.dev = parts.filter(p => p.type !== 'V' && p.type !== 'C' && p.type !== 'L').map(p => { const m = DEVICES[p.type].pins; return { f: DEVICES[p.type].eval, p: p.p, ix: p.nodes.map(x => this.index.get(x)), m, v: new Float64Array(m), I: new Float64Array(m), G: new Float64Array(m * m) }; });
    this.caps = parts.filter(p => p.type === 'C').map(p => ({ a: this.index.get(p.nodes[0]), b: this.index.get(p.nodes[1]), c: p.p.value, h: 0 }));
    this.coils = parts.filter(p => p.type === 'L').map(p => ({ a: this.index.get(p.nodes[0]), b: this.index.get(p.nodes[1]), l: p.p.value, r: Math.max(p.p.r, .1), i: 0 }));
    this.J = new Float64Array(this.size ** 2); this.F = new Float64Array(this.size);
  }
  v(node, x = this.x) { const i = this.index.get(node); if (i === undefined) throw new Error(`No node ${node}`); return i < 0 ? 0 : x[i]; }

  stamp(x, { gmin = 1e-12, scale = 1, capG = 0, drive = null }) {
    const { J, F, size: N, n } = this; J.fill(0); F.fill(0);
    for (const d of this.dev) {
      const { ix, m, v, I, G } = d; for (let a = 0; a < m; a++) v[a] = ix[a] < 0 ? 0 : x[ix[a]];
      d.f(v, d.p, I, G);
      for (let a = 0; a < m; a++) { const i = ix[a]; if (i < 0) continue; F[i] += I[a]; for (let b = 0; b < m; b++) if (ix[b] >= 0) J[i * N + ix[b]] += G[a * m + b]; }
    }
    if (capG) for (const { a, b, c, h } of this.caps) {
      const g = c * capG, i = ((a < 0 ? 0 : x[a]) - (b < 0 ? 0 : x[b]) - h) * g;
      if (a >= 0) { F[a] += i; J[a * N + a] += g; if (b >= 0) J[a * N + b] -= g; }
      if (b >= 0) { F[b] -= i; J[b * N + b] += g; if (a >= 0) J[b * N + a] -= g; }
    }
    for (const q of this.coils) { // backward Euler: the coil remembers its current, as a capacitor remembers its voltage
      const { a, b } = q, g = 1 / (q.r + q.l * capG), i = ((a < 0 ? 0 : x[a]) - (b < 0 ? 0 : x[b]) + q.l * capG * q.i) * g;
      if (a >= 0) { F[a] += i; J[a * N + a] += g; if (b >= 0) J[a * N + b] -= g; } if (b >= 0) { F[b] -= i; J[b * N + b] += g; if (a >= 0) J[b * N + a] -= g; }
    }
    for (let i = 0; i < n; i++) { J[i * N + i] += gmin; F[i] += gmin * x[i]; }
    for (const s of this.src) { J[s.row * N + s.at] += 1; J[s.at * N + s.row] += 1; F[s.at] += x[s.row]; F[s.row] = x[s.at] - (drive && s.name in drive ? drive[s.name] : s.p.value) * scale; }
  }
  newton(x, opt, { max = 60, tol = 1e-8, step = 0.5 } = {}) {
    for (let k = 0; k < max; k++) {
      this.stamp(x, opt); solveInPlace(this.J, this.F, this.size); let big = 0;
      for (let i = 0; i < this.size; i++) { const d = -this.F[i]; const lim = i < this.n ? Math.max(-step, Math.min(step, d)) : d; x[i] += lim; if (i < this.n) big = Math.max(big, Math.abs(d)); }
      if (big < tol) return true;
    }
    return false;
  }
  /** DC: coax the circuit up from a weak supply so Newton cannot get lost. */
  dc() {
    const x = new Float64Array(this.size), amps = this.parts.filter(p => p.type === 'OPAMP'); let ok = false; for (const a of amps) a.p.ramp = 1e-3;
    for (const scale of [0.1, 0.3, 0.6, 1]) for (const gmin of [1e-4, 1e-7, 1e-12]) ok = this.newton(x, { gmin, scale }, { max: 300, step: 0.3 });
    if (amps.length) for (let k = -2.5; k <= 0; k += .25) { for (const a of amps) a.p.ramp = 10 ** k; ok = this.newton(x, { scale: 1 }, { max: 400, step: 0.3 }); } // an op-amp's gain is wound up slowly, or Newton falls off its edge
    if (!ok) throw new Error('DC did not settle'); this.x = x; return this;
  }
  /** Resting current into each pin of each part, in netlist pin order (amps). A capacitor passes none at rest;
   *  a source reports the current it delivers. */
  currents() {
    if (!this.x) this.dc(); const out = {};
    for (const p of this.parts) {
      if (p.type === 'V') { out[p.name] = [-this.x[p.row]]; continue; }
      if (p.type === 'C') { out[p.name] = [0, 0]; continue; }
      const d = DEVICES[p.type], v = Float64Array.from(p.nodes, n => this.v(n)), I = new Float64Array(d.pins); d.eval(v, p.p, I, new Float64Array(d.pins ** 2)); out[p.name] = Array.from(I);
    }
    return out;
  }
  /** AC: complex gain from a source to every node, around the DC point. Real 2N system keeps one solver. */
  ac(freq, source) {
    if (!this.x) this.dc(); this.stamp(this.x, {}); const N = this.size, M = 2 * N, A = new Float64Array(M * M), b = new Float64Array(M), w = 2 * Math.PI * freq;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) A[i * M + j] = A[(i + N) * M + j + N] = this.J[i * N + j];
    const im = (i, j, g) => { A[i * M + j + N] -= g; A[(i + N) * M + j] += g; };
    for (const { a, b: q, c } of this.caps) { const g = w * c; if (a >= 0) im(a, a, g); if (q >= 0) im(q, q, g); if (a >= 0 && q >= 0) { im(a, q, -g); im(q, a, -g); } }
    for (const q of this.coils) { const X = w * q.l, d = q.r * q.r + X * X, re = q.r / d - 1 / q.r, g = -X / d, both = (i, j, k) => { A[i * M + j] += k * re; A[(i + N) * M + j + N] += k * re; im(i, j, k * g); }; const { a, b: c } = q; if (a >= 0) both(a, a, 1); if (c >= 0) both(c, c, 1); if (a >= 0 && c >= 0) { both(a, c, -1); both(c, a, -1); } }
    b[this.src.find(s => s.name === source).row] = 1; solveInPlace(A, b, M);
    return node => { const i = this.index.get(node); return i === undefined || i < 0 ? [0, 0] : [b[i], b[i + N]]; };
  }
  /** Transient, backward Euler, one step at a time, so a UI can pause between steps and never freeze. */
  start(dt) {
    if (!this.x) this.dc(); const x = Float64Array.from(this.x), self = this; this.misses = 0; for (const q of this.coils) q.i = ((q.a < 0 ? 0 : x[q.a]) - (q.b < 0 ? 0 : x[q.b])) / q.r;
    const hold = () => { for (const c of self.caps) c.h = (c.a < 0 ? 0 : x[c.a]) - (c.b < 0 ? 0 : x[c.b]); }; hold();
    return { x, step(drive) { if (!self.newton(x, { capG: 1 / dt, drive }, { tol: 1e-6 })) self.misses++; for (const q of self.coils) q.i = ((q.a < 0 ? 0 : x[q.a]) - (q.b < 0 ? 0 : x[q.b]) + q.l / dt * q.i) / (q.r + q.l / dt); hold(); return x; } };
  }
  /** drive(t) -> { sourceName: volts }. Returns one Float64Array per probe. */
  run(drive, seconds, dt, probes) {
    const steps = Math.round(seconds / dt), at = probes.map(p => this.index.get(p)), out = Object.fromEntries(probes.map(p => [p, new Float64Array(steps)])), s = this.start(dt);
    for (let k = 0; k < steps; k++) { const x = s.step(drive((k + 1) * dt)); probes.forEach((p, i) => { out[p][k] = x[at[i]]; }); }
    return out;
  }
}
function solveInPlace(A, b, n) { // Gaussian elimination, partial pivoting, skips zeros
  for (let k = 0; k < n; k++) {
    let p = k, m = Math.abs(A[k * n + k]); for (let i = k + 1; i < n; i++) { const a = Math.abs(A[i * n + k]); if (a > m) { m = a; p = i; } }
    if (m < 1e-300) throw new Error('A node is floating (singular matrix)');
    if (p !== k) { for (let j = k; j < n; j++) { const t = A[k * n + j]; A[k * n + j] = A[p * n + j]; A[p * n + j] = t; } const t = b[k]; b[k] = b[p]; b[p] = t; }
    const d = A[k * n + k]; for (let i = k + 1; i < n; i++) { const r = A[i * n + k]; if (r === 0) continue; const f = r / d; for (let j = k + 1; j < n; j++) A[i * n + j] -= f * A[k * n + j]; b[i] -= f * b[k]; }
  }
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < n; j++) s -= A[i * n + j] * b[j]; b[i] = s / A[i * n + i]; }
}
