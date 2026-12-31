// The signal's story from side to side: one node a stage, each as high as the signal stands there against the first node, 0 dB.
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const signed = (v, d = 1) => Math.abs(v) < .05 ? '0' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(d);
/** nodes: [{ id, label, level (dB against the first), was (the same as built, when something is on trial), hue }]. Returns svg markup for a W by H box. */
export function drawStory({ nodes, W, H }) {
  const n = nodes.length, L = 64, R = 64, T = 44, all = nodes.flatMap(q => [q.level, q.was ?? q.level]).filter(Number.isFinite), B = Math.min(...all) < -.05 ? 96 : 62, lo = Math.min(0, ...all), hi = Math.max(0, ...all), span = Math.max(12, hi - lo);
  const x = i => n < 2 ? W / 2 : L + (W - L - R) * i / (n - 1), y = v => T + (H - T - B) * (hi + (span - hi + lo) / 2 - v) / span, col = (W - L - R) / Math.max(1, n - 1);
  const line = f => nodes.map((q, i) => { if (!i) return `M${x(0)},${y(f(q))}`; const a = x(i - 1), b = x(i), m = (a + b) / 2; return `C${m},${y(f(nodes[i - 1]))} ${m},${y(f(q))} ${b},${y(f(q))}`; }).join('');
  const wrap = t => { const most = Math.max(8, Math.floor((col - 10) / 7.4)), rows = ['']; for (const w of t.split(' ')) { const l = rows.at(-1); if (l && (l + ' ' + w).length > most) rows.push(w); else rows[rows.length - 1] = l ? l + ' ' + w : w; } return rows.slice(0, 3); };
  const trial = nodes.some(q => q.was !== undefined && Math.abs(q.was - q.level) > .05);
  return `<path class="zero" d="M12,${y(0)}H${W - 12}"/>`
    + nodes.map((q, i) => i ? `<path class="stem" style="--h:${q.hue}" d="M${x(i)},${y(0)}V${y(q.level)}"/>` : '').join('')
    + (trial ? `<path class="was" d="${line(q => q.was ?? q.level)}"/>` : '') + `<path class="run${trial ? ' try' : ''}" d="${line(q => q.level)}"/>`
    + nodes.slice(1).map((q, k) => { const a = nodes[k], v = q.level - a.level, cx = (x(k) + x(k + 1)) / 2, cy = (y(a.level) + y(q.level)) / 2, t = signed(v), w = t.length * 8 + 12; return `<g class="step"><rect x="${cx - w / 2}" y="${cy - 11}" width="${w}" height="22" rx="11"/><text x="${cx}" y="${cy + 5}" text-anchor="middle">${t}</text></g>`; }).join('')
    + nodes.map((q, i) => { const cy = y(q.level), up = q.level >= -.05, say = i ? `${q.label}: ${signed(q.level)} dB against ${nodes[0].label}, a step of ${signed(q.level - nodes[i - 1].level)} dB` : `${q.label}: 0 dB`;
      return `<g class="nd"${q.id ? ` data-stage="${esc(q.id)}" role="button" tabindex="0"` : ''} style="--h:${q.hue ?? 0}" aria-label="${esc(say)}"><title>${esc(say)}</title><rect class="grab" x="${x(i) - Math.min(col, 120) / 2}" y="${T - 34}" width="${Math.min(col, 120)}" height="${H - T + 30}"/><circle${i ? '' : ' class="first"'} cx="${x(i)}" cy="${cy}" r="11"/><text class="lv" x="${x(i)}" y="${up ? cy - 20 : cy + 32}" text-anchor="middle">${i ? signed(q.level) + ' dB' : '0 dB'}</text><text class="nm" y="${H - 36}" text-anchor="middle">${wrap(q.label).map((r, k) => `<tspan x="${x(i)}" dy="${k ? 16 : 0}">${esc(r)}</tspan>`).join('')}</text></g>`; }).join('');
}
