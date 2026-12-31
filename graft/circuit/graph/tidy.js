// Rule 5 and rule 8: parts slide into line with what they are joined to, and wide empty stretches close up.
import { pinsOf, boxOf, roomOf, meet, moved } from './layout.js'; import { G, SPACE, SLIDE } from './rules.js'; import { route } from './route.js';

/** Slides parts until no slide makes the sheet cheaper. Always the same number of tries, so the same circuit gives the same drawing on any computer. */
export function lineUp(plan, rail) {
  const fixed = new Set(plan.spine); let best = plan, sheet = route(plan, rail), slides = 0;
  for (let round = 0, better = true; better && round < SLIDE.rounds; round++) {
    better = false;
    plan.symbols.forEach((_, i) => { if (fixed.has(plan.symbols[i].id)) return; const from = best;
      for (const [dx, dy] of slidesOf(from.symbols, i, rail)) {
        const s = moved(from.symbols[i], dx, dy), r = roomOf(s); if (from.symbols.some((o, k) => k !== i && meet(r, roomOf(o)))) continue;
        const next = { ...from, symbols: from.symbols.with(i, s) }, w = route(next, rail, sheet.score); if (w && w.score < sheet.score - 1e-6) { best = next; sheet = w; better = true; slides++; }
      } });
  }
  return { symbols: best.symbols, ...sheet, slides };
}
/** The slides that would bring one leg of a part in line with a leg it is joined to, nearest first. A standing part slides sideways and a lying one
 *  up or down, never the other way: that would only shorten a wire, and pull the part out of its row. It lines up with devices and with parts that stand or lie as it does. */
function slidesOf(symbols, i, rail) {
  const s = symbols[i], ps = pinsOf(s), flat = p => p.length === 2 && p[0][1] === p[1][1], lies = flat(ps), out = new Map(), add = (dx, dy) => out.set(dx + ',' + dy, [dx, dy]);
  s.nets.forEach((n, k) => { if (n && !rail.has(n)) for (const o of symbols) if (o !== s && (o.nets.length > 2 || flat(pinsOf(o)) === lies)) pinsOf(o).forEach((q, m) => { if (o.nets[m] !== n) return; const dx = q[0] - ps[k][0], dy = q[1] - ps[k][1]; if (!lies && dx && Math.abs(dx) <= SLIDE.x) add(dx, 0); if (lies && dy && Math.abs(dy) <= SLIDE.y) add(0, dy); }); });
  return [...out.values()].sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]));
}

/** Where nothing but straight lines runs across, the sheet closes up. */
export function closeUp({ symbols, wires }) {
  const mark = s => ['gnd', 'vcc', 'port'].includes(s.kind), held = [...symbols.map(s => { const r = mark(s) ? boxOf(s) : roomOf(s); return [r[0], r[2]]; }), ...wires.flatMap(w => w.pts.map(p => [p[0], p[0]]))].sort((a, b) => a[0] - b[0]), cuts = []; let to = held[0][1];
  for (const [a, b] of held) { const spare = Math.floor((a - to - SPACE.slack) / G) * G; if (spare > 0) cuts.push([to, spare]); to = Math.max(to, b); }
  const shift = x => -cuts.reduce((n, [c, d]) => n + (x > c ? d : 0), 0);
  return { symbols: symbols.map(s => moved(s, shift(s.at[0]), 0)), wires: wires.map(w => ({ ...w, pts: w.pts.map(([x, y]) => [x + shift(x), y]) })) };
}
