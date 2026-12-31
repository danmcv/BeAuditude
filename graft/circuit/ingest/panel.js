// WHY: a schematic on paper or on the web should become one that can be played with. This is the box it is dropped into.
// It shows the picture, asks Claude to read it, checks the reading, and hands over a finished project. Saving is a separate choice.
import { compile } from './compile.js'; import { askRead, askAgain } from './prompt.js'; import { reach as reachClaude, soon, wrong } from '../ui/claude.js';

const READY = 'Ready. Reading takes a minute or two and uses your own Claude allowance.';
const $ = i => document.getElementById(i);

/** onDraft(result, saved): show a finished reading on the bench. store(result): keep it. known(): ids already in the menu. */
export function createPanel({ onDraft, store, known }) {
  let blob = null, sample = null, stop = null, reading = null, result = null, clock = 0, max = 1; const say = t => { $('in-say').textContent = t; }, busy = on => { $('in-read').textContent = on ? 'Stop' : reading ? 'Read it again' : 'Read it'; $('in-read').disabled = !on && !blob; for (const i of ['in-fix', 'in-save']) $(i).disabled = on; };
  const take = f => { if (!f) return; if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type)) return say('That is not a picture this can read. Use a PNG, JPEG, WebP or GIF.'); blob = f; reading = result = null; $('in-result').hidden = true; const u = $('in-pic').src; if (u) URL.revokeObjectURL(u); $('in-pic').src = URL.createObjectURL(f); $('in-pic').hidden = false; $('in-hint').hidden = true; if (!$('in-name').value) $('in-name').value = f.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').replace(/^(image|screenshot|img|photo).*$/i, ''); say(READY); busy(false); };
  /** The whole picture, and for a big one close-ups at full sharpness, because pictures are shrunk on the way. */
  const views = async () => { const im = await createImageBitmap(blob), { width: w, height: h } = im, big = Math.sqrt(w * h / 1.2e6); if (big < 1.25 || max < 3) { im.close(); return [blob]; }
    let nx = Math.max(1, Math.round(w / 1250)), ny = Math.max(1, Math.round(h / 950)); while (nx * ny > Math.min(max - 1, 6)) nx >= ny ? nx-- : ny--; if (nx * ny < 2) { if (w > h) nx = 2; else ny = 2; } const out = [blob];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const cw = w / nx, ch = h / ny, x = Math.max(0, (i - .08) * cw), y = Math.max(0, (j - .08) * ch), x1 = Math.min(w, (i + 1.08) * cw), y1 = Math.min(h, (j + 1.08) * ch), c = document.createElement('canvas'); c.width = x1 - x; c.height = y1 - y; c.getContext('2d').drawImage(im, x, y, x1 - x, y1 - y, 0, 0, x1 - x, y1 - y); out.push(await new Promise(r => c.toBlob(r, 'image/png'))); } im.close(); return out; };
  const tick = what => { const t0 = Date.now(); clearInterval(clock); const f = () => say(`${what} ${Math.round((Date.now() - t0) / 1000)} s`); f(); clock = setInterval(f, 1000); };
  const ask = async (prompt, images, what) => { let n = 0; tick(what); return sample.json(prompt, { images, modelTier: 'complex', signal: stop.signal, cache: false, onText: ({ text }) => { const k = (text.match(/"type"/g) || []).length; if (k > n) { n = k; tick(`${what} ${n} parts so far.`); } } }); };
  /** Claude is fetched when it is needed, never waited for up front: a page that cannot say yet whether it has Claude must not lock the button. */
  const reach = async () => { if (sample) return; tick('Reaching Claude.'); const got = await reachClaude('Reading a picture'); if (stop?.signal.aborted) throw { code: 'cancelled' }; sample = got; const l = await soon(sample.limits?.(), 4000); max = l?.images?.maxCount || (l ? 0 : 4); if (!max) { sample = null; throw new Error('Claude is here, but this view cannot send it pictures. Reload the page; if it stays, drop the picture into the chat instead.'); } };
  async function read(said = '') {
    if (stop) { stop.abort(); return; } if (!blob) return; stop = new AbortController(); busy(true);
    try {
      await reach();
      const images = await views(), name = $('in-name').value.trim(), opts = { name, supply: $('in-volt').value.trim() };
      let r = said && reading ? await ask(askAgain({ reading, problems: result?.problems || [], said }), images, 'Looking again.') : await ask(askRead({ name, note: $('in-note').value.trim(), crops: images.length - 1 }), images, 'Reading the picture.');
      clearInterval(clock); say('Untangling the drawing…'); await new Promise(f => setTimeout(f, 40));
      let c = compile(r, opts); reading = r;
      if (c.problems.length && !said) { try { const r2 = await ask(askAgain({ reading: r, problems: c.problems, said: '' }), images, `Checking ${c.problems.length} thing${c.problems.length > 1 ? 's' : ''} that looked wrong.`), c2 = compile(r2, opts); if (c2.problems.length <= c.problems.length) { c = c2; reading = r2; } } catch (e) { if (e?.code === 'cancelled') throw e; } }
      result = c; let id = c.id; for (let k = 2; known().includes(id); k++) id = `${c.id}-${k}`; c.id = id; if (!$('in-name').value.trim()) $('in-name').value = c.project.name; show(); await onDraft(c);
    } catch (e) { say(e?.code === 'cancelled' ? 'Stopped.' : wrong(e)); } finally { clearInterval(clock); stop = null; busy(false); }
  }
  function show() {
    const c = result, parts = c.layout.symbols.filter(s => !['gnd', 'vcc', 'port'].includes(s.kind)).length - 2; clearInterval(clock); $('in-result').hidden = false; $('in-save').hidden = false;
    say(`Read ${parts} parts in ${c.project.stages.length} stage${c.project.stages.length > 1 ? 's' : ''}. It is on the bench above, not saved yet.${c.runs ? '' : ' It does not run yet: see below.'}`);
    const list = (id, a) => { $(id).replaceChildren(...a.map(t => { const li = document.createElement('li'); li.textContent = t; return li; })); $(id).previousElementSibling.hidden = !a.length; }; list('in-bad', c.problems); list('in-notes', c.notes);
  }
  const box = $('in-box'); for (const t of ['dragenter', 'dragover']) box.addEventListener(t, e => { e.preventDefault(); box.classList.add('over'); }); for (const t of ['dragleave', 'drop']) box.addEventListener(t, e => { e.preventDefault(); box.classList.remove('over'); });
  box.addEventListener('drop', e => take(e.dataTransfer.files[0])); $('in-file').onchange = e => { take(e.target.files[0]); e.target.value = ''; }; document.addEventListener('paste', e => { if (!$('ingest').open) return; const f = [...e.clipboardData.files][0]; if (f) { e.preventDefault(); take(f); } });
  $('in-read').onclick = () => read(); $('in-fix').onclick = () => { const t = $('in-said').value.trim(); if (!t) return $('in-said').focus(); read(t).then(() => { $('in-said').value = ''; }); };
  $('in-save').onclick = async () => { if (!result) return; const n = $('in-name').value.trim(); if (n) result.project.name = n; $('in-save').disabled = true; say('Saving…'); try { const where = await store(result, blob); say(where); $('in-save').hidden = true; } catch (e) { say('Could not save it: ' + (e?.message || 'try again')); } $('in-save').disabled = false; };
  say(window.claude?.use ? '' : 'Reading a picture needs Claude, so it only works on the claude.ai page.'); busy(false);
}
