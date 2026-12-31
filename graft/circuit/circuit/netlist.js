// WHY: the circuit is text a person can read against the schematic and an AI can diff.
//   NAME  nodes...  TYPE  key={param}  @sw=up      ; comment
//   Type is guessed from the name (R.., C.., D..) unless written. {expr} may use part names, knobs, + - * / ( ).
import { DEVICES } from './devices.js';

const OPS = { '+': [1, (a, b) => a + b], '-': [1, (a, b) => a - b], '*': [2, (a, b) => a * b], '/': [2, (a, b) => a / b] };
/** Small arithmetic evaluator, so a project file can never run code. */
export function evaluate(expr, vars) {
  const tok = expr.match(/\d+\.?\d*(?:e[-+]?\d+)?|[A-Za-z_]\w*|[-+*/()]/g) || []; let i = 0;
  const atom = () => { const t = tok[i++]; if (t === '(') { const v = climb(1); if (tok[i++] !== ')') throw new Error(`Unclosed ( in {${expr}}`); return v; }
    if (t === '-') return -atom(); if (/^\d/.test(t)) return Number(t);
    if (!(t in vars)) throw new Error(`Unknown name "${t}" in {${expr}}`); return vars[t]; };
  const climb = min => { let l = atom(); while (OPS[tok[i]] && OPS[tok[i]][0] >= min) { const [p, f] = OPS[tok[i++]]; l = f(l, climb(p + 1)); } return l; };
  const v = climb(1); if (i < tok.length) throw new Error(`Cannot read {${expr}}`); return v;
}

export function parseNetlist(text) {
  const lines = [], probes = {}, zones = []; let zone = null;
  text.split('\n').forEach((raw, k) => {
    if (raw.startsWith('#')) { zone = raw.slice(1).trim(); zones.push(zone); return; }
    const s = raw.split(';')[0].trim(); if (!s) return;
    const t = s.split(/\s+/);
    if (t[0] === '.probe') { probes[t[1]] = t[2]; return; }
    const name = t.shift(), nodes = [], params = {}, when = {}; let type = null;
    for (const w of t) {
      if (w[0] === '@') { const [a, b] = w.slice(1).split('='); when[a] = b.split('|'); }
      else if (/^(R|C|L|V|D|NPN|PNP|NMOS|NJF|OPAMP)$/.test(w) && nodes.length >= 1) type = w;
      else if (w[0] === '{') params.value = w.slice(1, -1);
      else if (w.includes('=')) { const [a, b] = w.split('='); params[a] = b.replace(/[{}]/g, ''); }
      else nodes.push(w);
    }
    type ??= name[0]; const need = type === 'V' ? 1 : DEVICES[type]?.pins;
    if (!need) throw new Error(`Line ${k + 1}: unknown type for ${name}`);
    if (nodes.length !== need) throw new Error(`Line ${k + 1}: ${name} (${type}) needs ${need} nodes, got ${nodes.length}`);
    if ((type === 'R' || type === 'C' || type === 'L') && !params.value) params.value = name;
    lines.push({ name, type, nodes, params, when, zone });
  });
  return { lines, probes, zones };
}

/** Text + numbers + switch positions -> the concrete list of parts the solver sees. */
export function resolve(net, vars, switches = {}) {
  return net.lines.filter(l => Object.entries(l.when).every(([k, v]) => v.includes(String(switches[k]))))
    .map(l => ({ name: l.name, type: l.type, nodes: l.nodes, zone: l.zone,
      p: { ...(DEVICES[l.type]?.defaults), ...Object.fromEntries(Object.entries(l.params).map(([k, e]) => [k, evaluate(e, vars)])) } }));
}

/** Which lines stand behind a name a person selects: the line itself, or every line whose value is worked out from it
 *  (a pot's two halves, a transistor that uses a measured gain). */
export function linesUsing(net, name) {
  const word = new RegExp(`(^|[^\\w])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\w])`);
  return net.lines.filter(l => l.name === name || Object.values(l.params).some(e => word.test(e))).map(l => l.name);
}

/** Lines that do nothing in this switch position, and why: switched out, or left hanging by a part that is.
 *  Returns Map name -> { why: 'switch', sw, needs: [positions] } or { why: 'cut', by: name }. */
export function idle(net, switches = {}, rails = ['GND', 'VCC']) {
  const out = new Map(), live = [];
  for (const l of net.lines) {
    const miss = Object.entries(l.when).find(([k, v]) => !v.includes(String(switches[k])));
    if (miss) out.set(l.name, { why: 'switch', sw: miss[0], needs: miss[1] }); else live.push(l);
  }
  for (let again = true; again;) {
    again = false;
    for (const l of live) {
      if (out.has(l.name) || l.nodes.length !== 2) continue;
      for (const n of l.nodes) {
        if (rails.includes(n) || live.some(o => o !== l && !out.has(o.name) && o.nodes.includes(n))) continue;
        const by = net.lines.find(o => out.has(o.name) && o.nodes.includes(n));
        if (by) { out.set(l.name, { why: 'cut', by: by.name }); again = true; break; }
      }
    }
  }
  return out;
}
