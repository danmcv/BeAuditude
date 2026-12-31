// WHY: a mouse wheel sends 100 or more per notch and a trackpad sends 1 to 10, so one plain formula makes one of them leap.
// Every event becomes a small step of at most 12%, and the steps are eased in, so zooming glides under the pointer.
export function smoothWheel(el, zoom) {
  let left = 0, at = [0, 0], frame = 0; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const glide = () => { const d = Math.abs(left) < .002 ? left : left * .3; left -= d; zoom(Math.exp(d), ...at); frame = left ? requestAnimationFrame(glide) : 0; };
  el.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = el.getBoundingClientRect(), px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 100 : 1);
    at = [e.clientX - r.left, e.clientY - r.top]; const step = -Math.sign(px) * Math.min(.12, Math.abs(px) * .008); if (calm) return zoom(Math.exp(step), ...at);
    if (Math.sign(step) !== Math.sign(left)) left = 0; left = Math.max(-.6, Math.min(.6, left + step)); if (!frame) frame = requestAnimationFrame(glide); }, { passive: false });
}
