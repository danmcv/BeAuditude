// An egg: a translucent shell round some parts, with a name. Shut, it is a function block with its secrets inside and its curve on the shell.
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** A rounded shell round a box, a little fuller at one end. */
export function shell([x0, y0, x1, y1], pad = 24) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, a = (x1 - x0) / 2 + pad, b = (y1 - y0) / 2 + pad, p = (v, k) => Math.sign(v) * Math.abs(v) ** k, pts = [];
  for (let i = 0; i < 48; i++) { const t = i / 48 * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t); pts.push([cx + p(c, .36) * a, cy + p(s, .36) * b * (1.03 - .05 * c)]); }
  return 'M' + pts.map(q => q.map(v => v.toFixed(1)).join()).join('L') + 'Z';
}
export const eggSvg = (e, box, extra = '') => `<g class="egg" data-egg="${esc(e.id)}"><path d="${shell(box)}"/><text class="eggn" x="${(box[0] + box[2]) / 2}" y="${box[3] + 50}" text-anchor="middle">${esc(e.name || 'egg')}</text>${extra}</g>`;
/** The size of a shut egg, by how many pores it has on its busier side. */
export const blockSize = n => ({ w: 190, h: Math.max(124, n * 34 + 30) });
/** A shut egg. c: centre. pores: [{ net, at, left }]. curve: { pts: [[hz, dB]], gain } or null. */
export function blockSvg(e, c, size, pores, curve, on) {
  const { w, h } = size, x0 = c[0] - w / 2, y0 = c[1] - h / 2; let g = '';
  if (curve) { const f = curve.pts.map(p => Math.log10(p[0])), v = curve.pts.map(p => p[1]), hi = Math.max(...v), lo = Math.min(...v), mid = (hi + lo) / 2, span = Math.max(12, hi - lo), X = q => c[0] - 62 + (q - f[0]) / (f.at(-1) - f[0]) * 124, Y = q => c[1] + 14 - (q - mid) / span * 34;
    g = `<path class="ecurve" d="M${curve.pts.map((p, i) => `${X(f[i]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('L')}"/><text class="egain" x="${c[0]}" y="${y0 + h - 12}" text-anchor="middle">${curve.gain > 0 ? '+' : curve.gain < 0 ? '−' : ''}${Math.abs(curve.gain).toFixed(1)} dB</text>`; }
  return `<g class="egg shut${on ? ' on' : ''}" data-egg="${esc(e.id)}"><path d="${shell([x0 + 24, y0 + 24, x0 + w - 24, y0 + h - 24])}"/><text class="eggn" x="${c[0]}" y="${y0 + 32}" text-anchor="middle">${esc(e.name || 'egg')}</text>${g}${pores.map(p => `<circle class="pore" cx="${p.at[0]}" cy="${p.at[1]}" r="6"/>`).join('')}</g>`;
}
