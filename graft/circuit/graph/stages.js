// WHY: "which stage is this part in, and what is it doing there" should be read off the wiring, not typed in,
// so the answer keeps up as the circuit grows. Everything here is an observation; a person may overrule it.
//
// The zoning rule (Daniel, Dec 28 2026):
//   - a resistor extends the zone it touches;
//   - a capacitor on a side branch makes a hemizone inside its zone, and pairs with an inductor found there;
//   - a capacitor in the signal path is a bridge: across a zone edge the two zones overlap on it,
//     inside one zone it is a semizonal bridge between that zone's two halves;
//   - a part that leads from a later point back to an earlier one, around one or more transistors, closes a loop zone
//     that rings everything it encloses (a Fuzz Face is one zone of two transistors inside the loop of its 100k).
//
// A stage marked `aside` is not a step on the way from IN to OUT: a loop that leads back, or an equaliser hung on a stage.
// Its parts are always stated, it has no place in the count, and it never pulls its neighbours' parts towards itself.

import { inputsOf } from '../circuit/devices.js';
const isIn = (l, i) => inputsOf(l.type).includes(i), entry = l => l.nodes.filter((_, i) => isIn(l, i));
const twoPin = l => l.nodes.length === 2;

/** Rails carry no signal: ground, any supply source that no stage starts from, and any node a stage declares `quiet`
 *  (a half-supply reference held still by a large capacitor). */
export function railsOf(net, stages) {
  const starts = new Set(stages.map(s => s.from));
  return new Set(['GND', ...stages.flatMap(s => s.quiet || []), ...net.lines.filter(l => l.type === 'V' && !starts.has(l.nodes[0])).map(l => l.nodes[0])]);
}

/** Every part gets a zone. Returns { of: { name: {...} }, hemizones: [...], rails }.
 *  of[name] = { stage, by: 'stated' | 'wiring', kind, also?, hemizone? }
 *  kind: extends | hemizone | bridge | semibridge | feedback | device | source
 *  loops: [{ id, stage, devices: [enclosed transistors], via: [the parts that close the loop] }] */
export function observeStages(net, stages) {
  const steps = stages.filter(s => !s.aside), rails = railsOf(net, stages), edges = new Set(steps.flatMap(s => [s.from, s.to]));
  const asideOf = l => stages.find(s => s.aside && s.parts?.includes(l.name));
  const lines = net.lines.filter(l => !(l.type === 'V' && l.nodes.every(n => rails.has(n))));
  const inner = l => l.nodes.filter(n => !rails.has(n) && !edges.has(n));

  // 1. Islands: nodes joined by parts without crossing a stage edge or a rail.
  const up = new Map(), find = n => { while (up.get(n) !== n) n = up.get(n); return n; };
  for (const l of lines) { if (asideOf(l)) continue; const ns = inner(l); for (const n of ns) if (!up.has(n)) up.set(n, n); for (const n of ns) up.set(find(n), find(ns[0])); }
  const touch = new Map();
  for (const l of lines) { if (asideOf(l)) continue; const ns = inner(l); if (!ns.length) continue; const k = find(ns[0]); if (!touch.has(k)) touch.set(k, new Set()); for (const n of l.nodes) if (edges.has(n)) touch.get(k).add(n); }

  // 2. An island between a stage's start and end is that stage. One that hangs on a single edge loads
  //    the stage that ends there, because it shapes that stage's output.
  const pick = t => steps.find(s => t.has(s.from) && t.has(s.to)) || steps.find(s => t.has(s.to)) || steps.find(s => t.has(s.from)) || null;
  const of = {};
  for (const l of lines) {
    const stated = stages.find(s => s.parts?.includes(l.name)), ns = inner(l);
    const seen = stated || pick(ns.length ? touch.get(find(ns[0])) : new Set(l.nodes.filter(n => edges.has(n))));
    of[l.name] = { stage: seen?.id ?? null, by: stated ? 'stated' : 'wiring', kind: l.type === 'V' ? 'source' : twoPin(l) && l.type !== 'D' ? 'extends' : 'device' };
  }

  // 3. Inside each zone: what lies on the way through, and what hangs off to the side.
  const hemizones = [], loops = [];
  for (const s of stages) {
    const mine = lines.filter(l => of[l.name].stage === s.id), way = through(mine, s.from, s.to, rails);
    const pins = new Set(mine.filter(l => !twoPin(l)).flatMap(l => l.nodes));
    for (const l of mine) {
      const z = of[l.name]; z.onPath = way.lines.has(l.name); if (!twoPin(l) || l.nodes.some(n => rails.has(n))) continue;
      const inside = encloses(mine, l, rails); if (!inside.length) continue;
      const id = inside.join('+'); let loop = loops.find(o => o.stage === s.id && o.id === id); if (!loop) loops.push(loop = { id, stage: s.id, devices: inside, via: [] });
      loop.via.push(l.name); z.kind = 'feedback'; z.loop = id;
    }
    for (const l of mine) {
      const z = of[l.name];
      if (z.kind === 'feedback') continue;
      if (l.type === 'C' && z.onPath) {
        const edge = l.nodes.find(n => edges.has(n)), other = edge && stages.find(o => o !== s && (o.from === edge || o.to === edge));
        if (other) { z.kind = 'bridge'; z.also = other.id; } else z.kind = 'semibridge';
      }
    }
    // side groups: parts off the path, joined without crossing the path or a device pin
    const side = mine.filter(l => twoPin(l) && !of[l.name].onPath && of[l.name].kind !== 'feedback'), wall = n => rails.has(n) || way.nodes.has(n) || pins.has(n);
    const g = new Map(), root = n => { while (g.get(n) !== n) n = g.get(n); return n; };
    for (const l of side) { const ns = l.nodes.filter(n => !wall(n)); for (const n of ns) if (!g.has(n)) g.set(n, n); for (const n of ns) g.set(root(n), root(ns[0])); }
    const groups = new Map();
    for (const l of side) { const ns = l.nodes.filter(n => !wall(n)), k = ns.length ? root(ns[0]) : '=' + l.name; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(l); }
    for (const parts of groups.values()) {
      const caps = parts.filter(l => l.type === 'C'); if (!caps.length) continue;
      const nodes = new Set(parts.flatMap(l => l.nodes).filter(n => !rails.has(n)));
      const pairs = mine.filter(l => l.type === 'L' && (parts.includes(l) || l.nodes.some(n => nodes.has(n) && caps.some(c => c.nodes.includes(n))))).map(l => l.name);
      const h = { id: caps.map(c => c.name).join('+'), stage: s.id, caps: caps.map(c => c.name), parts: [...new Set([...parts.map(l => l.name), ...pairs])], pairs };
      hemizones.push(h); for (const p of h.parts) { of[p].hemizone = h.id; if (caps.some(c => c.name === p)) of[p].kind = 'hemizone'; }
    }
  }
  return { of, hemizones, loops, rails };
}

/** The transistors a part closes a loop around: those on a way from one of its ends to the other that goes
 *  forward through them (in at the base or gate, out at the other pins) without using the part itself. */
function encloses(lines, part, rails) {
  const at = new Map(), add = (n, m, name, dev) => { if (rails.has(n) || rails.has(m)) return; if (!at.has(n)) at.set(n, []); at.get(n).push([m, name, dev]); };
  for (const l of lines) { if (l === part) continue; if (twoPin(l)) { add(l.nodes[0], l.nodes[1], l.name, false); add(l.nodes[1], l.nodes[0], l.name, false); } else for (const n of entry(l)) l.nodes.forEach((m, i) => { if (!isIn(l, i)) add(n, m, l.name, true); }); }
  const found = new Set(); let budget = 100000;
  for (const [a, b] of [part.nodes, [...part.nodes].reverse()]) {
    const onN = new Set([a]), devs = [];
    const walk = n => {
      if (n === b) { devs.forEach(d => found.add(d)); return; }
      for (const [m, name, dev] of at.get(n) || []) { if (onN.has(m) || budget-- < 0) continue; onN.add(m); if (dev) devs.push(name); walk(m); if (dev) devs.pop(); onN.delete(m); }
    };
    walk(a);
  }
  return lines.filter(l => found.has(l.name)).map(l => l.name);
}

/** Signal goes through a transistor one way only: in at its base or gate (the middle node), out at the others. */
const passes = (l, n) => twoPin(l) || entry(l).includes(n);

/** Nodes and lines on any way from a to b that uses each part and each node once, and each transistor forwards. */
function through(lines, a, b, rails) {
  const at = new Map();
  for (const l of lines) { const ns = l.nodes.filter(n => !rails.has(n)); for (const n of ns) { if (!at.has(n)) at.set(n, []); if (passes(l, n)) for (const m of ns) if (m !== n) at.get(n).push([m, l.name]); } }
  const nodes = new Set(), used = new Set(), pathN = [a], pathL = [], onN = new Set([a]), onL = new Set(); let budget = 200000;
  const walk = n => {
    if (n === b) { pathN.forEach(x => nodes.add(x)); pathL.forEach(x => used.add(x)); return; }
    for (const [m, name] of at.get(n) || []) {
      if (onN.has(m) || onL.has(name) || budget-- < 0) continue;
      onN.add(m); onL.add(name); pathN.push(m); pathL.push(name); walk(m); pathN.pop(); pathL.pop(); onN.delete(m); onL.delete(name);
    }
  };
  if (at.has(a)) walk(a);
  return { nodes, lines: used };
}

/** Where one part sits in its zone: what the signal meets before it, beside it and after it. */
export function position(net, stages, zones, name) {
  const z = zones.of[name]; if (!z || !z.stage) return null;
  const rails = zones.rails, steps = stages.filter(s => !s.aside), s = stages.find(s => s.id === z.stage), index = steps.indexOf(s);
  const mine = net.lines.filter(l => zones.of[l.name]?.stage === s.id), me = mine.find(l => l.name === name);
  const depth = new Map([[s.from, 0]]); let rim = [s.from];
  while (rim.length) { const next = []; for (const l of mine) for (const n of l.nodes) if (rim.includes(n) && passes(l, n)) for (const m of l.nodes) if (!rails.has(m) && !depth.has(m)) { depth.set(m, depth.get(n) + 1); next.push(m); } rim = next; }
  const d = n => depth.get(n) ?? Infinity, sig = l => l.nodes.filter(n => !rails.has(n)).sort((p, q) => d(p) - d(q));
  const ns = sig(me), inN = ns[0], outN = ns.at(-1), others = mine.filter(l => l !== me);
  const beside = others.filter(l => twoPin(me) && twoPin(l) && ns.length === 2 && ns.every(n => l.nodes.includes(n))).map(l => l.name);
  const before = others.filter(l => l.nodes.includes(inN) && !beside.includes(l.name) && d(sig(l)[0]) < d(inN)).map(l => l.name);
  const outs = ns.length > 1 ? ns.slice(1) : ns; // a transistor hands on from every pin but the one it is driven at
  const after = others.filter(l => !beside.includes(l.name) && !before.includes(l.name) && outs.some(o => l.nodes.includes(o) && (d(sig(l).at(-1)) > d(o) || sig(l).length === 1 || l.nodes.includes(s.to)))).map(l => l.name);
  const rail = me.nodes.find(n => rails.has(n));
  const role = z.kind === 'feedback' ? 'feedback' : !twoPin(me) ? 'device' : ns.length === 1 ? 'shunt' : z.onPath ? 'path' : 'side';
  return { stage: s.id, aside: !!s.aside, index, count: steps.length, role, kind: z.kind, also: z.also || null, hemizone: z.hemizone || null, loop: z.loop || null, by: z.by, rail: role === 'shunt' ? rail : null,
    in: inN, out: outN, before, beside, after, prev: inN === s.from && index > 0 ? steps[index - 1].id : null, next: !s.aside && outs.includes(s.to) && index < steps.length - 1 ? steps[index + 1].id : null };
}

/** The netlist lines a selectable name stands for, including a trim's own part. */
export function linesBehind(net, trims, id, using) {
  const t = (trims || []).filter(t => t.target === id).map(t => t.part);
  return [...new Set([...using(net, id), ...t.flatMap(p => using(net, p))])];
}

/** Which way the signal goes through every part: { in: [nodes], out: [nodes] }. A part to a rail has its one signal node in both.
 *  A part that closes a loop runs backwards, from the later point to the earlier one. */
export function directions(net, stages, zones) {
  const rails = zones.rails, dir = new Map(), depth = new Map(), aside = new Set(stages.filter(s => s.aside).map(s => s.id)), lines = net.lines.filter(l => l.type !== 'V');
  const walk = (from, mine) => { let rim = from; while (rim.length) { const next = []; for (const l of mine) for (const n of l.nodes) if (rim.includes(n) && passes(l, n)) for (const m of l.nodes) if (!rails.has(m) && !depth.has(m)) { depth.set(m, depth.get(n) + 1); next.push(m); } rim = next; } };
  // The main path first, so a loop hung beside it cannot act as a short cut; then each side circuit from where it starts.
  // Within the main path, the parts on the way through go before the branches beside it: a side branch that reaches a junction
  // in fewer parts (a feed forward) must not make the main path look as if it ran backwards there.
  const first = stages.find(s => !s.aside)?.from, main = lines.filter(l => !aside.has(zones.of[l.name]?.stage));
  if (first) { depth.set(first, 0); walk([first], main.filter(l => zones.of[l.name]?.onPath || !twoPin(l)));
    for (const done = new Set(); ;) { let n = null; for (const [k, v] of depth) if (!done.has(k) && (n === null || v < depth.get(n))) n = k; if (n === null) break; done.add(n); // then the branches, nearest junction first
      for (const l of main) if (l.nodes.includes(n) && passes(l, n)) for (const m of l.nodes) if (!rails.has(m) && !depth.has(m)) depth.set(m, depth.get(n) + 1); } }
  for (const s of stages.filter(s => s.aside)) if (depth.has(s.from)) walk([s.from], lines.filter(l => zones.of[l.name]?.stage === s.id));
  for (const l of lines) {
    const z = zones.of[l.name], ns = [...new Set(l.nodes.filter(n => !rails.has(n)))], s = stages.find(s => s.id === z?.stage);
    if (!twoPin(l)) { dir.set(l.name, { in: entry(l).filter(n => !rails.has(n)), out: l.nodes.filter((n, i) => !isIn(l, i) && !rails.has(n)) }); continue; }
    if (ns.length < 2) { dir.set(l.name, { in: ns, out: ns }); continue; }
    let [a, b] = ns, d = n => depth.get(n) ?? Infinity; if (d(b) < d(a)) [a, b] = [b, a];
    if (s?.aside ? a === s.to || (b !== s.to && b === s.from) : z?.kind === 'feedback') [a, b] = [b, a];
    dir.set(l.name, d(a) === d(b) ? { in: ns, out: ns } : { in: [a], out: [b] });
  }
  return dir;
}

/** What surrounds the chosen lines, junction by junction, with transistors as three-legged things and not as points (Daniel's idea).
 *  centre: the transistor the picture is built round, when the choice is one, or hangs on one: a resistor to a rail, or a part across two legs.
 *  nodes:  the junctions the choice touches, each { node, side: 'before' | 'after' | 'both' }.
 *  devices: every transistor shown, { name, type, pins, node } (node: the junction it is met at).
 *  items:  everything else, { names, at: [junctions and legs it reaches], rail: 'power' | 'ground' | null, before (it brings the signal there), me, role }. Reaching two makes it a bridge.
 *  role:   'path' (the signal comes in or goes on through it), 'bias' (it goes to power or ground), or 'feedback' (it lies across a shown
 *          transistor's legs, or leads from one leg back to another through two-legged parts only). A crowded picture folds all but 'path'.
 *  Every transistor shown brings its own way to power and ground. rails: legs that sit straight on a rail, { node: rail, device }. */
export function around(net, zones, dir, mine, idOf = n => n) {
  const rails = zones.rails, lines = net.lines.filter(l => l.type !== 'V'), my = lines.filter(l => mine.includes(l.name)), three = l => !twoPin(l);
  const at = n => lines.filter(l => l.nodes.includes(n)), live = l => [...new Set(l.nodes.filter(n => !rails.has(n)))], devices = n => at(n).filter(three);
  const feed = n => !rails.has(n) && !devices(n).length && at(n).some(l => l.type === 'R' && l.nodes.some(m => m !== 'GND' && rails.has(m))) && at(n).some(l => l.type === 'C' && l.nodes.includes('GND'));
  const railOf = (l, n) => { if (!twoPin(l)) return null; const o = l.nodes.find(m => m !== n); return o === 'GND' ? 'ground' : rails.has(o) || feed(o) ? 'power' : null; };
  // Junctions of the choice. One that only joins two of its own lines (inside a pot) is not a junction to anything.
  const mineAt = [...new Set(my.flatMap(live))].filter(n => at(n).some(l => !my.includes(l)) || my.length === 1);
  let centre = my.length === 1 && three(my[0]) ? my[0] : null;
  if (!centre && my.length === 1 && mineAt.length && (mineAt.length === 2 || railOf(my[0], mineAt[0]))) centre = devices(mineAt[0]).find(q => mineAt.every(n => q.nodes.includes(n))) || null;
  const sideOf = n => { const i = my.some(l => dir.get(l.name)?.in.includes(n)), o = my.some(l => dir.get(l.name)?.out.includes(n)); return i && o ? 'both' : i ? 'before' : 'after'; };
  const nodes = mineAt.map(node => ({ node, side: sideOf(node) })), shown = centre ? [{ name: centre.name, type: centre.type, pins: centre.nodes, node: null }] : [];
  if (!centre) for (const { node } of nodes) { const q = devices(node).find(q => !my.includes(q) && !shown.some(s => s.name === q.name)); if (q) shown.push({ name: q.name, type: q.type, pins: q.nodes, node }); }
  const legs = new Set(shown.flatMap(q => q.pins).filter(n => !rails.has(n))), reach = new Set([...mineAt, ...legs]), items = new Map(), anyLeg = new Set(lines.filter(three).flatMap(l => l.nodes));
  const comesBack = (l, n) => { const q = shown.find(q => q.pins.includes(n)); if (!q) return false; const goal = new Set(q.pins.filter(p => p !== n && !rails.has(p))), seen = new Set([n]), rim = l.nodes.filter(m => m !== n && !rails.has(m));
    while (rim.length) { const m = rim.pop(); if (seen.has(m)) continue; seen.add(m); if (goal.has(m)) return true; if (anyLeg.has(m)) continue; for (const k of at(m)) if (twoPin(k) && k !== l) rim.push(...k.nodes.filter(o => !rails.has(o) && !seen.has(o))); } return false; };
  const roleOf = (l, hits, rail, me) => me ? 'path' : rail ? 'bias' : zones.of[l.name]?.kind === 'feedback' || (hits.length > 1 && shown.some(q => hits.every(h => q.pins.includes(h)))) || (hits.length === 1 && twoPin(l) && comesBack(l, hits[0])) ? 'feedback' : 'path';
  for (const l of lines) {
    if (shown.some(q => q.name === l.name) || (my.includes(l) && !centre)) continue; const hits = live(l).filter(n => reach.has(n)), rail = hits.length === 1 ? railOf(l, hits[0]) : null;
    if (!hits.some(n => mineAt.includes(n)) && !(rail && l.type === 'R' && (centre || shown.some(q => q.pins[0] === hits[0] || q.pins[2] === hits[0])))) continue; // from afar, only the legs its current runs through
    const id = idOf(l.name), was = items.get(id), me = my.includes(l), role = roleOf(l, hits, rail, me);
    if (was) { was.names.push(l.name); was.at = [...new Set([...was.at, ...hits])]; was.rail = was.rail === rail ? rail : null; was.me ||= me; was.role = was.role === role ? role : 'path'; } else items.set(id, { id, names: [l.name], at: hits, rail, me, role, before: !!dir.get(l.name)?.out.includes(hits[0]) });
  }
  return { centre: centre?.name || null, nodes, devices: shown, items: [...items.values()], rails: shown.flatMap(q => q.pins.map((n, i) => rails.has(n) ? { device: q.name, pin: i, rail: n } : null).filter(Boolean)), own: [...new Set(my.filter(l => !three(l)).flatMap(l => l.nodes).filter(n => rails.has(n)))] };
}
