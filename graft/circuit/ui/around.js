// WHY: "what does this part touch" is a small schematic with the part in the middle, not a web of circles.
// Before is on the left, after on the right, power above, ground below. A transistor keeps its three legs, so a line can say which
// leg it goes to, and a part across two legs lies across them. It is handed what graph/stages.js saw, and returns SVG.
// A crowded picture shows the signal path first: what comes in, the part, what it feeds. Bias and feedback wait behind "+N more".
// No line runs slantwise over a transistor: what hangs on a base drops straight down or up from it, then runs level to its name.
import { PINS } from '../graph/layout.js'; import { SHAPES } from './symbols.js';

const isIn = (q, n) => q.type === 'OPAMP' ? n === q.pins[1] || n === q.pins[2] : n === q.pins[1];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), wide = t => t.length * 7.2 + 13, STEP = 27;

/** around: from graph/stages.js. words(id) -> { label, off }. me: { id, label }. tag(node) -> test point number or ''. ends: { node: 'INPUT' }. */
export function drawAround({ around: A, W, H, me, words, tag, ends, open = false }) {
  const more = folds(A), items = more && !open ? A.items.filter(it => !folded(it)) : A.items;
  // A part that brings signal to the junction the choice feeds is another way in, so it stands on the before side and joins the line there.
  const joins = it => !A.centre && it.before && !it.rail && it.at.length === 1 && A.nodes.some(n => n.node === it.at[0] && n.side === 'after'), joiners = [], knots = [];
  const cx = W / 2, cy = H / 2, pos = new Map(), legs = new Map(), wires = [], boxes = [], dots = new Map(), syms = [], line = (pts, o = {}) => wires.push({ pts, ...o });
  const box = (id, x, y, o = {}) => { const w = words(id), t = o.label ?? w.label, ww = wide(t); x = Math.max(ww / 2 + 2, Math.min(W - ww / 2 - 2, x)); boxes.push({ id, x, y, w: ww, label: t, off: w.off, ...o }); return [x, y]; };
  const place = (q, x, y, flip) => { const p = PINS[q.type.toLowerCase()].map(([a, b]) => [x + (flip ? -a : a), y + b]); syms.push({ q, x, y, flip }); legs.set(q.name, p); q.pins.forEach((n, i) => { if (!pos.has(n)) pos.set(n, p[i]); }); };

  // 1. The middle: a transistor, or the part itself with its junctions either side.
  if (A.centre) place(A.devices[0], cx, cy, false);
  else {
    const side = { before: A.nodes.filter(n => n.side === 'before'), after: A.nodes.filter(n => n.side === 'after'), both: A.nodes.filter(n => n.side === 'both') };
    for (const [k, s] of [['before', -1], ['after', 1]]) side[k].forEach(({ node }, i) => {
      const y = cy + (i - (side[k].length - 1) / 2) * 120, q = A.devices.find(q => q.node === node && !legs.has(q.name)), inner = q && !isIn(q, node) && items.some(it => it.at.length === 1 && !it.rail && it.at[0] === node && !joins(it)) ? Math.min(116, W * .3) : Math.min(80, Math.max(46, W * .2)), edge = s < 0 ? inner : W - inner;
      if (q) { const base = isIn(q, node); place(q, edge, y, s < 0 ? base : !base); } else if (!pos.has(node)) pos.set(node, [cx + s * Math.min(100, W * .24), y]);
      line([[cx, cy], pos.get(node)]); });
    side.both.forEach(({ node }, i) => { const up = A.own.some(r => r !== 'GND'), y = cy + (up ? 80 : -80), q = A.devices.find(q => q.node === node && !legs.has(q.name)); if (q) place(q, W - Math.min(80, Math.max(46, W * .2)), y, !isIn(q, node)); else pos.set(node, [cx + (i - (side.both.length - 1) / 2) * 90, y]); line([[cx, cy], pos.get(node)]); });
    box(me.id, cx, cy, { me: true, label: me.label });
  }
  const mid = n => pos.get(n), inMine = new Set(A.nodes.map(n => n.node)), owner = n => A.devices.find(q => q.pins.includes(n));

  // 2. Parts across two places: over them, or under when they reach a lower leg.
  const lift = new Map(), used = (q, up) => lift.get((q || '') + up) || 0, take = (q, up) => lift.set((q || '') + up, used(q, up) + 1), side = [], rows = { power: [], ground: [] };
  for (const it of items) {
    if (it.rail) { rows[it.rail].push({ ...it, from: mid(it.at[0]) }); continue; } if (it.at.length < 2) { side.push(it); continue; }
    const [a, b] = it.at.map(mid).sort((p, q) => p[0] - q[0]), q = A.devices.find(q => it.at.every(n => q.pins.includes(n))), low = q && it.at.includes(q.pins[2]), far = low ? Math.max(a[1], b[1]) : Math.min(a[1], b[1], q ? Infinity : cy - 14), y = far + (low ? 1 : -1) * (26 + used(q?.name, low) * 25);
    take(q?.name, low); line([a, [a[0], y], [b[0], y], b], { off: words(it.id).off, me: it.me }); box(it.id, (a[0] + b[0]) / 2, y, { me: it.me });
  }
  // 3. Parts that reach one junction: a column at the edge on that junction's side.
  for (const [n, t] of Object.entries(ends)) if (inMine.has(n)) side.push({ id: t, at: [n], end: true });
  const groups = { L: [], R: [] }; for (const it of side) { if (!it.end && joins(it)) { joiners.push(it); continue; } const q = owner(it.at[0]), x = mid(it.at[0])[0]; let k = A.centre ? (isIn(q, it.at[0]) ? 'L' : 'R') : x < cx - 1 ? 'L' : x > cx + 1 ? 'R' : null; if (!k) k = it.before ? 'L' : 'R'; groups[k].push(it); }
  for (const [k, list] of Object.entries(groups)) {
    const x = o => k === 'L' ? wide(o) / 2 + 3 : W - wide(o) / 2 - 3, label = it => it.end ? it.id : words(it.id).label;
    list.sort((a, b) => mid(a.at[0])[1] - mid(b.at[0])[1]);
    const crowd = !A.centre && list.some(it => owner(it.at[0])), n = list.length, gap = Math.min(29, (H - 140) / Math.max(1, n - 1)), mean = n ? list.reduce((s, it) => s + mid(it.at[0])[1], 0) / n : 0;
    list.forEach((it, i) => { const p = mid(it.at[0]), q = owner(it.at[0]); let y = (A.centre ? cy : mean) + (i - (n - 1) / 2) * gap;
      const leg = q ? (isIn(q, it.at[0]) ? 1 : q.pins.indexOf(it.at[0])) : -1; if (crowd && q && leg !== 1) { const k2 = 'leg' + q.name + leg, u = lift.get(k2) || 0; lift.set(k2, u + 1); y = p[1] + (leg === 2 ? 1 : -1) * (u * 26 + (leg === 2 ? -4 : 4)); } else if (crowd && q) { const c = syms.find(s => s.q === q).y, up = used(q.name, false) * 26 + 70, dn = used(q.name, true) * 26 + 70, low = dn <= up; y = c + (low ? dn : -up); take(q.name, low); }
      const at = box(it.id, x(label(it)), y, { end: it.end, label: label(it), col: 'wire' }); line(crowd && q && leg === 1 ? [at, [p[0], at[1]], p] : [at, p], { off: !it.end && words(it.id).off }); });
  }
  // 3b. The other ways in: under the before column (over it when ground leaves from here), level to a point between the part and the junction, then up to the line.
  { const up = A.own.includes('GND') && !A.own.some(r => r !== 'GND'), d = up ? -1 : 1, clear = Math.max(52, (groups.L.length - 1) / 2 * 29 + 40);
    joiners.forEach((it, i) => { const p = mid(it.at[0]), jx = (cx + wide(me.label) / 2 + p[0]) / 2, jy = cy + (p[1] - cy) * (jx - cx) / ((p[0] - cx) || 1), t = words(it.id).label, at = box(it.id, wide(t) / 2 + 3, cy + d * (clear + i * 27), { col: 'wire' });
      line([at, [jx, at[1]], [jx, jy]], { off: words(it.id).off }); knots.push([jx, jy]); }); }
  // 4. Power and ground sit in the middle of their own zones, and the lines lean out to the legs they serve (Daniel's layout).
  //    A line first climbs clear of any part lying across the same legs, and goes round the transistor or the chosen part if that is in the way.
  for (const r of A.rails) rows[r.rail === 'GND' ? 'ground' : 'power'].push({ id: r.rail, end: true, from: legs.get(r.device)[r.pin] });
  if (!A.centre) for (const r of A.own) rows[r === 'GND' ? 'ground' : 'power'].push({ id: r, end: true, from: [cx, cy] });
  const via = ([x, y], k) => { const down = k === 'ground', d = down ? 1 : -1, s = syms.find(s => legs.get(s.q.name).some(p => p[0] === x && p[1] === y));
    if (s && ((y < s.y && down) || (y > s.y && !down))) { const ax = s.x + (s.flip ? -78 : 78); return [[ax, y], [ax, y + d * 100]]; }
    if (!A.centre && x === cx && y !== cy && (y < cy) === down) { const ax = cx - wide(me.label) / 2 - 34; return [[ax, y], [ax, cy + d * 40]]; }
    const n = s ? lift.get(s.q.name + down) || 0 : 0; if (!n) return []; const clear = s.y + d * (52 + n * 25), stop = down ? H - 36 - 30 : 36 + 30; return [[x, down ? Math.min(clear, stop) : Math.max(clear, stop)]]; };
  for (const [k, list] of Object.entries(rows)) {
    const label = it => it.end ? (it.id === 'GND' ? '0 V' : it.id) : words(it.id).label, col = k === 'power' ? 'try' : 'ink', path = new Map(list.map(it => [it, via(it.from, k)])), lean = it => (path.get(it).at(-1) || it.from)[0]; list.sort((a, b) => lean(a) - lean(b));
    const lanes = [[]]; let room = 0; for (const it of list) { const w = wide(label(it)) + 8; if (room + w > W - 60 && lanes.at(-1).length) { lanes.push([]); room = 0; } lanes.at(-1).push(it); room += w; }
    lanes.forEach((lane, j) => { let x = cx - lane.reduce((t, it) => t + wide(label(it)) + 8, -8) / 2; const y = k === 'power' ? 36 + j * STEP : H - 36 - j * STEP;
      for (const it of lane) { const w = wide(label(it)), at = box(it.id, x + w / 2, y, { end: it.end, me: it.me, label: label(it), col }); line([it.from, ...path.get(it), at], { col, off: !it.end && words(it.id).off, me: it.me }); x += w + 8; } });
  }
  // 4b. What is folded away, and the way back.
  if (more) { const kinds = [...new Set(A.items.filter(folded).map(it => it.role))].join(' and '), t = open ? 'fewer' : `+${more} more`; box('', wide(t) / 2 + 3, 30, { more: open ? `Show the signal path only` : `Show ${more} more: ${kinds}`, label: t, col: 'dim' }); }
  // 5. Put it on paper: lines first, then legs, junctions and names. A test point's number stands wherever no line runs through it.
  for (const n of inMine) if (pos.has(n)) dots.set(n, pos.get(n));
  const segs = wires.flatMap(w => w.pts.slice(1).map((b, i) => [w.pts[i], b])), far = ([px, py], [[ax, ay], [bx, by]]) => { const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1))); return Math.hypot(px - ax - t * vx, py - ay - t * vy); };
  const clearOf = (x, y, [dx, dy]) => [[dx, dy], [-dx, -dy], [-13, -13], [13, -13], [-13, 13], [13, 13]].find(([a, b]) => segs.every(s => far([x + a, y + b], s) > 10.5)) || [dx, dy];
  const word = (t, x, y, a) => `<text class="side" x="${x}" y="${y}" text-anchor="${a}">${t}</text>`;
  return `<path d="M0,0L${W},${H}M0,${H}L${W},0" stroke="var(--line)" stroke-width="2" stroke-dasharray="10 7" opacity=".7"/>${word('power', cx, 17, 'middle')}${word('ground', cx, H - 6, 'middle')}${word('before', 2, 60, 'start')}${word('after', W - 2, 60, 'end')}`
    + wires.map(w => `<path d="M${w.pts.map(p => p.join()).join('L')}" fill="none" style="stroke:var(--${w.col || 'wire'})" stroke-width="${w.me ? 3 : 2}" stroke-linejoin="round" opacity="${w.off ? .3 : 1}"/>`).join('')
    + syms.map(({ q, x, y, flip }) => { const mine = q.name === me.id; return `<g class="q${mine ? ' me' : ''}" ${mine ? '' : `role="button" tabindex="0" data-id="${esc(q.name)}" aria-label="${esc(q.name)}"`}><circle cx="${x + (flip ? -6 : 6)}" cy="${y}" r="29"/><g transform="translate(${x},${y})${flip ? ' scale(-1,1)' : ''}">${SHAPES[q.type.toLowerCase()]()}</g><text ${W < 380 && !mine ? `x="${x + (flip ? 12 : -12)}" y="${y + 44}" text-anchor="middle"` : `x="${x + (flip ? -40 : 40)}" y="${y + 6}" text-anchor="${flip ? 'end' : 'start'}"`}>${esc(q.name)}</text></g>`; }).join('')
    + [...dots].map(([n, [x, y]]) => { const t = tag(n), q = owner(n), leg = q ? q.pins.indexOf(n) : -1, s = q && syms.find(s => s.q === q)?.flip ? -1 : 1, [dx, dy] = t ? clearOf(x, y, leg === 1 ? [0, 17] : leg >= 0 ? [16 * s, 0] : [0, -17]) : [0, 0]; return `<circle class="dot" cx="${x}" cy="${y}" r="4.5"/>${t ? `<g class="tp"><circle cx="${x + dx}" cy="${y + dy}" r="9"/><text x="${x + dx}" y="${y + dy + 4}" text-anchor="middle">${esc(t)}</text></g>` : ''}`; }).join('')
    + knots.map(([x, y]) => `<circle class="dot" cx="${x}" cy="${y}" r="3.5"/>`).join('')
    + boxes.map(b => `<g ${b.more ? `role="button" tabindex="0" data-more="1" aria-label="${esc(b.more)}"` : b.end || b.me ? '' : `role="button" tabindex="0" data-id="${esc(b.id)}" aria-label="${esc(b.label)}"`} transform="translate(${b.x},${b.y})" ${b.off ? 'opacity=".5"' : ''}><rect x="${-b.w / 2}" y="${b.me ? -14 : -11}" width="${b.w}" height="${b.me ? 28 : 22}" rx="${b.end || b.more ? 11 : 4}" ${b.more ? 'stroke-dasharray="4 3"' : ''} style="fill:${b.me ? 'var(--case)' : b.end ? `var(--${b.col})` : 'var(--panel)'};stroke:var(--${b.me ? 'ink' : b.col || 'wire'})" stroke-width="1.6"/><text text-anchor="middle" y="4.5" ${b.me ? 'style="fill:#fff;font-weight:600"' : b.end ? 'style="fill:var(--panel);font-weight:600"' : ''}>${esc(b.label)}</text></g>`).join('');
}

/** How much more paper a busy part needs: 1 for a quiet one, up to 1.3. The picture then shows the lot, a little smaller. */
const BUSY = 8, load = (A, n = A.items.length) => n + A.devices.length * 2, folded = it => !it.me && (it.role === 'bias' || it.role === 'feedback');
/** How many parts a crowded picture folds away: none while it is not crowded, and never a single one. */
export const folds = A => { const n = A.items.filter(folded).length; return load(A) > BUSY && n > 1 ? n : 0; };
export const roomFor = (A, open = false) => Math.min(1.3, Math.max(1, 1 + (load(A, A.items.length - (open ? 0 : folds(A))) - BUSY) * .05));
