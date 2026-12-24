// The game's own pictures and glyphs, inline SVG (no emoji, no downloads). Flat fills and the game's ink line only:
// no gradients, no glows (UI style A · Rótulo plano, user 2026-12-21).

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Sign lettering (Shrikhand, flat fill + ink outline + one flat offset shadow): the outline and the shadow are the
 *  ::after / ::before copies of `data-t` (ui.css `.rot`). */
export const rot = (text: string, cls = '') => `<span class="rot ${cls}" data-t="${esc(text)}"><span class="f">${esc(text)}</span></span>`;
/** Puts sign lettering into an element that already exists (countdown, pops). */
export function setRot(el: HTMLElement, text: string): void {
  el.dataset.t = text;
  el.innerHTML = text ? `<span class="f">${esc(text)}</span>` : '';
}

export const ICON = {
  clock: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.6 1.8M9.5 2.8h5M12 2.8v3"/></svg>',
  /** four-point sparkle (the shift's stars on the money plate) */
  spark: '<svg class="i" viewBox="-10 -10 20 20" aria-hidden="true"><path d="M0-10C1.4-2 2-1.4 10 0 2 1.4 1.4 2 0 10-1.4 2-2 1.4-10 0-2-1.4-1.4-2 0-10z" fill="currentColor"/></svg>',
};

/** A coin, flat with the ink line (flies to the money plate). */
/** Drawn UI marks (never system glyphs or emoji, user 2026-12-22): flat, in currentColor, cut out with the plate. */
export const LOCK = '<svg class="ico" viewBox="0 0 24 28" aria-hidden="true"><path d="M7 13V9a5 5 0 0 1 10 0v4" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><rect x="3" y="12" width="18" height="14" rx="3.5" fill="currentColor"/><path d="M12 17v4" stroke="var(--plate)" stroke-width="3" stroke-linecap="round"/></svg>';
export const CHECK = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13.5 9.5 19 20.5 5.5" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const COIN = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="#f9c23c" stroke="#3a2f2a" stroke-width="2.4"/><circle cx="16" cy="16" r="8.5" fill="none" stroke="#d99a1e" stroke-width="2.2"/></svg>';

/** The load's weight on the trip plate (hud.ts): a cast-iron weight with its handle (pesado) and a feather (ligero),
 *  flat in currentColor. */
export const HEAVY = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 9.5V7.2a3.5 3.5 0 0 1 7 0v2.3" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M6.3 9h11.4l3 11.2q.3 1.3-1 1.3H4.3q-1.3 0-1-1.3z" fill="currentColor"/></svg>';
export const LIGHT = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 3.5C11 4 6.5 9.5 6 17l3.2-1.6C15 13.5 18.5 9 19.5 3.5z" fill="currentColor"/><path d="M4 21 13.5 10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

/** A little pickup in side view for Mi cochera's tiles: the body in currentColor (each van's own paint), cream glass,
 *  ink tyres. */
/** Its inside (40 × 24 units), for drawings that place it themselves (the how-to-play pictures). */
export const VAN_SIDE = '<path d="M2.5 16.5V11.2Q2.5 10.5 3.2 10.5H19.5V5Q19.5 3 21.5 3H28.6Q30.4 3 31.4 4.6L34.6 9.8Q38 10.4 38 13.4V16.5Q38 17.5 37 17.5H3.5Q2.5 17.5 2.5 16.5Z" fill="currentColor" stroke="#3a2f2a" stroke-width="1.6" stroke-linejoin="round"/><path d="M22.5 5.4H28.2L30.9 9.6H22.5Z" fill="#fff0d9"/><g stroke="#3a2f2a" stroke-width="1.4"><circle cx="10" cy="17.6" r="3.9" fill="#3a2f2a"/><circle cx="29.5" cy="17.6" r="3.9" fill="#3a2f2a"/></g><circle cx="10" cy="17.6" r="1.5" fill="#fff0d9"/><circle cx="29.5" cy="17.6" r="1.5" fill="#fff0d9"/>';
export const VAN_ICON = `<svg class="van" viewBox="0 0 40 24" aria-hidden="true">${VAN_SIDE}</svg>`;

/** A mouse (Mi cochera's 'arrastrar para girar' hint). */
export const MOUSE = '<svg class="mouse" viewBox="0 0 16 24" aria-hidden="true"><rect x="2" y="2" width="12" height="20" rx="6" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M8 6v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

/** The summary's painted star (off = a dashed outline). */
export const STAR = '<svg viewBox="-52 -52 104 104" aria-hidden="true"><path class="sh" d="M0-46 13-15 46-14 20 7 29 40 0 21-29 40-20 7-46-14-13-15z" transform="translate(5 6)"/><path class="fg" d="M0-46 13-15 46-14 20 7 29 40 0 21-29 40-20 7-46-14-13-15z"/></svg>';

/** The compass in the destination plate: a disc with a tick at the top; the needle (`i`) turns toward the target. */
export const COMPASS = '<span class="compass"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45" fill="#fff8e8"/><path d="M50 9 44 17H56z" fill="#0e4f56"/></svg><i><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 18 66 66 50 57 34 66z" fill="#f56b60" stroke="#3a2f2a" stroke-width="5" stroke-linejoin="round"/></svg></i></span>';

/** A drawn chevron (points right; .left mirrors it): the shift length steps. */
export const CHEV = '<svg class="chev" viewBox="0 0 16 24" aria-hidden="true"><path d="M5 4l7 8-7 8" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** Glyphs: keyboard keys (`kbd`) and gamepad buttons (`.pb`, Xbox layout). The screen shows the last-used device's
 *  only (ui.css + input.ts `device`). */
const VIEW = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="11" height="9" rx="1.5" fill="none" stroke="#fff" stroke-width="2"/><rect x="9" y="10" width="11" height="9" rx="1.5" fill="#2b2b31" stroke="#fff" stroke-width="2"/></svg>';
const MENU = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>';
/** The d-pad with its left and right arms lit (the radio's dial). */
const DPAD_LR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" fill="#55555c"/><path d="M3 9h6v6H3zM15 9h6v6h-6z" fill="#fff"/></svg>';
export const PAD: Record<string, string> = {
  A: '<span class="pb a">A</span>', B: '<span class="pb b">B</span>', X: '<span class="pb x">X</span>', Y: '<span class="pb y">Y</span>',
  LB: '<span class="pb bump">LB</span>', RB: '<span class="pb bump">RB</span>', LT: '<span class="pb bump">LT</span>', RT: '<span class="pb bump">RT</span>',
  L: '<span class="pb stick">L</span>', R: '<span class="pb stick">R</span>', DPAD: '<span class="pb stick">✚</span>', VIEW: `<span class="pb sys">${VIEW}</span>`, DLR: `<span class="pb sys dpad">${DPAD_LR}</span>`, MENU: `<span class="pb sys">${MENU}</span>`,
};
