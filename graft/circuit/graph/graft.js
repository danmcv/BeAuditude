// WHY: a circuit should be able to grow without losing what it was. The file on disk is never edited: every change is a step in a list,
// and the circuit you see is the file with the steps played over it. So undo, ghosts and history are one thing, not three.
//   replay(base, steps) -> the circuit as it stands        steps are plain data, so a person, a page or an AI can write them
import { parseNetlist } from '../circuit/netlist.js'; import { netsOf, linesOfSymbol, pinsOf, roomOf, meet, moved } from './layout.js'; import { G } from './rules.js';

/** What the tray holds: small-signal parts, each with a value that is common enough to start from. */
export const TRAY = {
  resistor: { name: 'Resistor', letter: 'R', type: 'R', value: '10k', unit: 'Ω' }, capacitor: { name: 'Capacitor', letter: 'C', type: 'C', value: '100n', unit: 'F' },
  diode: { name: 'Diode', letter: 'D', type: 'D', model: '1N4148', params: 'is={2.5e-9} n={1.75}' }, pot: { name: 'Pot', letter: 'P', type: 'POT', value: '100k', unit: 'Ω' },
  npn: { name: 'NPN', letter: 'Q', type: 'NPN', model: '2N3904', extra: ['hfe', { value: 200, status: 'assumed', note: 'typical for a 2N3904' }] }, pnp: { name: 'PNP', letter: 'Q', type: 'PNP', model: '2N3906', extra: ['hfe', { value: 180, status: 'assumed', note: 'typical for a 2N3906' }] },
  nmos: { name: 'MOSFET', letter: 'Q', type: 'NMOS', model: 'BS170', params: 'kp={0.17}', extra: ['vth', { value: 2.1, unit: 'V', status: 'assumed', note: 'typical for a BS170' }] }, opamp: { name: 'Op-amp', letter: 'U', type: 'OPAMP', model: 'TL071', params: 'hi={vcc-1.5} lo={1.5}' },
};
/** Supplies are not parts: putting one down wires a joint to it. */
export const SUPPLY = { gnd: { name: 'Ground', net: 'GND' }, vcc: { name: 'VCC', net: 'VCC' } };
/** How each leg is spoken of, in pin order. */
export const LEGS = { npn: ['collector', 'base', 'emitter'], pnp: ['collector', 'base', 'emitter'], nmos: ['drain', 'gate', 'source'], njf: ['drain', 'gate', 'source'], opamp: ['output', '+ input', '− input'], pot: ['clockwise lug', 'wiper', 'other lug'], diode: ['anode', 'cathode'] };
const isMark = s => ['gnd', 'vcc', 'port', 'text'].includes(s.kind), RAILS = ['GND', 'VCC'];

/** base: { circuit: text, layout, stages, trims }. steps: the list. at: how many of them to play.
 *  Returns { text, symbols: [every real part with its nets and place], ghosts, eggs, parts, knobs, touched, problems }. */
export function replay(base, steps = [], at = steps.length) {
  const net = parseNetlist(base.circuit), byName = new Map(net.lines.map(l => [l.name, l])), rows = base.circuit.split('\n').map(raw => { const t = raw.split(';')[0].trim().split(/\s+/), l = !raw.startsWith('#') && byName.get(t[0]); return t[0] === '.probe' ? { probe: t[1], node: t[2] } : l ? { name: l.name, nodes: [...l.nodes], rest: t.slice(1 + l.nodes.length), raw } : { raw }; });
  const S = { rows, symbols: base.layout.symbols.filter(s => !isMark(s) && s.model !== false).map(s => ({ ...s, nets: [...netsOf(s, net)] })), ghosts: [], eggs: [], plates: {}, bows: {}, buried: [], parts: {}, knobs: {}, ports: base.layout.symbols.filter(s => s.kind === 'port' && s.model !== false).map(s => ({ ...s, nets: [...(s.nets || netsOf(s, net) || [])] })) };
  S.ports = S.ports.map(p => ({ ...p, net: p.nets?.[0] ?? net.lines.find(l => linesOfSymbol(p).includes(l.name))?.nodes[0] })); S.fixed = fixedNets(base); const problems = [];
  steps.slice(0, at).forEach((s, i) => { try { STEPS[s.t](S, s, i); } catch (e) { problems.push(`step ${i + 1}: ${e.message}`); } });
  const live = new Set(S.rows.flatMap(r => r.nodes || []));
  S.text = S.rows.filter(r => !r.gone && !(r.probe && !live.has(r.node))).map(r => r.probe ? `.probe ${r.probe} ${r.node}` : r.changed ? [r.name, ...r.nodes, ...r.rest].join(' ') : r.raw).join('\n');
  return { text: S.text, symbols: S.symbols, ports: S.ports, ghosts: S.ghosts, plates: S.plates, bows: S.bows, eggs: S.eggs.map(e => ({ ...e, parts: e.parts.filter(p => S.symbols.some(s => s.id === p)) })).filter(e => e.parts.length), parts: S.parts, knobs: S.knobs, problems, trims: (base.trims || []).filter(t => S.rows.some(r => r.name === t.part || r.rest?.join(' ').includes(t.part))).map(t => ({ ...t, ...(live.has(t.node) ? {} : { on: base.circuit }), knobs: { ...t.knobs, ...Object.fromEntries(Object.entries(S.knobs).map(([k, v]) => [k, v.value])) } })), aside: base.layout.symbols.filter(s => s.model === false && !isMark(s)).map(s => ({ ...s, nets: netsOf(s, net) || [] })), taken: [...base.layout.symbols.map(s => s.id), ...net.lines.map(l => l.name), ...S.buried] };
}
/** Nets the rest of the page asks for by name, so a join keeps their name: where stages begin and end, quiet references, trim points. */
const fixedNets = base => new Set([...RAILS, 'IN', 'SRC', 'OUT', ...(base.stages || []).flatMap(s => [s.from, s.to, ...(s.quiet || [])]), ...(base.trims || []).map(t => t.node)]);

const find = (S, id) => { const s = S.symbols.find(s => s.id === id); if (!s) throw new Error(`${id} is not on the sheet`); return s; };
const fresh = S => { const used = new Set([...S.rows.flatMap(r => r.nodes || []), ...S.symbols.flatMap(s => s.nets), ...S.ghosts.flatMap(g => g.symbol.nets)]); let k = 1; while (used.has('x' + k)) k++; return 'x' + k; };
const rowsOf = (S, s) => S.rows.filter(r => linesOfSymbol(s).includes(r.name));
/** Every mention of net b becomes a. */
function rename(S, a, b) { for (const r of S.rows) { if (r.nodes?.includes(b)) { r.nodes = r.nodes.map(n => n === b ? a : n); r.changed = true; } if (r.node === b) r.node = a; } for (const s of [...S.symbols, ...S.ghosts.map(g => g.symbol)]) s.nets = s.nets.map(n => n === b ? a : n); for (const p of S.ports) if (p.net === b) p.net = a; }
/** One leg of one part goes to another net. */
function lead(S, s, pin, to) {
  const from = s.nets[pin]; if (from === undefined) throw new Error(`${s.id} has no such leg`); if (from === to) return; if (String(from).startsWith('~')) throw new Error(`${nameOf(s)} is wired through a switch here, which cannot be rewired yet`);
  const rows = rowsOf(S, s); if (rows.length === 1 && rows[0].nodes.length === s.nets.length) { const r = rows[0], k = r.nodes[pin] === from ? pin : r.nodes.indexOf(from); r.nodes[k] = to; r.changed = true; }
  else { if (s.nets.filter(n => n === from).length > 1) throw new Error(`two legs of ${nameOf(s)} share that joint, so one cannot move alone yet`); for (const r of rows) if (r.nodes.includes(from)) { r.nodes = r.nodes.map(n => n === from ? to : n); r.changed = true; } }
  s.nets[pin] = to;
}
const nameOf = s => s.name || s.id;
/** Which name survives when two nets become one. Two that both matter to the page cannot be one. */
export function keeper(fixed, a, b) { if (a === b) return a; const w = n => RAILS.includes(n) ? 2 : fixed.has(n) ? 1 : 0; if (w(a) && w(b)) throw new Error(RAILS.includes(a) && RAILS.includes(b) ? 'that would short the supply to ground' : w(a) + w(b) > 2 ? 'that would short the signal path to a supply rail' : 'that would join the start and end of a stage'); return w(b) > w(a) ? b : a; }

/** What each kind of step does. A step also carries who made it and when. */
const STEPS = {
  /** A new part. nets: a net name per leg, or null for a leg that hangs free. split: { net, legs: [[part, pin]] } moves those legs onto this part's last joined leg, which puts the part into a line. */
  add(S, { name, kind, at, rot, flip, mirror, nets, value, split }) {
    const k = TRAY[kind]; if (!k) throw new Error(`no such part: ${kind}`); if (S.symbols.some(s => s.id === name) || S.rows.some(r => r.name === name && !r.gone)) throw new Error(`${name} is already there`);
    const own = []; for (const n of nets) { if (n) own.push(n); else { const x = fresh(S); own.push(x); S.symbols.push({ id: ' hold', nets: [x] }); } } S.symbols = S.symbols.filter(s => s.id !== ' hold');
    if (split) { const to = own[split.leg]; for (const [id, pin] of split.legs) { if (id === '>') { for (const p of S.ports) if (p.id === pin) p.net = to; } else lead(S, find(S, id), pin, to); } }
    const s = { id: name, kind, nets: own, at: [...at], graft: true, ...(rot ? { rot } : {}), ...(flip ? { flip } : {}), ...(mirror ? { mirror } : {}) }, row = (n, nodes, ...rest) => S.rows.push({ name: n, nodes, rest, changed: true });
    if (kind === 'pot') { Object.assign(s, { lines: [name + 'a', name + 'b'], select: 'P_' + name, name, ctl: 1, label: 'left' }); row(name + 'a', [own[0], own[1]], 'R', `{P_${name}*(1-K_${name})+1}`); row(name + 'b', [own[1], own[2]], 'R', `{P_${name}*K_${name}+1}`); S.parts['P_' + name] = { value: value || k.value, unit: k.unit, status: 'proposed', graft: true, label: name }; S.knobs['K_' + name] = { label: name, value: .5, law: 'B', graft: true }; }
    else { s.line = name; if (k.model) s.value = value || k.model; const extra = k.extra && `${k.extra[0]}_${name}`; row(name, [...own], k.type, ...(k.params ? k.params.split(' ') : []), ...(extra ? [`${k.extra[0]}={${extra}}`] : [])); if (extra) S.parts[extra] = { ...k.extra[1], label: `${name} ${k.extra[0] === 'hfe' ? 'gain' : 'threshold'}`, graft: true }; if (!k.model) S.parts[name] = { value: value || k.value, unit: k.unit, status: 'proposed', graft: true }; }
    S.symbols.push(s);
  },
  /** Two nets become one. */
  join(S, { a, b }) { const keep = keeper(S.fixed, a, b); if (a !== b) rename(S, keep, keep === a ? b : a); },
  /** One leg moves to another net, or to none. */
  wire(S, { part, pin, net }) { lead(S, find(S, part), pin, net || fresh(S)); },
  /** A wire cut: the legs on one side of it leave the net, for a joint of their own or for another net. */
  cut(S, { legs, to }) { const n = to || fresh(S); for (const [id, pin] of legs) if (id === '>') { for (const p of S.ports) if (p.id === pin) p.net = n; } else lead(S, find(S, id), pin, n); },
  /** Two symbols that stand for one line in the circuit (a resistor and its trimmer) go together. */
  remove(S, { part, bare }, i) { const s = find(S, part), rows = rowsOf(S, s), both = S.symbols.filter(o => o === s || linesOfSymbol(o).some(l => linesOfSymbol(s).includes(l))); for (const r of rows) r.gone = true; S.symbols = S.symbols.filter(o => !both.includes(o)); for (const o of both) bare ? S.buried.push(o.id, ...linesOfSymbol(o)) : S.ghosts.push({ symbol: o, step: i, of: part }); },
  /** A ghost sent away for good. Only the history still has it. */
  bury(S, { part }) { for (const { symbol: o } of S.ghosts.filter(g => g.of === part || g.symbol.id === part)) S.buried.push(o.id, ...linesOfSymbol(o)); S.ghosts = S.ghosts.filter(g => g.of !== part && g.symbol.id !== part); },
  /** Taken out, and the line closed up behind it. */
  bridge(S, { part }, i) { const s = find(S, part); if (s.nets.length !== 2) throw new Error('only a part with two ends can be bridged'); const [a, b] = s.nets, keep = keeper(S.fixed, a, b); STEPS.remove(S, { part }, i); if (a !== b) rename(S, keep, keep === a ? b : a); },
  /** A ghost comes back where it was, with the joints it had. */
  restore(S, { part, off }) { const g = S.ghosts.findLast(g => g.symbol.id === part); if (!g) throw new Error(`${part} left no ghost`); const all = S.ghosts.filter(o => o === g || (o.step === g.step && o.of === g.of)); S.ghosts = S.ghosts.filter(o => !all.includes(o)); for (const { symbol: s } of all) { for (const r of S.rows) if (linesOfSymbol(s).includes(r.name) && r.gone) { delete r.gone; r.changed = true; } S.symbols.push(off ? moved(s, ...off) : s); } },
  move(S, { parts }) { for (const [id, [dx, dy]] of Object.entries(parts)) { const s = S.symbols.find(s => s.id === id) || S.ghosts.findLast(g => g.symbol.id === id)?.symbol || find(S, id); Object.assign(s, moved(s, dx, dy)); } },
  turn(S, { part, rot, mirror, flip }) { const s = find(S, part); if (rot !== undefined) s.rot = rot; if (mirror !== undefined) s.mirror = mirror; if (flip !== undefined) s.flip = flip; },
  /** A translucent shell round some parts, with a name. The same id again changes it. */
  egg(S, { id, name, parts }) { const e = S.eggs.find(e => e.id === id); if (e) { if (name !== undefined) e.name = name; if (parts) e.parts = [...parts]; } else S.eggs.push({ id, name, parts: [...parts] }); },
  /** A stage's nameplate, by how far it stands from its own place, so it still follows its parts. */
  plate(S, { zone, off }) { S.plates[zone] = off; },
  /** A line pulled into a shape, by how far its middle stands from where it would lie: along the line and across it, so the shape turns and travels with its ends. */
  bow(S, { line, off }) { if (off) S.bows[line] = off; else delete S.bows[line]; },
  crack(S, { id }) { S.eggs = S.eggs.filter(e => e.id !== id); },
};

/** The next free name with this letter. Names of ghosts stay taken, so a history never means two things by one name. */
export function nextName(st, kind) { const L = TRAY[kind].letter, re = new RegExp(`^${L}(\\d+)`), all = [...st.taken, ...[...st.symbols, ...st.ghosts.map(g => g.symbol)].flatMap(s => [s.id, ...linesOfSymbol(s)])]; return L + (Math.max(0, ...all.map(n => +(n.match(re)?.[1] || 0))) + 1); }
/** The other parts that sit across the same two joints. Joining a part's ends would short every one of them. */
export const across = (st, id) => { const s = st.symbols.find(s => s.id === id), [a, b] = s.nets; return a === b ? [] : st.symbols.filter(o => o !== s && o.nets.includes(a) && o.nets.includes(b)); };
/** What crosses an egg's shell: each net with a leg inside and a leg outside, and whether it is a supply. */
export function pores(st, egg) { const inside = new Set(egg.parts), nets = new Map(); for (const s of st.symbols) s.nets.forEach(n => { const e = nets.get(n) || nets.set(n, [false, false]).get(n); e[inside.has(s.id) ? 0 : 1] = true; }); for (const p of st.ports) if (nets.has(p.net)) nets.get(p.net)[1] = true; return [...nets].filter(([n, [i, o]]) => i && (o || RAILS.includes(n))).map(([net]) => ({ net, rail: RAILS.includes(net) })); }
/** How far some parts have to go, from where they are held, to find room for themselves and their names. */
export function shiftFor(st, parts) { const ids = new Set(parts.map(s => s.id)), others = [...st.symbols, ...st.aside].filter(o => !ids.has(o.id)).map(roomOf), clear = (dx, dy) => !parts.some(s => { const r = roomOf(moved(s, dx, dy)); return others.some(o => meet(o, r)); }); for (let r = 0; r < 60; r++) for (let k = -r; k <= r; k++) for (const [x, y] of [[k, -r], [k, r], [-r, k], [r, k]]) if (clear(x * G, y * G)) return [x * G, y * G]; return [0, 0]; }
/** The nearest place on the grid where a part has room for itself and its name. */
export function roomFor(st, s, skip = []) { const others = [...st.symbols, ...st.aside].filter(o => o.id !== s.id && !skip.includes(o.id)).map(o => roomOf(o)), snap = v => Math.round(v / G) * G, home = [snap(s.at[0]), snap(s.at[1])]; for (let r = 0; r < 60; r++) for (let k = -r; k <= r; k++) for (const [x, y] of [[k, -r], [k, r], [-r, k], [r, k]]) { const t = { ...s, at: [home[0] + x * G, home[1] + y * G] }, box = roomOf(t); if (!others.some(o => meet(o, box))) return t.at; } return home; }
/** Which legs a net has: [{ s, pin, at }]. */
export const legsOf = (st, net) => st.symbols.flatMap(s => pinsOf(s).flatMap((p, pin) => s.nets[pin] === net ? [{ s, pin, at: p }] : []));

/** One step in plain words. */
export function tell(s) {
  const n = { add: () => `${s.name} added${s.split ? ' into a line' : ''}`, join: () => { if (s.carried) return 'a wire moved'; const r = [s.a, s.b].find(n => RAILS.includes(n)); return r ? `a joint wired to ${r === 'GND' ? 'ground' : 'the supply'}` : 'two joints wired together'; }, cut: () => s.to ? 'a wire moved' : 'a wire cut', bow: () => s.off ? 'a line reshaped' : 'a line let go', plate: () => `${s.name || 'a stage'} nameplate moved`, wire: () => `a leg of ${s.part} moved${s.net === 'GND' ? ' to ground' : s.net === 'VCC' ? ' to the supply' : s.net ? '' : ' off its joint'}`, remove: () => s.bare ? `${s.part} deleted` : `${s.part} is a ghost`, bury: () => `${s.part}'s ghost deleted`, bridge: () => `${s.part} taken out and bridged`, restore: () => `${s.part} brought back`,
    move: () => { const k = Object.keys(s.parts); if (s.gravity) return `${k.length} parts resettled`; if (s.rules) return `${k.length} part${k.length > 1 ? 's' : ''} lined up by Harden`; return `${k.length > 2 ? k.length + ' parts' : k.join(' and ')} moved`; }, turn: () => `${s.part} turned`, egg: () => s.came?.length ? `${s.came.join(', ')} put into ${s.into}` : s.went?.length ? `${s.went.join(', ')} taken out of ${s.into}` : `egg: ${s.name || 'changed'}`, crack: () => 'an egg cracked open' }; return n[s.t]?.() || s.t;
}
