// WHY: a wire, a signal path, an influence and an idea are different kinds of connection.
// They share one graph so you can walk between them, but every edge says what kind it is and where it came from.
export const KINDS = {
  wire: 'joined in the schematic', flow: 'signal passes from one to the other', influence: 'changing one moves the other', meaning: 'connected by an idea or a decision',
};
export class Graph {
  constructor() { this.nodes = new Map(); this.edges = []; }
  node(id, data = {}) { this.nodes.set(id, { id, ...this.nodes.get(id), ...data }); return this; }
  edge(from, to, kind, data = {}) { if (!KINDS[kind]) throw new Error(`Unknown kind "${kind}"`); for (const n of [from, to]) if (!this.nodes.has(n)) this.node(n); this.edges.push({ from, to, kind, ...data }); return this; }
  /** Everything within `depth` steps of a node, following only some kinds. No root: any node can be the centre. */
  around(id, { depth = 1, kinds = Object.keys(KINDS) } = {}) {
    const seen = new Map([[id, 0]]); let edge = [id];
    for (let d = 1; d <= depth; d++) { const next = []; for (const e of this.edges) if (kinds.includes(e.kind)) for (const [a, b] of [[e.from, e.to], [e.to, e.from]]) if (edge.includes(a) && !seen.has(b)) { seen.set(b, d); next.push(b); } edge = next; }
    return { nodes: [...seen].map(([n, d]) => ({ id: n, ...this.nodes.get(n), distance: d })), edges: this.edges.filter(e => kinds.includes(e.kind) && seen.has(e.from) && seen.has(e.to)) };
  }
}
/** Wires are read from the netlist and ideas from the project, so neither is ever typed twice. */
export function graphOf(project, net) {
  const g = new Graph(), rails = ['GND', 'VCC'];
  for (const l of net.lines) { g.node(l.name, { type: 'part', zone: l.zone }); }
  const by = {}; for (const l of net.lines) for (const n of l.nodes) if (!rails.includes(n)) (by[n] ??= []).push(l.name);
  for (const [n, parts] of Object.entries(by)) for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) if (parts[i] !== parts[j]) g.edge(parts[i], parts[j], 'wire', { at: n });
  const st = project.data.stages || []; st.forEach((s, i) => { g.node(s.id, { type: 'stage', label: s.label }); const before = st.slice(0, i).filter(o => !o.aside).at(-1); if (before && !s.aside) g.edge(before.id, s.id, 'flow'); for (const p of s.parts || []) g.edge(p, s.id, 'flow', { role: 'inside' }); });
  for (const r of project.data.relations) { for (const id of [r.from, r.to]) if (!g.nodes.has(id)) g.node(id, { type: 'idea', label: id }); g.edge(r.from, r.to, r.kind, { text: r.text, by: r.by }); }
  return g;
}
