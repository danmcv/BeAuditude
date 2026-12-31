// WHY: a pot's angle is not its share of the track. A person reads the dial, the circuit feels the track.
// Laws: B straight, A audio (log), A2 audio (two straight pieces), C the mirror of A. flip: wired backwards.
export const LAW = { B: x => x, A: x => (81 ** x - 1) / 80, C: x => 1 - (81 ** (1 - x) - 1) / 80, A2: x => x <= .5 ? .2 * x : .1 + 1.8 * (x - .5) };
/** Dial 0 to 10 -> share of the track 0 to 1. */
export const share = ({ law = 'B', flip } = {}, dial) => LAW[law](flip ? 1 - dial / 10 : dial / 10);
/** The other way round: which dial reading gives this share. */
export function dialOf(knob, want) { let lo = 0, hi = 10; const up = share(knob, 10) > share(knob, 0); for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (share(knob, mid) < want === up) lo = mid; else hi = mid; } return Math.round((lo + hi) * 5) / 10; }
