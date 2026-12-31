// WHY: a breadboard is parts + a hand-set trim + switches. The bench does what your hands do, then hands back a circuit.
import { parseNetlist, resolve } from './netlist.js';
import { Circuit } from './solver.js';

export class Bench {
  constructor(netText, trims = []) { this.text = netText; this.net = parseNetlist(netText); this.trims = trims; this.memo = new Map(); }
  /** values: part numbers. knobs: 0..1. switches: {sw:'up'} */
  build({ values, knobs, switches }) {
    const vars = { zero: 0, ...values, ...knobs };
    for (const t of this.trims) vars[t.part] = this.#trim(t, values);
    return new Circuit(resolve(this.net, vars, switches));
  }
  /** Finds the trim that puts a node at its target voltage: what you do with a screwdriver and a meter. */
  #trim(t, values) {
    const key = t.part + JSON.stringify(values); if (this.memo.has(key)) return this.memo.get(key);
    const net = t.on ? (this.first ??= parseNetlist(t.on)) : this.net; // a trimmer whose test joint was cut away stays where the untouched circuit had it
    let lo = Math.log(t.min), hi = Math.log(t.max); const target = values[t.target];
    for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2, vars = { zero: 0, ...values, ...t.knobs, [t.part]: Math.exp(mid) };
      const v = new Circuit(resolve(net, vars, t.switches)).dc().v(t.node); if (v > target) lo = mid; else hi = mid; }
    if (this.memo.size > 50) this.memo.clear(); const r = Math.exp((lo + hi) / 2); this.memo.set(key, r); return r;
  }
}
