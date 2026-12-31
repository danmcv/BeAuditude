// WHY: people write 4.7k and 82n, machines need 4700 and 8.2e-8. One place converts, so nobody guesses.
const MULT = { p: 1e-12, n: 1e-9, u: 1e-6, 'µ': 1e-6, m: 1e-3, '': 1, k: 1e3, K: 1e3, M: 1e6, G: 1e9 };

export function parseValue(text) {
  if (typeof text === 'number') return text;
  const s = String(text).trim().replace(/^(\d+)([pnuµmkKMGR])(\d+)/, (_, a, u, b) => `${a}.${b}${u === 'R' ? '' : u}`); // 4k7 and 2R2, as printed on parts
  const m = s.trim().replace(/Ω|ohm|F$|V$/g, '').trim().match(/^([0-9.]+(?:e[-+]?\d+)?)\s*([pnuµmkKMG]?)$/);
  if (!m || Number.isNaN(Number(m[1]))) throw new Error(`Not a value: "${text}"`);
  return Number(m[1]) * MULT[m[2]];
}

export function formatValue(v, unit = '') {
  if (v === 0) return '0' + unit;
  const steps = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
  const [s, p] = steps.find(([s]) => Math.abs(v) >= s * 0.9995) || steps[7];
  return `${Number((v / s).toPrecision(3))}${p}${unit}`;
}
