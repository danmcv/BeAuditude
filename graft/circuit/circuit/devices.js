// WHY: a device is only "what current flows for these voltages, and how fast does it change".
// Adding a new part means adding one entry here; the solver never changes.
export const VT = 0.025852;
const LIM = 40;
function ex(v, nvt) { const c = Math.min(v, LIM * nvt), e = Math.exp(c / nvt); return [e + (v - c) * e / nvt, e / nvt]; }

// eval(v, p, I, G): v = pin voltages, I[pin] = current into the device, G[pin*n+pin] = dI/dV
export const DEVICES = {
  R: { pins: 2, main: 'value', eval(v, p, I, G) { const g = 1 / Math.max(p.value, 1e-3), i = (v[0] - v[1]) * g; I[0] = i; I[1] = -i; G[0] = G[3] = g; G[1] = G[2] = -g; }, linear: true },
  C: { pins: 2, main: 'value', capacitor: true },
  D: { pins: 2, defaults: { is: 1e-7, n: 1.3 }, eval(v, p, I, G) {
    const [e, d] = ex(v[0] - v[1], p.n * VT), i = p.is * (e - 1), g = p.is * d + 1e-12; I[0] = i; I[1] = -i; G[0] = G[3] = g; G[1] = G[2] = -g; } },
  NPN: { pins: 3, defaults: { is: 14.34e-15, hfe: 200, br: 4 }, eval(v, p, I, G) { // C B E, Ebers-Moll
    const [ef, df] = ex(v[1] - v[2], VT), [er, dr] = ex(v[1] - v[0], VT), { is, hfe, br } = p;
    const ic = is * (ef - er) - is / br * (er - 1), ib = is / hfe * (ef - 1) + is / br * (er - 1);
    const cF = is * df, cR = -is * dr * (1 + 1 / br), bF = is / hfe * df, bR = is / br * dr;
    I[0] = ic; I[1] = ib; I[2] = -ic - ib;
    G[0] = -cR; G[1] = cF + cR; G[2] = -cF; G[3] = -bR; G[4] = bF + bR; G[5] = -bF;
    G[6] = cR + bR; G[7] = -(cF + cR + bF + bR); G[8] = cF + bF; } },
  NMOS: { pins: 3, defaults: { vth: 2.1, kp: 0.17 }, eval(v, p, I, G) { // D G S, square law
    let vd = v[0], vs = v[2], s = 1; if (vd < vs) { [vd, vs] = [vs, vd]; s = -1; }
    const vo = v[1] - vs - p.vth, vds = vd - vs; let i = 0, gm = 0, gd = 1e-9;
    if (vo > 0) { if (vds < vo) { i = p.kp * (vo - vds / 2) * vds; gm = p.kp * vds; gd += p.kp * (vo - vds); } else { i = p.kp / 2 * vo * vo; gm = p.kp * vo; } }
    i += 1e-9 * vds; const D = s > 0 ? 0 : 2, S = 2 - D;
    I[D] = i; I[S] = -i; I[1] = 0; G.fill(0);
    G[D * 3 + D] = gd; G[D * 3 + 1] = gm; G[D * 3 + S] = -gd - gm; G[S * 3 + D] = -gd; G[S * 3 + 1] = -gm; G[S * 3 + S] = gd + gm; } },
  // A PNP is an NPN in the mirror: turn every voltage and current round. Germanium ones only need a larger `is`.
  PNP: { pins: 3, defaults: { is: 1e-14, hfe: 150, br: 4 }, eval(v, p, I, G) { DEVICES.NPN.eval(v.map(x => -x), p, I, G); for (let k = 0; k < 3; k++) I[k] = -I[k]; } },
  // Depletion JFET: the same square law as a MOSFET with a threshold below zero, and a gate that conducts once it is pushed above the source.
  NJF: { pins: 3, defaults: { vth: -1.2, kp: 1.5e-3, is: 1e-14 }, eval(v, p, I, G) {
    DEVICES.NMOS.eval(v, p, I, G); for (const o of [0, 2]) { const [e, d] = ex(v[1] - v[o], VT), i = p.is * (e - 1), g = p.is * d; I[1] += i; I[o] -= i; G[4] += g; G[3 + o] -= g; G[o * 3 + 1] -= g; G[o * 3 + o] += g; } } },
  // Op-amp: OUT, +, -. Finite gain, a small output resistance, and an output that cannot reach the rails. No bandwidth limit.
  OPAMP: { pins: 3, inputs: [1, 2], defaults: { gain: 2e4, hi: 7.5, lo: 1.5, ro: 75 }, eval(v, p, I, G) {
    const mid = (p.hi + p.lo) / 2, half = (p.hi - p.lo) / 2, A = p.gain * (p.ramp ?? 1), x = A * (v[1] - v[2]) / half, t = Math.tanh(x), g = 1 / p.ro, s = Math.max(A * (1 - t * t), 1e-3);
    I[0] = (v[0] - mid - half * t) * g; I[1] = I[2] = 0; G.fill(0); G[0] = g; G[1] = -s * g; G[2] = s * g; } },
  L: { pins: 2, main: 'value', inductor: true, defaults: { r: 100 }, eval(v, p, I, G) { const g = 1 / p.r, i = (v[0] - v[1]) * g; I[0] = i; I[1] = -i; G[0] = G[3] = g; G[1] = G[2] = -g; } }, // at rest it is only its wire
};
/** Which pins the signal goes in at. Everything else of a device is a way out. */
export const inputsOf = type => DEVICES[type]?.inputs || [1];
