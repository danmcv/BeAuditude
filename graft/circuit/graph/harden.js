// From FLOAT back to HARDEN: the edited circuit as a proper sheet. What was not touched keeps the lines it was drawn with, to the point;
// only joints that changed are wired again. The check in graph/layout.js then has the last word.
import { pinsOf, boxOf, roomOf, netsOf, moved, onWire, placeProbes, checkLayout, meet } from './layout.js'; import { G, NUDGE } from './rules.js'; import { route } from './route.js'; import { parseNetlist } from '../circuit/netlist.js';

const key = (p, n) => `${p[0]},${p[1]},${n}`, isMark = s => ['gnd', 'vcc', 'port'].includes(s.kind), FINE = 10; // hand-drawn sheets sit on half steps

/** Before the lines are drawn, the parts that were touched step into line: rule 5, with the prices of rule 6. Nobody goes further than NUDGE.reach from
 *  where the hand left it, so the arrangement stays the person's and only the almost-straight becomes straight. Returns { id: [dx, dy] }. */
export function inLine(base, st) {
  const before = new Map(base.layout.symbols.map(s => [s.id, s])), was = parseNetlist(base.circuit), read = { was, net: parseNetlist(st.text) }, home = new Map(st.symbols.map(s => [s.id, s.at])), rail = n => !n || n === 'GND' || n === 'VCC' || String(n).startsWith('~');
  const touched = st.symbols.filter(s => { const o = before.get(s.id), n = o && netsOf(o, was); return s.kind !== 'switch' && !s.with && (!o || !same(o, s) || n.some((x, i) => x !== s.nets[i])); }).map(s => s.id); if (!touched.length) return {};
  const far = symbols => symbols.reduce((t, s) => { const h = home.get(s.id); return t + Math.abs(s.at[0] - h[0]) + Math.abs(s.at[1] - h[1]); }, 0) / G * NUDGE.price, cost = (symbols, limit) => { const away = far(symbols), d = harden(base, { ...st, symbols }, { ...read, limit: limit - away }); return d ? d.score + away : Infinity; };
  let now = unstick(st, new Set(touched)), best = cost(now, Infinity), looks = Math.round(NUDGE.looks * Math.min(1, 45 / now.length)); const mates = new Map(); for (const o of [...st.symbols, ...st.ports.map(p => ({ id: '>' + p.id, nets: [p.net] }))]) for (const n of o.nets) if (!rail(n)) (mates.get(n) || mates.set(n, new Set()).get(n)).add(o.id);
  /** How many of a part's legs stand in line with a leg they are joined to. A step that loses some is not worth a drawing. */
  const inline = s => { const ps = pinsOf(s); let k = 0; s.nets.forEach((n, i) => { if (rail(n)) return; for (const o of now) if (o.id !== s.id && mates.get(n).has(o.id)) pinsOf(o).forEach((q, m) => { if (o.nets[m] === n && (q[0] === ps[i][0] || q[1] === ps[i][1])) k++; }); }); return k; };
  for (let round = 0, better = true; better && round < NUDGE.rounds; round++) { better = false;
    for (const id of touched) { const i = now.findIndex(s => s.id === id), s = now[i], h = home.get(id), ps = pinsOf(s), dxs = new Set([0]), dys = new Set([0]);
      s.nets.forEach((n, k) => { if (rail(n)) return; for (const o of [...now, ...st.ports.map(p => ({ id: p.id, at: p.at, kind: 'port', nets: [p.net] }))]) if (o.id !== id) pinsOf(o).forEach((q, m) => { if (o.nets[m] === n) { dxs.add(q[0] - ps[k][0]); dys.add(q[1] - ps[k][1]); } }); });
      const tries = [...dxs].flatMap(x => [...dys].map(y => [x, y])).filter(([x, y]) => (x || y) && Math.abs(s.at[0] + x - h[0]) <= NUDGE.reach && Math.abs(s.at[1] + y - h[1]) <= NUDGE.reach).sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1])).slice(0, NUDGE.tries);
      let pick = null; const was = inline(s); for (const [x, y] of tries) { if (!looks) break; const t = moved(s, x, y), r = roomOf(t); if (inline(t) < was) continue; if (now.some((o, k) => k !== i && meet(r, roomOf(o)))) continue; looks--; const next = now.with(i, t), c = cost(next, best); if (c < best - 1e-6) { best = c; pick = next; } }
      if (pick) { now = pick; better = true; } } }
  return Object.fromEntries(now.flatMap(s => { const h = home.get(s.id), d = [s.at[0] - h[0], s.at[1] - h[1]]; return d[0] || d[1] ? [[s.id, d]] : []; }));
}
/** Two parts drawn leg to leg share a spot. Once their joint is cut that spot would lie about it, so one of them steps to the nearest free place. */
function unstick(st, touched) {
  let now = st.symbols; const clash = (s, o) => pinsOf(s).some((p, i) => pinsOf(o).some((q, k) => s.nets[i] !== o.nets[k] && Math.abs(p[0] - q[0]) < G / 2 && Math.abs(p[1] - q[1]) < G / 2)), rank = s => (touched.has(s.id) ? 0 : 4) + (s.kind === 'switch' || s.with ? 8 : 0) + s.nets.length;
  for (let t = 0; t < 40; t++) { let pair = null; for (let i = 0; i < now.length && !pair; i++) for (let k = i + 1; k < now.length && !pair; k++) if (Math.abs(now[i].at[0] - now[k].at[0]) < 300 && Math.abs(now[i].at[1] - now[k].at[1]) < 300 && clash(now[i], now[k])) pair = rank(now[i]) <= rank(now[k]) ? i : k; if (pair === null) break;
    const s = now[pair], spots = []; for (let x = -10; x <= 10; x++) for (let y = -10; y <= 10; y++) if (x || y) spots.push([x * G, y * G]); spots.sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1])); const go = spots.find(d => { const t = moved(s, ...d), r = roomOf(t); return !now.some((o, k) => k !== pair && (meet(r, roomOf(o)) || clash(t, o))); }); if (!go) break; now = now.with(pair, moved(s, ...go)); }
  return now;
}
const same = (o, s) => o.at[0] === s.at[0] && o.at[1] === s.at[1] && (o.rot || 0) === (s.rot || 0) && !!o.mirror === !!s.mirror && (o.flip || '') === (s.flip || '');

/** base: as for replay. st: what replay returned. Returns { layout, problems }. With `limit`, only what the new lines cost: { score }, or null when they cost more. */
export function harden(base, st, { was = parseNetlist(base.circuit), net = parseNetlist(st.text), limit } = {}) {
  const old = base.layout, aside = old.symbols.filter(s => s.model === false || s.kind === 'text');
  if (!changedAnything(base, st)) return { layout: { ...old, eggs: st.eggs, plates: st.plates }, problems: [] };
  const pins = list => list.flatMap(s => pinsOf(s).map((p, i) => ({ p, net: s.nets[i], id: s.id }))).filter(q => q.net), extra = aside.filter(s => s.kind !== 'text').map(s => ({ ...s, nets: netsOf(s, was) }));
  const before = pins(old.symbols.filter(s => !isMark(s) && s.kind !== 'text' && s.model !== false).map(s => ({ ...s, nets: netsOf(s, was) }))), now = pins(st.symbols), nowAt = new Set([...now, ...pins(extra)].map(q => key(q.p, q.net))), beforeAt = new Set(before.map(q => key(q.p, q.net)));
  const marks = old.symbols.filter(s => isMark(s) && s.model !== false).map(s => ({ ...s, net: st.ports.find(p => p.id === s.id)?.net ?? netsOf(s, was)?.[0] ?? { gnd: 'GND', vcc: 'VCC' }[s.kind] })), named = marks.filter(m => m.kind === 'port').map(m => m.net), rail = new Set(['GND', 'VCC', ...named.filter((n, i) => named.indexOf(n) !== i)]);
  for (const s of base.stages || []) for (const q of s.quiet || []) rail.add(q);
  const changed = new Set(); for (const q of now) if (!beforeAt.has(key(q.p, q.net))) changed.add(q.net); for (const q of before) if (!nowAt.has(key(q.p, q.net))) changed.add(q.net); for (const m of marks) if (m.kind === 'port' && m.net !== (netsOf(m, was)?.[0] ?? m.net)) changed.add(m.net);
  const oldAt = new Map(old.symbols.map(s => [s.id, s])), shifted = st.symbols.filter(s => { const o = oldAt.get(s.id); return !o || key(o.at, o.rot || 0) !== key(s.at, s.rot || 0) || !!o.mirror !== !!s.mirror || (o.flip || '') !== (s.flip || ''); }), bodies = shifted.map(s => ({ nets: s.nets, tight: boxOf(s).map((v, i) => v + (i < 2 ? 2 : -2)), wide: boxOf(s).map((v, i) => v + (i < 2 ? -1 : 1)) })); // a part may stand on the end of its own wires, never on another's

  // ---- the old wires, piece by piece: a piece stays if every leg on it is still there, nothing new wants to join it, and no part now stands on it
  const pieces = []; for (const w of old.wires) { const on = pieces.filter(c => c.net === w.net && c.wires.some(o => o.pts.some(p => onWire(p, w)) || w.pts.some(p => onWire(p, o)))), one = { net: w.net, wires: [w, ...on.flatMap(c => c.wires)] }; for (const c of on) pieces.splice(pieces.indexOf(c), 1); pieces.push(one); }
  const over = w => w.pts.slice(1).some((p, i) => bodies.some(b => meet([Math.min(p[0], w.pts[i][0]) - .5, Math.min(p[1], w.pts[i][1]) - .5, Math.max(p[0], w.pts[i][0]) + .5, Math.max(p[1], w.pts[i][1]) + .5], b.nets.includes(w.net) ? b.tight : b.wide)));
  const kept = pieces.filter(c => ((rail.has(c.net) || !changed.has(c.net)) && !c.wires.some(over) && before.filter(q => q.net === c.net && c.wires.some(w => onWire(q.p, w))).every(q => nowAt.has(key(q.p, q.net))))), wires = kept.flatMap(c => c.wires);
  const done = new Set(), on = (p, n) => wires.some(w => w.net === n && onWire(p, w)), all = [...now, ...pins(extra)];
  const stay = marks.filter(m => on(m.at, m.net) || (all.some(q => q.net === m.net && q.p[0] === m.at[0] && q.p[1] === m.at[1]) && (rail.has(m.net) || !changed.has(m.net))));
  for (const q of all) if (on(q.p, q.net) || stay.some(m => m.net === q.net && m.at[0] === q.p[0] && m.at[1] === q.p[1]) || (!rail.has(q.net) && !changed.has(q.net) && !pieces.some(c => c.net === q.net))) done.add(key(q.p, q.net));
  for (const q of all) if (!rail.has(q.net) && !done.has(key(q.p, q.net)) && all.filter(o => o.net === q.net).length === 1 && !marks.some(m => m.net === q.net)) done.add(key(q.p, q.net)); // a leg that hangs free
  const ends = marks.filter(m => m.kind === 'port' && !stay.includes(m) && !rail.has(m.net)).map(m => ({ net: m.net, text: m.text, side: m.side || (m.id === 'OUT' ? 'right' : 'left'), at: m.at, was: old.symbols.find(s => s.id === m.id) }));
  const drawn = route({ symbols: [...st.symbols, ...extra], ends }, rail, limit ?? Infinity, { grid: FINE, laid: wires, done: q => done.has(key(q.p, q.net)) });
  if (limit !== undefined) return drawn && { score: drawn.score };
  if (!drawn) return { layout: null, problems: ['two parts stand on each other, or a leg lies on another wire'] };
  const ids = new Set(old.symbols.map(s => s.id)), fresh = drawn.marks.map(m => { const e = ends.find(e => e.text === m.id && m.kind === 'port'); let id = e?.was.id || m.id; if (!e) while (ids.has(id)) id = 'n' + id; ids.add(id); return { ...e?.was, ...m, id }; });
  const layout = { ...old, symbols: [...st.symbols.map(({ graft, ...s }) => s), ...aside, ...stay.map(({ net, ...s }) => s), ...fresh], wires: [...wires, ...drawn.wires] };
  layout.probes = Object.keys(net.probes).length ? keepProbes(layout, old.probes || [], net) : []; layout.eggs = st.eggs; layout.plates = st.plates;
  return { layout, problems: checkLayout(layout, net) };
}
const changedAnything = (base, st) => st.text !== base.circuit || st.symbols.some(s => { const o = base.layout.symbols.find(o => o.id === s.id); return !o || o.at[0] !== s.at[0] || o.at[1] !== s.at[1] || (o.rot || 0) !== (s.rot || 0) || !!o.mirror !== !!s.mirror || (o.flip || '') !== (s.flip || ''); });
/** Test points stay where they were while their wire is still there, and find a new place when it is not. */
function keepProbes(layout, old, net) { const held = old.filter(p => net.probes[p.probe] && layout.wires.some(w => w.net === net.probes[p.probe] && onWire(p.at, w))), missing = Object.fromEntries(Object.entries(net.probes).filter(([k]) => !held.some(p => p.probe === k))); return [...held, ...(Object.keys(missing).length ? placeProbes(layout, net, missing) : [])]; }
