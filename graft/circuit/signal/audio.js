// WHY: a waveform is only evidence. The judge is what it sounds like, so any circuit can be played.
export function pluck({ freq = 110, amp = 0.15, seconds = 1.5, rate = 48000 } = {}) { // simple string: decaying harmonics, highs die first
  const n = Math.round(seconds * rate), out = new Float64Array(n);
  for (let h = 1; h <= 12; h++) { const a = Math.sin(Math.PI * h * 0.18) / h, d = 0.9 / (1 + 0.35 * h), w = 2 * Math.PI * freq * h * Math.sqrt(1 + 0.0001 * h * h) / rate; for (let k = 0; k < n; k++) out[k] += a * Math.exp(-k / rate / d) * Math.sin(w * k); }
  let m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); const on = 0.002 * rate; for (let k = 0; k < n; k++) out[k] *= amp / m * Math.min(1, k / on); return out;
}
/** Plays samples through a circuit. Works in slices so the page stays alive; onProgress(0..1) may return false to stop. */
export async function render(circuit, input, { rate = 48000, source = 'IN', node = 'OUT', onProgress = () => true, slice = 600 } = {}) {
  const s = circuit.start(1 / rate), i = circuit.index.get(node), out = new Float64Array(input.length);
  for (let k = 0; k < input.length; k++) { out[k] = s.step({ [source]: input[k] })[i]; if (k % slice === slice - 1) { if (onProgress(k / input.length) === false) return null; await new Promise(r => setTimeout(r)); } }
  let y = 0, px = out[0]; const a = Math.exp(-2 * Math.PI * 10 / rate); return out.map(v => { y = a * (y + v - px); px = v; return y; }); // drop the DC
}
