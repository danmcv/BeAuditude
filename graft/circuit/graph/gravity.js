// WHY: after a lot of grafting a circuit is a tangle with uneven gaps. Transistors are what a circuit hangs from, so they hold still, and everything
// else resettles between them: joined legs want the same distance everywhere, along the way they already lie, and nothing may stand on anything.
import { pinsOf, roomOf, meet, moved } from './layout.js'; import { G, SPACE, GRAVITY, DEVICES } from './rules.js';

/** st: what replay returned. stageOf(symbol) -> its stage. only: ids that may move, or nothing for all. flags: nets drawn as labels, which pull on nobody. Returns { id: [dx, dy] }. */
export function gravitate(st, { stageOf = () => null, only = null, flags = new Set() } = {}) {
  const rail = n => !n || n === 'GND' || n === 'VCC' || String(n).startsWith('~') || flags.has(n), held = new Set(st.symbols.filter(s => DEVICES.has(s.kind)).map(s => stageOf(s))); // a stage with no transistor of its own hangs from its diodes
  const fixed = s => DEVICES.has(s.kind) || (s.kind === 'diode' && !held.has(stageOf(s))) || (only && !only.has(s.id)), joined = new Set(), home = new Map(st.symbols.map(s => [s.id, s.at]));
  let now = [...st.symbols, ...st.aside.map(s => ({ ...s, still: 1 })), ...st.ports.map(p => ({ id: '>' + p.id, kind: 'port', at: p.at, nets: [p.net], still: 1 }))].map(s => ({ ...s, still: s.still || fixed(s) }));
  const way = (s, p) => { const x = p[0] - s.at[0], y = p[1] - s.at[1]; return Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)]; }, busy = new Map(); for (const s of st.symbols) for (const n of s.nets) if (!rail(n)) busy.set(n, (busy.get(n) || 0) + 1);

  /** The joints as they lie now: each net's nearest neighbours, so a part is drawn to the one beside it and not across the sheet. */
  const ties = () => { const nets = new Map(), out = []; now.forEach((s, i) => pinsOf(s).forEach((p, k) => { const n = s.nets?.[k]; if (!rail(n)) (nets.get(n) || nets.set(n, []).get(n)).push({ i, k, p, d: way(s, p) }); }));
    for (const list of nets.values()) { const inn = [list[0]], rest = list.slice(1); while (rest.length) { let b = null; for (const x of inn) for (const y of rest) { const d = Math.hypot(x.p[0] - y.p[0], x.p[1] - y.p[1]); if (!b || d < b.d) b = { d, x, y }; } rest.splice(rest.indexOf(b.y), 1); inn.push(b.y); if (b.x.i !== b.y.i) out.push([b.x, b.y]); } } return out; };
  /** How uneasy the sheet is: gaps that are not the wanted size, and joints that need a corner. */
  const unease = () => measured().reduce((t, l) => { const p = pinsOf(now[l.a.i])[l.a.k], q = pinsOf(now[l.b.i])[l.b.k], d = [q[0] - p[0], q[1] - p[1]]; return t + Math.abs(d[l.along] - l.want) + Math.abs(d[1 - l.along]) + (Math.abs(d[1 - l.along]) < 1 ? 0 : 40); }, 0);
  const measured = () => ties().map(([a, b]) => { const dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1], along = Math.abs(dx) >= Math.abs(dy) ? 0 : 1, same = a.d[0] === b.d[0] && a.d[1] === b.d[1]; // facing legs keep a short gap; stacked or side by side they need room for a body
      const gap = same ? (along ? SPACE.stack : SPACE.column) : a.d[along] && b.d[along] ? SPACE.slack : SPACE.slack / 1.5; return { a, b, along, want: (along ? Math.sign(dy) : Math.sign(dx)) * gap }; });
  const before = unease();
  for (let round = 0; round < GRAVITY.rounds; round++) {
    const links = measured();
    for (const l of links) { joined.add(now[l.a.i].id); joined.add(now[l.b.i].id); }
    for (let k = 0; k < GRAVITY.steps; k++) {
      const push = now.map(() => [0, 0, 0]);
      for (const { a, b, along, want } of links) { const A = now[a.i], B = now[b.i], p = pinsOf(A)[a.k], q = pinsOf(B)[b.k], off = [0, 1].map(i => q[i] - p[i] - (i === along ? want : 0)), share = A.still || B.still ? 1 : .5; if (!A.still) { push[a.i][0] += off[0] * share; push[a.i][1] += off[1] * share; push[a.i][2]++; } if (!B.still) { push[b.i][0] -= off[0] * share; push[b.i][1] -= off[1] * share; push[b.i][2]++; } }
      now = now.map((s, i) => push[i][2] ? moved(s, push[i][0] / push[i][2] * GRAVITY.pull, push[i][1] / push[i][2] * GRAVITY.pull) : s); apart();
    }
  }
  /** Rooms that overlap move apart the short way. */
  function apart() { const rooms = now.map(s => { const r = roomOf(s); return [r[0] - s.at[0], r[1] - s.at[1], r[2] - s.at[0], r[3] - s.at[1]]; }), at = i => { const [x, y] = now[i].at, r = rooms[i]; return [r[0] + x, r[1] + y, r[2] + x, r[3] + y]; }; for (let t = 0; t < 3; t++) for (let i = 0; i < now.length; i++) for (let j = i + 1; j < now.length; j++) { const A = now[i], B = now[j]; if ((A.still && B.still) || A.kind === 'port' || B.kind === 'port') continue; if (Math.abs(A.at[0] - B.at[0]) > 260 || Math.abs(A.at[1] - B.at[1]) > 260) continue; const a = at(i), b = at(j), m = GRAVITY.air, x = Math.min(a[2], b[2]) - Math.max(a[0], b[0]) + m, y = Math.min(a[3], b[3]) - Math.max(a[1], b[1]) + m; if (x <= 0 || y <= 0) continue; const side = x < y ? 0 : 1, by = (side ? y : x) * ((side ? a[1] + a[3] : a[0] + a[2]) < (side ? b[1] + b[3] : b[0] + b[2]) ? 1 : -1), v = side ? [0, by] : [by, 0], half = A.still || B.still ? 1 : .5; if (!A.still) now[i] = moved(A, -v[0] * half, -v[1] * half); if (!B.still) now[j] = moved(B, v[0] * half, v[1] * half); } }

  // ---- onto the grid, one at a time from the anchors outward: the free spot nearby where most legs stand in line with what they are joined to
  const links = ties(), near = new Map(now.map((s, i) => [i, []])); for (const [a, b] of links) { near.get(a.i).push([a.k, b]); near.get(b.i).push([b.k, a]); }
  const placed = now.map(s => !!s.still), order = []; for (let ring = now.flatMap((s, i) => s.still ? [i] : []); ring.length;) { const next = [...new Set(ring.flatMap(i => near.get(i).map(([, o]) => o.i)))].filter(i => !placed[i] && !order.includes(i)); order.push(...next); ring = next; } now.forEach((s, i) => { if (!placed[i] && !order.includes(i)) order.push(i); });
  const rooms = now.map(roomOf), free = (r, i) => !now.some((o, k) => k !== i && placed[k] && o.kind !== 'port' && meet(rooms[k], r));
  for (const i of order) { const s = now[i]; if (!joined.has(s.id)) { const h = home.get(s.id), t = { ...moved(s, h[0] - s.at[0], h[1] - s.at[1]) }; now[i] = t; if (free(roomOf(t), i)) { rooms[i] = roomOf(t); placed[i] = true; continue; } }
    const snap = v => Math.round(v / G) * G, c = [snap(s.at[0]), snap(s.at[1])]; let best = null; for (let R = GRAVITY.look; !best && R < 40; R += 8) for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) {
      const t = moved(s, c[0] + x * G - s.at[0], c[1] + y * G - s.at[1]), r = roomOf(t); if (!free(r, i)) continue; const ps = pinsOf(t);
      let cost = (Math.abs(t.at[0] - s.at[0]) + Math.abs(t.at[1] - s.at[1])) / G * 5; for (const [k, o] of near.get(i)) { const q = pinsOf(now[o.i])[o.k], dx = Math.abs(q[0] - ps[k][0]), dy = Math.abs(q[1] - ps[k][1]), w = placed[o.i] ? 1 : .3; cost += w * (Math.min(dx, dy) < 1 ? 0 : 40) + w * (dx + dy) / G; } if (!best || cost < best.cost - 1e-9) best = { cost, t }; }
    if (best) now[i] = best.t; rooms[i] = roomOf(now[i]); placed[i] = true; }
  if (unease() > before * .98) return {}; // it lay as well as this already
  return Object.fromEntries(now.flatMap(s => { const h = home.get(s.id); if (!h || s.still) return []; const d = [s.at[0] - h[0], s.at[1] - h[1]].map(Math.round); return d[0] || d[1] ? [[s.id, d]] : []; }));
}
