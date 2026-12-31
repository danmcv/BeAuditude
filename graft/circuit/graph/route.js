// Wires on the grid. Each net is joined piece by piece along the cheapest path (PRICE in graph/rules.js). Another net may be crossed only
// straight through and never at a pin, a corner or a joint, so no drawing this makes can lie about what is joined.
import { boxOf, pinsOf, roomOf } from './layout.js'; import { G as SHEET, PRICE, DEVICES } from './rules.js';

const FREE = 0, FLAT = 1, UPRIGHT = 2, HELD = 3; // what runs over a grid point: nothing, a wire lying, a wire standing, or a pin, corner or joint
const STEP = [[1, 0], [0, 1], [-1, 0], [0, -1]];
let cost = new Float64Array(0), seen = new Int32Array(0), back = new Int32Array(0), pass = 0; // kept between calls: the sheet is searched thousands of times

/** symbols: placed parts. ends: marks for the signal's start and finish. rail: nets drawn as marks at each pin. Gives up, returning null, once the
 *  sheet costs more than `limit` or two nets collide. Returns { wires, marks, score }.
 *  grid: a finer one for a sheet drawn by hand. laid: wires that are there already and stay. done(pin): legs those wires already serve. */
export function route({ symbols, ends }, rail, limit = Infinity, { grid: G = SHEET, laid = [], done = () => false } = {}) {
  const pins = symbols.flatMap(s => pinsOf(s).map((p, i) => ({ p, net: s.nets[i], s }))), xs = [...pins.map(q => q.p[0]), ...ends.flatMap(e => e.at ? [e.at[0]] : [])], ys = [...pins.map(q => q.p[1]), ...ends.flatMap(e => e.at ? [e.at[1]] : [])];
  for (const w of laid) for (const p of w.pts) { xs.push(p[0]); ys.push(p[1]); } const down = v => Math.floor(v / G) * G, X = down(Math.min(...xs)) - 200, Y = down(Math.min(...ys)) - 200, W = Math.ceil((Math.max(...xs) + 200 - X) / G) + 1, H = Math.ceil((Math.max(...ys) + 200 - Y) / G) + 1, N = W * H;
  const cell = (x, y) => Math.round((y - Y) / G) * W + Math.round((x - X) / G), at = c => [X + c % W * G, Y + Math.floor(c / W) * G], ids = new Map(), idOf = n => { if (!ids.has(n)) ids.set(n, ids.size + 1); return ids.get(n); };
  const body = new Uint8Array(N), name = new Uint8Array(N), owner = new Int16Array(N), how = new Uint8Array(N), crossed = new Uint8Array(N), wires = [], marks = []; let score = 0;

  // ---- what stands on the sheet
  for (const s of symbols) {
    const b = boxOf(s), r = roomOf(s), own = new Set(pinsOf(s).map(p => cell(...p))), each = ([x0, y0, x1, y1], f) => { for (let x = Math.ceil((x0 + 1) / G) * G; x < x1; x += G) for (let y = Math.ceil((y0 + 1) / G) * G; y < y1; y += G) f(cell(x, y)); };
    each(r, c => { name[c] = 1; }); each(b, c => { name[c] = 0; if (!own.has(c)) body[c] = 1; });
  }
  for (const q of pins) { const c = cell(...q.p); if (!q.net) { body[c] = 1; continue; } if ((body[c] && !laid.length) || (owner[c] && owner[c] !== idOf(q.net))) return null; body[c] = 0; owner[c] = idOf(q.net); how[c] = HELD; }
  const walk = pts => pts.flatMap((p, i) => { if (!i) return [cell(...p)]; const a = cell(...pts[i - 1]), b = cell(...p), step = (b > a ? 1 : -1) * (p[1] === pts[i - 1][1] ? 1 : W), out = []; for (let c = a; c !== b;) out.push(c += step); return out; });
  for (const w of laid) { const id = idOf(w.net), corner = new Set(w.pts.map(p => cell(...p))), c = walk(w.pts); c.forEach((k, i) => { if (owner[k] && owner[k] !== id) { crossed[k] = 1; return; } how[k] = corner.has(k) || how[k] ? HELD : Math.abs((c[i + 1] ?? c[i - 1]) - k) === 1 ? FLAT : UPRIGHT; owner[k] = id; }); }
  const lay = (cells, net) => {
    const id = idOf(net), turns = cells.filter((c, i) => i && i < cells.length - 1 && cells[i + 1] - c !== c - cells[i - 1]);
    cells.forEach((c, i) => { if (owner[c] && owner[c] !== id) { crossed[c] = 1; score += PRICE.crossing; return; } const straight = i && i < cells.length - 1 && !turns.includes(c); how[c] = straight && !how[c] ? (Math.abs(cells[i + 1] - c) === 1 ? FLAT : UPRIGHT) : HELD; owner[c] = id; if (name[c]) score += PRICE.name; });
    score += turns.length * PRICE.bend + (cells.length - 1) * PRICE.step; wires.push({ net, pts: [cells[0], ...turns, cells.at(-1)].map(at) });
  };

  // ---- rails: a mark at the pin, or one step beside it where a mark on the pin would lie on its side
  let count = 0;
  for (const q of pins) { const { p: [x, y], net, s } = q;
    if (!rail.has(net) || done(q)) continue; const [cx, cy] = s.at, down = net === 'GND' ? 1 : -1, beside = Math.abs(x - cx) > Math.abs(y - cy) + 1 && !(DEVICES.has(s.kind) && Math.abs(y - cy) === 40), dx = beside ? Math.sign(x - cx) : 0, dy = beside ? 0 : Math.sign(y - cy) || 1; let spot = [x, y];
    if (beside) { const path = walk([[x, y], [x + dx * SHEET, y], [x + dx * SHEET, y + down * SHEET]]); if (path.slice(1).every(c => !owner[c] && !body[c])) { const was = score; lay(path, net); score = was; spot = at(path.at(-1)); } }
    const wrong = !beside && dy !== down; if (wrong) score += PRICE.wrongWay; const behind = cell(spot[0], spot[1] + (wrong ? -down : down) * SHEET); if (owner[behind] || body[behind]) score += PRICE.crowded;
    marks.push(net === 'GND' ? { id: `gnd${++count}`, kind: 'gnd', at: spot, nets: [net], ...(wrong ? { up: 1 } : {}) } : net === 'VCC' ? { id: `vcc${++count}`, kind: 'vcc', at: spot, nets: [net], ...(wrong ? { down: 1 } : {}) } : { id: `flag${++count}`, kind: 'port', at: spot, text: net, side: dx < 0 ? 'left' : 'right', nets: [net] });
  }

  // ---- every other net starts as loose pins and grows together, the shortest reach first
  const pieces = new Map(); for (const q of pins) if (q.net && !rail.has(q.net) && !done(q)) { if (!pieces.has(q.net)) pieces.set(q.net, new Map()); pieces.get(q.net).set(cell(...q.p), new Set([cell(...q.p)])); }
  for (const { net, text, side, at: p } of ends) { if (!p) continue; if (!pieces.has(net)) { marks.push({ id: text, kind: 'port', at: p, text, side, nets: [net] }); continue; } const c = cell(...p); if (body[c] || (owner[c] && owner[c] !== idOf(net))) continue; owner[c] = idOf(net); how[c] = HELD; marks.push({ id: text, kind: 'port', at: p, text, side, nets: [net] }); pieces.get(net).set(c, new Set([c])); }
  const reach = m => { const all = [...m.keys()].map(at); return Math.max(...all.map(p => p[0])) - Math.min(...all.map(p => p[0])) + Math.max(...all.map(p => p[1])) - Math.min(...all.map(p => p[1])); };
  for (const [net, start] of [...pieces].filter(([, m]) => m.size > 1).sort((a, b) => reach(a[1]) - reach(b[1]))) {
    // legs that point at each other are joined straight, before anything else has a say
    const id = idOf(net), legs = pins.filter(q => q.net === net && !done(q)).map(q => ({ c: cell(...q.p), way: pointing(q) }));
    for (const a of legs) for (const b of legs) { if (b.c <= a.c || a.way !== -b.way) continue; const line = between(a.c, b.c); if (!line || line[1] - line[0] !== a.way) continue; const one = start.get(a.c), two = start.get(b.c); if (one === two || !line.every(c => !body[c] && (!owner[c] || owner[c] === id))) continue;
      lay(line, net); how[a.c] = how[b.c] = HELD; for (const c of [...line, ...two]) one.add(c); for (const [k, v] of start) if (v === two || one.has(k)) { for (const c of v) one.add(c); start.set(k, one); } }
    let loose = [...new Set(start.values())];
    while (loose.length > 1) {
      loose.sort((a, b) => a.size - b.size); const [from, ...rest] = loose, path = search(from, rest, idOf(net));
      if (path) { lay(path, net); how[path[0]] = how[path.at(-1)] = HELD; const hit = rest.find(s => s.has(path.at(-1))); for (const c of [...from, ...path]) if (!crossed[c] || owner[c] === idOf(net) && !crossed[c]) hit.add(c); loose = rest; }
      else { score += PRICE.broken; for (const s of [from, rest[0]]) { const p = at([...s].find(c => how[c] === HELD)); if (!marks.some(m => m.kind === 'port' && m.at[0] === p[0] && m.at[1] === p[1])) marks.push({ id: `flag${++count}`, kind: 'port', at: p, text: net, side: 'right', nets: [net] }); } for (const c of from) rest[0].add(c); loose = rest; }
      if (score > limit) return null;
    }
  }
  // a leg that stands off the grid gets a short lead to it
  const leads = pins.flatMap(q => { const g = q.net && !done(q) ? at(cell(...q.p)) : null; return g && (g[0] !== q.p[0] || g[1] !== q.p[1]) && (wires.some(w => w.net === q.net) || marks.some(m => m.nets[0] === q.net && m.at[0] === g[0] && m.at[1] === g[1])) ? [{ net: q.net, pts: g[0] === q.p[0] || g[1] === q.p[1] ? [q.p, g] : [q.p, [g[0], q.p[1]], g] }] : []; });
  const size = i => { const v = symbols.map(s => s.at[i]); return (Math.max(...v) - Math.min(...v)) / G; }; score += size(1) * PRICE.height * G + size(0) * PRICE.width * G;
  return { wires: [...comb(wires, new Set([...pins.map(q => at(cell(...q.p)).join()), ...marks.map(m => at(cell(...m.at)).join())]), G), ...leads], marks, score };

  /** The way a leg points out of its part, as a step on the grid. */
  function pointing({ p: [x, y], s: { at: [cx, cy] } }) { return Math.abs(x - cx) > Math.abs(y - cy) ? Math.sign(x - cx) : Math.sign(y - cy) * W; }
  /** The grid points from a to b when they lie in one row or column. */
  function between(a, b) { const step = b - a < W && Math.floor(a / W) === Math.floor(b / W) ? 1 : (b - a) % W ? 0 : W; return step ? Array.from({ length: (b - a) / step + 1 }, (_, i) => a + i * step) : null; }
  /** The cheapest path from one piece of a net to any of the others, as grid points. States are a grid point and the way it was entered. */
  function search(from, others, id) {
    if (cost.length < N * 4) { cost = new Float64Array(N * 4); seen = new Int32Array(N * 4); back = new Int32Array(N * 4); pass = 0; } pass++;
    const goal = new Set(others.flatMap(s => [...s])), box = [1e9, 1e9, -1, -1]; for (const c of goal) { const x = c % W, y = Math.floor(c / W); box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
    const left = (x, y) => (Math.max(box[0] - x, 0, x - box[2]) + Math.max(box[1] - y, 0, y - box[3])) * PRICE.step * G / SHEET, heap = new Heap();
    for (const c of from) for (let d = 0; d < 4; d++) { const k = c * 4 + d; cost[k] = 0; seen[k] = pass; back[k] = -1; heap.push(left(c % W, Math.floor(c / W)), k); }
    while (heap.size) {
      const f = heap.top, k = heap.pop(), c = k >> 2, d = k & 3, x = c % W, y = Math.floor(c / W), here = cost[k], first = back[k] < 0; if (f > here + left(x, y) + 1e-6) continue;
      if (goal.has(c)) { const path = []; for (let q = k; q >= 0; q = back[q]) path.push(q >> 2); return path.reverse(); }
      const crossing = owner[c] && owner[c] !== id;
      for (let e = 0; e < 4; e++) {
        if (!first && ((e + 2) % 4 === d || (crossing && e !== d))) continue; const nx = x + STEP[e][0], ny = y + STEP[e][1]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (body[n]) continue; const other = owner[n] && owner[n] !== id;
        if (other && how[n] !== (e % 2 ? FLAT : UPRIGHT)) continue; if (!other && crossed[n]) continue; // a crossing already stands there: no joint on it
        const go = here + PRICE.step * G / SHEET + (e === d || first ? 0 : PRICE.bend) + (name[n] ? PRICE.name : 0) + (other ? PRICE.crossing : 0), m = n * 4 + e; if (seen[m] === pass && cost[m] <= go) continue; seen[m] = pass; cost[m] = go; back[m] = k; heap.push(go + left(nx, ny), m);
      }
    }
    return null;
  }
}

class Heap {
  constructor() { this.f = []; this.k = []; } get size() { return this.f.length; } get top() { return this.f[0]; }
  swap(i, j) { const { f, k } = this; [f[i], f[j]] = [f[j], f[i]]; [k[i], k[j]] = [k[j], k[i]]; }
  push(f, k) { let i = this.f.push(f) - 1; this.k.push(k); while (i && this.f[(i - 1) >> 1] > this.f[i]) { this.swap(i, (i - 1) >> 1); i = (i - 1) >> 1; } }
  pop() { const { f, k } = this, out = k[0]; this.swap(0, f.length - 1); f.pop(); k.pop(); for (let i = 0; ;) { let j = 2 * i + 1; if (j >= f.length) break; if (j + 1 < f.length && f[j + 1] < f[j]) j++; if (f[j] >= f[i]) break; this.swap(i, j); i = j; } return out; }
}

/** The same wires with nothing said twice: each stretch once, each line as long as it can be, broken only at pins and joints. */
function comb(wires, closed, G) {
  const nets = new Map(), at = k => k.split(',').map(Number), straight = (a, b, c) => (a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1]);
  for (const { net, pts } of wires) { if (!nets.has(net)) nets.set(net, new Map()); const g = nets.get(net), tie = (a, b) => { if (!g.has(a)) g.set(a, new Set()); g.get(a).add(b); };
    for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], dx = Math.sign(b[0] - a[0]) * G, dy = Math.sign(b[1] - a[1]) * G; for (let p = a; p[0] !== b[0] || p[1] !== b[1];) { const q = [p[0] + dx, p[1] + dy]; tie(p.join(), q.join()); tie(q.join(), p.join()); p = q; } } }
  const out = []; for (const [net, g] of nets) {
    const knot = k => g.get(k).size !== 2 || closed.has(k), used = new Set();
    const follow = (p, q) => { const pts = [at(p)]; for (;;) { used.add(p + '|' + q); used.add(q + '|' + p); pts.push(at(q)); const n = knot(q) ? null : [...g.get(q)].find(k => k !== p); if (!n || used.has(q + '|' + n)) break; p = q; q = n; } out.push({ net, pts: pts.filter((p, i) => !i || i === pts.length - 1 || !straight(pts[i - 1], p, pts[i + 1])) }); };
    for (const knots of [true, false]) for (const k of g.keys()) if (!knots || knot(k)) for (const m of g.get(k)) if (!used.has(k + '|' + m)) follow(k, m);
  } return out;
}
