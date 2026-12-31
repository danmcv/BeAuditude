// WHY: the schematic is the picture a builder already thinks in, so it should be a way in to every other view.
// This draws any layout file as SVG. It knows nothing about one project: it is handed a layout, a netlist,
// the observed zones and a few words per symbol, and reports clicks. It is drawn once; after that only
// classes, label text and the camera change, so turning a value stays instant.
// The camera holds still where the person left it: drag to move, pinch or Ctrl+scroll to zoom.
import { pinsOf, boxOf, netsOf, linesOfSymbol, junctions, onWire, settleWords } from '../graph/layout.js';
import { SHAPES } from './symbols.js'; import { eggSvg } from './egg.js'; import { smoothWheel } from './wheel.js';

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const DEV = new Set(['npn', 'pnp', 'nmos', 'njf', 'opamp']);
const FAR = 0.5; // below this scale the values are hidden and only names show
export const HUES = [210, 150, 270, 100, 190, 250, 20, 320];
const grow = (b, x, y = x) => [b[0] - x, b[1] - y, b[2] + x, b[3] + y];
const join = bs => [Math.min(...bs.map(b => b[0])), Math.min(...bs.map(b => b[1])), Math.max(...bs.map(b => b[2])), Math.max(...bs.map(b => b[3]))];
const rect = (b, r, extra = '') => `<rect x="${b[0]}" y="${b[1]}" width="${b[2] - b[0]}" height="${b[3] - b[1]}" rx="${r}" ${extra}/>`;

export function createSchematic(svg, { layout, net, onPick, onSwitch, onZone }) {
  const byId = new Map(layout.symbols.map(s => [s.id, s])); let boxes = new Map(), stageBox = new Map(), whole = [0, 0, 100, 100];
  const cam = { x: 0, y: 0, k: 1, set: false };

  /** Name and value where settleWords() found room for them, and a line below for a reading. Returns the svg and the box the words cover. */
  function label(s, i, w) {
    const name = i.name ?? s.id, value = i.value ?? '', val = value ? `<tspan class="val" data-of="${esc(i.pick || '')}">${esc(value)}</tspan>` : '';
    return { svg: `<text class="lab" x="${w.x}" y="${w.y}" text-anchor="${w.anchor}"><tspan class="nm">${esc(name)}</tspan>${!val ? '' : w.rows > 1 ? `<tspan x="${w.x}" dy="16">${val}</tspan>` : ' ' + val}</text><text class="amp" x="${w.x}" y="${w.y + (w.rows > 1 ? 32 : 16)}" text-anchor="${w.anchor}"></text>`, box: w.box };
  }

  /** Full drawing. zones: what graph/stages.js observed. stages: the project's stages. describe(symbol) -> words and state. */
  function draw({ zones, stages, describe }) {
    boxes = new Map(); stageBox = new Map(); let parts = '', ghosts = '';
    const stageOf = s => { const l = linesOfSymbol(s)[0] || (s.with && linesOfSymbol(byId.get(s.with) || {})[0]); return l ? zones.of[l] : null; };
    const stagesOf = z => z ? [z.stage, z.also].filter(Boolean) : [];
    // Which stages touch each net, so wires and rail marks can follow their parts when one zone is shown alone.
    const pins = layout.symbols.filter(s => s.model !== false && s.kind !== 'gnd' && s.kind !== 'vcc' && s.kind !== 'text').flatMap(s => { const ns = netsOf(s, net), st = stagesOf(stageOf(s)); return pinsOf(s).map((p, i) => ({ p, net: ns[i], st })); });
    const rail = n => n === 'GND' || n === 'VCC';
    const wireStages = w => [...new Set(pins.filter(q => q.net === w.net && (!rail(w.net) || onWire(q.p, w))).flatMap(q => q.st))];
    const orbit = settleWords(layout, s => { if (['gnd', 'vcc', 'port', 'switch', 'text'].includes(s.kind)) return null; const i = describe(s) || {}; return { name: i.name ?? s.id, value: i.value ?? '' }; });
    for (const s of layout.symbols) {
      const i = describe(s) || {}, b = boxOf(s);
      if (s.kind === 'text') { ghosts += `<text class="note" x="${s.at[0]}" y="${s.at[1]}" text-anchor="${s.anchor || 'start'}">${String(i.text ?? s.text).split('\n').map((t, k) => `<tspan x="${s.at[0]}" dy="${k ? 16 : 0}">${esc(t)}</tspan>`).join('')}</text>`; continue; }
      if (s.kind === 'switch') {
        const ps = Object.entries(s.throws), z = stageOf(s);
        parts += `<g class="sym sw" data-id="${esc(s.id)}" data-st="${stagesOf(z).join(' ')}">${ps.map(([k, p]) => `<g class="tw" data-sw="${esc(s.sw)}" data-to="${esc(k)}" role="button" tabindex="0" aria-label="${esc((i.name || s.sw) + ': ' + k)}"><circle class="grab" cx="${p[0]}" cy="${p[1]}" r="17"/><circle class="throw" cx="${p[0]}" cy="${p[1]}" r="5"/><text class="swt" x="${p[0] + (p[0] <= s.at[0] ? -2 : 2)}" y="${p[1] + (p[1] > s.at[1] + 30 ? 20 : -9)}" text-anchor="middle">${esc(k)}</text></g>`).join('')}${i.name ? `<text class="swn" ${ps.some(([, p]) => p[0] > s.at[0] && Math.abs(p[1] - s.at[1]) < 12) ? `x="${s.at[0] + 2}" y="${s.at[1] - 11}" text-anchor="end"` : `x="${s.at[0] + 9}" y="${s.at[1] - 9}"`}>${esc(i.name)}</text>` : ''}<circle class="throw" cx="${s.at[0]}" cy="${s.at[1]}" r="5"/><path class="blade" d=""/></g>`;
        boxes.set(s.id, { sym: s, box: b, all: b, zone: z }); continue;
      }
      const plain = s.kind === 'gnd' || s.kind === 'vcc', lab = plain || s.kind === 'port' ? null : label(s, i, orbit.get(s.id)), all = lab ? join([b, lab.box]) : s.kind === 'port' ? join([b, s.side === 'right' ? [s.at[0], s.at[1] - 11, s.at[0] + 16 + (s.text || '').length * 14, s.at[1] + 11] : [s.at[0] - 16 - (s.text || '').length * 14, s.at[1] - 11, s.at[0], s.at[1] + 11]]) : b;
      const t = `translate(${s.at[0]},${s.at[1]})${s.rot ? ` rotate(${s.rot})` : ''}${s.flip || s.mirror ? ` scale(${s.flip === 'h' || s.mirror ? -1 : 1},${s.flip === 'v' ? -1 : 1})` : ''}`;
      const can = i.pick && !plain, cls = `sym k-${s.kind} st-${i.status || 'other'}${s.model === false ? ' ghost' : ''}${can ? ' can' : ''}`, z = plain || s.model === false ? null : stageOf(s);
      // a ground or supply mark belongs with whatever its wire reaches
      const home = plain ? [...new Set(layout.wires.filter(w => w.net === netsOf(s, net)[0] && onWire(s.at, w)).flatMap(wireStages).concat(pins.filter(q => q.p[0] === s.at[0] && q.p[1] === s.at[1]).flatMap(q => q.st)))] : stagesOf(z);
      const say = [(i.name ?? s.id) + ' ' + (i.value ?? ''), i.say, z?.stage && stages.find(q => q.id === z.stage)?.label].filter(Boolean).join(', ');
      parts += `<g class="${cls}" data-id="${esc(s.id)}" data-st="${home.join(' ')}"${can ? ` data-pick="${esc(i.pick)}" role="button" tabindex="0" data-say="${esc(say)}"` : ''}>${can ? rect(grow(all, 5), 8, 'class="halo"') : ''}<g transform="${t}">${(SHAPES[s.kind] || SHAPES.box)(s)}</g>${lab ? lab.svg : ''}${can ? rect(grow(b, 6), 4, 'class="hit"') : ''}</g>`;
      boxes.set(s.id, { sym: s, box: b, all, zone: z });
    }
    // Shading: every stage is the union of soft boxes around its own parts, so it grows when the circuit does.
    let shade = '', names = '', rings = ''; const tagged = [...(layout.probes || []).map(p => ({ b: [p.tag[0] - 12, p.tag[1] - 12, p.tag[0] + 12, p.tag[1] + 12], c: 600 })), ...layout.wires.flatMap(w => w.pts.slice(1).map((q, i) => ({ b: [Math.min(q[0], w.pts[i][0]) - 1, Math.min(q[1], w.pts[i][1]) - 1, Math.max(q[0], w.pts[i][0]) + 1, Math.max(q[1], w.pts[i][1]) + 1], c: 25 })))];
    stages.forEach((st, k) => {
      const mine = [...boxes.values()].filter(o => o.zone && (o.zone.stage === st.id || o.zone.also === st.id)); if (!mine.length) return;
      const hue = HUES[k % HUES.length], bb = join(mine.map(o => grow(o.all, 26))); stageBox.set(st.id, bb);
      shade += `<g class="zone" style="--h:${hue}" data-st="${esc(st.id)}">${mine.map(o => rect(grow(o.all, 26), 24)).join('')}</g>`;
      for (const h of zones.hemizones.filter(h => h.stage === st.id)) { const hs = mine.filter(o => linesOfSymbol(o.sym).some(l => h.parts.includes(l)) || (o.sym.with && h.parts.includes(linesOfSymbol(byId.get(o.sym.with))[0]))); if (hs.length) shade += `<g class="zone hemi" style="--h:${hue}" data-st="${esc(st.id)}">${hs.map(o => rect(grow(o.all, 12), 14)).join('')}</g>`; }
      // A feedback loop is a ring, not a fill: it encloses what it holds without muddying the zone.
      for (const lp of (zones.loops || []).filter(l => l.stage === st.id)) { const ls = mine.filter(o => linesOfSymbol(o.sym).some(l => lp.devices.includes(l) || lp.via.includes(l))); if (ls.length) rings += rect(grow(join(ls.map(o => o.all)), 14), 18, `class="ring" style="--h:${hue}" data-st="${esc(st.id)}"`); }
      const own = mine.filter(o => o.zone.stage === st.id), ob = join(own.map(o => grow(o.all, 26)));
      // The name slides along the top of its stage to where it covers least of anything else.
      const tw = st.label.length * 12.6, hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], tiles = own.map(o => grow(o.all, 26)), clear = [...tagged, ...[...boxes.values()].map(o => ({ b: o.all, c: 1000 })), ...[...boxes.values()].filter(o => o.zone && o.zone.stage !== st.id).map(o => ({ b: grow(o.all, 22), c: 120 }))], spots = [];
      for (let x = ob[0] + 6; x <= Math.max(ob[0] + 6, ob[2] - tw); x += 20) { const over = tiles.filter(t => t[0] < x + tw && t[2] > x); if (!over.length) continue; for (const lift of [12, 40, 70, 100]) { const y = Math.min(...over.map(t => t[1])) - lift, box = [x - 6, y - 24, x + tw + 6, y + 7]; spots.push([x, y, clear.reduce((n, q) => n + (hit(box, q.b) ? q.c : 0), 0) + (x - ob[0]) * .08 + (lift - 12) * .8 + (y - ob[1]) * .12]); } }
      const by = layout.plates?.[st.id], spot = by ? [ob[0] + 12 + by[0], ob[1] - 4 + by[1]] : spots.reduce((a, b) => b[2] < a[2] ? b : a, [ob[0] + 6, ob[1] - 12, 1e9]); tagged.push({ b: [spot[0], spot[1] - 24, spot[0] + tw, spot[1] + 7], c: 1000 });
      names += `<text class="zname" style="--h:${hue}" x="${spot[0]}" y="${spot[1]}" data-st="${esc(st.id)}">${esc(st.label)}</text>`;
    });
    const frames = (layout.frames || []).map(f => `<g data-st="">${rect(f.box, 6, 'class="frame"')}<text class="note" x="${f.box[0] + 10}" y="${f.box[1] + 20}"><tspan class="fname">${esc(f.label)}</tspan> ${esc(f.note || '')}</text></g>`).join('');
    const wires = layout.wires.map(w => `<path class="wire" data-st="${wireStages(w).join(' ')}" d="M${w.pts.map(p => p.join()).join('L')}"/>`).join('') + junctions(layout, net).map(p => `<circle class="dot" cx="${p[0]}" cy="${p[1]}" r="4" data-st="${[...new Set(layout.wires.filter(w => onWire(p, w)).flatMap(wireStages))].join(' ')}"/>`).join('');
    const probes = (layout.probes || []).map(p => { const st = [...new Set(layout.wires.filter(w => onWire(p.at, w)).flatMap(wireStages))].join(' '), left = p.tag[0] < p.at[0], over = Math.abs(p.tag[0] - p.at[0]) < 10; // words go above a tag that sits straight over its wire
      return `<g class="probe" data-probe="${esc(p.probe)}" data-st="${st}"><path d="M${p.at.join()}L${p.tag.join()}"/><circle cx="${p.tag[0]}" cy="${p.tag[1]}" r="11"/><text x="${p.tag[0]}" y="${p.tag[1] + 4.5}" text-anchor="middle">${esc(p.probe.replace(/\D/g, ''))}</text><text class="volt" ${over ? `x="${p.tag[0]}" y="${p.tag[1] - 29}" text-anchor="middle"` : `x="${p.tag[0] + (left ? -15 : 15)}" y="${p.tag[1] - 2}" text-anchor="${left ? 'end' : 'start'}"`}><tspan class="v1"></tspan><tspan class="v2" x="${p.tag[0] + (over ? 0 : left ? -15 : 15)}" dy="13"></tspan></text><title></title></g>`; }).join('');
    const every = [...[...boxes.values()].map(o => o.all), ...stageBox.values(), ...(layout.frames || []).map(f => f.box)]; whole = grow(join(every), 20); whole[1] -= 50;
    const eggs = (layout.eggs || []).map(e => { const b = [...boxes.values()].filter(o => e.parts.includes(o.sym.id)).map(o => o.all); return b.length ? eggSvg(e, join(b)) : ''; }).join('');
    svg.innerHTML = shade + rings + frames + eggs + wires + parts + ghosts + probes + names;
  }

  /** Cheap updates: which symbols are selected, which the switches leave out, and where each switch blade points. */
  function mark({ lit = new Set(), out = new Set(), switches = {} }) {
    for (const g of svg.querySelectorAll('.sym')) {
      const s = byId.get(g.dataset.id), ls = linesOfSymbol(s);
      g.classList.toggle('lit', !!g.dataset.pick && lit.has(g.dataset.pick)); const off = ls.length > 0 && ls.every(l => out.has(l)); g.classList.toggle('out', off);
      if (g.dataset.say) { g.setAttribute('aria-label', g.dataset.say + (off ? ', switched out' : '')); g.setAttribute('aria-pressed', g.classList.contains('lit')); }
      if (s.kind === 'switch') { const to = s.throws[switches[s.sw]]; g.querySelector('.blade').setAttribute('d', to ? `M${s.at.join()}L${to.join()}` : ''); for (const t of g.querySelectorAll('.tw')) { const on = t.dataset.to === String(switches[s.sw]); t.querySelector('.swt').classList.toggle('on', on); t.setAttribute('aria-pressed', on); } }
    }
  }
  function setValue(pick, text, trial) { for (const t of svg.querySelectorAll('.val')) if (t.dataset.of === pick) { t.textContent = text; t.classList.toggle('trial', !!trial); } }
  /** Readings written on the drawing: a line per symbol (its current) and per test point (its voltage). */
  function setReadings(ofSymbol, ofProbe) {
    if (ofSymbol) for (const g of svg.querySelectorAll('.sym')) { const a = g.querySelector('.amp'); if (a) a.textContent = ofSymbol(byId.get(g.dataset.id)) || ''; }
    for (const g of svg.querySelectorAll('.probe')) { const v = ofProbe(g.dataset.probe) || {}; g.querySelector('.v1').textContent = v.short || ''; g.querySelector('.v2').textContent = v.second || ''; g.querySelector('title').textContent = v.long || ''; }
  }
  /** Show one stage alone (everything else fades back), or pass null for the whole sheet. */
  function alone(id) {
    svg.classList.toggle('alone', !!id);
    for (const e of svg.querySelectorAll('[data-st]')) e.classList.toggle('away', !!id && !e.dataset.st.split(' ').includes(id));
  }

  // ---- the camera
  const size = () => [svg.clientWidth, svg.clientHeight];
  function apply() { const [w, h] = size(); if (!w || !h) return; svg.setAttribute('viewBox', `${cam.x - w / 2 / cam.k} ${cam.y - h / 2 / cam.k} ${w / cam.k} ${h / cam.k}`); svg.classList.toggle('far', cam.k < FAR); svg.style.touchAction = fits() ? 'pan-y' : 'none'; }
  const fits = () => { const [w, h] = size(); return w / cam.k >= whole[2] - whole[0] - 1 && h / cam.k >= whole[3] - whole[1] - 1; };
  function fit(b, most = 1.4) { const [w, h] = size(); if (!w || !h) return; cam.k = Math.min(most, w / (b[2] - b[0]), h / (b[3] - b[1])); cam.x = (b[0] + b[2]) / 2; cam.y = (b[1] + b[3]) / 2; cam.set = true; apply(); }
  /** Fly to the whole sheet ('all') or to one stage. */
  function view(id) { const b = id !== 'all' && stageBox.get(id); fit(b ? [b[0] - 30, b[1] - 60, b[2] + 30, b[3] + 30] : whole); }
  /** Bring a selected symbol into sight, only if it is not already there. force: centre on it at a readable size. */
  function reveal(pick, force = false) {
    const o = [...boxes.values()].find(o => svg.querySelector(`.sym[data-id="${CSS.escape(o.sym.id)}"]`)?.dataset.pick === pick); if (!o) return false;
    const [w, h] = size(), b = o.all, seen = b[0] > cam.x - w / 2 / cam.k && b[2] < cam.x + w / 2 / cam.k && b[1] > cam.y - h / 2 / cam.k && b[3] < cam.y + h / 2 / cam.k;
    if (seen && !force) return true; if (force || cam.k < FAR) cam.k = Math.max(cam.k, 0.8); cam.x = (b[0] + b[2]) / 2; cam.y = (b[1] + b[3]) / 2; cam.set = true; apply(); return true;
  }
  function zoom(f, px, py) { const [w, h] = size(), k = Math.max(0.1, Math.min(3, cam.k * f)); px ??= w / 2; py ??= h / 2; cam.x += (px - w / 2) * (1 / cam.k - 1 / k); cam.y += (py - h / 2) * (1 / cam.k - 1 / k); cam.k = k; apply(); }
  function pan(dx, dy) { cam.x = Math.max(whole[0], Math.min(whole[2], cam.x - dx / cam.k)); cam.y = Math.max(whole[1], Math.min(whole[3], cam.y - dy / cam.k)); apply(); }

  const down = new Map(); let dragged = false, pinch = 0;
  svg.addEventListener('pointerdown', e => { down.set(e.pointerId, [e.clientX, e.clientY]); if (down.size === 1) dragged = false; if (down.size === 2) { const [a, b] = [...down.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  svg.addEventListener('pointermove', e => {
    const was = down.get(e.pointerId); if (!was) return; const dx = e.clientX - was[0], dy = e.clientY - was[1];
    if (down.size === 1) { if (!dragged && Math.hypot(dx, dy) < 5) return; if (fits() && e.pointerType === 'touch') return; if (!dragged) { dragged = true; svg.setPointerCapture(e.pointerId); svg.classList.add('drag'); } down.set(e.pointerId, [e.clientX, e.clientY]); pan(dx, dy); }
    else if (down.size === 2) { down.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = svg.getBoundingClientRect(); if (pinch) zoom(d / pinch, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); pinch = d; dragged = true; }
  });
  const up = e => { down.delete(e.pointerId); if (!down.size) svg.classList.remove('drag'); };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  smoothWheel(svg, zoom);
  svg.parentElement.addEventListener('keydown', e => { if (e.target !== svg.parentElement) return; const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (step) pan(...step); else if (e.key === '+' || e.key === '=') zoom(1.25); else if (e.key === '-') zoom(0.8); else if (e.key === '0') view('all'); else return; e.preventDefault(); });
  new ResizeObserver(apply).observe(svg);

  const hit = e => e.target.closest?.('[data-pick]');
  const act = e => { const zn = e.target.closest?.('.zname'); if (zn && onZone) { onZone(zn.dataset.st, e); return true; } const t = e.target.closest?.('.tw'); if (t) { onSwitch?.(t.dataset.sw, t.dataset.to); return true; } const g = hit(e); if (g) onPick(g.dataset.pick); return !!g; };
  svg.addEventListener('click', e => { if (dragged) { dragged = false; return; } act(e); });
  svg.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && act(e)) e.preventDefault(); });
  return { camera: c => { if (c) { Object.assign(cam, c, { set: true }); apply(); } return { ...cam }; }, draw, mark, setValue, setReadings, alone, view, reveal, zoom, placed: () => cam.set, picks: () => new Set([...svg.querySelectorAll('[data-pick]')].map(g => g.dataset.pick)), readable: () => cam.k >= FAR };
}
