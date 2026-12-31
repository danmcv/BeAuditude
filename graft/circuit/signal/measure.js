// WHY: ears hear level, harmonics and touch, so the numbers we report are those, not raw samples.
const db = x => 20 * Math.log10(Math.max(x, 1e-15));

/** Steady sine through a circuit. Returns the last `keep` periods of each probe. */
export function tone(circuit, { source = 'IN', amp = 0.1, freq = 196, periods = 8, keep = 4, perCycle = 200, probes = ['OUT'] } = {}) {
  const w = 2 * Math.PI * freq, o = circuit.run(t => ({ [source]: amp * Math.sin(w * t) }), periods / freq, 1 / (freq * perCycle), probes);
  return { traces: Object.fromEntries(probes.map(p => [p, o[p].slice(-keep * perCycle)])), keep, perCycle, freq };
}
export function vpp(v) { let a = Infinity, b = -Infinity; for (const x of v) { if (x < a) a = x; if (x > b) b = x; } return b - a; }

/** Harmonics in dB relative to the fundamental: h[0] is H2, h[1] is H3 ... */
export function spectrum(trace, keep, count = 11) {
  const n = trace.length, mag = m => { let r = 0, i = 0; const w = 2 * Math.PI * m * keep / n; for (let k = 0; k < n; k++) { r += trace[k] * Math.cos(w * k); i -= trace[k] * Math.sin(w * k); } return Math.hypot(r, i); };
  const f = mag(1), hs = Array.from({ length: count - 1 }, (_, k) => mag(k + 2) / f);
  return { harmonics: hs.map(db), thd: Math.hypot(...hs), vpp: vpp(trace) };
}
export function response(circuit, node, freqs, source = 'IN') { return freqs.map(f => { const [r, i] = circuit.ac(f, source)(node); return { f, db: db(Math.hypot(r, i)), deg: Math.atan2(i, r) * 180 / Math.PI }; }); }
export const logspace = (a, b, n) => Array.from({ length: n }, (_, k) => a * (b / a) ** (k / (n - 1)));
export { db };

/** The pitch of a steady sound in Hz, or null when it is silent or has none: the shortest delay at which the sound matches itself. */
export function pitch(v, rate, { low = 40, high = 1500, floor = .02 } = {}) {
  const n = v.length, mean = v.reduce((a, b) => a + b, 0) / n, x = Float64Array.from(v, q => q - mean); if (vpp(x) < floor) return null;
  const from = Math.max(2, Math.floor(rate / high)), to = Math.min(n >> 1, Math.ceil(rate / low)), m = new Float64Array(to + 2), W = n - to - 1; // the same window for every delay, so none is favoured
  for (let L = from - 1; L <= to; L++) { let a = 0, e = 0; for (let k = 0; k < W; k++) { a += x[k] * x[k + L]; e += x[k] * x[k] + x[k + L] * x[k + L]; } m[L] = 2 * a / e; }
  const peaks = []; for (let L = from; L < to; L++) if (m[L] > m[L - 1] && m[L] >= m[L + 1]) peaks.push(L); const best = Math.max(...peaks.map(L => m[L])); if (!(best > .8)) return null;
  const L = peaks.find(L => m[L] > best - .04), d = (m[L - 1] - m[L + 1]) / (2 * (m[L - 1] - 2 * m[L] + m[L + 1])); return rate / (L + d);
}
/** 110 -> { name: 'A2', cents: 0 } */
export function noteOf(hz) { const k = 69 + 12 * Math.log2(hz / 440), r = Math.round(k); return { name: ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'][r % 12] + (Math.floor(r / 12) - 1), cents: Math.round((k - r) * 100) }; }
