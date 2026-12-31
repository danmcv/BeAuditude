// WHY: a pedal and a control loop are the same picture: blocks with gain, joined into paths and loops.
// A block is a function of frequency that returns a complex gain [re, im].
export const cx = {
  mul: ([a, b], [c, d]) => [a * c - b * d, a * d + b * c], add: ([a, b], [c, d]) => [a + c, b + d],
  div: ([a, b], [c, d]) => { const m = c * c + d * d; return [(a * c + b * d) / m, (b * c - a * d) / m]; },
  abs: ([a, b]) => Math.hypot(a, b), db: z => 20 * Math.log10(Math.max(Math.hypot(...z), 1e-15)), deg: ([a, b]) => Math.atan2(b, a) * 180 / Math.PI,
};
export const gain = k => () => [k, 0];
/** Transfer function from s-polynomials, highest power first: tf([1], [0.1, 1]) is 1/(0.1s+1). */
export const tf = (num, den) => f => { const s = [0, 2 * Math.PI * f], p = c => c.reduce((a, k) => cx.add(cx.mul(a, s), [k, 0]), [0, 0]); return cx.div(p(num), p(den)); };
export const delay = t => f => [Math.cos(2 * Math.PI * f * t), -Math.sin(2 * Math.PI * f * t)];
export const series = (...b) => f => b.reduce((a, g) => cx.mul(a, g(f)), [1, 0]);
export const parallel = (...b) => f => b.reduce((a, g) => cx.add(a, g(f)), [0, 0]);
/** Negative feedback: G / (1 + G H) */
export const loop = (G, H = gain(1)) => f => { const g = G(f); return cx.div(g, cx.add([1, 0], cx.mul(g, H(f)))); };

/** Bridge from circuit to process: each stage becomes a block, measured with its real load attached,
 *  so multiplying the blocks gives exactly the gain of the whole pedal. */
export function stagesFromCircuit(circuit, all, freqs, source = 'IN') {
  const stages = all.filter(s => !s.aside); // a loop or an equaliser hung on a stage is already inside that stage's gain
  const rows = stages.map(s => ({ ...s, gain: [], level: [] })), total = [];
  for (const f of freqs) { const at = circuit.ac(f, source); rows.forEach(r => { r.gain.push(cx.div(at(r.to), at(r.from))); r.level.push(cx.div(at(r.to), at(stages[0].from))); }); total.push(cx.div(at(stages.at(-1).to), at(stages[0].from))); }
  return { freqs, rows, total };
}
