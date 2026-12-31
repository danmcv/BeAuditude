// WHY: a drawing is also a claim about what is joined to what. This module reads a layout file as geometry
// (where every pin lands, which wire it meets) so the claim can be checked against the netlist.
// It knows shapes only as pin positions; how a symbol looks is the screen's business (ui/symbols.js).

/** Pin positions of each symbol kind before it is turned, in the order the netlist names the nodes. */
export const PINS = {
  resistor: [[-40, 0], [40, 0]], variable: [[-40, 0], [40, 0]], capacitor: [[-40, 0], [40, 0]], diode: [[-40, 0], [40, 0]], link: [[-40, 0], [40, 0]],
  npn: [[20, -40], [-40, 0], [20, 40]],   // C B E
  nmos: [[20, -40], [-40, 0], [20, 40]],  // D G S
  pnp: [[20, -40], [-40, 0], [20, 40]], njf: [[20, -40], [-40, 0], [20, 40]], // drawn upright like the others; flip 'v' puts a PNP's emitter on top
  opamp: [[40, 0], [-40, -20], [-40, 20]], // OUT + -
  inductor: [[-40, 0], [40, 0]],
  pot: [[0, -60], [40, 0], [0, 60]],      // lug 3, wiper, lug 1
  gnd: [[0, 0]], vcc: [[0, 0]], port: [[0, 0]],
};
/** Half width and half height of each kind, for hit areas, shading and zooming. */
export const SIZE = { resistor: [40, 12], variable: [40, 16], capacitor: [40, 16], diode: [40, 12], link: [40, 6], npn: [40, 40], nmos: [40, 40], pnp: [40, 40], njf: [40, 40], opamp: [40, 40], inductor: [40, 14], pot: [40, 60], gnd: [14, 18], vcc: [14, 14], port: [10, 10], box: [40, 24], text: [4, 4] };

const turn = ([x, y], s) => {
  if (s.flip === 'h' || s.mirror) x = -x; if (s.flip === 'v') y = -y;
  const r = ((s.rot || 0) % 360 + 360) % 360;
  return r === 90 ? [-y, x] : r === 180 ? [-x, -y] : r === 270 ? [y, -x] : [x, y];
};
/** Where each pin of a symbol sits on the sheet. */
export function pinsOf(s) {
  if (s.kind === 'switch') return [s.at, ...Object.values(s.throws)];
  const local = s.pins || PINS[s.kind] || [];
  return local.map(p => { const [x, y] = turn(p, s); return [s.at[0] + x, s.at[1] + y]; });
}
/** The box a symbol covers: [x0, y0, x1, y1]. */
export function boxOf(s) {
  if (s.kind === 'switch') { const ps = pinsOf(s), xs = ps.map(p => p[0]), ys = ps.map(p => p[1]); return [Math.min(...xs) - 8, Math.min(...ys) - 8, Math.max(...xs) + 8, Math.max(...ys) + 8]; }
  let [w, h] = SIZE[s.kind] || [20, 20]; if ((s.rot || 0) % 180) [w, h] = [h, w];
  return [s.at[0] - w, s.at[1] - h, s.at[0] + w, s.at[1] + h];
}
/** The room a symbol keeps for itself and its words: a name sits above a lying part and beside a standing one. */
export function roomOf(s) {
  const b = boxOf(s), ps = pinsOf(s), ys = ps.map(p => p[1]), mark = (net, y) => s.nets.some((n, i) => n === net && ps[i][1] === y), lies = !((s.rot || 0) % 180) && ['resistor', 'variable', 'capacitor', 'diode', 'inductor', 'link'].includes(s.kind); if (lies) return [b[0] - 4, b[1] - 24, b[2] + 4, b[3] + 8];
  const [near, far] = s.kind === 'pot' ? [6, 60] : [8, 66], leftward = s.kind === 'pot' && !s.mirror && s.flip !== 'h'; // a pot's name sits away from its wiper
  return [b[0] - (leftward ? far : near), b[1] - 1 - (mark('VCC', Math.min(...ys)) ? 26 : 0), b[2] + (leftward ? near : far), b[3] + 1 + (mark('GND', Math.max(...ys)) ? 24 : 0)];
}
/** Do two boxes overlap? */
export const meet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
/** The same symbol somewhere else. */
export const moved = (s, dx, dy) => ({ ...s, at: [s.at[0] + dx, s.at[1] + dy], ...(s.throws ? { throws: Object.fromEntries(Object.entries(s.throws).map(([k, p]) => [k, [p[0] + dx, p[1] + dy]])) } : {}) });
/** The netlist lines one symbol stands for. */
export const linesOfSymbol = s => s.lines || (s.line ? [s.line] : []);

/** Which net each pin claims. Written in the layout only where the netlist cannot say (a pot, a switch). */
export function netsOf(s, net) {
  if (s.nets) return s.nets;
  if (s.kind === 'gnd') return ['GND']; if (s.kind === 'vcc') return ['VCC'];
  if (s.kind === 'switch') return [s.common, ...Object.keys(s.throws).map(k => s.throwNets?.[k] ?? null)];
  const l = net.lines.find(l => l.name === s.line);
  return l ? l.nodes : [];
}

const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const onSeg = (p, a, b) => (a[0] === b[0] && p[0] === a[0] && (p[1] - a[1]) * (p[1] - b[1]) <= 0) || (a[1] === b[1] && p[1] === a[1] && (p[0] - a[0]) * (p[0] - b[0]) <= 0);
const segs = w => w.pts.slice(1).map((p, i) => [w.pts[i], p]);
export const onWire = (p, w) => segs(w).some(([a, b]) => onSeg(p, a, b));

/** Dots where three or more ends of one net meet. */
export function junctions(layout, net) {
  const pins = layout.symbols.flatMap(s => { const ns = netsOf(s, net); return pinsOf(s).map((p, i) => ({ p, net: ns[i] })); }), out = [];
  const byNet = {}; for (const w of layout.wires) (byNet[w.net] ??= []).push(w);
  for (const [name, ws] of Object.entries(byNet)) {
    const seen = new Set();
    for (const p of ws.flatMap(w => w.pts)) {
      const k = p.join(); if (seen.has(k)) continue; seen.add(k);
      let deg = pins.filter(q => q.net === name && same(q.p, p)).length;
      for (const w of ws) for (const [a, b] of segs(w)) deg += same(p, a) || same(p, b) ? 1 : onSeg(p, a, b) ? 2 : 0;
      if (deg >= 3) out.push(p);
    }
  }
  return out;
}

/** Parts whose two ends are alike. */
const PLAIN = new Set(['resistor', 'variable', 'capacitor', 'inductor', 'link']);
/** Everything in the drawing that disagrees with the netlist. An empty list means the picture tells the truth. */
export function checkLayout(layout, net, probes = net.probes) {
  const bad = [], known = new Set(net.lines.map(l => l.name)), drawn = new Set(layout.symbols.flatMap(linesOfSymbol));
  for (const l of net.lines) if (!drawn.has(l.name) && !(layout.notDrawn && l.name in layout.notDrawn)) bad.push(`${l.name} is in the netlist but not in the drawing`);
  const ids = new Set();
  for (const s of layout.symbols) { if (ids.has(s.id)) bad.push(`two symbols are called ${s.id}`); ids.add(s.id); }
  const pins = [];
  for (const s of layout.symbols) {
    const ls = linesOfSymbol(s), ns = netsOf(s, net), ps = pinsOf(s);
    for (const n of ls) if (!known.has(n)) bad.push(`${s.id} points at ${n}, which is not in the netlist`);
    if (ns.length !== ps.length) bad.push(`${s.id} has ${ps.length} pins but claims ${ns.length} nets`);
    if (s.nets && ls.length) { const real = new Set(net.lines.filter(l => ls.includes(l.name)).flatMap(l => l.nodes)); for (const n of ns) if (n && n[0] !== '~' && !real.has(n)) bad.push(`${s.id} claims net ${n}, which ${ls.join('+')} does not touch`); }
    // which leg is on which net matters for everything but a plain two-ended part
    if (ls.length === 1 && known.has(ls[0]) && !['pot', 'switch'].includes(s.kind)) { const real = net.lines.find(l => l.name === ls[0]).nodes, fits = o => ns.every((n, i) => !n || n[0] === '~' || n === o[i]); if (!fits(real) && (!PLAIN.has(s.kind) || !fits([...real].reverse()))) bad.push(`${s.id} is joined the wrong way round: ${ns.join(', ')} instead of ${real.join(', ')}`); }
    ps.forEach((p, i) => { if (ns[i]) pins.push({ id: s.id, p, net: ns[i] }); });
  }
  for (const q of pins) {
    if (!layout.wires.some(w => w.net === q.net && onWire(q.p, w)) && !pins.some(o => o !== q && o.net === q.net && same(o.p, q.p)) && pins.some(o => o !== q && o.net === q.net)) bad.push(`${q.id}: a pin on ${q.net} at ${q.p} meets no ${q.net} wire`);
    const hit = layout.wires.find(w => w.net !== q.net && onWire(q.p, w)); if (hit) bad.push(`${q.id}: a pin on ${q.net} at ${q.p} lies on a ${hit.net} wire`);
  }
  for (const s of layout.symbols) if (PLAIN.has(s.kind) || s.kind === 'diode') { const [a, b] = pinsOf(s), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], hit = layout.wires.find(w => onWire(mid, w)); if (hit) bad.push(`a ${hit.net} wire runs through the body of ${s.id}`); }
  const byNet = {}; for (const w of layout.wires) (byNet[w.net] ??= []).push(w);
  for (const [name, ws] of Object.entries(byNet)) {
    for (const w of ws) for (const p of w.pts) { const hit = layout.wires.find(o => o.net !== name && onWire(p, o)); if (hit) bad.push(`a ${name} wire ends on a ${hit.net} wire at ${p}`); }
    if (name === 'GND' || name === 'VCC') continue; // rails are drawn as many separate marks
    const up = ws.map((_, i) => i), find = i => { while (up[i] !== i) i = up[i]; return i; };
    ws.forEach((a, i) => ws.forEach((b, j) => { if (i < j && (a.pts.some(p => onWire(p, b)) || b.pts.some(p => onWire(p, a)))) up[find(i)] = find(j); }));
    const flags = pins.filter(q => q.net === name && layout.symbols.find(s => s.id === q.id).kind === 'port').map(q => ws.findIndex(w => onWire(q.p, w))).filter(i => i >= 0); flags.forEach(i => { up[find(i)] = find(flags[0]); }); // pieces that each carry the net's flag are one net
    if (new Set(ws.map((_, i) => find(i))).size > 1) bad.push(`the wires of ${name} are drawn in separate pieces`);
  }
  for (const p of layout.probes || []) { const n = probes[p.probe]; if (!n) bad.push(`${p.probe} is not a probe in the netlist`); else if (!layout.wires.some(w => w.net === n && onWire(p.at, w))) bad.push(`${p.probe} is not drawn on its net ${n}`); }
  return bad;
}

/** Where to stand each test point when the layout does not say: on its own net's wire, with the tag in the clearest spot nearby. */
export function placeProbes(layout, net, probes = net.probes) {
  const boxes = layout.symbols.filter(s => s.kind !== 'text').map(boxOf), out = [];
  const over = (b, c) => Math.max(0, Math.min(b[2], c[2]) - Math.max(b[0], c[0])) * Math.max(0, Math.min(b[3], c[3]) - Math.max(b[1], c[1]));
  for (const [probe, node] of Object.entries(probes)) {
    let best = null;
    for (const w of layout.wires.filter(w => w.net === node)) for (const [a, b] of segs(w)) { const far = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = 0; k <= 4; k++) { const at = [a[0] + (b[0] - a[0]) * k / 4, a[1] + (b[1] - a[1]) * k / 4].map(v => Math.round(v / 2) * 2); if (!onSeg(at, a, b)) continue;
      for (const [dx, dy] of [[0, -26], [28, 0], [0, 26], [-28, 0], [26, -24], [26, 24], [-26, -24], [-26, 24]]) {
        const tag = [at[0] + dx, at[1] + dy], c = [tag[0] - 12, tag[1] - 12, tag[0] + 12, tag[1] + 12], words = Math.abs(dx) < 10 ? [tag[0] - 28, tag[1] - 44, tag[0] + 28, tag[1] - 12] : dx < 0 ? [tag[0] - 70, tag[1] - 14, tag[0] - 12, tag[1] + 14] : [tag[0] + 12, tag[1] - 14, tag[0] + 70, tag[1] + 14];
        let bad = 0; for (const o of [...boxes, ...out.map(p => [p.tag[0] - 14, p.tag[1] - 14, p.tag[0] + 14, p.tag[1] + 14])]) bad += over(c, o) * 4 + over(words, o);
        for (const v of layout.wires) for (const [p, q] of segs(v)) bad += over(c, [Math.min(p[0], q[0]) - 2, Math.min(p[1], q[1]) - 2, Math.max(p[0], q[0]) + 2, Math.max(p[1], q[1]) + 2]) * 3;
        bad -= Math.min(far, 60) / 10; if (!best || bad < best.bad) best = { bad, probe, at, tag };
      } } }
    if (best) out.push({ probe, at: best.at, tag: best.tag });
  }
  return out;
}

/** Words orbit their part: each name tries every side of its symbol and settles where it covers least of the others' symbols, words, wires
 *  and test points (Daniel's idea). words(symbol) -> { name, value }, or null for a symbol without any. Returns Map id -> { side, x, y, anchor, rows, box }. */
export function settleWords(layout, words, { probes = layout.probes || [] } = {}) {
  const LETTER = 7.7, LINE = 16, list = [], hard = [], lines = layout.wires.flatMap(w => segs(w)).map(([a, b]) => [Math.min(a[0], b[0]) - 1, Math.min(a[1], b[1]) - 1, Math.max(a[0], b[0]) + 1, Math.max(a[1], b[1]) + 1]);
  const over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const core = s => { const b = boxOf(s), lies = !((s.rot || 0) % 180); if (['resistor', 'variable', 'capacitor', 'diode', 'inductor'].includes(s.kind)) { const half = { resistor: 23, variable: 23, inductor: 25, capacitor: 7, diode: 12 }[s.kind], t = { resistor: 9, variable: 18, capacitor: 15, diode: 12, inductor: 9 }[s.kind]; return lies ? [s.at[0] - half, s.at[1] - t, s.at[0] + half, s.at[1] + t] : [s.at[0] - t, s.at[1] - half, s.at[0] + t, s.at[1] + half]; } if (s.kind === 'pot') { const m = s.flip === 'h' || s.mirror ? -1 : 1; return [s.at[0] - (m > 0 ? 11 : 42), s.at[1] - 38, s.at[0] + (m > 0 ? 42 : 11), s.at[1] + 38]; } if (s.kind === 'gnd' || s.kind === 'vcc') return [b[0], b[1] - (s.kind === 'vcc' ? 14 : 0), b[2], b[3]]; if (s.kind === 'port') { const w = (s.text || '').length * 12 + 12; return s.side === 'right' ? [s.at[0] - 4, s.at[1] - 11, s.at[0] + w, s.at[1] + 11] : [s.at[0] - w, s.at[1] - 11, s.at[0] + 4, s.at[1] + 11]; } return b; };
  for (const s of layout.symbols) { if (s.kind === 'text') { hard.push([s.at[0] - 4, s.at[1] - 14, s.at[0] + Math.max(...String(s.text).split('\n').map(t => t.length)) * 7, s.at[1] + 6 + 16 * (String(s.text).split('\n').length - 1)]); continue; } const c = core(s); hard.push(Object.assign(c, { id: s.id })); const w = words(s); if (w) list.push({ s, c, name: w.name || '', value: w.value || '' }); }
  for (const p of probes) hard.push([p.tag[0] - 11, p.tag[1] - 11, p.tag[0] + 11, p.tag[1] + 11]);
  for (const e of list) { const { s, c, name, value } = e, one = (name.length + (value ? value.length + 1 : 0)) * LETTER, two = Math.max(name.length, value.length) * LETTER, [x, y] = s.at, stands = (s.rot || 0) % 180 !== 0 || !['resistor', 'variable', 'capacitor', 'diode', 'inductor'].includes(s.kind), h = value ? 2 * LINE : LINE, spots = [];
    const flat = (side, cx, base, a = 'middle') => spots.push({ side, x: cx, y: base, anchor: a, rows: 1, box: a === 'middle' ? [cx - one / 2, base - 12, cx + one / 2, base + 4] : a === 'start' ? [cx, base - 12, cx + one, base + 4] : [cx - one, base - 12, cx, base + 4] }), tall = (side, px, a, cy = y) => { const top = cy - h / 2; spots.push({ side, x: px, y: top + 12.5, anchor: a, rows: value ? 2 : 1, box: a === 'start' ? [px, top, px + two, top + h] : a === 'end' ? [px - two, top, px, top + h] : [px - two / 2, top, px + two / 2, top + h] }); };
    tall('right', c[2] + 7, 'start'); tall('left', c[0] - 7, 'end'); flat('above', x, c[1] - 7); flat('below', x, c[3] + 16); tall('ne', c[2] + 5, 'start', c[1] - 4); tall('se', c[2] + 5, 'start', c[3] + 6); tall('nw', c[0] - 5, 'end', c[1] - 4); tall('sw', c[0] - 5, 'end', c[3] + 6); flat('above', x + 6, c[1] - 7, 'start'); flat('above', x - 6, c[1] - 7, 'end'); flat('below', x + 6, c[3] + 16, 'start'); flat('below', x - 6, c[3] + 16, 'end'); tall('over', x, 'middle', c[1] - h / 2 - 5); tall('under', x, 'middle', c[3] + h / 2 + 5);
    const first = s.label || (s.kind === 'opamp' ? 'below' : stands ? 'right' : 'above'); e.spots = spots.map((p, i) => ({ ...p, c: (p.side === first ? 0 : 14 + i * 1.5) + hard.reduce((t, q) => t + over(p.box, q) * (q.id === s.id ? 3 : 2), 0) + lines.reduce((t, q) => t + (over(p.box, q) > 0 ? 40 + over(p.box, q) * .6 : 0), 0) })).sort((a, b) => a.c - b.c); e.at = e.spots[0]; }
  // Everyone looks round again while the others stand still, until nobody wants to move.
  for (let pass = 0, moved = true; moved && pass < 12; pass++) { moved = false; for (const e of list) { let best = null, bc = 1e18; for (const p of e.spots) { if (p.c >= bc) break; let c = p.c; for (const o of list) if (o !== e) c += over(p.box, o.at.box) * 4; if (c < bc) { bc = c; best = p; } } if (best !== e.at) { e.at = best; moved = true; } } }
  return new Map(list.map(e => [e.s.id, e.at]));
}
