// 'Cómo se juega' (user 2026-12-24): shown on the very first launch before the start screen, and again from the pause
// list or Ajustes. Two pages on one plate: the controls (keyboard and pad side by side), then a jalón in four drawn panels (card, ring, zone, tips).
// Every picture is drawn here in the game's colours (no emoji or system glyphs).
import { rot, PAD, VAN_SIDE } from './icons.ts';

export const HOWTO_KEY = 'jalon.howto.v1';
export const HOWTO_PAGES = 2;

const INK = '#3a2f2a', ROAD = '#6d6a75', WALK = '#f2d9b8';

/** La Chiquita from above, nose toward -y before `deg` turns it. */
const vanTop = (x: number, y: number, deg: number) => `<g transform="translate(${x} ${y}) rotate(${deg})" stroke="${INK}" stroke-linejoin="round">
  <rect x="-12" y="-22" width="24" height="44" rx="6" fill="#f56b60" stroke-width="2.6"/>
  <path d="M-9-16H9L7-9H-7Z" fill="#bfe9ee" stroke-width="1.6"/>
  <rect x="-9" y="-8" width="18" height="9" rx="2" fill="#fff8e8" stroke-width="1.6"/>
  <rect x="-9" y="4" width="18" height="15" rx="2" fill="#c9473e" stroke-width="1.6"/>
  <rect x="-5" y="7" width="10" height="9" rx="2" fill="#f9c23c" stroke-width="1.4"/></g>`;

/** Someone from above: shoulders, head, an arm up when waving. */
const personTop = (x: number, y: number, shirt: string, wave: boolean) => `<g transform="translate(${x} ${y}) scale(1.45)" stroke="${INK}" stroke-width="2">
  ${wave ? '<path d="M7-2 15-11" stroke-linecap="round" stroke-width="3"/><circle cx="16" cy="-12" r="3" fill="#f2b48a"/>' : ''}
  <ellipse rx="10" ry="6" fill="${shirt}"/><circle r="5.5" fill="#f2b48a"/></g>`;

const coin = (x: number, y: number, cls = '') => `<g class="${cls}" transform="translate(${x} ${y})"><circle r="9" fill="#f9c23c" stroke="${INK}" stroke-width="2.2"/><circle r="5.6" fill="none" stroke="#d99a1e" stroke-width="2"/></g>`;

const svg = (body: string) => `<svg viewBox="0 0 200 130" aria-hidden="true">${body}</svg>`;

/** 1 · the offer card: the plate, its clock bar running down, destination, distance, the two keys. */
const PIC_CARD = svg(`
  <rect x="38" y="20" width="124" height="96" rx="10" fill="#0e4f56" stroke="${INK}" stroke-width="2.6"/>
  <rect x="50" y="30" width="72" height="11" rx="5.5" fill="#f9c23c"/>
  <rect x="50" y="47" width="100" height="4" rx="2" fill="#2b6f73"/><rect class="hw-timer" x="50" y="47" width="100" height="4" rx="2" fill="#f9c23c"/>
  <rect x="50" y="58" width="60" height="11" rx="5.5" fill="#fff8e8"/><rect x="118" y="58" width="32" height="11" rx="5.5" fill="#ff7ab8"/>
  <rect x="50" y="75" width="48" height="6" rx="3" fill="#a6dcd5"/>
  <rect x="50" y="88" width="100" height="2" fill="#2b6f73"/>
  <rect x="50" y="95" width="11" height="11" rx="2.5" fill="#fff8e8"/><rect x="65" y="98" width="24" height="5" rx="2.5" fill="#fff8e8"/>
  <rect x="100" y="95" width="11" height="11" rx="2.5" fill="#fff8e8"/><rect x="115" y="98" width="18" height="5" rx="2.5" fill="#fff8e8"/>`);

/** 2 · the pickup: the customer waving on the curb, the band's ring on the street, the van on its way. */
const PIC_RING = svg(`
  <rect width="200" height="40" fill="${WALK}"/><rect y="38" width="200" height="4" fill="#d9bd98"/>
  <rect y="42" width="200" height="72" fill="${ROAD}"/><rect y="112" width="200" height="18" fill="${WALK}"/>
  <path d="M0 96H200" stroke="#fff8e8" stroke-width="3" stroke-dasharray="12 10"/>
  <circle class="hw-pulse" cx="140" cy="68" r="22" fill="#ff7ab8" fill-opacity=".3" stroke="#ff7ab8" stroke-width="5"/>
  <path d="M80 68H112" stroke="#fff8e8" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 8"/>
  ${vanTop(56, 68, 90)}
  ${personTop(134, 22, '#14b1a8', true)}`);

/** 3 · the drop-off: the zone pulsing in front of the place, the van stopped inside, a tick. */
const PIC_ZONE = svg(`
  <rect width="200" height="32" fill="#e8896f"/><path d="M0 16H200" stroke="#c9473e" stroke-width="2"/>
  <path d="M82 28h36v8h-36z" fill="#fff8e8"/><path d="M82 28h6v8h-6zM94 28h6v8h-6zM106 28h6v8h-6z" fill="#f56b60"/>
  <rect y="36" width="200" height="12" fill="${WALK}"/><rect y="46" width="200" height="4" fill="#d9bd98"/>
  <rect y="50" width="200" height="80" fill="${ROAD}"/>
  <path d="M0 116H200" stroke="#fff8e8" stroke-width="3" stroke-dasharray="12 10"/>
  <rect class="hw-pulse" x="58" y="56" width="84" height="44" rx="5" fill="#5fd68f" fill-opacity=".35" stroke="#5fd68f" stroke-width="3" stroke-dasharray="7 4"/>
  ${vanTop(100, 78, 90)}
  ${personTop(40, 42, '#f9c23c', false)}
  <g transform="translate(164 76)"><circle r="13" fill="#8ee6a8" stroke="${INK}" stroke-width="2.4"/><path d="M-6 0-1.5 5 6.5-5" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></g>`);

/** 4 · tips: the van in the air off a hump, coins coming. */
const PIC_TIPS = svg(`
  <path d="M0 112H64Q96 92 128 112H200V130H0Z" fill="${ROAD}"/>
  <ellipse cx="150" cy="113" rx="20" ry="3" fill="${INK}" fill-opacity=".25"/>
  <g transform="translate(140 64) rotate(-10) scale(1.7) translate(-20 -12)" style="color:#f56b60">${VAN_SIDE}</g>
  ${coin(52, 54, 'hw-c1')}${coin(96, 28, 'hw-c2')}${coin(176, 26, 'hw-c3')}
  <text x="22" y="92" class="hw-plus">+$27</text>`);

const STEPS: { pic: string; title: string; line: string }[] = [
  { pic: PIC_CARD, title: 'Toma un jalón', line: `Llega una tarjeta con el destino. <kbd>E</kbd>${PAD.Y} la tomas, <kbd>Q</kbd>${PAD.B} pides otra.` },
  { pic: PIC_RING, title: 'Recoge al cliente', line: 'Sigue la brújula de arriba y frena dentro del aro.' },
  { pic: PIC_ZONE, title: 'Entrégalo', line: 'Frena en la zona. Si llegas antes te pagan más; tarde, la mitad.' },
  { pic: PIC_TIPS, title: 'Gana propinas', line: 'Saltos, derrapes y pasar rozando a los coches.' },
];

/** The controls, both devices side by side (on the first launch the device in use isn't known yet; user
 *  2026-12-24), the one in use marked. */
function controlsHtml(): string {
  const k = (...ks: string[]) => ks.map((x) => `<kbd>${x}</kbd>`).join('');
  const row = (label: string, g: string) => `<div class="row"><span>${label}</span><span class="g">${g}</span></div>`;
  const kbNow = document.body.dataset.input !== 'pad';
  const col = (name: string, now: boolean, g: string[]) =>
    `<div><h3>${name}${now ? '<em>en uso</em>' : ''}</h3>${ROWS.map((r, i) => row(r, g[i])).join('')}</div>`;
  return `<div class="cols">
    ${col('Teclado', kbNow, [k('W'), k('S'), k('A', 'D'), k('Espacio'), k('E', 'Enter'), k('Q'), k('T'), k('R'), k('N'), k('M'), k('Esc')])}
    ${col('Control', !kbNow, [PAD.RT, PAD.LT, PAD.L, PAD.A + PAD.RB, PAD.Y, PAD.B, PAD.VIEW, PAD.VIEW + '<small>mantén</small>', PAD.DLR, '<small>—</small>', PAD.MENU])}
  </div>`;
}
const ROWS = ['Acelerar', 'Frenar y reversa', 'Girar', 'Derrapar (freno de mano)', 'Tomar el jalón', 'Pedir otro', 'Volver al camino', 'Enderezar', 'Cambiar estación de radio', 'Silenciar la música', 'Pausa'];

/** `first`: the very first launch (skip / ¡A jalar!); otherwise opened again from the pause or Ajustes (volver / listo). */
export function howtoHtml(page: number, first: boolean): string {
  const last = page === HOWTO_PAGES - 1;
  const body =
    page === 0
      ? `${controlsHtml()}<p class="hw-note">Las flechas también manejan.</p>`
      : `<ol class="hw-steps">${STEPS.map((s, i) => `<li><div class="pic">${s.pic}<b class="n">${i + 1}</b></div><h4>${s.title}</h4><p>${s.line}</p></li>`).join('')}</ol>`;
  const dots = Array.from({ length: HOWTO_PAGES }, (_, i) => `<i class="${i === page ? 'on' : ''}"></i>`).join('');
  return `<p class="kick">Cómo se juega</p>${rot(page === 0 ? 'Así se maneja' : 'Así va un jalón', 'title')}
    ${body}
    <div class="hw-foot"><span class="dots">${dots}</span>
      <span class="ui-hints"><button data-h="back"><kbd>Esc</kbd>${PAD.B} ${page > 0 ? 'atrás' : first ? 'saltar' : 'volver'}</button><button data-h="next" class="go"><kbd>Enter</kbd>${PAD.A} ${!last ? 'siguiente' : first ? '¡A jalar!' : 'listo'}</button></span></div>`;
}
