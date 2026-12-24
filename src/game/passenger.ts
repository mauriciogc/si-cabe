// The customer: waits on the sidewalk with their item, hops into the cab's passenger seat, rides along, hops out.
// Drawn with people-kit.ts (2026-12-21): one of the 10 named customers (`CHARACTERS`, preferring one who moves the
// ride's item), toy-figure style. Ride logic and timings are unchanged; only the look and the little acting:
//  - waiting: feet exactly on the drawn surface (a tiny top-down height probe of what is really drawn there: the
//    sidewalk, a forecourt, the asphalt), a step back from the kerb, shifted a little when a post / tree / planter /
//    prop / their item would stand in front of them; facing the street and a bit toward the van as it comes; idle
//    (breathing, sway, head, blinking, their own stance); when the van gets close they turn their head and wave 2–3
//    times (some with both arms), then settle again;
//  - riding: seated, scaled to fit under the cab roof (hats included), leaning with the van;
//  - drop-off: land on the sidewalk beside their item, turn to the van and wave goodbye (stomp when angry).
// Animation is cheaper with distance (every 2nd / 4th frame, a low-poly model far away, none past 160 m).
import * as THREE from 'three';
import type { Vec3, VanGeo } from '../sim/car.ts';
import { surfaceY, STREET_TREES, ISLAND_TREES, DECOR, PASSENGER_NAMES } from '../sim/level.ts';
import {
  CHARACTERS, randomPerson, buildPerson, animatePerson, setFace, headWorld, disposePerson,
  type Person, type PersonState, type Recipe, type AnimParams,
} from './people-kit.ts';
import { contactTexture } from './contact.ts';
import { updateWorld } from './looks.ts';

export type PaxMood = 'happy' | 'normal' | 'angry';
export type PaxMode = 'waiting' | 'hop-on' | 'riding' | 'hop-off' | 'celebrate' | 'gone';

const v3 = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z);

const STAND_SCALE = 1.3;
/** Seated: small enough to fit under the cab roof; the top of the head (hat included) stays under SEAT_TOP. */
const SEAT_SCALE = 0.62;
const SEAT_TOP = 0.78;
/** How long the goodbye lasts after landing (s); then they fade. */
const BYE_TIME = 2.6;

export class Spring1 {
  x = 0;
  v = 0;
  step(target: number, k: number, d: number, dt: number) {
    this.v += ((target - this.x) * k - this.v * d) * dt;
    this.x += this.v * dt;
  }
}

// ───────────────────────────── who ─────────────────────────────

let lastChar = '';
const WOMEN = new Set(['chayito', 'lupita', 'valentina', 'lola']);
const WOMEN_NAMES = /^(doña|la )|a$/i;
/** The customer's figure: the named character when the ride's name is theirs (Beto, Lupita, Don Chuy, Toño: the
 *  HUD shows that name), else one of the others whose name the rides don't use, preferring one who moves this item,
 *  matching the name (a 'Doña Mari' is never drawn as Don Pancho); never the same twice in a row. */
function pickRecipe(itemId?: string, name?: string): Recipe {
  const forced = CHARACTERS.find((c) => c.id === Passenger.forceChar);
  if (forced) return (lastChar = forced.id), forced.recipe;
  const own = name ? CHARACTERS.find((c) => c.name === name) : undefined;
  if (own) return (lastChar = own.id), own.recipe;
  let all = CHARACTERS.filter((c) => c.id !== lastChar && !PASSENGER_NAMES.includes(c.name));
  if (name) {
    const woman = WOMEN_NAMES.test(name.trim());
    const same = all.filter((c) => WOMEN.has(c.id) === woman);
    if (same.length) all = same;
  }
  const fit = itemId ? all.filter((c) => c.items.includes(itemId)) : [];
  const pool = fit.length ? fit : all;
  const c = pool[Math.floor(Math.random() * pool.length)];
  if (!c) return randomPerson(Math.floor(Math.random() * 1e6));
  lastChar = c.id;
  return c.recipe;
}

// ───────────────────────────── shared bits ─────────────────────────────

let shadowGeo: THREE.PlaneGeometry | null = null;
let shadowMat: THREE.MeshBasicMaterial | null = null;
function contactShadow(): THREE.Mesh {
  shadowGeo ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  shadowMat ??= new THREE.MeshBasicMaterial({
    map: contactTexture(), transparent: true, opacity: 0.5, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8,
  });
  const m = new THREE.Mesh(shadowGeo, shadowMat);
  m.name = 'pax-contact';
  m.renderOrder = 1;
  // (never culled: its onBeforeRender hands us the renderer for the ground probe)
  m.frustumCulled = false;
  m.onBeforeRender = (r) => (RENDERER = r);
  return m;
}

// ───────────────────────────── ground probe ─────────────────────────────
// What is really drawn under a spot (sidewalk +0.24, forecourt +0.22, asphalt +0.12, terrain, planters, benches…):
// the level's surfaceY() knows only the terrain/decks. A 48×48 top-down render of world heights over 4.8 m, once or
// twice per customer (≈1 ms), tells the walking level and what stands in the way.

let RENDERER: THREE.WebGLRenderer | null = null;
const PN = 48;
const PS = 4.8; // metres across
const P_UP = 1.3; // the probe sees things up to this far above the reference
const P_DOWN = 1.2;
let probeRT: THREE.WebGLRenderTarget | null = null;
let probeMat: THREE.ShaderMaterial | null = null;
const probeCam = new THREE.OrthographicCamera(-PS / 2, PS / 2, PS / 2, -PS / 2, 0.01, P_UP + P_DOWN);
const probeBuf = new Float32Array(PN * PN * 4);

interface Probe {
  x0: number;
  z0: number;
  /** world height per cell (NaN = nothing drawn) */
  h: Float32Array;
}

function heightProbe(scene: THREE.Scene, x: number, yRef: number, z: number, hide: THREE.Object3D[]): Probe | null {
  const r = RENDERER;
  if (!r || !r.capabilities.isWebGL2) return null;
  probeRT ??= new THREE.WebGLRenderTarget(PN, PN, { type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: true });
  probeMat ??= new THREE.ShaderMaterial({
    vertexShader: `varying float vY;
      void main(){ vec4 p = vec4(position, 1.);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        vec4 w = modelMatrix * p; vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying float vY; void main(){ gl_FragColor = vec4(vY, 0., 0., 1.); }`,
    side: THREE.DoubleSide,
  });
  probeCam.position.set(x, yRef + P_UP, z);
  probeCam.up.set(0, 0, -1);
  probeCam.lookAt(x, yRef - 10, z);
  probeCam.updateMatrixWorld();
  // hide what must not count: see-through things (water, markers, glass, the zone curtain), the customer, sprites
  const off: THREE.Object3D[] = [];
  scene.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh && !(o as THREE.Sprite).isSprite) return;
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    const tr = Array.isArray(mat) ? mat.some((q) => q.transparent) : !!mat?.transparent;
    if (tr || (o as THREE.Sprite).isSprite || m.userData.isHull) off.push(o);
  });
  for (const o of hide) if (o.visible) off.push(o);
  for (const o of off) o.visible = false;
  const bg = scene.background, fog = scene.fog, ov = scene.overrideMaterial;
  const au = r.shadowMap.autoUpdate;
  const prevRT = r.getRenderTarget();
  const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
  try {
    scene.background = null;
    scene.fog = null;
    scene.overrideMaterial = probeMat;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(probeRT);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, false);
    updateWorld(scene); // (the game scene's matrices are made by hand, looks.ts)
    r.render(scene, probeCam);
    r.readRenderTargetPixels(probeRT, 0, 0, PN, PN, probeBuf);
  } finally {
    r.setRenderTarget(prevRT);
    r.setClearColor(cc, ca);
    scene.background = bg;
    scene.fog = fog;
    scene.overrideMaterial = ov;
    r.shadowMap.autoUpdate = au;
    for (const o of off) o.visible = true;
  }
  // pixel (i, j): i along +x, j along… the camera's up is −z, so row 0 (bottom of the image) is +z
  const h = new Float32Array(PN * PN);
  for (let j = 0; j < PN; j++)
    for (let i = 0; i < PN; i++) {
      const k = (j * PN + i) * 4;
      h[(PN - 1 - j) * PN + i] = probeBuf[k + 3] > 0.5 ? probeBuf[k] : NaN;
    }
  return { x0: x - PS / 2, z0: z - PS / 2, h };
}
const cellOf = (p: Probe, x: number, z: number) => {
  const i = Math.floor(((x - p.x0) / PS) * PN), j = Math.floor(((z - p.z0) / PS) * PN);
  return i < 0 || j < 0 || i >= PN || j >= PN ? -1 : j * PN + i;
};

/** Height of what is drawn under a footprint of radius r at (x, z): the 60th percentile of the probed cells near
 *  yRef, so a kerb under part of it counts as sidewalk and a bench corner doesn't lift it. */
function heightAt(p: Probe, x: number, z: number, r: number, yRef: number): number | null {
  const v: number[] = [];
  const cell = PS / PN, R = Math.min(r, PS / 2 - cell);
  for (let dz = -R; dz <= R + 1e-6; dz += cell)
    for (let dx = -R; dx <= R + 1e-6; dx += cell) {
      if (dx * dx + dz * dz > R * R) continue;
      const k = cellOf(p, x + dx, z + dz);
      const h = k < 0 ? NaN : p.h[k];
      if (h === h && h > yRef - 0.5 && h < yRef + 0.6) v.push(h);
    }
  if (v.length < 4) return null;
  v.sort((a, b) => a - b);
  return v[Math.floor(v.length * 0.6)];
}

/** What is really drawn under (x, z) (the sidewalk, not the terrain surfaceY knows under it); null when the probe
 *  can't run yet. */
export function drawnGroundAt(scene: THREE.Scene, x: number, z: number, r: number, hide: THREE.Object3D[]): number | null {
  const y0 = surfaceY(x, z);
  const pr = heightProbe(scene, x, y0, z, hide);
  return pr ? heightAt(pr, x, z, r, y0) : null;
}

/** Point obstacles near a spot that the probe can't see from above (tall thin things: trees, lamp/light poles,
 *  instanced street props of any height). */
function obstaclesNear(scene: THREE.Scene, x: number, z: number, R: number, skip: THREE.Object3D[]): { x: number; z: number; r: number }[] {
  const out: { x: number; z: number; r: number }[] = [];
  for (const list of [STREET_TREES, ISLAND_TREES, DECOR])
    for (const b of list) {
      if (b.look !== 'tree' && b.look !== 'palm') continue;
      if (Math.abs(b.x - x) < R && Math.abs(b.z - z) < R) out.push({ x: b.x, z: b.z, r: 0.45 });
    }
  const m4 = new THREE.Matrix4(), p = new THREE.Vector3();
  scene.traverseVisible((o) => {
    const im = o as THREE.InstancedMesh;
    if (!im.isInstancedMesh || im.userData.isHull || skip.includes(o)) return;
    im.updateWorldMatrix(true, false);
    for (let k = 0; k < im.count; k++) {
      im.getMatrixAt(k, m4);
      p.setFromMatrixPosition(m4).applyMatrix4(im.matrixWorld);
      if (Math.abs(p.x - x) < R && Math.abs(p.z - z) < R) out.push({ x: p.x, z: p.z, r: 0.3 });
    }
  });
  return out;
}

interface Placement {
  x: number;
  y: number;
  z: number;
}
/** Best place to stand near (x, z): on the walking level, flat, off the kerb, clear of obstacles and the item, not
 *  hidden behind something seen from the street; small shifts only. */
function placeOn(p: Probe, x: number, z: number, yGuess: number, toStreet: THREE.Vector2, along: THREE.Vector2,
  obst: { x: number; z: number; r: number }[], item: { x: number; z: number; r: number } | null, maxShift: number): Placement | null {
  const H = p.h;
  // walking level: the highest well-populated level within reach (a sidewalk beats the asphalt next to it)
  const near: number[] = [];
  for (let k = 0; k < H.length; k++) {
    const v = H[k];
    if (v === v && v > yGuess - 0.5 && v < yGuess + 0.5) near.push(v);
  }
  if (near.length < 40) return null;
  near.sort((a, b) => a - b);
  // the top cluster that covers at least 15 % of the probe
  let level = near[Math.floor(near.length / 2)];
  for (let q = near.length - 1; q > 0; q--) {
    const v = near[q];
    let c = 0;
    for (let k = q; k >= 0 && near[k] > v - 0.04; k--) c++;
    if (c > H.length * 0.15) {
      level = v;
      break;
    }
  }
  const cell = PS / PN;
  const sample = (cx: number, cz: number, r: number): { ok: boolean; h: number; flat: number } => {
    let mn = Infinity, mx = -Infinity, sum = 0, n = 0;
    for (let dz = -r; dz <= r + 1e-6; dz += cell)
      for (let dx = -r; dx <= r + 1e-6; dx += cell) {
        if (dx * dx + dz * dz > r * r) continue;
        const k = cellOf(p, cx + dx, cz + dz);
        if (k < 0) return { ok: false, h: 0, flat: 9 };
        const v = H[k];
        if (v !== v) return { ok: false, h: 0, flat: 9 };
        mn = Math.min(mn, v);
        mx = Math.max(mx, v);
        sum += v;
        n++;
      }
    return { ok: n > 0, h: sum / Math.max(1, n), flat: mx - mn };
  };
  // distance to the kerb edge (the nearest cell clearly lower than the level) and to raised things
  const clearance = (cx: number, cz: number, lower: boolean): number => {
    let best = 9;
    for (let j = 0; j < PN; j++)
      for (let i = 0; i < PN; i++) {
        const v = H[j * PN + i];
        if (v !== v) continue;
        const hit = lower ? v < level - 0.06 : v > level + 0.12;
        if (!hit) continue;
        const wx = p.x0 + (i + 0.5) * cell, wz = p.z0 + (j + 0.5) * cell;
        best = Math.min(best, Math.hypot(wx - cx, wz - cz));
      }
    return best;
  };
  let bestS = Infinity, best: Placement | null = null;
  for (const t of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6])
    for (const n of [0, -0.35, -0.7, 0.3]) {
      // n < 0: a step back from the street
      const cx = x + along.x * t + toStreet.x * n, cz = z + along.y * t + toStreet.y * n;
      const shift = Math.hypot(t, n);
      if (shift > maxShift) continue;
      const s = sample(cx, cz, 0.3);
      if (!s.ok || s.flat > 0.07 || Math.abs(s.h - level) > 0.06) continue;
      let score = shift * 1.0;
      const kerb = clearance(cx, cz, true);
      if (kerb < 0.7) score += (0.7 - kerb) * 4;
      const raised = clearance(cx, cz, false);
      if (raised < 0.55) score += (0.55 - raised) * 8;
      for (const o of obst) {
        const dx = o.x - cx, dz = o.z - cz;
        const d = Math.hypot(dx, dz) - o.r;
        if (d < 0.5) score += (0.5 - d) * 10;
        // in front of them, seen from the street
        const fwd = dx * toStreet.x + dz * toStreet.y, side = Math.abs(dx * along.x + dz * along.y);
        if (fwd > 0 && fwd < 3.5 && side < 0.55 + o.r) score += 2.5;
      }
      if (item) {
        const d = Math.hypot(item.x - cx, item.z - cz) - item.r;
        if (d < 0.6) score += (0.6 - d) * 6;
        const fwd = (item.x - cx) * toStreet.x + (item.z - cz) * toStreet.y, side = Math.abs((item.x - cx) * along.x + (item.z - cz) * along.y);
        if (fwd > 0.2 && side < item.r + 0.3) score += 3;
      }
      if (score < bestS) (bestS = score), (best = { x: cx, y: s.h, z: cz });
    }
  return best;
}

// ───────────────────────────── the customer ─────────────────────────────

export class Passenger {
  /** Dev/QA: the next customers are this character (`CHARACTERS` id), null = pick by the item. */
  static forceChar: string | null = null;
  readonly group = new THREE.Group();
  mode: PaxMode = 'waiting';
  modeT = 0;
  hopDuration = 0.6;
  /** 0..1 how open the mouth is (set by reactions). */
  scream = 0;
  private squint = 0;
  mood: PaxMood = 'normal';
  /** No longer waiting for you (someone else got the ride): stands there, no waving. */
  calm = false;

  private near: Person;
  private far: Person;
  private shadow: THREE.Mesh;
  private spot = new THREE.Vector3();
  private hopFromHip = new THREE.Vector3();
  private seatWorld = new THREE.Vector3();
  private headBob = new Spring1();
  private leanX = new Spring1(); // sideways lean in the seat
  private leanZ = new Spring1(); // forward/back lean in the seat
  private yaw = new Spring1(); // standing: which way they face
  private lastVel = new THREE.Vector3();
  private scene: THREE.Scene;
  private t = 0;
  private pop = 0; // spawn/despawn scale
  private size = STAND_SCALE;
  private seatScale: number;
  private dodge = new THREE.Vector3(); // current hop aside
  private dodgeTo = new THREE.Vector3();
  private dodgeT = 0;
  // the street they wait by, their item, the ground probe
  private road: { x: number; z: number } | null = null;
  private item: { x: number; z: number; r: number } | null = null;
  private probed = 0; // 0 none, 1 far probe, 2 near probe
  private groundY = 0;
  // waving at the van
  private waveT = 0;
  private waveCool = 0;
  private wasNear = false;
  private animAcc = 0;
  private animN = 0;
  private look = new THREE.Vector3();
  private params: AnimParams = {};
  // scratch
  private _v = new THREE.Vector3();
  private _w = new THREE.Vector3();
  private _q = new THREE.Quaternion();
  private _m = new THREE.Matrix4();

  constructor(scene: THREE.Scene, itemId?: string, name?: string) {
    this.scene = scene;
    const rc = pickRecipe(itemId, name);
    this.near = buildPerson(rc, 0);
    this.far = buildPerson(rc, 2);
    this.far.root.visible = false;
    this.group.add(this.near.root, this.far.root);
    this.group.name = 'passenger';
    // the top of the head / hat must stay under the cab roof
    this.seatScale = Math.min(SEAT_SCALE, SEAT_TOP / this.near.headTop);
    this.yaw.x = Math.random() * Math.PI * 2;
    this.shadow = contactShadow();
    scene.add(this.group, this.shadow);
  }

  /** Who they are (the people-kit recipe: their portrait is drawn from it). */
  get recipe(): Recipe {
    return this.near.recipe;
  }

  headWorld(): THREE.Vector3 {
    return headWorld(this.near, new THREE.Vector3());
  }

  /** Waiting at (x, z). `road` = the street point they face, `item` = where their item stands (radius r). */
  setWaiting(x: number, z: number, road?: { x: number; z: number }, item?: { x: number; z: number; r: number }): void {
    this.mode = 'waiting';
    this.modeT = 0;
    this.groundY = surfaceY(x, z);
    this.spot.set(x, this.groundY, z);
    this.road = road ?? null;
    this.item = item ?? null;
    this.probed = 0;
    this.pop = 0;
    if (road) this.yaw.x = Math.atan2(road.x - x, road.z - z);
  }

  hopOn(delay = 0): void {
    this.hopDuration = 0.6;
    this.mode = 'hop-on';
    this.modeT = -delay;
    this.hopFromHip.set(this.spot.x, this.spot.y + this.hipUp(STAND_SCALE), this.spot.z);
  }

  hopOff(x: number, z: number, duration = 0.6): void {
    this.hopDuration = duration;
    this.mode = 'hop-off';
    this.modeT = 0;
    this.hopFromHip.copy(this.seatWorld);
    this.groundY = surfaceY(x, z);
    this.spot.set(x, this.groundY, z);
    // land on what is really drawn there (the sidewalk, not into it); only a small shift
    const pr = heightProbe(this.scene, x, this.groundY, z, [this.group, this.shadow]);
    if (pr) {
      const pl = placeOn(pr, x, z, this.groundY, new THREE.Vector2(0, 1), new THREE.Vector2(1, 0), [], null, 0.8);
      const y = pl ? null : heightAt(pr, x, z, 0.3, this.groundY);
      if (pl) this.spot.set(pl.x, pl.y, pl.z);
      else if (y !== null) this.spot.y = y;
    }
  }

  /** React to a crash: jolt in the seat, squint. */
  bump(strength: number, localDir: THREE.Vector3): void {
    if (this.mode !== 'riding') return;
    this.leanX.v += localDir.x * (2 + strength * 6);
    this.leanZ.v += localDir.z * (2 + strength * 6);
    this.headBob.v += 4 + strength * 8;
    this.squint = 0.6;
    this.scream = Math.max(this.scream, 0.7);
  }

  private hipUp(size: number): number {
    return this.near.hipHeight * size;
  }

  /** Probe the drawn ground round the waiting spot and settle there (once from afar, once up close). */
  private settle(stage: 1 | 2): void {
    const x = this.spot.x, z = this.spot.z;
    const hide = [this.group, this.shadow];
    const pr = heightProbe(this.scene, x, this.groundY, z, hide);
    this.probed = stage;
    if (!pr) return;
    const toStreet = new THREE.Vector2(0, 1);
    if (this.road) toStreet.set(this.road.x - x, this.road.z - z);
    if (toStreet.lengthSq() < 1e-4) toStreet.set(0, 1);
    toStreet.normalize();
    const along = new THREE.Vector2(-toStreet.y, toStreet.x);
    const obst = obstaclesNear(this.scene, x, z, 3.2, []);
    const pl = placeOn(pr, x, z, this.groundY, toStreet, along, obst, this.item, stage === 1 ? 1.7 : 0.45);
    // up close, only small corrections (never a visible jump sideways)
    if (pl && (stage === 1 || Math.hypot(pl.x - x, pl.z - z) <= 0.45)) this.spot.set(pl.x, pl.y, pl.z);
    else {
      // no better place: stay, but on what is drawn here (they stood on the terrain, 0.24 m down in the sidewalk,
      // which hid their shins: user 2026-12-21, "se ve cortado en el piso")
      const y = heightAt(pr, x, z, 0.3, this.groundY);
      if (y !== null) this.spot.y = y;
    }
  }

  /** `geo`: the van they ride in (its passenger seat). */
  update(dt: number, carRoot: THREE.Object3D, carVel: Vec3, airborne: boolean, geo: VanGeo): void {
    this.t += dt;
    this.modeT += dt;
    const carFwd = this._w.set(0, 0, 1).applyQuaternion(carRoot.quaternion).clone();
    this.seatWorld.copy(carRoot.localToWorld(v3(geo.seat)));
    const sdt = Math.min(dt, 1 / 30);
    const cp = carRoot.position;
    const dist = Math.hypot(this.spot.x - cp.x, this.spot.z - cp.z);

    const hip = new THREE.Vector3();
    let yAxis = new THREE.Vector3(0, 1, 0);
    const facing = carFwd.clone();
    let sizeTarget = STAND_SCALE;
    let state: PersonState = 'wait';
    const P = this.params;
    P.look = undefined;
    P.air = false;
    P.lean = 0;
    P.pitch = 0;
    P.both = this.near.recipe.bothArms;
    P.since = 1;
    let mouth = 0;
    let mood: PaxMood = 'normal';
    let onGround = false;
    let standYaw: number | null = null;

    switch (this.mode) {
      case 'waiting': {
        this.pop = Math.min(1, this.pop + dt * 3);
        if (this.probed < 1 && dist < 130) this.settle(1);
        else if (this.probed < 2 && dist < 45) this.settle(2);
        // the van coming at them fast: hop out of the way, then come back
        const away = new THREE.Vector3(this.spot.x - cp.x, 0, this.spot.z - cp.z);
        const speed = Math.hypot(carVel.x, carVel.z);
        if (away.length() < 7 && speed > 6) {
          this.dodgeTo.copy(away.normalize().multiplyScalar(2.8));
          this.dodgeT = 1.4;
          this.scream = Math.max(this.scream, 0.8);
        }
        this.dodgeT -= dt;
        if (this.dodgeT <= 0) this.dodgeTo.set(0, 0, 0);
        const before = this.dodge.clone();
        this.dodge.lerp(this.dodgeTo, 1 - Math.exp(-(this.dodgeT > 0 ? 14 : 3) * dt));
        const moving = before.distanceTo(this.dodge) / Math.max(dt, 1e-3);
        const hop = moving > 1.5 ? Math.min(0.5, moving * 0.06) : 0;
        hip.set(this.spot.x + this.dodge.x, this.spot.y + this.hipUp(STAND_SCALE) + hop, this.spot.z + this.dodge.z);
        onGround = hop < 0.02;
        // face the street, a little toward the van as it comes
        let yaw = this.road ? Math.atan2(this.road.x - this.spot.x, this.road.z - this.spot.z) : this.yaw.x;
        const vanYaw = Math.atan2(cp.x - hip.x, cp.z - hip.z);
        if (dist < 90) yaw += wrap(vanYaw - yaw) * (dist < 25 ? 0.4 : 0.18);
        standYaw = yaw;
        if (dist < 70) P.look = this.look.set(cp.x, cp.y + 1.2, cp.z);
        // wave when the van comes near (2–3 waves), then settle; again now and then while it stays close
        const isNear = dist < 42 && !this.calm;
        this.waveCool -= dt;
        if (isNear && (!this.wasNear || this.waveCool <= 0) && this.waveT <= 0) {
          this.waveT = 1.6 + Math.random() * 0.7;
          this.waveCool = this.waveT + 4 + Math.random() * 3;
        }
        this.wasNear = isNear;
        if (this.waveT > 0) {
          this.waveT -= dt;
          state = 'hail';
          P.since = this.modeT > 0 ? Math.min(1, 2.3 - this.waveT) : 1;
          mouth = 0.45;
        }
        if (this.dodgeT > 0 && moving > 1) (state = 'celebrate'), (mouth = 1);
        if (this.calm) mouth = 0;
        break;
      }
      case 'hop-on':
      case 'hop-off': {
        if (this.modeT < 0) {
          // waiting for the item to be loaded first: both arms up, ready
          hip.set(this.spot.x, this.spot.y + this.hipUp(STAND_SCALE), this.spot.z);
          standYaw = Math.atan2(this.seatWorld.x - hip.x, this.seatWorld.z - hip.z);
          state = 'hail';
          P.both = true;
          mouth = 0.5;
          onGround = true;
          break;
        }
        const k = Math.min(1, this.modeT / this.hopDuration);
        const toSeat = this.mode === 'hop-on';
        const end = toSeat ? this.seatWorld : new THREE.Vector3(this.spot.x, this.spot.y + this.hipUp(STAND_SCALE), this.spot.z);
        hip.lerpVectors(this.hopFromHip, end, k);
        hip.y += Math.sin(k * Math.PI) * 2.4;
        const dir = end.clone().sub(this.hopFromHip).setY(0).normalize();
        const flip = k * Math.PI * 2;
        yAxis = new THREE.Vector3(0, Math.cos(flip), 0).addScaledVector(dir, Math.sin(flip)).normalize();
        facing.copy(dir);
        sizeTarget = toSeat ? STAND_SCALE + (this.seatScale - STAND_SCALE) * k : this.seatScale + (STAND_SCALE - this.seatScale) * k;
        this.size = sizeTarget;
        state = 'ride';
        P.air = true;
        mouth = 1;
        if (k >= 1) {
          this.mode = toSeat ? 'riding' : 'celebrate';
          this.modeT = 0;
          if (toSeat) this.headBob.v -= 5; // plop into the seat
          else this.yaw.x = Math.atan2(this.seatWorld.x - this.spot.x, this.seatWorld.z - this.spot.z);
        }
        break;
      }
      case 'riding': {
        sizeTarget = this.seatScale;
        hip.copy(this.seatWorld);
        // lean against the car's acceleration, in car space
        const vel = v3(carVel);
        const acc = vel.clone().sub(this.lastVel).divideScalar(Math.max(dt, 1e-3));
        this.lastVel.copy(vel);
        const inv = carRoot.quaternion.clone().invert();
        const la = airborne ? new THREE.Vector3() : acc.applyQuaternion(inv);
        this.leanX.step(THREE.MathUtils.clamp(-la.x * 0.02, -0.6, 0.6), 70, 5, sdt);
        this.leanZ.step(THREE.MathUtils.clamp(-la.z * 0.015, -0.5, 0.5), 70, 5, sdt);
        const local = new THREE.Vector3(Math.sin(this.leanX.x) * 0.6, 1, Math.sin(this.leanZ.x) * 0.6).normalize();
        yAxis = local.applyQuaternion(carRoot.quaternion);
        state = 'ride';
        P.lean = -this.leanX.x * 0.8;
        P.pitch = this.leanZ.x * 0.6;
        P.air = airborne;
        if (airborne) mouth = 1; // wheee
        break;
      }
      case 'celebrate': {
        const k = this.modeT;
        const toVan = Math.atan2(cp.x - this.spot.x, cp.z - this.spot.z);
        standYaw = toVan;
        P.look = this.look.set(cp.x, cp.y + 1.2, cp.z);
        let lift = 0;
        if (this.mood === 'angry') {
          // stomp in place, facing the van, hands on the hips
          lift = Math.abs(Math.sin(k * 11)) * 0.12 * Math.max(0, 1 - k / 1.6);
          state = 'upset';
          mouth = 0.4;
          mood = 'angry';
        } else {
          // a happy hop on landing, then a goodbye wave
          if (this.mood === 'happy' && k < 0.7) {
            lift = Math.abs(Math.sin(k * 8)) * 0.35 * Math.max(0, 1 - k / 0.7);
            state = 'celebrate';
            mouth = 1;
          } else {
            state = 'bye';
            P.both = this.mood === 'happy' && this.near.recipe.bothArms;
            P.since = Math.min(1, (k - (this.mood === 'happy' ? 0.7 : 0.1)) / 0.25);
            mouth = this.mood === 'happy' ? 0.6 : 0.3;
          }
          mood = this.mood;
        }
        hip.set(this.spot.x, this.spot.y + this.hipUp(STAND_SCALE) + lift, this.spot.z);
        onGround = lift < 0.03;
        if (k > BYE_TIME - 0.3) this.pop = Math.max(0, this.pop - dt * 4);
        if (k > BYE_TIME) this.mode = 'gone';
        break;
      }
      case 'gone':
        this.group.visible = false;
        this.shadow.visible = false;
        return;
    }
    if (this.mode === 'riding' || this.mode === 'hop-on' || this.mode === 'hop-off') mood = this.mood === 'angry' ? 'angry' : this.mood;
    this.group.visible = true;
    if (this.mode !== 'hop-on' && this.mode !== 'hop-off') this.size += (sizeTarget - this.size) * Math.min(1, dt * 10);

    // standing: turn smoothly toward standYaw
    if (standYaw !== null) {
      const target = this.yaw.x + wrap(standYaw - this.yaw.x);
      this.yaw.step(target, 40, 11, sdt);
      facing.set(Math.sin(this.yaw.x), 0, Math.cos(this.yaw.x));
    }

    // pose: group at hip, Y along yAxis, Z toward facing
    let zAxis = facing.clone().addScaledVector(yAxis, -facing.dot(yAxis));
    if (zAxis.lengthSq() < 1e-4) zAxis = carFwd.clone();
    zAxis.normalize();
    const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis);
    this.group.position.copy(hip);
    this.group.quaternion.setFromRotationMatrix(this._m.makeBasis(xAxis, yAxis, zAxis));
    this.group.scale.setScalar(this.pop * this.size);
    this.headBob.step(0, 90, 6, sdt);

    // contact shadow on the ground under them (standing only)
    const shadowOn = onGround && this.pop > 0.05;
    this.shadow.visible = shadowOn || this.mode === 'waiting';
    if (this.shadow.visible) {
      const s = this.pop * this.size;
      const up = Math.max(0, hip.y - (this.spot.y + this.hipUp(this.size)));
      const k = Math.max(0, 1 - up * 1.5);
      this.shadow.position.set(hip.x, this.spot.y + 0.015, hip.z);
      this.shadow.rotation.y = this.yaw.x;
      this.shadow.scale.set(0.95 * s * (0.6 + 0.4 * k), 1, 0.8 * s * (0.6 + 0.4 * k));
      this.shadow.visible = k > 0.02 && this.mode !== 'riding';
    }

    // level of detail + animation rate by distance (the camera sits behind the van)
    const useFar = dist > 80 && this.mode !== 'riding';
    this.near.root.visible = !useFar;
    this.far.root.visible = useFar;
    const every = this.mode === 'riding' || dist < 35 ? 1 : dist < 80 ? 2 : dist < 160 ? 4 : 0;
    this.animAcc += dt;
    this.animN++;
    if (every && this.animN % every === 0) {
      const person = useFar ? this.far : this.near;
      animatePerson(person, state, this.t, this.animAcc, P);
      this.animAcc = 0;
      // a little plop when they land in the seat
      person.neck.rotation.x += this.headBob.x * 0.4;
    }

    // face: mood, open mouth (scream), squint
    this.scream = Math.max(0, this.scream - dt * 1.5);
    this.squint = Math.max(0, this.squint - dt);
    const open = Math.max(mouth, this.scream);
    setFace(this.near, mood, open, this.squint);
  }

  dispose(): void {
    this.scene.remove(this.group, this.shadow);
    disposePerson(this.near);
    disposePerson(this.far);
  }
}

function wrap(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
