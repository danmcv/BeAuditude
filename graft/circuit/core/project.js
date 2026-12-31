// WHY: the design is one plain-data file that a person and an AI can both read and edit.
// Values, proposals, reasons and relations live here; engines only ever read a resolved copy.
import { parseValue } from './units.js';

export class Project {
  constructor(data) { this.data = structuredClone(data); this.listeners = new Set(); }
  static from(json) { return new Project(typeof json === 'string' ? JSON.parse(json) : json); }

  /** Numbers for the engines. withProposals: also apply values that are suggested but not built. */
  values({ withProposals = false, overrides = {} } = {}) {
    const out = {};
    for (const [id, p] of Object.entries(this.data.parts))
      out[id] = parseValue(withProposals && p.proposal ? p.proposal.value : p.value);
    for (const [id, v] of Object.entries(overrides)) out[id] = parseValue(v);
    return out;
  }
  part(id) { const p = this.data.parts[id]; if (!p) throw new Error(`No part "${id}"`); return p; }

  /** Anyone (human or AI) may propose. Only approve() changes the built value. A proposal needs a reason. */
  propose(id, value, { by, why }) {
    if (!why) throw new Error('A proposal needs a why');
    parseValue(value); this.part(id).proposal = { value, by, why }; this.#log('propose', { id, value, by, why });
  }
  approve(id, by) {
    const p = this.part(id); if (!p.proposal) throw new Error(`Nothing proposed for ${id}`);
    const { value, why } = p.proposal; const from = p.value;
    p.value = value; p.status = 'built'; delete p.proposal; this.#log('approve', { id, from, value, by, why });
  }
  reject(id, by, why = null) { const p = this.part(id); const old = p.proposal; delete p.proposal; this.#log('reject', { id, value: old?.value, by, why }); }

  // ---- the person's own changes. Setting is immediate, can be undone, and remembers what the board still has until it is built.
  /** Notes are the lineage of a value: what it was set to and what that did, and what was asked about it and answered. */
  notes(id) { return (this.data.notes || []).filter(n => !id || n.part === id); }
  set(id, value, { by }) {
    const p = this.part(id), from = p.value; parseValue(value); p.board ??= { value: from, status: p.status }; p.value = value; p.status = 'proposed'; this.#home(p);
    return this.#note({ part: id, kind: 'set', from, to: value, by });
  }
  undo(id) { const n = this.notes(id).filter(n => n.kind === 'set').at(-1), p = this.part(id); if (!n) return false; p.value = n.from; this.#home(p); this.data.notes = this.data.notes.filter(m => m !== n); this.#emit(); return true; }
  built(id, by) { const p = this.part(id), from = p.board?.value; delete p.board; p.status = 'built'; this.#log('built', { id, from, value: p.value, by }); }
  putBack(id, by) { const p = this.part(id); if (!p.board) return; const from = p.value, to = p.board.value; p.value = to; this.#home(p); this.#note({ part: id, kind: 'set', from, to, by }); }
  ask(id, q, { by }) { if (!q) throw new Error('A question needs words'); return this.#note({ part: id, kind: 'ask', at: this.part(id).value, q, a: null, by }); }
  /** Fills in what came back: { effect } for a change, { a } for a question. */
  reply(noteId, fields) { const n = (this.data.notes || []).find(n => n.id === noteId); if (n) { Object.assign(n, fields); this.#emit(); } return n; }
  #home(p) { if (p.board && parseValue(p.board.value) === parseValue(p.value)) { p.status = p.board.status; delete p.board; } }
  #note(n) { const all = (this.data.notes ??= []); n = { id: `n${Date.now().toString(36)}${all.length}`, date: today(), ...n }; all.push(n); this.#emit(); return n.id; }

  // ---- grafts: the circuit's own history (graph/graft.js). Steps that belong to one gesture share a number, so one undo takes them all.
  get graft() { return this.data.graft || { steps: [], at: 0 }; }
  addSteps(steps, by) { const g = this.data.graft ??= { steps: [], at: 0, shed: [] }, n = (g.n = (g.n || 0) + 1); if (g.at < g.steps.length) g.shed = [...(g.shed || []), { date: today(), steps: g.steps.splice(g.at) }]; g.steps.push(...steps.map(s => ({ ...s, n, by, date: today() }))); g.at = g.steps.length; this.#emit(); }
  /** Move through the history: back or forward one gesture, or to a given step. Nothing is thrown away. */
  stepBack() { const g = this.graft; if (!g.at) return false; const n = g.steps[g.at - 1].n; while (g.at && g.steps[g.at - 1].n === n) g.at--; this.#emit(); return true; }
  stepOn() { const g = this.graft; if (g.at >= g.steps.length) return false; const n = g.steps[g.at].n; while (g.at < g.steps.length && g.steps[g.at].n === n) g.at++; this.#emit(); return true; }
  stepTo(k) { if (this.data.graft) { this.data.graft.at = Math.max(0, Math.min(this.data.graft.steps.length, k)); this.#emit(); } }

  decide(text, why, by) { this.data.decisions.push({ text, why: why || null, by, date: today() }); this.#emit(); }
  /** Decisions whose reason nobody has written down yet: what an AI should ask about, one at a time. */
  openWhys() { return this.data.decisions.filter(d => !d.why); }
  answerWhy(text, why) { const d = this.data.decisions.find(d => d.text === text); if (!d) throw new Error('No such decision'); d.why = why; this.#emit(); }

  /** What a part is for, in its stage. Like a value, it is only a proposal until the person agrees. */
  proposePurpose(id, text, { by }) { if (!text) throw new Error('A purpose needs words'); (this.data.purposes ??= {})[id] = { text, by, status: 'proposed' }; this.#log('propose purpose', { id, text, by }); }
  agreePurpose(id, by) { const p = this.data.purposes?.[id]; if (!p) throw new Error(`No purpose proposed for ${id}`); p.status = 'agreed'; p.agreedBy = by; this.#log('agree purpose', { id, by }); }
  purpose(id) { return this.data.purposes?.[id] || null; }
  /** Stage membership is observed from the wiring. Agreeing confirms the observation; moving a part overrules it. */
  agreeStage(stageId, by) { this.#stage(stageId).membership = { status: 'agreed', by }; this.#log('agree stage', { id: stageId, by }); }
  moveToStage(part, stageId, by) { for (const s of this.data.stages) s.parts = (s.parts || []).filter(p => p !== part); this.#stage(stageId).parts.push(part); this.#log('move to stage', { id: part, stage: stageId, by }); }
  #stage(id) { const s = (this.data.stages || []).find(s => s.id === id); if (!s) throw new Error(`No stage "${id}"`); return s; }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  toJSON() { return structuredClone(this.data); }
  #log(action, detail) { (this.data.log ??= []).push({ date: today(), action, ...detail }); this.#emit(); }
  #emit() { for (const f of this.listeners) f(this); }
}
const today = (d = new Date()) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
