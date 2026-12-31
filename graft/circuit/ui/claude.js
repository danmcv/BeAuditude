// The one way to Claude from this page. Fetched when it is needed, never waited for up front, and every failure says what is in the way.
export const WORDS = {
  not_granted: 'Claude was not allowed. Allow it when the page asks, or reload and try again.', rate_limited: 'Claude is busy or you have reached a usage limit. Wait a while and try again.', image_rejected: 'Claude could not open that picture. Try a PNG or a JPEG.', refused: 'Claude would not answer that.',
  invalid_json: 'The answer came back garbled or was cut short. Try again; a tighter crop helps.', session_expired: 'You have been signed out. Sign in and try again.', images_unavailable: 'This view cannot send pictures to Claude.' };
export const soon = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise(r => setTimeout(r, ms, undefined))]);
export const wrong = e => WORDS[e?.code] || (e instanceof Error ? e.message : `Something went wrong on the way (${e?.code || 'no code'}${e?.message ? ': ' + String(e.message).slice(0, 160) : ''}). Try again.`);
let sample = null;
export async function reach(what = 'This') {
  if (sample) return sample; if (!window.claude?.use) throw new Error(`${what} needs Claude, so it only works on the claude.ai page. This is a copy outside it.`);
  const got = await soon(window.claude.use('sample'), 45000);
  if (got === undefined) throw new Error('Claude did not answer the page within 45 seconds. Reload the page and try again.'); if (!got) throw new Error('This view of the page is not allowed to use Claude. Open it on claude.ai while signed in and reload.');
  return sample = got;
}
