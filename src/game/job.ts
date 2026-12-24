// Ride loop on screen: passenger, markers, the guide's target, task HUD, bubbles and payouts.
import * as THREE from 'three';
import type { TCar } from './traffic.ts';
import { BLOCKS, LANDMARKS, hillPlace, propRadius, nearestMass, nearRoad, surfaceY, inZone as inZoneOf, type SpotDef, type DynamicProp } from '../sim/level.ts';
import type { MapInfo } from './minimap.ts';
import { Garage } from '../sim/garage.ts';
import { cargoHold, bedSpot, type VanId } from '../sim/vans.ts';
import { isHeavy, isLight, type ItemProps } from '../sim/item-props.ts';
import { MODE, type ModeKind, Ride, nextRide, pickupAt, isSpecial, warmRides, toPlace, RIDE_BANDS, SPECIAL_RIDE, STOP_RADIUS, DROP_MARGIN, BAIL_TIME, TIME, URGENCY, rollUrgency, itemTimeK, type Urgency, driftAmount, DRIFT_WHERE, NEAR_CAR, STREAK, streakK, nearCarTier, type Fare, type TipKind } from '../sim/ride.ts';
import type { CarSim } from '../sim/car.ts';
import { Shift, SHIFT, ARCADE } from '../sim/shift.ts';
import { Passenger } from './passenger.ts';
import { Cargo } from './cargo.ts';
import { EXPRS, type Expr, type Portraits } from './portrait.ts';
import { nextItem, type ItemDef, type LineCat, type SfxKind } from './items.ts';
import { offerAcceptPressed, offerNextPressed } from './input.ts';
import type { Audio } from './audio.ts';
import { offerHtml, tripHtml, shiftHtml, signHtml, tipHtml, summaryHtml, money, initialOf } from './ui/hud.ts';
import { COIN } from './ui/icons.ts';

/** Every stop marker in one colour (user 2026-12-21: "homologadas todas"): the pickup ring, the drop-off floor and
 *  curtain, the GPS line/zone/dot, the guide. The game's sun yellow, the same as the payout coins. */
const STOP_COLOR = 0xf9c23c;
/** Offers come one card at a time (user 2026-12-23, "como Uber"; was three at once): take it or pass, the next one
 *  comes at once. `time` = seconds each stays up; `near` = metres (straight) from the drop-off at which the next one
 *  comes in while riding (taken there, it waits and starts at the delivery: no dead time); `skips` passed or let go in
 *  a row = `search` seconds with none ("Buscando jalón…"). */
const OFFER = { time: 5, near: 120, skips: 3, search: 2 };
/** (riding near the drop-off, `OFFER.skips` passed = none until the delivery: no search there) */
/** Trip colours by length (user 2026-12-19: strong colours; five lengths since 2026-12-23, see RIDE_BANDS, warm to
 * cool as they get longer; gold = a special place's card): on the card and the
 * pickup ring. One ring size for all (user 2026-12-21: you pick the trip from the cards, the smaller rings for long
 * trips only punished them). */
const PICKUP_RADIUS = 8;
const TIERS = [
  { max: RIDE_BANDS[0][1], color: 0xff4fa3, css: '#ff7ab8' },
  { max: RIDE_BANDS[1][1], color: 0xff8a1e, css: '#ffa04a' },
  { max: RIDE_BANDS[2][1], color: 0x2fbf71, css: '#5fd68f' },
  { max: RIDE_BANDS[3][1], color: 0x9b4dff, css: '#c49bff' },
  { max: Infinity, color: 0x4fc3ff, css: '#6fd0ff' },
];
const tierOf = (dist: number) => TIERS.find((t) => dist < t.max)!;
const GOLD = { color: 0xf9c23c, css: '#f9c23c' };
const cardTier = (c: Card) => (c.special ? GOLD : tierOf(c.ride.dist));
const MONEY_KEY = 'jalon.money.v1';
/** La Chiquita's Buen servicio: × the tips on a ride with no crash */
const SERVICE = 0.1;
/** Best shift per length (the 3-minute one keeps its old key). */
export const bestShiftKey = (min: number) => (min === 3 ? 'jalon.bestShift.v1' : `jalon.bestShift.${min}min.v1`);
export const BEST_ARCADE_KEY = 'jalon.bestArcade.v1';
/** The mode played last: 'shift' | 'arcade' | 'free'. */
const MODE_KEY = 'jalon.mode.v1';
/** The saved progress Ajustes' 'Borrar partida' wipes (wallet, records, last mode; menus.ts adds the garage and the
 *  shift length). Settings, camera and dev drafts are not progress. */
export const isProgressKey = (k: string) => k === MONEY_KEY || k === MODE_KEY || k === BEST_ARCADE_KEY || k.startsWith('jalon.bestShift.');
{
  let m: string | null = null;
  try {
    m = localStorage.getItem(MODE_KEY);
  } catch {
    /* private mode */
  }
  MODE.free = m === 'free';
  MODE.arcade = m === 'arcade';
}

const LINES = {
  board: (to: string) => [
    `¡${cap(to)}, y con cuidado!`, '¡Cuidado con mi {n}!', `¡${cap(to)}, rapidito!`, '¡Amarre bien, eh!',
    `¡${cap(to)}, que nos esperan!`, '¡Arránquele, joven!', '¡{El} va atrás, yo adelante!',
    '¿Seguro que sí cabe?', '¡Atrás va más seguro, joven!',
  ],
  air: ['¡Wiiii!', '¡Ay nanita!', '¡Otra vez!', '¡{El} está volando!', '¡Estamos en el cielo!', '¡Se me salió el estómago!'],
  crash: ['¡{El}!', '¡Ay!', '¡Cuidado!', '¡Uy, uy, uy!', '¡Ese poste no estaba!', '¡Le va a salir caro!', '¡Mis dientes!', '¡Así no entra, joven!'],
  brake: ['¡Frénale!', '¡Mi {n} se fue de boca!', '¡Con calma!', '¡Uy, el cinturón!', '¡Casi me como el tablero!', '¡Avise antes!', '¡Se me cayó el chicle!', '¡Sin empujar, que sí cabe!'],
  land: ['¡Mi espalda!', '¡Uff!', '¡Eso dolió!', '¡Otra vez no!', '¡Ay, mis rodillas!', '¡Aterrizamos!', '¡Ese sí fue un jalón!'],
  wait: ['¡Taxiii!', '¡Aquí, con {el}!', '¡Oiga!', '¡Joven, aquí!', '¡Pss, pss!', '¡Por acá!', '¡Llevamos horas aquí!', '¡Aquí! ¿Sí cabe {el}?'],
  near: ['¡Es aquí, es aquí!', '¡Ya llegamos, frénale!', '¡Ahí es, ahí!', '¡Aquí mero!', '¡Ya se ve, ya se ve!', '¡En la que sigue!', '¡Ya mero, aguántese tantito!'],
  overshot: ['¡Ya te pasaste!', '¡Era allá atrás!', '¡Que era ahí!', '¡¿A dónde vas?!', '¡Dé la vuelta!', '¡Se lo dije!'],
  warn: ['¡Se nos hace tarde!', '¡Apúrele, joven!', '¡Más rápido!', '¡Ya casi es la hora!', '¡Píquele!', '¡El reloj, el reloj!'],
  late: ['¡Ya es tarde!', '¡Qué lento!', '¡Así no le pago completo!', '¡Llevamos años aquí!', '¡Hasta caminando llegaba!'],
  bailSoon: ['¡Me voy a bajar, eh!', '¡Último aviso!', '¡Ya me bajo!', '¡Cuento hasta cinco!'],
  bail: ['¡Hasta aquí! ¡Me bajo!', '¡Nos vamos caminando!', '¡Ni un peso le doy!', '¡Me llevo {el}!'],
  drift: ['¡Eso!', '¡Uuuy, qué derrape!', '¡Así se maneja!', '¡Como en las películas!', '¡Huele a llanta!'],
  nearMiss: ['¡Casi!', '¡Por un pelo!', '¡Ufff, cerquita!', '¡Lo rozamos!', '¡Ni lo toqué!'],
  fast: ['¡Vamos volando bajito!', '¡Qué rápido!', '¡Se me vuela el peinado!', '¡Esto sí es servicio express!'],
  idle: ['¿Ya nos vamos o qué?', '¿Por qué nos paramos?', '¡Arránquele!', 'Aquí no es, eh.', '¿Se le acabó la gasolina?'],
  reverse: ['¿Por qué vamos para atrás?', '¡Para el otro lado!', '¿Es un atajo?', '¡Que no es por ahí!'],
  good: [
    '¡Así sí da gusto!', '¡Usted sí sabe manejar!', '¡Lo voy a recomendar con mi comadre!', '¡Vamos sobrados de tiempo!',
    '¡Ni mi compadre maneja así!', '¡Esto es servicio de lujo!', '¡Le voy a dejar propina!', '¡Qué suavecito va!',
    '¡Así, así, sin prisa pero sin pausa!', '¡Ya le estoy agarrando cariño a su camioneta!',
    '¡Le dije que sí cabía!', '¡Todo cabe sabiéndolo acomodar!', '¡Qué bien lo acomoda, joven!',
  ],
  chatter: [
    '¿Le puedo poner música?', '¿Cobra extra por {el}?', '¿Siempre maneja así?', 'Mi primo también es repartidor.',
    '¿Siempre le cabe todo?', 'Mi compadre dijo que no cabía. Mi compadre no sabe acomodar.', '¿Y atrás le cabe otro?',
    '¿Usted es el de ¡Sí Cabe!? Me lo recomendaron.',
  ],
  rush: ['¡Voy con prisa, joven!', '¡Písele, que se me hace tarde!', '¡Rapidito y le doy extra!', '¡Ándele, que me esperan!'],
  urgent: ['¡Es urgente! ¡Le pago doble!', '¡Vuele, joven, vuele!', '¡No hay tiempo, arránquele!', '¡Urgentísimo, joven!'],
  early: ['¡Llegamos rapidísimo!', '¡Qué velocidad!', '¡Ni se sintió!', '¡Le doy cinco estrellas!', '¡Usted es un cohete!', '¡Entró rapidito y bien acomodado!'],
  ontime: ['¡Justo a tiempo!', '¡Gracias, joven!', '¡Llegamos enteros!', '¡Bien hecho!', '¡Llegó sanito!', '¡Te dije que sí cabía!'],
  lateArrive: ['¡Llegamos tarde!', '¡Ya ni para qué!', '¡Le pago la mitad!', '¡La próxima me voy en burro!', '¡Qué servicio!'],
};
/** The tip's sign (under the destination plate): a few of each, never the same twice in a row. */
const TIP_LABEL = {
  air: ['¡Volando!', '¡Despegue!', '¡Por los aires!', '¡Vuelo directo!', '¡Al cielo!', '¡Sin escalas!'],
  drift: ['¡Derrape!', '¡Derrapón!', '¡De ladito!', '¡Echando humo!', '¡Qué barrida!', '¡Llanta quemada!'],
  driftMore: ['¡Sigue!', '¡Aguántalo!', '¡Más!', '¡No lo sueltes!', '¡Eso, eso!', '¡Todavía!'],
  near: ['¡Por un pelo!', '¡Cerquita!', '¡Al ras!', '¡Casi, casi!', '¡Ni lo tocaste!', '¡Qué puntería!', '¡Sí cupo!'],
  // cars, by tier (NEAR_CAR: closest first)
  nearCar: [
    ['¡Al filo!', '¡Le pintaste raya!', '¡Rozón de lujo!', '¡Ni un papel cabía!'],
    ['¡Pasó rozando!', '¡Ni lo despeinaste!', '¡Cupo de ladito!', '¡Por un pelo!'],
    ['¡Rozón a 110!', '¡Zumbando!', '¡Ahí va el viento!', '¡Pasadita!'],
  ],
  // a chain of two or more plays, when it is paid
  combo: ['¡Racha!', '¡Combo!', '¡De corrido!', '¡Una tras otra!', '¡Sin parar!', '¡Encadenado!'],
  lost: ['¡Se perdió la racha!', '¡Adiós racha!', '¡Ay, la racha!'],
};
function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
const lastPicked = new Map<unknown, unknown>();
/** Random entry, never the same one twice in a row for the same list. */
const pick = <T,>(a: T[]): T => {
  let v = a[Math.floor(Math.random() * a.length)];
  if (a.length > 1) while (v === lastPicked.get(a)) v = a[Math.floor(Math.random() * a.length)];
  lastPicked.set(a, v);
  return v;
};

/** The drop-off curtain (user 2026-12-21: more eye-catching and taller): a wall of light fading upward, with bright
 *  bands running up it and a white-hot foot. Unlit, no fog: seen from across the bay. */
function curtainMaterial(color: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, time: { value: 0 }, opacity: { value: 0.9 } },
    vertexShader: `varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 color; uniform float time; uniform float opacity; varying vec2 vUv;
      void main() {
        float y = vUv.y;
        float fade = pow(1.0 - y, 1.7);
        float band = smoothstep(0.55, 1.0, sin(y * 34.0 - time * 5.0) * 0.5 + 0.5) * (1.0 - y);
        float foot = smoothstep(0.12, 0.0, y);
        vec3 c = mix(color, vec3(1.0), 0.25 * band + 0.6 * foot);
        gl_FragColor = vec4(c, (fade * 0.75 + band * 0.55 + foot * 0.3) * opacity);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, // (two passes = its program looked up twice a frame)
  });
}
const RING_SEG = 72;
const CURTAIN_H = 22; // user 2026-12-21: taller, seen from far (was 10.5)

class Marker {
  readonly group = new THREE.Group();
  private ring: THREE.Mesh;
  private ripple: THREE.Mesh;
  private rippleMat: THREE.MeshBasicMaterial;
  private zone: THREE.Group;
  private zoneFill: THREE.Mesh;
  private zoneMat: THREE.MeshBasicMaterial;
  private curtain: THREE.Mesh[] = [];
  private curtainMat: THREE.ShaderMaterial;
  private t = Math.random() * 6;
  private size = 1; // ring radius relative to STOP_RADIUS

  constructor(scene: THREE.Scene) {
    // a band draped on the ground each frame (flat it sank into sloped streets): 0.19 over the ground = over the
    // asphalt (+0.12), under the sidewalk's top (+0.24), so the kerb hides it where the customer stands (at +0.3 it
    // painted over their shoes)
    const band = () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((RING_SEG + 1) * 2 * 3), 3));
      const idx: number[] = [];
      for (let i = 0; i < RING_SEG; i++) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, c, b, b, c, d);
      }
      g.setIndex(idx);
      return g;
    };
    this.ring = new THREE.Mesh(band(), new THREE.MeshBasicMaterial({ color: STOP_COLOR, transparent: true, opacity: 0.95, depthWrite: false }));
    this.ring.frustumCulled = false;
    this.rippleMat = new THREE.MeshBasicMaterial({ color: STOP_COLOR, transparent: true, opacity: 0, depthWrite: false });
    this.ripple = new THREE.Mesh(band(), this.rippleMat);
    this.ripple.frustumCulled = false;
    // the drop-off zone: its rect lit up, pulsing
    this.zoneMat = new THREE.MeshBasicMaterial({ color: STOP_COLOR, transparent: true, opacity: 0.35, depthWrite: false });
    this.zoneFill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.zoneMat);
    this.zone = new THREE.Group();
    this.zone.add(this.zoneFill);
    // a soft wall of light rising from the zone's edges, fading upward: seen from far away and over slopes
    this.curtainMat = curtainMaterial(STOP_COLOR);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, CURTAIN_H).translate(0, CURTAIN_H / 2, 0), this.curtainMat);
      m.renderOrder = 3;
      m.userData.noLooks = true;
      this.curtain.push(m);
      this.zone.add(m);
    }
    this.group.add(this.ring, this.ripple);
    scene.add(this.group, this.zone);
    this.zone.visible = false;
  }

  set(spot: SpotDef, pickup: boolean, color?: number, radius = STOP_RADIUS): void {
    const c = color ?? STOP_COLOR;
    this.size = radius / STOP_RADIUS;
    this.zoneMat.color.setHex(c);
    this.curtainMat.uniforms.color.value.setHex(c);
    this.group.position.set(spot.x, spot.y, spot.z);
    this.ring.visible = this.ripple.visible = pickup;
    const z = spot.zone;
    this.zone.position.set(z.x, z.y + 0.32, z.z);
    this.zone.rotation.y = z.yaw;
    this.zoneFill.scale.set(z.w, 1, z.d);
    // walls on the four edges (local +z = front), from a bit under the pad so slopes don't hide their base
    const [n, so, e, w] = this.curtain;
    n.position.set(0, -0.8, z.d / 2);
    so.position.set(0, -0.8, -z.d / 2);
    n.scale.x = so.scale.x = z.w;
    e.position.set(z.w / 2, -0.8, 0);
    w.position.set(-z.w / 2, -0.8, 0);
    e.rotation.y = w.rotation.y = Math.PI / 2;
    e.scale.x = w.scale.x = z.d;
    this.zone.visible = !pickup;
    this.group.visible = true;
  }

  hide(): void {
    this.group.visible = false;
    this.zone.visible = false;
  }

  update(dt: number): void {
    this.t += dt;
    if (this.ring.visible && this.group.visible) {
      const s = this.size * (1 + Math.sin(this.t * 5) * 0.05);
      this.drape(this.ring, STOP_RADIUS * 0.6 * s, STOP_RADIUS * 0.82 * s);
      // the ripple: a thinner band running out from the ring and fading, once a second
      const q = (this.t * 0.9) % 1, rr = STOP_RADIUS * this.size * (0.82 + q * 0.55);
      this.drape(this.ripple, rr - 0.35, rr);
      this.rippleMat.opacity = 0.8 * (1 - q) ** 1.5;
    }
    this.zoneMat.opacity = 0.28 + 0.14 * Math.sin(this.t * 5);
    this.curtainMat.uniforms.time.value = this.t;
    this.curtainMat.uniforms.opacity.value = 0.8 + 0.2 * Math.sin(this.t * 3);
    const h = 1 + 0.06 * Math.sin(this.t * 3);
    for (const m of this.curtain) m.scale.y = h;
  }

  /** A flat band from r1 to r2 laid on the ground under the spot (flat ones sank into sloped streets): 0.19 over the
   *  ground = over the asphalt (+0.12), under the sidewalk's top (+0.24), so the kerb hides it under the customer. */
  private drape(mesh: THREE.Mesh, r1: number, r2: number): void {
    const o = this.group.position, pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i <= RING_SEG; i++) {
      const a = (i / RING_SEG) * Math.PI * 2, cx = Math.cos(a), sz = Math.sin(a);
      for (let k = 0; k < 2; k++) {
        const r = k ? r2 : r1, x = cx * r, z = sz * r;
        pos.setXYZ(i * 2 + k, x, surfaceY(o.x + x, o.z + z) - o.y + 0.19, z);
      }
    }
    pos.needsUpdate = true;
  }
}

/** A delivery offered on screen while the van is free. */
interface Card {
  ride: Ride;
  item: ItemDef;
  /** arcade: their hurry (normal elsewhere) */
  urgency: Urgency;
  /** to a special place: gold, pays more (every few cards) */
  special: boolean;
}

export class Job {
  money: number;
  ride!: Ride;
  private pax!: Passenger;
  private cargo!: Cargo;
  private carRoot?: THREE.Object3D;
  private scene: THREE.Scene;
  private audio: Audio;
  private camera: THREE.Camera;
  /** (dev.ts' clean fly mode takes its group out of the scene) */
  readonly marker: Marker;
  /** The offer card on screen (free, or near the drop-off), the one taken for after this delivery, and the pass streak. */
  private offer: Card | null = null;
  private offerT = 0;
  private queued: Card | null = null;
  private skips = 0;
  private searchT = 0;
  /** the last card (the next one differs: band, places, customer, item) */
  private lastCard: Card | null = null;
  /** cards until the next special one (gold); on a ride, passed near the drop-off and closed until it */
  private toSpecial = SPECIAL_RIDE.every;
  private rideSkips = 0;
  private rideClosed = false;
  /** The van's last position (the punctuality window is measured from where the card was taken). */
  private carAt = { x: 0, z: 0 };
  /** A customer has been taken (waiting, riding or getting out); false while choosing. */
  private hasRide = false;
  /** Fired when the item lands in the bed after boarding (comic dust puff). */
  onPlop?: (at: THREE.Vector3) => void;
  /** A tip was paid: n coins should jump out of the van. */
  onTip?: (n: number) => void;

  /** What gets the strong ink line: customers and items (waiting, riding or leaving). */
  /** How heavy the bed is (0 empty … 1 the sofa): La Chiquita's tail sags with it. */
  /** A ride is on (taken, from the pickup to the drop-off): the van can't be swapped. */
  get busy(): boolean {
    return this.hasRide;
  }

  /** What's tied in the bed right now (null: nothing riding): for the vans' weight penalty and La Ligera's Caja vacía. */
  load(): ItemProps | null {
    const c = this.cargo as Cargo | undefined;
    return c && (c.mode === 'riding' || c.mode === 'hop-on') ? c.def.props : null;
  }

  loadWeight(): number {
    const c = this.cargo as Cargo | undefined;
    if (!c || c.mode !== 'riding') return 0;
    return c.def.weight;
  }

  inkRoots(): THREE.Object3D[] {
    const r: THREE.Object3D[] = [];
    if (this.hasRide) r.push(this.cargo.group, this.pax.group);
    return r;
  }
  private hud: HTMLElement;
  private moneyEl!: HTMLElement;
  private taskEl!: HTMLElement;
  private cardsEl!: HTMLElement;
  private bubbleEl!: HTMLElement;
  private bubbleT = 0;
  private bubbleCool = 0;
  private bubbleTxt!: HTMLElement;
  private bubbleFace!: HTMLElement;
  private bubbleWho!: HTMLElement;
  /** set by game.ts once the look exists: draws each customer's faces */
  portraits?: Portraits;
  private waitCall = 2;
  private nextT = -1;
  shift = new Shift();
  /** The shift ended and the summary is up: the game freezes until the player starts another. */
  shiftOver = false;
  /** The start countdown is on: the shift clock waits. */
  holdClock = false;
  private endT = -1; // countdown to the summary (lets the last coins land)
  private shiftEl!: HTMLElement;
  private bannerEl!: HTMLElement;
  private summaryEl!: HTMLElement;
  private shownMoney: number;
  private lastName?: string;
  /** Where the guide points this frame and how far: the one distance every label on screen shows (the
   *  destination plate). */
  guide: { x: number; y: number; z: number; d: number; color: number; drop: boolean; here: boolean } | null = null;
  private props: DynamicProp[];
  /** The traffic, for near-miss tips (passing close to a car without touching it). */
  traffic: { all: readonly TCar[] } | null = null;
  private tipsEl!: HTMLElement;
  /** arcade: the "+N s" pops beside the clock */
  private taddEl!: HTMLElement;
  /** arcade: the clock's last whole second (the last five tick) */
  private lastSec = -1;
  private driftT = 0;
  /** The tip streak (ride.ts `STREAK`): its tips (already on the ride), plays, seconds since the last one ended, the last
   *  play's kind and label. */
  private streak = { sum: 0, plays: 0, gap: 0, kind: 'drift' as TipKind, label: '' };
  /** a crash during this drift / this ride (the garage's challenges count clean ones) */
  private driftCrashed = false;
  private rideCrashed = false;
  /** Mi cochera's save: challenges, vans owned, the one in use (sim/garage.ts) */
  readonly garage = new Garage(localStorage);
  /** the van in use (La Chiquita's Buen servicio is paid here) */
  van: VanId = 'chiquita';
  private driftGap = 0;
  private driftPaid = 0;
  /** speed × seconds since the last paid drift chunk (its mean speed sets the pay) */
  private driftDist = 0;
  /** where-factor × seconds since the last paid chunk (DRIFT_WHERE: off the asphalt half, el Estadio's pitch nothing) */
  private driftWhere = 0;
  private nearLive = new Map<string, { touched: boolean; gap: number }>(); // obstacle id -> touched while close, closest gap
  private nearDone = new Set<string>();
  private overshotT = 0;
  private lateCall = 0;
  private bailWarned = false;
  private fastT = 0;
  private idleT = 0;
  private reverseT = 0;
  private chatterT = 12;
  /** seconds since the last crash / hard brake (the 'going well' lines) */
  private cleanT = 0;
  private situationCool = 0;

  constructor(scene: THREE.Scene, hud: HTMLElement, audio: Audio, camera: THREE.Camera, props: DynamicProp[] = []) {
    this.scene = scene;
    this.props = props;
    this.audio = audio;
    this.camera = camera;
    this.hud = hud;
    this.money = Number(localStorage.getItem(MONEY_KEY) ?? 0) || 0;
    this.shownMoney = 0;
    this.marker = new Marker(scene);

    // (no floating names over the places: user 2026-12-20, "no hace sentido que salgan"; the shops carry their signs)

    this.buildHud();
  }

  start(carX: number, carZ: number): void {
    this.newShift(carX, carZ);
  }

  // ---- shift ----------------------------------------------------------------

  get free(): boolean {
    return MODE.free;
  }
  get mode(): ModeKind {
    return MODE.free ? 'free' : MODE.arcade ? 'arcade' : 'shift';
  }

  /** Switch modes (timed shift, arcade, free: no clocks, explore); starts over. */
  setMode(kind: ModeKind, carX: number, carZ: number): void {
    MODE.free = kind === 'free';
    MODE.arcade = kind === 'arcade';
    try {
      localStorage.setItem(MODE_KEY, kind);
    } catch {
      /* private mode */
    }
    this.newShift(carX, carZ);
  }

  /** What the GPS minimap shows: waiting customers while choosing, then the way to the pickup / the drop-off zone. */
  mapInfo(): MapInfo {
    const css = (hex: number) => '#' + new THREE.Color(hex).getHexString();
    const o = this.offer ?? this.queued;
    const offers = o && !this.shiftOver ? [{ x: o.ride.from.curb.x, z: o.ride.from.curb.z, color: css(cardTier(o).color) }] : [];
    const r = this.ride;
    if (!r || !this.hasRide || this.shiftOver) return { target: null, mark: null, zone: null, color: css(STOP_COLOR), offers };
    if (r.state === 'waiting' || r.state === 'boarding') return { target: r.from, mark: r.from.curb, zone: null, color: css(STOP_COLOR), offers: [] };
    if (r.state === 'riding') return { target: r.to, mark: r.to.zone, zone: r.to.zone, color: css(STOP_COLOR), offers };
    return { target: null, mark: null, zone: null, color: '#fff', offers };
  }

  /** Start a fresh shift: clock, goals, new offers. */
  newShift(carX: number, carZ: number): void {
    this.shift = new Shift();
    this.shiftOver = false;
    this.endT = -1;
    this.nextT = -1;
    this.summaryEl.classList.remove('show');
    this.offer = this.queued = this.lastCard = null;
    this.skips = this.rideSkips = 0;
    this.rideClosed = false;
    this.toSpecial = SPECIAL_RIDE.every;
    this.searchT = 0;
    this.shownMoney = 0;
    this.moneyEl.textContent = money(0);
    this.newRide(carX, carZ);
    this.lastSec = -1;
    this.banner(MODE.free ? 'Libre · sin reloj: entrega a tu ritmo y explora' : this.shift.arcade ? 'Arcade · cada cliente te da tiempo: que el reloj no llegue a cero' : `¡Turno nuevo! · ${Math.round(SHIFT.length / 60)} min · meta $${SHIFT.stars[0]}`);
  }

  private endShift(): void {
    this.shiftOver = true;
    this.endT = -1;
    this.nextT = -1;
    this.offer = this.queued = null;
    this.renderCards();
    this.marker.hide();
    this.guide = null;
    this.bubbleT = 0;
    this.bubbleEl.classList.remove('on');

    const s = this.shift;
    const stars = s.stars();
    const key = s.arcade ? BEST_ARCADE_KEY : bestShiftKey(SHIFT.minutes);
    const prev = Number(localStorage.getItem(key) ?? 0) || 0;
    const record = s.earned > prev;
    if (record) localStorage.setItem(key, String(s.earned));
    const next = s.nextGoal();
    this.summaryEl.innerHTML = summaryHtml({
      earned: s.earned, goals: SHIFT.stars, deliveries: s.deliveries, moods: s.moods, bailed: s.bailed, tips: s.tips, bestAir: s.bestAir,
      next, stars, record, wallet: this.money, minutes: SHIFT.minutes, arcade: s.arcade ? { secs: s.time, bestStreak: s.bestStreak } : undefined,
    });
    this.summaryEl.classList.add('show');
    // stars light up one by one, each with a rising coin
    for (let i = 0; i < stars; i++) {
      setTimeout(() => {
        this.summaryEl.querySelector(`.st[data-i="${i}"]`)?.classList.add('on');
        this.audio.coin(4 + i * 3);
        this.audio.coin(6 + i * 3);
      }, 500 + i * 420);
    }
  }

  /** Pays from the wallet (Mi cochera). */
  spend(n: number): void {
    this.money -= n;
    localStorage.setItem(MONEY_KEY, String(this.money));
  }

  /** A challenge just completed: a van waits in Mi cochera, still under its tarp (which one: only once bought). */
  private vansReady(ids: string[]): void {
    if (ids.length) this.banner('¡Reto cumplido! · una camioneta te espera en Mi cochera');
  }

  private banner(text: string): void {
    const el = this.bannerEl;
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  /** The van is free (the last customer, if any, walks off): the card taken near the drop-off starts now, or the
   *  cards come. */
  private newRide(carX: number, carZ: number): void {
    if (this.hasRide) {
      this.pax.dispose();
      this.cargo.dispose();
      this.hasRide = false;
      this.bubbleT = 0;
    }
    this.marker.hide();
    const q = this.queued;
    this.queued = null;
    if (q && this.shift.state === 'running') this.acceptOffer(q);
    else if (!this.offer) this.nextOffer(carX, carZ);
  }

  /** The next card: a band other than the last one's, other places, customer and item; every 8–10 cards a special place
   *  (gold, `SPECIAL_RIDE`); in arcade with the clock nearly out every other card is the nearest pickup on a short ride. */
  private nextOffer(carX: number, carZ: number): void {
    const last = this.lastCard;
    const bands = RIDE_BANDS.map((_, b) => b).filter((b) => !last || b !== RIDE_BANDS.findIndex(([, hi]) => last.ride.dist < hi));
    const arcade = this.shift.arcade;
    const low = arcade && this.shift.left() < ARCADE.lowClock && !this.lowLast;
    let special = !low && --this.toSpecial <= 0;
    let ride = nextRide(carX, carZ, Math.random, this.lastName, low ? 0 : bands[Math.floor(Math.random() * bands.length)], special, low);
    for (let i = 0; i < 20 && last && (ride.from === last.ride.from || ride.to === last.ride.to || ride.name === last.ride.name); i++)
      ride = nextRide(carX, carZ, Math.random, last.ride.name, undefined, false, false);
    special &&= isSpecial(ride.to); // (none in reach: a plain card, the gold one comes next)
    if (special) this.toSpecial = SPECIAL_RIDE.every + Math.round((Math.random() * 2 - 1) * SPECIAL_RIDE.jitter);
    let item = nextItem();
    for (let k = 0; k < 8 && last && item === last.item; k++) item = nextItem();
    this.lowLast = low;
    this.offer = { ride, item, urgency: arcade && !low && !special ? rollUrgency() : 'normal', special };
    this.lastCard = this.offer;
    this.offerT = OFFER.time;
    this.renderCards();
    this.audio.whoosh();
  }
  private lowLast = false;

  /** Passed on the card or let it go: the next one, or after `OFFER.skips` in a row a short search with none. */
  private passOffer(carX: number, carZ: number): void {
    this.offer = null;
    // near the drop-off: a few passed and none until the delivery (user 2026-12-23: no rejecting them all on the way)
    if (this.hasRide && this.ride.state === 'riding') {
      if (++this.rideSkips >= OFFER.skips) {
        this.rideClosed = true;
        this.renderCards();
      } else this.nextOffer(carX, carZ);
      return;
    }
    if (++this.skips >= OFFER.skips) {
      this.skips = 0;
      this.searchT = OFFER.search;
      this.renderCards();
    } else this.nextOffer(carX, carZ);
  }

  /** Cards come while the van is free, and while riding once near the drop-off (none taken yet for after it). */
  private offersOpen(carX: number, carZ: number): boolean {
    if (this.shift.state !== 'running') return false;
    if (!this.hasRide) return true;
    const r = this.ride;
    if (this.queued) return false;
    if (r.state === 'dropping' || r.state === 'done' || r.state === 'bailing') return true;
    return r.state === 'riding' && !this.rideClosed && Math.hypot(carX - r.to.x, carZ - r.to.z) < OFFER.near;
  }

  private pendingAccept = false;
  private pendingNext = false;
  /** Called every frame before the input is cleared (the fixed step may run after that): latches the offer keys. */
  pollOfferInput(): void {
    if (!this.offer) return;
    if (offerAcceptPressed()) this.pendingAccept = true;
    if (offerNextPressed()) this.pendingNext = true;
  }

  /** The offer on screen (QA). */
  get currentOffer(): { ride: Ride; item: ItemDef } | null {
    return this.offer;
  }

  /** The card was taken: free, it starts now; on a ride, it waits for this delivery to end. */
  private takeOffer(): void {
    const c = this.offer;
    if (!c) return;
    this.offer = null;
    this.skips = 0;
    this.audio.snap();
    if (this.hasRide) {
      this.queued = c;
      this.renderCards();
    } else this.acceptOffer(c);
  }

  /** A card's ride starts: its customer and item appear on their curb, the GPS leads there. */
  acceptOffer(c: Card | null = this.offer): void {
    if (!c) return;
    if (c === this.offer) this.offer = null;
    const ride = c.ride;
    // on the curb at the zone's edge, the item beside them along the street
    const f = ride.from, cb = f.curb;
    const ax = Math.cos(f.zone.yaw), az = -Math.sin(f.zone.yaw);
    // (people-kit customers: one who moves this item; the street they face and their item's footprint let them
    // stand clear of it, of posts and of the kerb)
    const itemR = c.item.r;
    this.pax = new Passenger(this.scene, c.item.id, ride.name);
    // their face in the cab radio: drawn once now (the initial shows until it is ready)
    const pax = this.pax;
    this.bubbleFace.classList.remove('pic');
    this.portraits?.make(pax.recipe).then((url) => {
      if (this.pax !== pax || !url) return;
      this.bubbleFace.style.backgroundImage = `url(${url})`;
      this.bubbleFace.classList.add('pic');
    });
    this.pax.setWaiting(cb.x - ax * (itemR < 1 ? 0.9 : 1.4), cb.z - az * (itemR < 1 ? 0.9 : 1.4), pickupAt(f), { x: cb.x + ax * 1.3, z: cb.z + az * 1.3, r: itemR });
    this.cargo = new Cargo(this.scene, c.item);
    this.cargo.setWaiting(cb.x + ax * 1.3, cb.z + az * 1.3);
    ride.setTerms(c.urgency, itemTimeK(c.item.props), c.special);
    this.rideSkips = 0;
    this.rideClosed = false;
    ride.pickupRadius = PICKUP_RADIUS;
    const pk = pickupAt(f);
    ride.startPickup(Math.hypot(pk.x - this.carAt.x, pk.z - this.carAt.z));
    this.marker.set({ ...f, ...pk }, true, STOP_COLOR, PICKUP_RADIUS);
    this.ride = ride;
    this.hasRide = true;
    this.lastName = ride.name;
    this.renderCards();
    this.audio.snap();
    this.waitCall = 1.5;
    this.driftT = this.driftPaid = this.driftDist = this.driftWhere = this.driftGap = 0;
    this.streak.sum = this.streak.plays = 0;
    this.nearLive.clear();
    this.nearDone.clear();
    this.overshotT = 0;
    this.lateCall = 0;
    this.bailWarned = false;
    this.fastT = this.idleT = this.reverseT = this.cleanT = 0;
    this.chatterT = 10 + Math.random() * 5;
  }

  /** Crash feedback from the game. */
  onCrash(strength: number, carVel: THREE.Vector3, headOn: boolean): void {
    for (const v of this.nearLive.values()) v.touched = true;
    if (headOn) this.driftCrashed = this.rideCrashed = true; // only a head-on hit breaks 'sin chocar' (game.ts HEAD_ON)
    if (!this.hasRide || this.ride.state !== 'riding') return;
    if (strength > STREAK.crash) this.loseStreak();
    const back = carVel.clone().normalize().negate();
    this.cargo.bump(strength, back);
    if (this.carRoot) this.pax.bump(strength, back.clone().applyQuaternion(this.carRoot.quaternion.clone().invert()));
    this.itemSfx('hit', 0.3 + strength);
    this.cleanT = 0;
    if (strength > 0.15) this.say(pick(this.L('crash')), true, 'wow');
  }

  onHardBrake(): void {
    if (!this.hasRide || this.ride.state !== 'riding') return;
    this.itemSfx('hit', 0.35);
    this.cleanT = 0;
    if (Math.random() < 0.75) this.say(pick(this.L('brake')), false, 'wow');
  }

  /** The item's own sound (squeak, clink, springs + cat), with a little cooldown so it never machine-guns. */
  private sfxCool = 0;
  private itemSfx(kind: SfxKind, strength: number): void {
    const now = performance.now();
    if (now < this.sfxCool) return;
    this.sfxCool = now + 280;
    this.cargo.def.sfx(this.audio, kind, Math.min(1, strength));
  }

  onLand(strength: number, airTime = 0): void {
    if (!this.shiftOver && airTime >= 0.5) this.shift.air(airTime); // real jumps only, like air tips
    if (!this.hasRide || this.ride.state !== 'riding') return;
    if (airTime >= 0.5) this.tip('air', airTime, pick(TIP_LABEL.air));
    this.cargo.bump(strength * 0.5, new THREE.Vector3());
    if (strength > 0.25) this.itemSfx('land', strength);
    if (strength > 0.45 && Math.random() < 0.7) this.say(pick(this.L('land')), true, 'wow');
  }

  onTakeoff(): void {
    if (this.hasRide && this.ride.state === 'riding') {
      this.pax.scream = 1;
      this.cargo.bump(0.2, new THREE.Vector3(0, 0, 0));
      this.itemSfx('air', 0.3);
      if (Math.random() < 0.7) this.say(pick(this.L('air')), true, 'happy');
    }
  }

  update(dt: number, car: CarSim, carRoot: THREE.Object3D): void {
    const p = car.position();
    this.carAt.x = p.x;
    this.carAt.z = p.z;
    const v = car.body.linvel();
    const airborne = car.grounded === 0;
    if (this.shiftOver) return;

    // shift clock: when it runs out you finish the delivery you're on; if you're choosing, it's over
    const st = this.hasRide ? this.ride.state : 'done';
    const carrying = this.hasRide && (st === 'boarding' || st === 'riding' || st === 'dropping' || st === 'bailing');
    const shiftEv = this.shift.update(this.holdClock ? 0 : dt, carrying);
    // arcade: the last 5 seconds tick
    const sec = Math.ceil(this.shift.left());
    if (this.shift.arcade && sec !== this.lastSec && sec <= 5 && sec > 0 && this.lastSec > sec) this.audio.tink(12 - sec);
    this.lastSec = sec;
    if (shiftEv === 'over') {
      this.endT = 0.4;
      this.nextT = -1;
    }
    else if (shiftEv === 'last') this.banner('¡Se acabó el tiempo! · termina esta última entrega');
    if (this.endT >= 0) {
      this.endT -= dt;
      if (this.endT < 0) {
        this.endShift();
        return;
      }
    }

    if (this.nextT >= 0) {
      this.nextT -= dt;
      if (this.nextT < 0) this.newRide(p.x, p.z);
    }

    const carState = { x: p.x, z: p.z, speed: car.speed(), airborne };
    warmRides(p.x, p.z); // (the next offer round's street distances, a few a frame)
    // the card: take it (E / Enter, pad Y), pass (Q, pad B) or it goes by on its own. During the 3·2·1 it waits
    // hidden and its clock stands still
    const accept = this.pendingAccept, pass = this.pendingNext;
    this.pendingAccept = this.pendingNext = false;
    if (this.cardsEl.classList.contains('hold') !== this.holdClock) {
      this.cardsEl.classList.toggle('hold', this.holdClock);
      if (!this.holdClock) this.renderCards(); // (it comes in now, slide and timer from the start)
    }
    if (this.offersOpen(p.x, p.z)) {
      if (this.searchT > 0) {
        if (!this.holdClock && (this.searchT -= dt) <= 0) this.nextOffer(p.x, p.z);
      } else if (!this.offer) this.nextOffer(p.x, p.z);
      else {
        if (!this.holdClock) this.offerT -= dt;
        if (accept) this.takeOffer();
        else if (pass || this.offerT <= 0) this.passOffer(p.x, p.z);
      }
    } else if (this.offer || this.searchT > 0) {
      // (on a ride it went out of range again, or the shift is ending)
      this.offer = null;
      this.searchT = 0;
      this.renderCards();
    }
    if (this.hasRide) {
      if (this.ride.state === 'riding') this.streakTick(dt, car); // (before the ride's update: a drop-off's stop pays it first)
      else this.streak.sum = this.streak.plays = 0;
      const evs = this.ride.state === 'done' ? [] : this.ride.update(carState, dt);
      for (const ev of evs) this.handle(ev, car);
    }
    if (this.hasRide && this.ride.state === 'riding') {
      this.detectStunts(dt, car);
      this.updateMood(dt);
      this.situational(dt, car);
    }

    // waiting passenger calls out now and then when you're near-ish
    if (this.hasRide && this.ride.state === 'waiting') {
      this.waitCall -= dt;
      const pk = pickupAt(this.ride.from), d = Math.hypot(p.x - pk.x, p.z - pk.z);
      if (this.waitCall < 0 && d < 45) {
        this.say(pick(this.L('wait')), false);
        this.waitCall = 4 + Math.random() * 3;
      }
    }

    this.carRoot = carRoot;
    if (this.hasRide) {
      this.pax.update(dt, carRoot, v, airborne, car.geo);
      this.cargo.update(dt, carRoot, v, airborne, car.geo);
    }
    this.marker.update(dt);
    this.updateGuide(carRoot.position);
    this.updateHud(dt);
  }

  private handle(ev: string, car: CarSim): void {
    const r = this.ride;
    switch (ev) {
      case 'board-start':
        this.rideCrashed = false;
        // how this van holds it and where in its bed it rides (vans.ts)
        this.cargo.doll.hold = cargoHold(this.van, this.cargo.def.props);
        this.cargo.bed = bedSpot(this.van, this.cargo.def.id);
        this.cargo.hopOn();
        this.pax.hopOn(0.6);
        this.audio.hop();
        setTimeout(() => {
          this.itemSfx('board', 0.6); // the item plops into the bed
          this.onPlop?.(this.cargo.group.getWorldPosition(new THREE.Vector3()));
        }, 550);
        setTimeout(() => this.audio.hop(), 600);
        this.say(pick(this.L('board')), false, 'happy');
        this.timePop(this.shift.pickupTime(r.dist, r.timeK), 'pick');
        if (r.urgency === 'urgent' || r.urgency === 'rush') this.say(pick(LINES[r.urgency]), true, 'wow');
        if (r.punctual > 0) {
          this.audio.coin(4);
          this.onTip?.(Math.max(2, Math.min(4, Math.round(r.punctual / 3))));
          this.signPop('¡Puntual!', r.punctual, 'punctual');
        }
        break;
      case 'boarded':
        this.audio.snap();
        this.marker.set(r.to, false);
        break;
      case 'near':
        this.say(pick(LINES.near), true, 'happy');
        break;
      case 'overshot':
        this.overshotT = 2.5;
        this.say(pick(LINES.overshot), true, 'angry');
        break;
      case 'late-warn':
        this.say(pick(LINES.warn), true, 'wow');
        break;
      case 'late':
        this.say(pick(this.L('late')), true, 'angry');
        this.lateCall = 4;
        break;
      case 'bail': {
        // jump out of the van, wherever it is
        const pos = car.position();
        const right = car.right();
        const sx = pos.x + right.x * 4.5, sz = pos.z + right.z * 4.5;
        this.pax.mood = 'angry';
        this.pax.hopOff(sx - right.x * 0.2, sz - right.z * 0.2, 0.75);
        this.cargo.hopOff(sx + right.x * 2 + car.forward().x * 1.5, sz + right.z * 2 + car.forward().z * 1.5, 0.2);
        this.audio.hop();
        this.say(pick(LINES.bail), true, 'angry');
        this.marker.hide();
        this.receipt(signHtml({ title: '¡Se bajaron!', rows: [['Llegaste muy tarde', 'sin pago', 'bad'], ...(r.tips ? [['Propinas perdidas', `−$${r.tips}`, 'bad'] as [string, string, string]] : [])], label: 'Cobras', total: '$0', bad: true }));
        if (this.shift.rideEnded(null)) this.endT = BAIL_TIME + 2;
        else this.nextT = BAIL_TIME + 2;
        break;
      }
      case 'drop-start': {
        const mood = r.fare!.mood;
        this.pax.mood = mood === 'early' ? 'happy' : mood === 'late' ? 'angry' : 'normal';
        // out onto the zone, on the van's right
        const pos = car.position(), right = car.right();
        const sx = pos.x + right.x * 3.6, sz = pos.z + right.z * 3.6;
        this.pax.hopOff(sx, sz);
        this.cargo.hopOff(sx + car.forward().x * 2, sz + car.forward().z * 2, 0.4);
        this.audio.hop();
        setTimeout(() => this.audio.hop(), 400);
        this.marker.hide();
        break;
      }
      case 'paid': {
        // (Buen servicio is in the total the shift counts too)
        const svc = this.van === 'chiquita' && !this.rideCrashed && r.fare!.tips > 0 ? Math.max(1, Math.round(r.fare!.tips * SERVICE)) : 0;
        const f = svc ? { ...r.fare!, total: r.fare!.total + svc } : r.fare!;
        this.payout(f, svc);
        const place = hillPlace(r.to.x, r.to.z);
        this.vansReady(this.garage.rideDone({ dist: r.dist, crashed: this.rideCrashed, item: this.cargo.def.id, props: this.cargo.def.props, place }));
        const lines = f.mood === 'early' ? LINES.early : f.mood === 'late' ? LINES.lateArrive : LINES.ontime;
        this.say(pick(lines), true, f.mood === 'late' ? 'angry' : 'happy');
        const t = this.shift.dropTime(r.dist, f.mood, !this.rideCrashed);
        this.timePop(t.bonus, 'drop');
        if (t.streak) setTimeout(() => this.timePop(t.streak, 'streak', `racha de ${t.run}`), 700);
        if (this.shift.rideEnded(f)) this.endT = 2.2; // let the coins land first
        else this.nextT = 1.6;
        break;
      }
    }
  }

  /** Late complaints by voice. Faces only show the mood when they get out (user's call). */
  private updateMood(dt: number): void {
    const r = this.ride;
    this.overshotT -= dt;
    if (r.mood() === 'late') {
      this.lateCall -= dt;
      if (!this.bailWarned && r.bailLeft() < 5) {
        this.bailWarned = true;
        this.say(pick(LINES.bailSoon), true, 'angry');
      } else if (this.lateCall < 0) {
        this.lateCall = 4 + Math.random() * 2;
        this.say(pick(this.L('late')), false, 'angry');
      }
    }
  }

  /** Small talk driven by what the van is doing. */
  private situational(dt: number, car: CarSim): void {
    const sp = car.speed();
    const r = this.ride;
    const dTo = Math.hypot(car.position().x - r.to.x, car.position().z - r.to.z);
    this.situationCool -= dt;
    this.fastT = sp > 29 && car.grounded > 0 ? this.fastT + dt : 0;
    this.idleT = Math.abs(sp) < 1 && dTo > 15 ? this.idleT + dt : 0;
    this.reverseT = sp < -4 ? this.reverseT + dt : 0;
    this.chatterT -= dt;
    this.cleanT += dt;
    const line = (list: string[], face: Expr) => {
      if (this.situationCool > 0) return;
      this.situationCool = 6;
      this.say(pick(list), false, face);
    };
    if (this.fastT > 1.5) {
      this.fastT = -6;
      line(LINES.fast, 'happy');
    } else if (this.idleT > 3) {
      this.idleT = -4;
      line(LINES.idle, 'normal');
    } else if (this.reverseT > 1) {
      this.reverseT = -5;
      line(LINES.reverse, 'wow');
    } else if (this.chatterT < 0) {
      this.chatterT = 11 + Math.random() * 7;
      // going well (ahead of the clock, nothing hit for a while): praise, often about their item; else small talk
      const good = r.mood() === 'early' && this.cleanT > 8;
      if (r.mood() !== 'late' && this.bubbleT <= 0) line(this.L(good && Math.random() < 0.6 ? 'good' : 'chatter'), good ? 'happy' : 'normal');
    }
  }

  private detectStunts(dt: number, car: CarSim): void {
    const speed = Math.abs(car.speed());
    // drifts: sustained sideways slide at speed
    // (hysteresis: a slide starts past 0.3 and lasts while it stays over 0.12, with a short grace: the slip flickers
    // through a real drift and a hard cut-off reset it every few frames, so almost none was ever paid)
    const sliding = car.grounded >= 2 && speed > 8 && car.slip > (this.driftT > 0 ? 0.12 : 0.3);
    // paid the moment it counts (0.4 s in) and then a chunk every 0.6 s it lasts (user: the coins came late, at its end)
    if (sliding) {
      if (this.driftT === 0) this.driftCrashed = false;
      this.driftT += dt;
      this.driftDist += speed * dt;
      const p = car.position(), st = LANDMARKS.stadium;
      this.driftWhere += dt * (Math.hypot(p.x - st.c.x, p.z - st.c.z) < st.r ? DRIFT_WHERE.stadium : nearRoad(p.x, p.z, 0, undefined, true) ? 1 : DRIFT_WHERE.offRoad);
      this.driftGap = 0;
      if (this.driftT >= this.driftPaid + (this.driftPaid ? 0.6 : 0.4)) {
        const first = !this.driftPaid;
        const secs = this.driftT - this.driftPaid;
        const where = this.driftWhere / secs;
        if (where > 0) this.tip('drift', where * driftAmount(first ? 0.9 : 0.6, this.driftDist / secs, this.driftT), pick(first ? TIP_LABEL.drift : TIP_LABEL.driftMore), first);
        this.driftPaid = this.driftT;
        this.driftDist = this.driftWhere = 0;
      }
    } else if (this.driftT > 0) {
      this.driftGap += dt;
      if (this.driftGap > 0.3) {
        this.vansReady(this.garage.driftDone(this.driftT, this.driftCrashed));
        this.driftT = 0;
        this.driftPaid = 0;
        this.driftDist = this.driftWhere = 0;
        this.driftGap = 0;
      }
    }

    // near misses: pass close to something at speed without touching it
    const p = car.position();
    const HALF_W = 1.0;
    const check = (id: string, gap: number, touched: boolean, near = 1.3, minSpeed = 11) => {
      if (this.nearDone.has(id)) return;
      const live = this.nearLive.get(id);
      if (gap < near && speed > minSpeed) {
        if (live) {
          live.touched ||= touched;
          live.gap = Math.min(live.gap, gap);
        } else this.nearLive.set(id, { touched, gap });
      } else if (live !== undefined && gap > 3.5) {
        this.nearLive.delete(id);
        if (!live.touched && !touched) {
          this.nearDone.add(id);
          const tier = id.startsWith('t') ? nearCarTier(live.gap) : -1;
          this.tip('near', tier >= 0 ? NEAR_CAR[tier].amount : 1, pick(tier >= 0 ? TIP_LABEL.nearCar[tier] : TIP_LABEL.near), true, tier >= 0 ? tier : 2);
        }
      }
    };
    BLOCKS.forEach((b, i) => {
      if (b.flat) return; // decks, rails, the stadium's hidden walls
      // in the block's own frame (buildings face their road)
      const yaw = b.yaw ?? 0, ox = p.x - b.x, oz = p.z - b.z;
      const lx = ox * Math.cos(yaw) - oz * Math.sin(yaw), lz = ox * Math.sin(yaw) + oz * Math.cos(yaw);
      if (Math.abs(lx) > 40 || Math.abs(lz) > 40) return;
      const dx = Math.max(Math.abs(lx) - b.w / 2, 0);
      const dz = Math.max(Math.abs(lz) - b.d / 2, 0);
      check('b' + i, Math.hypot(dx, dz) - HALF_W, false);
    });
    // the towns' blocks: the nearest ~20 m of house front
    const m = nearestMass(p.x, p.z);
    if (m) check(m.id, m.d - HALF_W, false);
    this.props.forEach((pr, i) => {
      const t = pr.body.translation();
      const r = propRadius(pr.def.kind);
      const v = pr.body.linvel();
      const moved = Math.hypot(v.x, v.y, v.z) > 1.2; // it got hit
      check('p' + i, Math.hypot(p.x - t.x, p.z - t.z) - r - HALF_W, moved);
    });
    // traffic: a car passed close (its box, in its own frame), not one the van knocked loose
    for (const c of this.traffic?.all ?? []) {
      const ox = p.x - c.x, oz = p.z - c.z;
      if (Math.abs(ox) > 12 || Math.abs(oz) > 12) continue;
      const along = ox * c.fx + oz * c.fz, side = ox * -c.fz + oz * c.fx;
      const dx = Math.max(Math.abs(side) - c.hx, 0), dz = Math.max(Math.abs(along) - c.hz, 0);
      check('t' + c.id, Math.hypot(dx, dz) - HALF_W, c.free, 1.8, 110 / 3.6); // cars: a wider berth still feels close, but only flat out (user: 110 km/h at least)
    }
  }

  /** Arcade: seconds added to the clock jump out beside it (teal at pickup, sun on delivery, coral for a streak). */
  private timePop(secs: number, kind: 'pick' | 'drop' | 'streak', label = ''): void {
    if (secs <= 0) return;
    const el = document.createElement('span');
    el.className = `tadd ${kind}`;
    el.innerHTML = `${label ? `<small>${label}</small>` : ''}+${secs} s`;
    this.taddEl.append(el);
    setTimeout(() => el.remove(), 1700);
  }

  /** A tip goes on the ride now and into the streak (no coins yet: they come when it is paid). newPlay: false for a
   *  drift's later chunks (one drift = one play). */
  private tip(kind: TipKind, amount: number, label: string, newPlay = true, tier = 2): void {
    const got = this.ride.addTip(kind, amount);
    if (got <= 0) return;
    const s = this.streak;
    s.sum += got;
    if (newPlay || !s.plays) s.plays++; // (a drift going on after a crash lost its streak starts a new one)
    s.gap = 0;
    s.kind = kind;
    s.label = label;
    this.audio.streak(kind, s.plays - 1 + (newPlay ? 0 : 1), tier);
    this.signPop(label, s.sum, `${kind} live`, s.plays > 1 ? `×${streakK(s.plays)}` : '');
  }

  /** The streak ends on a gap with no play or slowing down (ride.ts `STREAK`). */
  private streakTick(dt: number, car: CarSim): void {
    const s = this.streak;
    if (!s.plays) return;
    if (this.driftT <= 0 && car.grounded > 0) s.gap += dt;
    if (s.gap > STREAK.gap || Math.abs(car.speed()) < STREAK.stopSpeed) this.bankStreak();
  }

  /** Pays the streak's bonus; the bigger it is, the more it celebrates (small: just the number). */
  private bankStreak(): void {
    const s = this.streak;
    const k = streakK(s.plays);
    const bonus = Math.round(s.sum * (k - 1));
    if (bonus) this.ride.adjustTips(bonus);
    const total = s.sum + bonus;
    const tier = total >= STREAK.big || s.plays >= STREAK.bigPlays ? 2 : total >= STREAK.mid ? 1 : 0;
    if (tier === 0) this.audio.coin(Math.min(4, Math.floor(total / 4)));
    else {
      this.audio.cash(tier === 2);
      this.onTip?.(tier === 2 ? 6 : 3);
    }
    if (tier === 2) {
      if (Math.random() < 0.7) this.say(pick(s.kind === 'near' ? LINES.nearMiss : LINES.drift), false, s.kind === 'near' ? 'wow' : 'happy');
    }
    this.signPop(s.plays > 1 ? pick(TIP_LABEL.combo) : s.label, total, `${s.kind} t${tier}`, s.plays > 1 ? `×${k}` : '');
    s.sum = s.plays = s.gap = 0;
  }

  /** A crash mid-streak: its tips are taken back. */
  private loseStreak(): void {
    const s = this.streak;
    if (!s.plays) return;
    this.ride.adjustTips(-s.sum);
    this.audio.streakLost();
    this.signPop(pick(TIP_LABEL.lost), -s.sum, 'lost');
    s.sum = s.plays = s.gap = 0;
  }

  /** "¡Derrape! +$12": one at a time, in sign lettering under the destination plate (the newest replaces the last);
   *  `live` = a streak still running (stays up, bumps on each tip), k = its multiplier. */
  private signPop(label: string, got: number, kind: string, k = ''): void {
    this.tipsEl.replaceChildren();
    const el = document.createElement('div');
    el.className = `tip-pop ${kind}`;
    el.innerHTML = tipHtml(label, got, k);
    this.tipsEl.append(el);
    if (!kind.endsWith('live')) el.addEventListener('animationend', (e) => e.target === el && el.remove()); // (not a timer: in pause it waits, ui.css)
  }

  private receipt(html: string): void {
    const rec = document.createElement('div');
    rec.className = 'sign';
    rec.innerHTML = html;
    // a tip still popping (drifting into the zone) goes: it is on the sign's Propinas row (user 2026-12-21)
    this.tipsEl.replaceChildren();
    this.hud.appendChild(rec);
    // gone when its own fade ends (its rows' pops bubble up too), so in pause it waits (ui.css)
    rec.addEventListener('animationend', (e) => e.target === rec && rec.remove());
    this.countUp(rec);
  }

  /** The sign's figures count up (user 2026-12-21: animated, quick): each row pops in and runs from 0 to its amount,
   *  then the total, with a tink each. Text like "$12", "+$5", "−$8"; anything else ("—", "sin pago") just pops in. */
  private countUp(rec: HTMLElement): void {
    const rows = Array.from(rec.querySelectorAll<HTMLElement>('.rows > div'));
    const tot = rec.querySelector<HTMLElement>('.tot .rot');
    const parse = (t: string) => /^([+−-]?\$)(\d+)$/.exec(t);
    const run = (set: (t: string) => void, m: RegExpExecArray | null, at: number, dur: number, k: number) => {
      if (!m) return;
      const to = +m[2], t0 = performance.now() + at;
      set(m[1] + '0');
      const step = (now: number) => {
        if (!rec.isConnected) return;
        const a = Math.min(1, Math.max(0, (now - t0) / dur));
        set(m[1] + Math.round(to * (1 - (1 - a) ** 3)));
        if (a < 1) requestAnimationFrame(step);
        else this.audio.tink(k);
      };
      requestAnimationFrame(step);
    };
    rows.forEach((row, i) => {
      const at = 150 + i * 170;
      row.style.animationDelay = `${at}ms`;
      const b = row.querySelector('b');
      if (b) run((t) => (b.textContent = t), parse(b.textContent ?? ''), at, 260, i * 3);
    });
    if (tot) {
      const at = 150 + rows.length * 170 + 80;
      tot.style.animationDelay = `${at}ms`;
      const f = tot.querySelector('.f');
      run((t) => { tot.dataset.t = t; if (f) f.textContent = t; }, parse(tot.dataset.t ?? ''), at, 420, rows.length * 3 + 4);
    }
  }

  private updateGuide(cp: THREE.Vector3): void {
    const r = this.ride;
    const st = this.hasRide ? r.state : 'done';
    if (st === 'waiting' || st === 'boarding') {
      const g = pickupAt(r.from);
      this.guide = { x: g.x, y: g.y, z: g.z, d: Math.hypot(g.x - cp.x, g.z - cp.z), color: STOP_COLOR, drop: false, here: false };
    } else if (st === 'riding') {
      const z = r.to.zone;
      this.guide = { x: z.x, y: z.y, z: z.z, d: Math.hypot(z.x - cp.x, z.z - cp.z), color: STOP_COLOR, drop: true, here: inZoneOf(r.to, cp.x, cp.z, DROP_MARGIN) };
    } else this.guide = null;
  }

  // ---- HUD ------------------------------------------------------------------

  private buildHud(): void {
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="plate money"><span class="amt"></span><span class="shift"></span><span class="tadds"></span></div>
      <div class="plate task"></div>
      <div class="plate offers"></div>
      <div class="tips"></div>
      <div class="plate bubble"><span class="face"></span><span class="lines"><span class="who"></span><span class="txt"></span></span></div>
      <div class="banner"></div>
      <div class="summary"></div>`;
    this.hud.append(...Array.from(wrap.children));
    this.shiftEl = this.hud.querySelector('.shift')!;
    this.taddEl = this.hud.querySelector('.tadds')!;
    this.bannerEl = this.hud.querySelector('.banner')!;
    this.summaryEl = this.hud.querySelector('.summary')!;
    this.moneyEl = this.hud.querySelector('.money .amt')!;
    this.taskEl = this.hud.querySelector('.task')!;
    this.cardsEl = this.hud.querySelector('.offers')!;
    this.bubbleEl = this.hud.querySelector('.bubble')!;
    this.bubbleTxt = this.bubbleEl.querySelector('.txt')!;
    this.bubbleFace = this.bubbleEl.querySelector('.face')!;
    this.bubbleWho = this.bubbleEl.querySelector('.who')!;
    this.tipsEl = this.hud.querySelector('.tips')!;
    this.moneyEl.textContent = money(0);
  }

  /** Shift panel under the money: clock, this shift's earnings, progress toward the three stars. */
  private updateShiftHud(): void {
    const s = this.shift;
    const html = shiftHtml({ free: s.free, arcade: s.arcade, deliveries: s.deliveries, left: Math.ceil(s.left()), last: s.state === 'last', earned: s.earned, goals: SHIFT.stars });
    if (this.shiftEl.dataset.html !== html) {
      this.shiftEl.innerHTML = html;
      this.shiftEl.dataset.html = html;
    }
  }

  /** The offer plate (only rebuilt when a card comes, goes or is taken: the timer bar is a CSS animation): the card,
   *  "Buscando jalón…", or the next ride taken for after this delivery. */
  private renderCards(): void {
    const el = this.cardsEl;
    const c = this.offer, q = this.queued;
    if (!c && !q && this.searchT <= 0) {
      el.classList.remove('show');
      return;
    }
    el.innerHTML = c
      ? offerHtml({ to: c.ride.to.name, css: cardTier(c).css, dist: c.ride.dist, urgency: c.urgency, special: c.special, pickup: Math.hypot(pickupAt(c.ride.from).x - this.carAt.x, pickupAt(c.ride.from).z - this.carAt.z), after: this.hasRide }, OFFER.time)
      : q
        ? offerHtml({ to: q.ride.to.name, css: cardTier(q).css, dist: q.ride.dist, urgency: q.urgency, special: q.special, queued: true }, 0)
        : offerHtml(null, 0);
    el.classList.remove('show');
    void el.offsetWidth; // restart the slide-in and the timer
    el.classList.add('show');
  }

  private updateHud(dt: number): void {
    this.updateShiftHud();
    const html = this.tripHtml();
    if (this.taskEl.dataset.html !== html) {
      this.taskEl.innerHTML = html;
      this.taskEl.dataset.html = html;
      this.taskEl.style.display = html ? '' : 'none';
    }

    // the customer's voice: a fixed "cab radio" bottom-left (user 2026-12-19: the bubble over their head covered the
    // arrow and the road ahead)
    this.bubbleCool -= dt;
    if (this.bubbleT > 0) this.bubbleT -= dt;
    this.bubbleEl.classList.toggle('on', this.bubbleT > 0);
  }

  /** For the pause menu: who you carry or go for ("Llevas a Beto y su oso"), null while choosing. */
  rideInfo(): string | null {
    if (!this.hasRide || this.shiftOver) return null;
    const r = this.ride, who = `${cap(r.name)} y su ${this.cargo.def.n}`;
    // (going for them: only who, what they carry is a surprise until the curb)
    return r.state === 'riding' ? `Llevas a ${who}` : r.state === 'waiting' || r.state === 'boarding' ? `Vas por ${cap(r.name)}` : null;
  }

  /** The trip bar (all its distances from `guide`). */
  private tripHtml(): string {
    const r = this.ride;
    if (!this.hasRide) return '';
    const g = this.guide;
    const pr = this.cargo.def.props, base = { who: r.name, noun: this.cargo.def.n, load: isHeavy(pr) ? 'pesado' as const : isLight(pr) ? 'ligero' as const : null, dist: g?.d ?? 0 };
    if (r.state === 'waiting' || r.state === 'boarding')
      return tripHtml({ kind: 'pick', who: r.name, dist: base.dist, place: r.from.name, boarding: r.state === 'boarding', bonus: r.free ? null : r.pickLeft(), punctual: r.punctual });
    if (r.state === 'riding')
      return tripHtml({
        kind: 'ride', ...base, place: r.to.name, here: !!g?.here, tips: r.tips, free: r.free, mood: r.mood(),
        left: r.timeLeft(), bonus: r.limit * TIME.earlyFrac - r.time, bail: r.bailLeft(),
      });
    return tripHtml({ kind: 'done', bailed: r.state === 'bailing' || (r.state === 'done' && !r.fare) });
  }

  private pools = new Map<string, string[]>();
  /** Generic lines for a moment plus the current item's own lines (cached so no-repeat works). */
  private L(cat: LineCat): string[] {
    const d = this.cargo.def;
    const key = `${d.id}:${cat}:${cat === 'board' ? this.ride.to.name : ''}`;
    let pool = this.pools.get(key);
    if (!pool) {
      const generic = cat === 'board' ? LINES.board(toPlace(this.ride.to)) : (LINES[cat] as string[]);
      pool = [...generic, ...(d.lines[cat] ?? [])];
      this.pools.set(key, pool);
    }
    return pool;
  }

  /** A line in the cab radio with the customer's face for it (`face` also sets the voice: excited / angry). */
  private say(text: string, urgent: boolean, face: Expr = 'normal'): void {
    const angry = face === 'angry', excited = face === 'happy' || face === 'wow';
    const d = this.cargo?.def;
    if (d) text = text.replaceAll('{n}', d.n).replaceAll('{el}', d.el).replaceAll('{El}', cap(d.el));
    if (this.bubbleCool > 0 && !urgent) return;
    this.bubbleTxt.textContent = text;
    this.bubbleFace.textContent = initialOf(this.ride?.name ?? '?');
    this.bubbleFace.dataset.x = String(EXPRS.indexOf(face));
    this.bubbleWho.textContent = this.ride?.name ?? '';
    this.bubbleEl.classList.remove('talk');
    void this.bubbleEl.offsetWidth;
    this.bubbleEl.classList.add('talk');
    this.bubbleT = Math.min(4.5, Math.max(2.2, 1.8 + 0.055 * text.length)); // long lines stay long enough to read
    this.bubbleCool = 1.2;
    this.bubbleEl.classList.toggle('angry', angry);
    this.audio.voice(Math.min(7, 2 + Math.floor(text.length / 5)), angry ? 0.75 : 1, excited || angry);
  }

  /** service: La Chiquita's Buen servicio (+10 % of the tips on a ride with no crash, already in f.total), its own row */
  private payout(f: Fare, service = 0): void {
    this.money += f.total;
    localStorage.setItem(MONEY_KEY, String(this.money));

    const adj: [string, string, string?] =
      f.timeAdj > 0 ? ['Llegaste antes', `+$${f.timeAdj}`, 'good'] : f.timeAdj < 0 ? ['Llegaste tarde', `−$${-f.timeAdj}`, 'bad'] : ['A tiempo', '—'];
    const rows: [string, string, string?][] = [['Pasaje', `$${f.base}`]];
    if (f.punctual) rows.push(['Puntual', `+$${f.punctual}`, 'good']);
    rows.push(adj);
    if (f.tips) rows.push(['Propinas', `+$${f.tips}`, 'good']);
    if (service) rows.push(['Buen servicio', `+$${service}`, 'good']);
    this.receipt(signHtml({ title: '¡Entregado!', rows, label: 'Cobras', total: `$${f.total}` }));

    // coins fly from the passenger to the counter
    const hp = this.pax.headWorld().project(this.camera);
    const sx = (hp.x * 0.5 + 0.5) * innerWidth;
    const sy = (-hp.y * 0.5 + 0.5) * innerHeight;
    const target = this.moneyEl.getBoundingClientRect();
    const n = Math.min(14, Math.max(4, Math.ceil(f.total / 6)));
    const per = f.total / n;
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'fly-coin';
      c.innerHTML = COIN;
      this.hud.appendChild(c);
      const spread = 80;
      const mx = sx + (Math.random() - 0.5) * spread * 2;
      const my = sy - 40 - Math.random() * spread;
      const anim = c.animate(
        [
          { transform: `translate(${sx}px, ${sy}px) scale(0.3)` },
          { transform: `translate(${mx}px, ${my}px) scale(1.15)`, offset: 0.3 },
          { transform: `translate(${target.left + 10}px, ${target.top + 10}px) scale(0.7)` },
        ],
        { duration: 650 + i * 60, delay: i * 45, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' },
      );
      anim.onfinish = () => {
        c.remove();
        // (the plate shows this shift's money: the coins count into it; the wallet is on the start screen and the summary)
        this.shownMoney = Math.min(this.shift.earned, Math.round(this.shownMoney + per));
        if (i === n - 1) this.shownMoney = this.shift.earned;
        this.moneyEl.textContent = money(this.shownMoney);
        this.moneyEl.parentElement!.classList.remove('bump');
        void this.moneyEl.offsetWidth;
        this.moneyEl.parentElement!.classList.add('bump');
        this.audio.coin(i);
      };
    }
  }
}
