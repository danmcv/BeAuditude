// WHY: a circuit read from a photo has no positions. This gives it some, by the eight rules in graph/rules.js.
//   place  -> first positions        lineUp -> parts slide into line, wires are run        closeUp -> empty stretches go
import { pinsOf, boxOf, moved } from './layout.js'; import { G, SPACE } from './rules.js'; import { place } from './place.js'; import { lineUp, closeUp } from './tidy.js';

/** items: [{ id, kind, nets: [per pin], ...anything the screen needs }]. The nets GND and VCC are drawn as marks, `flags` as named ports.
 *  start, end: the nets the signal enters and leaves by. order: [[from, to], ...] the stages along the way. aside: ids that are not on the way. */
export function drawCircuit(items, { start, end, order = [], aside = [], flags = [], about = 'Placed by graph/draw.js.' } = {}) {
  const rail = new Set(['GND', 'VCC', ...flags]), sheet = lineUp(place(items, { start, end, order, aside, rail }), rail), { symbols, wires } = closeUp({ symbols: [...sheet.symbols, ...sheet.marks], wires: sheet.wires });
  const edge = i => Math.round((SPACE.edge - Math.min(...symbols.map(s => boxOf(s)[i]), ...wires.flatMap(w => w.pts.map(p => p[i])))) / G) * G, dx = edge(0), dy = edge(1);
  const plain = ({ throwOf, ...s }) => { for (const k of ['rot', 'flip', 'mirror']) if (!s[k]) delete s[k]; return moved(s, dx, dy); };
  return { format: 'open-graft-layout/1', about, notDrawn: { VCC: 'drawn as VCC marks' }, frames: [], symbols: symbols.map(plain), wires: wires.map(w => ({ net: w.net, pts: w.pts.map(([x, y]) => [x + dx, y + dy]) })), probes: [], calm: { slides: sheet.slides, score: Math.round(sheet.score) } };
}
