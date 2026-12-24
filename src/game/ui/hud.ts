// The HUD pieces job.ts draws (offers plate, destination plate, money plate, delivery sign, shift summary), as HTML
// strings, in UI style A · Rótulo plano (user 2026-12-21): small flat deep teal plates, sign lettering only for the moments
// that matter. job.ts keeps the state and timing; these only decide how it looks.
import * as THREE from 'three';
import { ICON, PAD, COMPASS, STAR, HEAVY, LIGHT, rot } from './icons.ts';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const money = (v: number) => `$${Math.round(v).toLocaleString('es-MX')}`;
/** One rounding for every distance on screen, number and unit apart (the unit is drawn small). */
const distHtml = (d: number) =>
  d >= 1000 ? `${(Math.round(d / 100) / 10).toFixed(1)}<small>km</small>` : `${Math.max(0, Math.round(d / 5) * 5)}<small>m</small>`;
const fmtClock = (s: number) => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
/** The customer's initial (without don/doña/el/la), for the face chip. */
export const initialOf = (name: string) => name.replace(/^(el|la|don|doña)\s+/i, '').charAt(0).toUpperCase();

// ---- offers ---------------------------------------------------------------------------------------------

/** One offer: only where it goes and how far by the streets (what they carry is a surprise: user 2026-12-21). */
export interface CardView {
  to: string;
  css: string;
  dist: number;
  /** arcade: the customer's hurry (no tag for normal) */
  urgency: 'calm' | 'normal' | 'rush' | 'urgent';
  /** metres (straight) from the van to the pickup */
  pickup?: number;
  /** offered on a ride, near its drop-off: taken, it starts after this delivery */
  after?: boolean;
  /** taken already, waiting for this delivery to end */
  queued?: boolean;
  /** to a special place: the gold card */
  special?: boolean;
}

const URG_TAG = { calm: 'sin prisa', rush: 'con prisa', urgent: '¡urgente!' };

/** One offer at a time (user 2026-12-23, "como Uber"): where to, how far, the hurry, how far the pickup is, and the two
 *  keys. `null` = between cards after passing a few ("Buscando jalón…"). */
export function offerHtml(c: CardView | null, secs: number): string {
  if (!c) return `<p class="search">Buscando jalón…</p>`;
  const urg = c.urgency === 'normal' ? '' : `<i class="urg ${c.urgency}">${URG_TAG[c.urgency]}</i>`;
  const head = c.queued ? 'Siguiente jalón' : c.special ? '¡Jalón especial!' : c.after ? 'Para cuando entregues' : '¡Te piden un jalón!';
  return `<div class="wrap${c.special ? ' gold' : ''}">${c.special ? `<span class="star">${STAR}</span>` : ''}${rot(head, 'oh')}
    ${c.queued ? '' : `<div class="timer"><i style="animation-duration:${secs}s"></i></div>`}
    <div class="card${c.queued ? ' queued' : ''}" style="--c:${c.css}">
      <b class="to">${esc(cap(c.to))}</b>
      <span class="km">${distHtml(c.dist)}${urg}</span>
      ${c.special && !c.queued ? `<span class="pick sp">lugar especial · paga extra${c.after ? ' · al entregar' : ''}</span>` : ''}
      ${c.pickup != null ? `<span class="pick">recoges a ${distHtml(c.pickup)} de ti</span>` : ''}
    </div></div>
    ${c.queued ? '' : `<div class="keys"><span><kbd>E</kbd>${PAD.Y} acepto</span><span><kbd>Q</kbd>${PAD.B} otro</span></div>`}`;
}

// ---- the destination plate (top centre): the compass is THE guide ---------------------------------------

export type TripView =
  | { kind: 'pick'; who: string; place: string; dist: number; boarding: boolean; bonus: number | null; punctual: number }
  | { kind: 'ride'; who: string; noun: string; load: 'pesado' | 'ligero' | null; place: string; dist: number; here: boolean; tips: number; free: boolean; mood: 'early' | 'ontime' | 'late'; left: number; bonus: number; bail: number }
  | { kind: 'done'; bailed: boolean };

export function tripHtml(v: TripView): string {
  if (v.kind === 'done')
    return `<span class="t"><b>${v.bailed ? 'Se bajaron enojados' : '¡Entregado!'}</b><span>buscando otro jalón…</span></span>`;
  const head = `${COMPASS}<span class="d">${distHtml(v.dist)}</span>`;
  if (v.kind === 'pick') {
    // only who and how far: what they carry stays a surprise until the curb (user 2026-12-21); the punctuality clock
    // while it runs ("la puntualidad cuenta"), then the plain "Recoger"
    const st = v.boarding
      ? v.punctual > 0
        ? `<span class="st early"><span>¡puntual!</span><b>+$${v.punctual}</b></span>`
        : `<span class="st pick"><span>ya se suben</span><b>¡Subiendo!</b></span>`
      : v.bonus != null && v.bonus > 0
        ? `<span class="st early"><span>puntual</span><b>${fmtClock(v.bonus)}</b></span>`
        : `<span class="st pick"><span>para en el aro</span><b>Recoger</b></span>`;
    return `${head}<span class="t"><b>${esc(cap(v.place))}</b><span>recoge a ${esc(cap(v.who))}</span></span>${st}`;
  }
  // the load's weight once it rides (user 2026-12-24: the weight is felt at the wheel, so it says so); medium says nothing
  const load = v.load ? `<i class="kg ${v.load}">${v.load === 'pesado' ? HEAVY : LIGHT}${v.load}</i>` : '';
  const who = `${esc(cap(v.who))} y su ${esc(v.noun)}${load}`;
  const st = v.here
    ? `<span class="st here"><span>llegaste</span><b>¡Frena!</b></span>`
    : v.free
      ? `<span class="st calm"><span>modo libre</span><b>Sin prisa</b></span>`
      : v.mood === 'early'
        ? `<span class="st early"><span>con bono</span><b>${fmtClock(v.bonus)}</b></span>`
        : v.mood === 'ontime'
          ? `<span class="st ontime"><span>a tiempo</span><b>${fmtClock(v.left)}</b></span>`
          : `<span class="st late"><span>¡tarde! se baja en</span><b>${fmtClock(v.bail)}</b></span>`;
  // (the tips only once there are some: "Propina +$0" all the way was noise)
  const tips = v.tips > 0 ? `<em>propinas +$${v.tips}</em>` : '';
  return `${head}<span class="t"><b>${esc(cap(v.place))}</b><span>${who}${tips}</span></span>${st}`;
}

/** The compass needle: the target's bearing from where the camera looks (up = straight ahead). */
const FWD = new THREE.Vector3();
export function turnCompass(g: { x: number; z: number } | null, camera: THREE.Camera): void {
  if (!g) return;
  const needle = document.querySelector<HTMLElement>('#hud .compass i');
  if (!needle) return;
  camera.getWorldDirection(FWD);
  const tx = g.x - camera.position.x, tz = g.z - camera.position.z, fl = Math.hypot(FWD.x, FWD.z) || 1;
  const fx = FWD.x / fl, fz = FWD.z / fl;
  needle.style.transform = `rotate(${Math.atan2(tx * -fz + tz * fx, tx * fx + tz * fz)}rad)`;
}

// ---- the money plate (top left): this shift's money, its clock and its three stars ----------------------

export function shiftHtml(s: { free: boolean; arcade: boolean; deliveries: number; left: number; last: boolean; earned: number; goals: readonly number[] }): string {
  if (s.free) return `<span class="clk">libre</span>`;
  // arcade: no stars, one big clock warming up as it runs low (cream → sun → orange → coral, throbbing from 10 s)
  if (s.arcade) {
    const k = s.left <= 10 ? 'hurry' : s.left <= 20 ? 'low' : s.left <= 30 ? 'warm' : '';
    return `<span class="clk arc ${k}">${ICON.clock}${fmtClock(s.left)}</span><span class="cnt"><b>${s.deliveries}</b><small>${s.deliveries === 1 ? 'entrega' : 'entregas'}</small></span>`;
  }
  const clock = s.last ? '¡última!' : fmtClock(s.left);
  return `<span class="clk ${s.last || s.left <= 15 ? 'hurry' : ''}">${ICON.clock}${clock}</span>
    <span class="stars">${s.goals.map((g) => `<span class="${s.earned >= g ? 'on' : ''}">${ICON.spark}</span>`).join('')}</span>`;
}

// ---- the delivery sign --------------------------------------------------------------------------------

export function signHtml(o: { title: string; rows: [string, string, string?][]; label: string; total: string; bad?: boolean }): string {
  return `${rot(o.title, 'title')}
    <div class="cols"><div class="rows">${o.rows.map(([a, b, c]) => `<div class="${c ?? ''}"><span>${a}</span><b>${b}</b></div>`).join('')}</div>
    <div class="tot"><small>${o.label}</small>${rot(o.total, o.bad ? 'bad' : '')}</div></div>`;
}

/** The little sign-lettering pop for a live tip: "¡Derrape! +$12". */
/** got < 0: a lost streak; k: the streak's multiplier ('' = none) */
export const tipHtml = (label: string, got: number, k = '') =>
  `${rot(label, got < 0 ? 'bad' : 'ivory')}${rot(`${got < 0 ? '−' : '+'}$${Math.abs(got)}`, got < 0 ? 'b bad' : 'b')}${k ? rot(k, 'k') : ''}`;

// ---- end of shift: one plate, like the ride HUD's ---------------------------------------------------------

export function summaryHtml(o: {
  earned: number;
  goals: readonly number[];
  deliveries: number;
  moods: { early: number; ontime: number; late: number };
  bailed: number;
  tips: number;
  bestAir: number;
  next: number | null;
  stars: number;
  record: boolean;
  wallet: number;
  /** the timed shift's length, for the plate's header */
  minutes: number;
  /** arcade: how long it lasted and the best clean run (no stars, its own record) */
  arcade?: { secs: number; bestStreak: number };
}): string {
  const a = o.arcade;
  const m = o.moods, n = Math.max(1, m.early + m.ontime + m.late);
  const seg = (k: string, v: number) => (v ? `<i class="${k}" style="flex:${v / n}"></i>` : '');
  const stat = (ico: string, v: string, label: string) => `<div class="stat">${ico}<span><b>${v}</b><small>${label}</small></span></div>`;
  const row = (ico: string, label: string, v: string, cls = '') => `<div>${ico}<span>${label}</span><b class="${cls}">${v}</b></div>`;
  const air = o.bestAir > 0 ? `${o.bestAir.toFixed(1)} s` : '—';
  const stats = a
    ? stat(SUM_ICON.watch, fmtClock(a.secs), 'Tiempo') + stat(SUM_ICON.box, String(o.deliveries), 'Entregas')
    : stat(SUM_ICON.box, String(o.deliveries), 'Entregas') + stat(SUM_ICON.coins, money(o.tips), 'Propinas');
  const rows = [
    o.bailed ? row(SUM_ICON.angry, 'Se bajaron enojados', String(o.bailed), 'bad') : '',
    a ? row(SUM_ICON.burst, 'Mejor racha sin chocar', String(a.bestStreak)) : '',
    a ? row(SUM_ICON.coins, 'Propinas', money(o.tips)) : '',
    row(SUM_ICON.jump, 'Mejor salto', air),
  ].join('');
  return `<div class="board${a ? '' : ' shift'}">
    <p class="kick">${a ? 'Modo Arcade' : `Turno · ${o.minutes} min`}</p>
    ${rot(a ? '¡Se acabó el tiempo!' : '¡Fin del turno!', 'title')}
    <div class="big">${a ? '<small>Ganaste</small>' : ''}${rot(money(o.earned), 'ivory')}${o.record ? `<span class="ribbon">${SUM_ICON.trophy}¡Nuevo récord!</span>` : ''}</div>
    ${a ? '' : starTrack(o)}
    <div class="stats">${stats}</div>
    <div class="moods"><div class="bar">${seg('early', m.early)}${seg('ontime', m.ontime)}${seg('late', m.late)}</div>
      <p>${m.early} antes<i>·</i>${m.ontime} a tiempo<i>·</i>${m.late} tarde</p></div>
    <div class="rows">${rows}</div>
    <div class="acts">
      <button class="act focus" data-sum="again">${a ? 'Otra partida' : 'Otro turno'}<span class="g"><kbd>Enter</kbd>${PAD.A}</span></button>
      <button class="act" data-sum="home">Volver al inicio<span class="g"><kbd>Esc</kbd>${PAD.B}</span></button>
    </div>
  </div>
  <div class="swallet"><small>Cartera</small><b>${money(o.wallet)}</b></div>`;
}

/** The shift's three goals on one rail: it fills up to what was earned (evenly spaced stars, linear between them),
 *  job.ts lights the stars one by one, and one line says what was missing. */
function starTrack(o: { earned: number; goals: readonly number[]; next: number | null; stars: number }): string {
  const g = o.goals, k = g.length - 1;
  let f = 0;
  for (let i = 0; i < k; i++) if (o.earned > g[i]) f += Math.min(1, (o.earned - g[i]) / (g[i + 1] - g[i])) / k;
  const nth = ['primera', 'segunda', 'tercera'][o.stars] ?? `${o.stars + 1}.ª`;
  const say = o.next != null
    ? `Te faltaron <b>${money(o.next - o.earned)}</b> para la ${nth} estrella.`
    : '¡Las tres estrellas!';
  return `<div class="track"><i class="rail"><i style="width:${(f * 100).toFixed(1)}%"></i></i>
      ${g.map((v, i) => `<span class="st" data-i="${i}">${STAR}<small>${money(v)}</small></span>`).join('')}</div>
    <p class="need">${say}</p>`;
}

/** The summary's drawn marks: line icons in currentColor (cream on the plate), the trophy filled in sun. */
const line = (d: string, w = 2.2) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const SUM_ICON = {
  watch: line('<circle cx="12" cy="13.5" r="8"/><path d="M12 9v4.5l2.8 2M9.5 2.5h5M12 2.5v3M19 6.5l1.5-1.5"/>'),
  box: line('<path d="M12 2.8 20.5 7v10L12 21.2 3.5 17V7z"/><path d="M3.5 7 12 11.2 20.5 7M12 11.2v10M7.8 4.9l8.5 4.3"/>'),
  coins: line('<ellipse cx="11" cy="6" rx="7" ry="2.8"/><path d="M4 6v4c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6M4 10v4c0 1.5 3.1 2.8 7 2.8 1 0 2-.1 2.9-.3M4 14v4c0 1.5 3.1 2.8 7 2.8 1 0 2-.1 2.9-.3"/><circle cx="18" cy="17" r="3.6"/>', 1.9),
  burst: line('<path d="M12 3.5 13.8 8.2 18.5 6 17.2 10.7 21 12.8 16.6 14.6 17.8 19.5 13.3 17.4 12 21.5 10.4 17.4 5.6 19.3 7.2 14.6 3 12.6 7.1 10.6 5.6 6 10.3 8.3z"/>', 1.9),
  jump: line('<path d="M2.5 20 8.5 13.5 12.5 16.5 20.5 7"/><path d="M14.5 7h6v6"/>'),
  angry: line('<circle cx="12" cy="12" r="8.5"/><path d="M8 9.2 10.4 10.3M16 9.2 13.6 10.3M8.6 16.6c2-1.7 4.8-1.7 6.8 0"/>'),
  trophy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11v5.2a5.5 5.5 0 0 1-11 0z" fill="var(--sun)"/><path d="M6.6 5.2H3.6v1.6a3.6 3.6 0 0 0 3.6 3.6M17.4 5.2h3v1.6a3.6 3.6 0 0 1-3.6 3.6" fill="none" stroke="var(--sun)" stroke-width="2"/><path d="M10.6 13.6h2.8v3.6h-2.8z" fill="var(--sun)"/><rect x="7" y="17.4" width="10" height="3.4" rx="1" fill="var(--sun)"/></svg>',
};
