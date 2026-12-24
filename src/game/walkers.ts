// Townsfolk (2026-12-21, user: "personas que van a estar caminando", 10 named + more for variety): people who just
// live in the city. No mission markers, never ask for a ride. They walk the sidewalks (along each block's outline,
// at the drawn sidewalk's height), the piers and boardwalks, the parks' paths and Plaza Marea's passage; stop at shop
// windows, cross only at the zebras (waiting at the kerb while a car comes; the traffic waits for whoever is on one),
// sit on free benches, wave and chat when two meet, Paco takes photos (of the van too), Mar jogs, Vero hurries.
// The van coming fast makes them hop aside; one that gets hit tumbles (comic, no physics: Rapier is untouched) and
// walks back. A pool of `count` lives around the camera, each kind likelier in its own place (Memo at the piers,
// Cata by the markets…); they appear and go only out of sight (or far off). Drawn by walker-kit.ts.
import * as THREE from 'three';
import {
  MASSES, PARK_PATHS, PLAYA_WALKS, ROADS, SPOTS, BLOCKS, DECOR, STREET_TREES, ISLAND_TREES, LOOKOUT_DRESS, MALL_INFO, TOP_PLAZAS, PLAZA_DRESS,
  streetEdge, groundY, surfaceY, sidewalkOf, propRadius, PROP_SIZE, type DynamicProp, type P2,
} from '../sim/level.ts';
import { markPlan, inPolygon } from '../sim/marks.ts';
import { contactGeometry, contactMaterial } from './contact.ts';
import { WALKER_KINDS, HIP_Y, WalkerDraw, newPose, poseLimbs, type Act, type WalkerPose } from './walker-kit.ts';
import type { Traffic } from './traffic.ts';

const MAX = 64;
/** Drawn a little over life size, like the customers (passenger.ts 1.3×) and the street props (1.35×): at 1× they
 *  read as dolls next to the doors. */
const TOWN_S = 1.15;
/** Near figure (face, extras, ink) within this, the far one out to FAR_CULL; nobody drawn past it. */
const NEAR_LOD = 50, FAR_CULL = 175;
/** Spawned this far from the camera (never in view closer than SPAWN_HIDDEN), removed past DROP out of view. */
const SPAWN_MIN = 22, SPAWN_MAX = 160, SPAWN_HIDDEN = 120, DROP = 195, DROP_ALWAYS = 260;
/** Sidewalks are built for blocks within this of the camera (lazily, a few a frame). */
const BUILD_R = 230;

// habitats (path tags) and how much each kind likes them
const T_PARK = 1, T_MALECON = 2, T_PIER = 4, T_MALL = 8, T_CENTRO = 16, T_MARKET = 32, T_LOOKOUT = 64, T_HEALTH = 128, T_SCHOOL = 256, T_BEACH = 512, T_GARDEN = 1024;
const LIKES: Record<string, [number, [number, number][]]> = {
  mar: [0.3, [[T_PARK, 9], [T_MALECON, 4], [T_BEACH, 7]]],
  memo: [0.12, [[T_PIER, 16]]],
  ines: [0.45, [[T_MALL, 12]]],
  rafa: [0.7, [[T_CENTRO, 5]]],
  cata: [0.3, [[T_MARKET, 14]]],
  paco: [0.22, [[T_LOOKOUT, 18], [T_BEACH, 2], [T_PIER, 2]]],
  vero: [0.25, [[T_HEALTH, 14]]],
  dani: [0.3, [[T_SCHOOL, 16], [T_PARK, 2]]],
  sol: [0.25, [[T_BEACH, 14], [T_MALECON, 2]]],
  luis: [0.22, [[T_GARDEN, 16]]],
  chema: [0.85, [[T_PARK, 1.5]]],
  lili: [0.4, [[T_PARK, 3], [T_PIER, 2], [T_BEACH, 2]]],
};
/** How often (mean s) a kind stops at a shop window / for a photo; chance to sit on a bench it passes. */
const STOP_EVERY: Record<string, number> = { ines: 14, paco: 12, cata: 25, chema: 30, sol: 30, lili: 35, memo: 40, rafa: 50, luis: 60, dani: 60 };
const SITS: Record<string, number> = { chema: 0.7, cata: 0.6, memo: 0.5, sol: 0.5, ines: 0.35, paco: 0.35, lili: 0.3, rafa: 0.25, luis: 0.15, dani: 0.25 };

type PathKind = 'walk' | 'pier' | 'park' | 'mall';
interface Path {
  kind: PathKind;
  pts: P2[];
  ys: number[];
  /** sideways unit vector per point (a sidewalk: out of the block, toward the street) */
  ns: P2[];
  cum: number[];
  len: number;
  closed: boolean;
  /** how far either side of its line one may walk */
  room: number;
  /** pier / mall: the two walking lines' offsets */
  lane: number;
  tags: number;
  weights: number[];
  /** the block whose sidewalk it is (-1: a pier, path…) */
  mass: number;
  x0: number; z0: number; x1: number; z1: number;
}
interface Zebra { cx: number; cz: number; nx: number; nz: number; hw: number }
interface Bench { x: number; z: number; yaw: number; seat: number; body: DynamicProp['body']; used: (Walker | null)[] }
interface Obstacle { x: number; z: number; r: number }

type Plan = 'path' | 'toZebra' | 'wait' | 'cross' | 'toBench' | 'sit' | 'back' | 'fly';
interface Walker {
  kind: number;
  look: number;
  size: number;
  path: Path;
  s: number;
  dir: 1 | -1;
  lat: number;
  /** the side of its line it keeps to (a lane: which one) */
  pref: number;
  plan: Plan;
  act: Act;
  /** time left in the current act (stops) / plan step */
  t: number;
  phase: number;
  clock: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** a free leg: from / to (zebra, bench, back to the path) */
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  legT: number;
  legLen: number;
  zebra: Zebra | null;
  zebraEnd: number;
  bench: Bench | null;
  slot: number;
  /** hop aside from the van: current offset and where it eases to */
  ox: number;
  oz: number;
  gx: number;
  gz: number;
  dodgeT: number;
  hop: number;
  /** a tumble: velocity, spin axis, angle */
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  ax: number;
  az: number;
  nextStop: number;
  greetCool: number;
  zebraCool: number;
  benchCool: number;
  face: number | null;
  pop: number;
  far: boolean;
  pose: WalkerPose;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const cellKey = (x: number, z: number, c: number) => Math.floor(x / c) * 73856093 + Math.floor(z / c) * 19349663;

export class Walkers {
  /** People kept around the camera. */
  count = 46;
  private draw: WalkerDraw;
  private shade: THREE.InstancedMesh;
  private flat = new THREE.Object3D();
  private ws: Walker[] = [];
  private paths: Path[] = [];
  /** path index per 40 m cell (paths that pass through it) */
  private pathGrid = new Map<number, Path[]>();
  private massBuilt: Uint8Array;
  private massBox: Float32Array;
  private massQueue: number[] = [];
  private zebras = new Map<number, Zebra[]>();
  private benches = new Map<number, Bench[]>();
  private obstacles = new Map<number, Obstacle[]>();
  /** spawn candidates near the camera, refreshed when it moves */
  private near: Path[] = [];
  private nearAt = { x: Infinity, z: Infinity };
  private frustum = new THREE.Frustum();
  private pv = new THREE.Matrix4();
  private sphere = new THREE.Sphere(new THREE.Vector3(), 1.3);
  private cam = new THREE.Vector3();
  private social = 0;
  private q = new THREE.Quaternion();
  private axis = new THREE.Vector3();
  private peds: { x: number; z: number }[] = [];
  private spotTags: { x: number; z: number; tag: number }[] = [];

  private traffic: Traffic | null;
  constructor(scene: THREE.Scene, props: DynamicProp[], traffic: Traffic | null) {
    this.traffic = traffic;
    this.draw = new WalkerDraw(scene, MAX);
    this.shade = new THREE.InstancedMesh(contactGeometry(0.8, 0.7), contactMaterial(0.42), MAX);
    this.shade.renderOrder = -1;
    this.shade.frustumCulled = false;
    this.shade.count = 0;
    this.shade.userData.noLooks = true;
    scene.add(this.shade);
    if (traffic) traffic.peds = this.peds;

    // places that draw a kind (by the place's name or its business)
    for (const s of SPOTS) {
      const n = `${s.name} ${s.biz?.type ?? ''}`;
      const tag = /Mercado|Tianguis/.test(n) ? T_MARKET : /Hospital|Clínica|Farmacia/.test(n) ? T_HEALTH : /Escuela|Primaria|Secundaria|Prepa|Guardería|Kínder/.test(n) ? T_SCHOOL : /Vivero|Florería/.test(n) ? T_GARDEN : 0;
      if (tag) this.spotTags.push({ x: s.x, z: s.z, tag });
    }
    // blocks: boxes only, their sidewalks built when the camera comes near
    this.massBuilt = new Uint8Array(MASSES.length);
    this.massBox = new Float32Array(MASSES.length * 4);
    MASSES.forEach((m, i) => {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const p of m.loops[0]) (x0 = Math.min(x0, p.x)), (z0 = Math.min(z0, p.z)), (x1 = Math.max(x1, p.x)), (z1 = Math.max(z1, p.z));
      this.massBox.set([x0, z0, x1, z1], i * 4);
    });
    // piers, boardwalks, the mall's passage and the parks' paths: cheap, all now
    for (const r of ROADS) {
      const mall = r.floor === 'mall';
      if (!mall && (r.kind !== 'pier' || r.deck?.bare)) continue;
      const lane = mall ? r.w / 2 - 2 : r.w >= 50 ? 15 : r.w >= 40 ? r.w / 2 - 4.5 : r.w / 2 - 3;
      const tags = mall ? T_MALL : /Muelle (Uno|Dos|Tres|Grande|del Estadio)|Rueda/.test(r.name) ? T_PIER : /Mirador del Mar|Paseo del Faro/.test(r.name) ? T_LOOKOUT : T_BEACH;
      this.addPath(mall ? 'mall' : 'pier', r.dense, r.prof.map((y) => y + (mall ? 0.14 : 0)), null, false, 1.2, lane, tags);
    }
    for (const p of PARK_PATHS) this.addPath('park', p.pts, p.pts.map((q) => groundY(q.x, q.z) + 0.06), null, false, Math.max(0.2, p.w / 2 - 0.5), 0, T_PARK);
    // (2026-12-23, pending list: nobody walked Plaza Marea's plaza nor the hilltops) the plaza's path along its grass
    // strip, and a loop round each top's monument, just outside its foot (only where it stays on the plaza)
    for (const d of PLAZA_DRESS) if (d.kind === 'path' && d.pts && d.pts.length > 1) this.addPath('park', d.pts, d.pts.map((q) => groundY(q.x, q.z) + 0.06), null, false, 1.2, 0, T_MALL);
    for (const t of TOP_PLAZAS) {
      const r = t.hole + 2.5, n = Math.max(12, Math.round((2 * Math.PI * r) / 2));
      const ring = Array.from({ length: n }, (_, i) => ({ x: t.c.x + Math.cos((i / n) * 2 * Math.PI) * r, z: t.c.z + Math.sin((i / n) * 2 * Math.PI) * r }));
      if (ring.every((q) => inPolygon(q, t.poly))) this.addPath('park', ring, ring.map((q) => surfaceY(q.x, q.z) + 0.06), null, true, 1.2, 0, T_LOOKOUT);
    }
    // Playa La Siesta (2026-12-22): along the wet sand and above the loungers
    for (const l of PLAYA_WALKS) this.addPath('park', l, l.map((q) => groundY(q.x, q.z) + 0.02), null, false, 2, 0, T_BEACH);
    // zebras (the town's markings: markPlan is memoised, town.ts made it already)
    for (const m of markPlan().zebras) {
      // (2026-12-22, user: "que la gente pueda pasar realmente") el Mirador's top: across la Bajada del Mirador's zebra,
      // from the paved wedge by el Mirador del Mar's end to the plaza on the other side
      if (m.deck && m.r.name === 'la Bajada del Mirador' && Math.hypot(m.p.x - TOP_PLAZAS[0].c.x, m.p.z - TOP_PLAZAS[0].c.z) < 80) {
        const ax = -m.fz, az = m.fx, pts = [-1, -0.5, 0, 0.5, 1].map((t) => ({ x: m.p.x + ax * t * (m.hw + 11), z: m.p.z + az * t * (m.hw + 11) }));
        this.addPath('park', pts, pts.map((q) => surfaceY(q.x, q.z) + 0.06), null, false, 1, 0, T_LOOKOUT);
      }
      if (m.deck) continue;
      const z: Zebra = { cx: m.p.x, cz: m.p.z, nx: -m.fz, nz: m.fx, hw: m.hw };
      this.put(this.zebras, z.cx, z.cz, z, 40);
    }
    // benches to sit on, and what stands in the way on sidewalks and piers
    for (const p of props) {
      const d = p.def, t = p.body.translation();
      if (d.kind === 'bench') {
        const b: Bench = { x: t.x, z: t.z, yaw: d.yaw ?? 0, seat: t.y - PROP_SIZE.bench.h / 2 + 0.49, body: p.body, used: [null, null] };
        this.put(this.benches, b.x, b.z, b, 20);
        // (a bench is long: three circles along it)
        const ax = Math.cos(b.yaw), az = -Math.sin(b.yaw);
        for (const k of [-0.6, 0, 0.6]) this.obstacle(b.x + ax * k, b.z + az * k, 0.42);
      } else if (d.kind === 'cart') {
        const ax = Math.cos(d.yaw ?? 0), az = -Math.sin(d.yaw ?? 0);
        for (const k of [-0.8, 0.8]) this.obstacle(t.x + ax * k, t.z + az * k, 0.9);
      } else this.obstacle(t.x, t.z, propRadius(d.kind) + 0.05);
    }
    for (const b of [...BLOCKS, ...DECOR, ...STREET_TREES, ...ISLAND_TREES]) if (Math.max(b.w, b.d) < 7) this.obstacle(b.x, b.z, Math.max(0.35, Math.hypot(b.w, b.d) / 2 - 0.1));
    for (const l of LOOKOUT_DRESS) if (!l.prop && l.kind !== 'string' && l.kind !== 'shrubs') this.obstacle(l.x, l.z, l.kind === 'bed' ? l.v : l.kind === 'balloons' ? 0.5 : 1.2);
  }

  private put<T>(grid: Map<number, T[]>, x: number, z: number, v: T, c: number): void {
    const k = cellKey(x, z, c);
    let a = grid.get(k);
    if (!a) grid.set(k, (a = []));
    a.push(v);
  }
  private obstacle(x: number, z: number, r: number): void {
    this.put(this.obstacles, x, z, { x, z, r }, 10);
  }
  /** Things within reach of (x, z) in a grid of cell c. */
  private around<T>(grid: Map<number, T[]>, x: number, z: number, c: number, out: T[]): T[] {
    out.length = 0;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const a = grid.get(cellKey(x + i * c, z + j * c, c));
        if (a) for (const v of a) out.push(v);
      }
    return out;
  }

  private addPath(kind: PathKind, pts: P2[], ys: number[], outs: P2[] | null, closed: boolean, room: number, lane: number, tags: number, mass = -1): void {
    if (pts.length < 2) return;
    const n = pts.length;
    const ns = outs ?? pts.map((_, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return { x: -(b.z - a.z) / l, z: (b.x - a.x) / l };
    });
    const P = closed ? [...pts, pts[0]] : pts, Y = closed ? [...ys, ys[0]] : ys, N = closed ? [...ns, ns[0]] : ns;
    const cum = [0];
    for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
    const len = cum[cum.length - 1];
    if (len < 8) return;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const p of P) (x0 = Math.min(x0, p.x)), (z0 = Math.min(z0, p.z)), (x1 = Math.max(x1, p.x)), (z1 = Math.max(z1, p.z));
    // what's near: special places, el Centro / el Malecón, the mall, the lookouts
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (const s of this.spotTags) if (s.x > x0 - 70 && s.x < x1 + 70 && s.z > z0 - 70 && s.z < z1 + 70) tags |= s.tag;
    if (Math.hypot(cx - MALL_INFO.c.x, cz - MALL_INFO.c.z) < 240) tags |= T_MALL;
    for (const t of TOP_PLAZAS) if (Math.hypot(cx - t.c.x, cz - t.c.z) < 200) tags |= T_LOOKOUT;
    const weights = WALKER_KINDS.map((k) => {
      const [base, likes] = LIKES[k.id];
      let w = base;
      for (const [t, f] of likes) if (tags & t) w *= f;
      return w;
    });
    const path: Path = { kind, pts: P, ys: Y, ns: N, cum, len, closed, room, lane, tags, weights, mass, x0, z0, x1, z1 };
    this.paths.push(path);
    const seen = new Set<number>();
    for (let i = 0; i < P.length; i++) {
      const k = cellKey(P[i].x, P[i].z, 40);
      if (seen.has(k)) continue;
      seen.add(k);
      this.put(this.pathGrid, P[i].x, P[i].z, path, 40);
    }
    this.nearAt.x = Infinity; // (a new path: the spawn list again)
  }

  /** A block's sidewalks, as town.ts draws them: from its outline out to the street's edge, the walking line in the
   *  middle, at the sidewalk's top (flat across, straight between the outline's corners). */
  private buildMass(i: number): void {
    this.massBuilt[i] = 1;
    const m = MASSES[i];
    const tags = m.town === 2 ? T_MALECON : m.town === 3 ? T_CENTRO : 0;
    for (const l of m.loops) {
      const n = l.length;
      const pts: P2[] = [], ys: number[] = [], outs: P2[] = [], ok: boolean[] = [];
      let room = 0, cnt = 0;
      for (let k = 0; k < n; k++) {
        const a = l[k], b = l[(k + 1) % n], o = l[(k - 1 + n) % n];
        let ox = b.z - a.z + (a.z - o.z), oz = -(b.x - a.x) - (a.x - o.x);
        const ol = Math.hypot(ox, oz) || 1;
        (ox /= ol), (oz /= ol);
        const e = streetEdge(a.x + ox * 0.3, a.z + oz * 0.3);
        const w0 = e.d + 0.3;
        const wid = e.r && w0 > 0.4 && w0 < 8 ? Math.min(w0, sidewalkOf(e.r) + 0.3) : 0;
        ok.push(wid >= 0.9);
        const Ax = a.x + ox * wid, Az = a.z + oz * wid;
        pts.push({ x: a.x + ox * wid * 0.5, z: a.z + oz * wid * 0.5 });
        ys.push(Math.max(groundY(a.x, a.z), surfaceY(Ax, Az)) + 0.24);
        outs.push({ x: ox, z: oz });
        if (wid >= 0.9) (room += wid), cnt++;
      }
      if (!cnt) continue;
      const rm = Math.max(0.1, (room / cnt) * 0.5 - 0.4);
      if (ok.every(Boolean)) {
        this.addPath('walk', pts, ys, outs, true, rm, 0, tags, i);
        continue;
      }
      // runs of sidewalk between the places with none (a zone's forecourt, a park, the beach)
      const start = ok.findIndex((v, k) => v && !ok[(k - 1 + n) % n]);
      for (let c = 0, k = start; c < n; ) {
        if (!ok[k]) {
          k = (k + 1) % n;
          c++;
          continue;
        }
        const run: number[] = [];
        while (ok[k] && c < n) run.push(k), (k = (k + 1) % n), c++;
        this.addPath('walk', run.map((j) => pts[j]), run.map((j) => ys[j]), run.map((j) => outs[j]), false, rm, 0, tags, i);
      }
    }
  }

  /** Point `s` along a path, `lat` to its side. */
  private at(p: Path, s: number, lat: number, o: { x: number; y: number; z: number; fx: number; fz: number; nx: number; nz: number }): void {
    if (p.closed) s = ((s % p.len) + p.len) % p.len;
    else s = Math.max(0, Math.min(p.len, s));
    let lo = 0, hi = p.cum.length - 2;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (p.cum[m] <= s) lo = m;
      else hi = m - 1;
    }
    const a = p.pts[lo], b = p.pts[lo + 1], l = p.cum[lo + 1] - p.cum[lo] || 1, t = (s - p.cum[lo]) / l;
    const na = p.ns[lo], nb = p.ns[lo + 1];
    let nx = na.x + (nb.x - na.x) * t, nz = na.z + (nb.z - na.z) * t;
    const nl = Math.hypot(nx, nz) || 1;
    (nx /= nl), (nz /= nl);
    o.x = a.x + (b.x - a.x) * t + nx * lat;
    o.z = a.z + (b.z - a.z) * t + nz * lat;
    o.y = p.kind === 'park' ? groundY(o.x, o.z) + 0.06 : p.ys[lo] + (p.ys[lo + 1] - p.ys[lo]) * t;
    o.fx = (b.x - a.x) / l;
    o.fz = (b.z - a.z) / l;
    o.nx = nx;
    o.nz = nz;
  }
  private tmp = { x: 0, y: 0, z: 0, fx: 0, fz: 0, nx: 0, nz: 0 };
  private tmp2 = { x: 0, y: 0, z: 0, fx: 0, fz: 0, nx: 0, nz: 0 };
  private list: unknown[] = [];

  /** Is this point on screen? */
  /** How many townsfolk are within r m of (x, z) (the ambience's murmur). */
  peopleNear(x: number, z: number, r: number): number {
    let n = 0;
    for (const w of this.ws) if (Math.abs(w.x - x) < r && Math.abs(w.z - z) < r && (w.x - x) ** 2 + (w.z - z) ** 2 < r * r) n++;
    return n;
  }

  private seen(x: number, y: number, z: number): boolean {
    this.sphere.center.set(x, y + 0.9, z);
    return this.frustum.intersectsSphere(this.sphere);
  }

  private refreshNear(): void {
    const { x, z } = this.cam;
    if (Math.hypot(x - this.nearAt.x, z - this.nearAt.z) < 30) return;
    this.nearAt = { x, z };
    for (let i = 0; i < MASSES.length; i++) {
      if (this.massBuilt[i]) continue;
      const b = i * 4, bx = this.massBox;
      if (bx[b] < x + BUILD_R && bx[b + 2] > x - BUILD_R && bx[b + 1] < z + BUILD_R && bx[b + 3] > z - BUILD_R && !this.massQueue.includes(i)) this.massQueue.push(i);
    }
    // (nearest first)
    const d = (i: number) => Math.hypot((this.massBox[i * 4] + this.massBox[i * 4 + 2]) / 2 - x, (this.massBox[i * 4 + 1] + this.massBox[i * 4 + 3]) / 2 - z);
    this.massQueue.sort((a, b) => d(a) - d(b));
    // blocks' sidewalks left far behind are dropped (built again if the camera comes back): the heap stays flat
    const far = (p: Path) => p.x0 > x + BUILD_R * 2 || p.x1 < x - BUILD_R * 2 || p.z0 > z + BUILD_R * 2 || p.z1 < z - BUILD_R * 2;
    const used = new Set(this.ws.map((w) => w.path));
    const drop = new Set<number>();
    for (const p of this.paths) if (p.mass >= 0 && far(p)) drop.add(p.mass);
    for (const p of this.paths) if (p.mass >= 0 && drop.has(p.mass) && (!far(p) || used.has(p))) drop.delete(p.mass);
    if (drop.size) {
      for (const m of drop) this.massBuilt[m] = 0;
      this.paths = this.paths.filter((p) => !drop.has(p.mass));
      for (const [k, a] of this.pathGrid) {
        const keep = a.filter((p) => !drop.has(p.mass));
        if (!keep.length) this.pathGrid.delete(k);
        else if (keep.length !== a.length) this.pathGrid.set(k, keep);
      }
    }
    this.near = this.paths.filter((p) => p.x0 < x + SPAWN_MAX && p.x1 > x - SPAWN_MAX && p.z0 < z + SPAWN_MAX && p.z1 > z - SPAWN_MAX);
  }

  private spawn(): void {
    let total = 0;
    for (const p of this.near) total += p.len;
    if (!total) return;
    for (let tries = 0; tries < 8; tries++) {
      let r = Math.random() * total, path = this.near[0];
      for (const p of this.near) if ((r -= p.len) <= 0) { path = p; break; }
      const s = Math.random() * path.len;
      const lat = path.lane ? (Math.random() < 0.5 ? -1 : 1) * path.lane + (Math.random() - 0.5) * path.room : (Math.random() * 2 - 1) * path.room;
      this.at(path, s, lat, this.tmp);
      const { x, y, z } = this.tmp, d = Math.hypot(x - this.cam.x, z - this.cam.z);
      if (d < SPAWN_MIN || d > SPAWN_MAX) continue;
      if (d < SPAWN_HIDDEN && this.seen(x, y, z)) continue;
      if (this.ws.some((w) => Math.abs(w.x - x) < 2.5 && Math.abs(w.z - z) < 2.5)) continue;
      let wsum = 0;
      for (const v of path.weights) wsum += v;
      let rk = Math.random() * wsum, kind = 0;
      for (let k = 0; k < path.weights.length; k++) if ((rk -= path.weights[k]) <= 0) { kind = k; break; }
      const K = WALKER_KINDS[kind];
      const w: Walker = {
        kind, look: Math.floor(Math.random() * K.looks.length), size: K.build.s * TOWN_S * (0.94 + Math.random() * 0.12),
        path, s, dir: Math.random() < 0.5 ? 1 : -1, lat, pref: lat, plan: 'path', act: 'walk', t: 0,
        phase: Math.random() * 6.3, clock: Math.random() * 100, x, y, z, yaw: 0,
        from: { x, y, z }, to: { x, y, z }, legT: 0, legLen: 0, zebra: null, zebraEnd: 1, bench: null, slot: 0,
        ox: 0, oz: 0, gx: 0, gz: 0, dodgeT: 0, hop: 0, vx: 0, vy: 0, vz: 0, spin: 0, ax: 1, az: 0,
        nextStop: this.stopIn(K.id), greetCool: 5, zebraCool: 3, benchCool: 5, face: null, pop: 0, far: false, pose: newPose(),
      };
      // (on a lane: walk on its right, like people do)
      if (path.lane && Math.sign(lat) !== w.dir) w.dir = (-w.dir) as 1 | -1;
      w.yaw = Math.atan2(this.tmp.fx * w.dir, this.tmp.fz * w.dir);
      this.ws.push(w);
      return;
    }
  }
  private stopIn(id: string): number {
    const m = STOP_EVERY[id];
    return m ? m * (0.5 + Math.random()) : Infinity;
  }

  /** Each frame after the traffic: move, behave, draw. `van` = its position and velocity. */
  update(dt: number, camera: THREE.Camera, van: { x: number; y: number; z: number }, vv: { x: number; z: number }): void {
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.cam.setFromMatrixPosition(camera.matrixWorld);
    this.refreshNear();
    // (sidewalks for the blocks coming near: a few a frame)
    for (let k = 0; k < 3 && this.massQueue.length; k++) this.buildMass(this.massQueue.shift()!);

    for (let i = this.ws.length - 1; i >= 0; i--) {
      const w = this.ws[i], d = Math.hypot(w.x - this.cam.x, w.z - this.cam.z);
      if (d > DROP_ALWAYS || (d > DROP && !this.seen(w.x, w.y, w.z))) this.remove(i);
    }
    if (dt > 0) for (let k = 0; k < 2 && this.ws.length < this.count; k++) this.spawn();

    this.peds.length = 0;
    if (dt > 0) {
      this.social -= dt;
      if (this.social <= 0) (this.social = 0.5), this.meet();
      const vs = Math.hypot(vv.x, vv.z);
      for (const w of this.ws) this.step(w, dt, van, vv, vs);
    }
    this.render();
  }

  private remove(i: number): void {
    const w = this.ws[i];
    if (w.bench) w.bench.used[w.slot] = null;
    this.ws.splice(i, 1);
  }

  /** Two walking past each other close: a wave, sometimes a chat. */
  private meet(): void {
    for (let i = 0; i < this.ws.length; i++) {
      const a = this.ws[i];
      if (a.plan !== 'path' || a.act !== 'walk' || a.greetCool > 0) continue;
      for (let j = i + 1; j < this.ws.length; j++) {
        const b = this.ws[j];
        if (b.plan !== 'path' || b.act !== 'walk' || b.greetCool > 0) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        if (dx * dx + dz * dz > 3.2 * 3.2 || Math.abs(b.y - a.y) > 1) continue;
        if (Math.cos(a.yaw - b.yaw) > -0.2) continue; // (only coming the other way)
        a.greetCool = b.greetCool = 35 + Math.random() * 30;
        if (Math.random() < 0.45) continue;
        const chat = Math.random() < 0.4, t = chat ? 4 + Math.random() * 5 : 1.5;
        for (const [p, o] of [[a, b], [b, a]] as const) {
          p.act = chat ? 'chat' : 'wave';
          p.t = t;
          p.face = Math.atan2(o.x - p.x, o.z - p.z);
        }
        break;
      }
    }
  }

  private step(w: Walker, dt: number, van: { x: number; y: number; z: number }, vv: { x: number; z: number }, vs: number): void {
    const K = WALKER_KINDS[w.kind], g = K.gait;
    w.clock += dt;
    w.pop = Math.min(1, w.pop + dt * 2.5);
    w.greetCool -= dt;
    w.zebraCool -= dt;
    w.benchCool -= dt;

    // ── the van ──
    const dx = w.x + w.ox - van.x, dz = w.z + w.oz - van.z, dist = Math.hypot(dx, dz);
    if (w.plan !== 'fly' && dist < 10 && Math.abs(w.y - van.y) < 2.5 && vs > 3) {
      const along = (dx * vv.x + dz * vv.z) / vs, side = (dx * -vv.z + dz * vv.x) / vs;
      // (inside the van's footprint: run over)
      if (Math.abs(along) < 2.5 && Math.abs(side) < 1.2 && vs > 3.5) return this.knock(w, vv, vs);
      if (along > -1 && along < vs * 0.8 + 3 && Math.abs(side) < 2.6 && vs > 5 && w.dodgeT <= 0 && w.plan !== 'sit') {
        // hop out of its way, to the side it's already on
        const sgn = side >= 0 ? 1 : -1, k = 2.4 / vs;
        (w.gx = -vv.z * k * sgn), (w.gz = vv.x * k * sgn);
        w.dodgeT = 0.9;
      }
    }
    if (w.plan === 'fly') return this.fly(w, dt);
    if (w.dodgeT > 0) w.dodgeT -= dt;
    else (w.gx *= Math.exp(-1.5 * dt)), (w.gz *= Math.exp(-1.5 * dt));
    const before = Math.hypot(w.ox, w.oz);
    const ease = 1 - Math.exp(-(w.dodgeT > 0 ? 12 : 3) * dt);
    w.ox += (w.gx - w.ox) * ease;
    w.oz += (w.gz - w.oz) * ease;
    const moving = Math.abs(Math.hypot(w.ox, w.oz) - before) / Math.max(dt, 1e-3);
    w.hop = moving > 1.2 ? Math.min(0.45, moving * 0.07) : Math.max(0, w.hop - dt * 2);

    let speed = 0;
    switch (w.plan) {
      case 'path':
        speed = this.walkPath(w, dt, g.speed);
        break;
      case 'toZebra':
      case 'cross':
      case 'toBench':
      case 'back':
        speed = this.walkLeg(w, dt, w.plan === 'cross' ? Math.max(g.speed, 1.3) : g.speed);
        break;
      case 'wait': {
        const z = w.zebra!;
        w.act = 'idle';
        w.face = Math.atan2(-z.nx * w.zebraEnd, -z.nz * w.zebraEnd);
        w.t -= dt;
        if ((w.t <= 0 && this.clear(z, van, vv)) || w.t < -25) {
          if (w.t < -25) this.leg(w, 'back', this.pathPoint(w));
          else {
            const o = -w.zebraEnd, e = z.hw + 0.7;
            this.leg(w, 'cross', { x: z.cx + z.nx * e * o, y: w.y, z: z.cz + z.nz * e * o });
            w.zebraEnd = o;
          }
        }
        break;
      }
      case 'sit': {
        const b = w.bench!;
        w.act = 'sit';
        w.t -= dt;
        // (the van knocked the bench: up at once)
        const t = b.body.translation();
        if (w.t <= 0 || Math.hypot(t.x - b.x, t.z - b.z) > 0.15) {
          b.used[w.slot] = null;
          w.bench = null;
          w.benchCool = 30;
          this.leg(w, 'back', this.pathPoint(w));
        } else {
          const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), ax = Math.cos(b.yaw), az = -Math.sin(b.yaw), sl = w.slot ? 0.45 : -0.45;
          w.x = b.x + fx * 0.02 + ax * sl;
          w.z = b.z + fz * 0.02 + az * sl;
          w.y = b.seat - HIP_Y * w.size + 0.03;
          w.face = b.yaw;
        }
        break;
      }
    }

    // ── limbs ──
    const stride = g.stride * (w.size / K.build.s);
    if (speed > 0.05) w.phase += (speed * dt / stride) * Math.PI * 2;
    if (w.dodgeT > 0 && w.plan !== 'sit') poseLimbs(w.pose, K, 'dodge', w.phase, w.clock);
    else poseLimbs(w.pose, K, speed > 0.05 ? 'walk' : w.act === 'walk' ? 'idle' : w.act, w.phase, w.clock);
    if (speed > 0.05 && speed < g.speed * 0.7) {
      // (slowed by the leg: a smaller step)
      const k = speed / g.speed;
      w.pose.legL *= k;
      w.pose.legR *= k;
    }
    if (w.face !== null && speed < 0.05) w.yaw += wrap(w.face - w.yaw) * (1 - Math.exp(-8 * dt));
    const bob = speed > 0.05 ? Math.abs(Math.sin(w.phase)) * g.bob : 0;
    const p = w.pose;
    p.x = w.x + w.ox;
    p.z = w.z + w.oz;
    p.y = w.y + bob + w.hop;
    p.yaw = w.yaw;
    p.s = w.size * (0.4 + 0.6 * w.pop);
  }

  /** Along its path: obstacles, stops, ends, zebras, benches. Returns its speed. */
  private walkPath(w: Walker, dt: number, v: number): number {
    const K = WALKER_KINDS[w.kind], o = this.tmp;
    // a stop (shop window, a photo, a wave, a chat): stand
    if (w.act !== 'walk') {
      w.t -= dt;
      if (w.t <= 0) (w.act = 'walk'), (w.face = null);
      this.at(w.path, w.s, w.lat, o);
      (w.x = o.x), (w.y = o.y), (w.z = o.z);
      return 0;
    }
    w.nextStop -= dt;
    if (w.nextStop <= 0) {
      w.nextStop = this.stopIn(K.id);
      this.at(w.path, w.s, w.lat, o);
      if (K.id === 'paco') {
        w.act = 'photo';
        w.t = 2.6 + Math.random() * 1.6;
        // (of the van when it's about, else over the side: the sea from a pier)
        const d = Math.hypot(this.cam.x - w.x, this.cam.z - w.z);
        w.face = d < 45 ? Math.atan2(this.cam.x - w.x, this.cam.z - w.z) : Math.atan2(o.nx * Math.sign(w.lat || 1), o.nz * Math.sign(w.lat || 1));
        return 0;
      }
      if (w.path.kind === 'walk') {
        w.act = 'window';
        w.t = 2.5 + Math.random() * 3;
        w.face = Math.atan2(-o.nx, -o.nz);
        return 0;
      }
    }
    // a free bench close by
    if (w.benchCool <= 0) {
      w.benchCool = 2;
      const sit = SITS[K.id] ?? 0;
      if (sit && Math.random() < sit) for (const b of this.around(this.benches, w.x, w.z, 20, this.list as Bench[])) {
        if (Math.hypot(b.x - w.x, b.z - w.z) > 3.2 || Math.abs(b.seat - 0.45 - w.y) > 0.8) continue;
        const slot = b.used[0] ? (b.used[1] ? -1 : 1) : 0;
        const t = b.body.translation();
        if (slot < 0 || Math.hypot(t.x - b.x, t.z - b.z) > 0.05) continue;
        b.used[slot] = w;
        w.bench = b;
        w.slot = slot;
        const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), ax = Math.cos(b.yaw), az = -Math.sin(b.yaw), sl = slot ? 0.45 : -0.45;
        this.leg(w, 'toBench', { x: b.x + fx * 0.7 + ax * sl, y: w.y, z: b.z + fz * 0.7 + az * sl });
        return 0;
      } else w.benchCool = 4 + Math.random() * 4;
    }
    // a zebra at hand (sidewalks only)
    if (w.path.kind === 'walk' && w.zebraCool <= 0) {
      w.zebraCool = 0.5;
      for (const z of this.around(this.zebras, w.x, w.z, 40, this.list as Zebra[])) {
        for (const end of [-1, 1]) {
          const e = z.hw + 0.7, ex = z.cx + z.nx * e * end, ez = z.cz + z.nz * e * end;
          if (Math.hypot(ex - w.x, ez - w.z) > 3.2) continue;
          w.zebraCool = 25;
          if (Math.random() < 0.55) {
            w.zebra = z;
            w.zebraEnd = end;
            this.leg(w, 'toZebra', { x: ex, y: w.y, z: ez });
            return 0;
          }
        }
      }
    }
    // obstacles ahead: pass them on the side with room
    const p = w.path;
    this.at(p, w.s + w.dir * 1.6, w.lat, o);
    // (room either side: a lane ±1.6 m round its line, a sidewalk its width)
    const lo = p.lane ? w.pref - 1.6 : -p.room - 0.25, hi = p.lane ? w.pref + 1.6 : p.room + 0.25;
    let goal = w.pref;
    for (const ob of this.around(this.obstacles, o.x, o.z, 10, this.list as Obstacle[])) {
      const ddx = ob.x - (o.x - o.nx * w.lat), ddz = ob.z - (o.z - o.nz * w.lat);
      const along = ddx * o.fx + ddz * o.fz;
      if (Math.abs(along) > ob.r + 1.4) continue;
      const olat = ddx * o.nx + ddz * o.nz;
      if (Math.abs(olat - w.lat) > ob.r + 0.45) continue;
      const left = olat - ob.r - 0.4, right = olat + ob.r + 0.4;
      const okL = left >= lo && left <= hi, okR = right >= lo && right <= hi;
      goal = okL && (!okR || Math.abs(left - w.lat) < Math.abs(right - w.lat)) ? left : okR ? right : w.lat;
    }
    w.lat += Math.max(-dt * 1.2, Math.min(dt * 1.2, goal - w.lat));
    // along
    w.s += w.dir * v * dt;
    if (!p.closed && (w.s <= 0 || w.s >= p.len)) {
      w.s = Math.max(0, Math.min(p.len, w.s));
      w.dir = (-w.dir) as 1 | -1;
      // (a lane: back along the other one, across the end)
      if (p.lane) w.pref = -w.pref;
      w.act = 'idle';
      w.t = p.kind === 'pier' ? 2.5 + Math.random() * 4 : 0.6 + Math.random();
      this.at(p, w.s, w.lat, o);
      w.face = Math.atan2(-o.fx * w.dir, -o.fz * w.dir);
    }
    this.at(p, w.s, w.lat, o);
    (w.x = o.x), (w.y = o.y), (w.z = o.z);
    const want = Math.atan2(o.fx * w.dir, o.fz * w.dir);
    w.yaw += wrap(want - w.yaw) * (1 - Math.exp(-10 * dt));
    return v;
  }

  /** The point of its path it left from. */
  private pathPoint(w: Walker): { x: number; y: number; z: number } {
    this.at(w.path, w.s, w.lat, this.tmp2);
    return { x: this.tmp2.x, y: this.tmp2.y, z: this.tmp2.z };
  }
  private leg(w: Walker, plan: Plan, to: { x: number; y: number; z: number }): void {
    w.plan = plan;
    w.act = 'walk';
    w.face = null;
    w.from = { x: w.x, y: w.y, z: w.z };
    w.to = to;
    w.legT = 0;
    w.legLen = Math.max(0.1, Math.hypot(to.x - w.x, to.z - w.z));
  }

  /** A straight leg (to a zebra, across, to a bench, back to its path). */
  private walkLeg(w: Walker, dt: number, v: number): number {
    if (w.plan === 'cross') this.peds.push({ x: w.x, z: w.z });
    w.legT += (v * dt) / w.legLen;
    const k = Math.min(1, w.legT), f = w.from, t = w.to;
    w.x = f.x + (t.x - f.x) * k;
    w.z = f.z + (t.z - f.z) * k;
    if (w.plan === 'cross' && w.zebra) {
      // (on the asphalt between the kerbs, on the sidewalks at both ends)
      const z = w.zebra, off = Math.abs((w.x - z.cx) * z.nx + (w.z - z.cz) * z.nz);
      w.y = off < z.hw ? surfaceY(w.x, w.z) + 0.13 : k < 0.5 ? f.y : t.y;
    } else w.y = f.y + (t.y - f.y) * k;
    const want = Math.atan2(t.x - f.x, t.z - f.z);
    w.yaw += wrap(want - w.yaw) * (1 - Math.exp(-10 * dt));
    if (k < 1) return v;
    switch (w.plan) {
      case 'toZebra':
        w.plan = 'wait';
        w.t = 0.6 + Math.random() * 1.2;
        break;
      case 'cross': {
        // onto the sidewalk on this side: the nearest walking line within 5 m (else back across)
        const j = this.join(w.x, w.z);
        if (j) {
          w.path = j.path;
          w.s = j.s;
          w.lat = w.pref = 0;
          this.at(j.path, j.s, 0, this.tmp);
          w.y = this.tmp.y;
          w.dir = Math.random() < 0.5 ? 1 : -1;
          w.plan = 'path';
          w.zebra = null;
        } else {
          w.plan = 'wait';
          w.t = 1;
          w.y = t.y;
        }
        break;
      }
      case 'toBench':
        w.plan = 'sit';
        w.t = 7 + Math.random() * 14;
        break;
      default:
        w.plan = 'path';
        w.act = 'walk';
    }
    return 0;
  }
  /** The nearest sidewalk line within 5 m of (x, z). */
  private join(x: number, z: number): { path: Path; s: number } | null {
    let best: { path: Path; s: number } | null = null, bd = 5;
    for (const p of this.around(this.pathGrid, x, z, 40, this.list as Path[])) {
      if (p.kind !== 'walk') continue;
      for (let i = 0; i + 1 < p.pts.length; i++) {
        const a = p.pts[i], b = p.pts[i + 1], ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez || 1;
        const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / l2));
        const d = Math.hypot(a.x + ex * t - x, a.z + ez * t - z);
        if (d < bd) (bd = d), (best = { path: p, s: p.cum[i] + Math.sqrt(l2) * t });
      }
    }
    return best;
  }
  /** No car coming at the zebra (and not the van either). */
  private clear(z: Zebra, van: { x: number; z: number }, vv: { x: number; z: number }): boolean {
    for (const c of this.traffic?.all ?? []) {
      const dx = z.cx - c.x, dz = z.cz - c.z, d = Math.hypot(dx, dz);
      if (d < 7 || (d < 30 && c.v > 0.5 && dx * c.fx + dz * c.fz > 0)) return false;
    }
    const dx = z.cx - van.x, dz = z.cz - van.z, d = Math.hypot(dx, dz);
    return !(d < 8 || (d < 34 && dx * vv.x + dz * vv.z > 0 && Math.hypot(vv.x, vv.z) > 2));
  }

  /** Run over: off it goes, spinning, then gets up and walks back. */
  private knock(w: Walker, vv: { x: number; z: number }, vs: number): void {
    if (w.bench) (w.bench.used[w.slot] = null), (w.bench = null);
    w.plan = 'fly';
    w.act = 'tumble';
    w.t = 0;
    const k = Math.min(1, 9 / vs);
    w.vx = vv.x * 0.75 * k + (Math.random() - 0.5) * 2;
    w.vz = vv.z * 0.75 * k + (Math.random() - 0.5) * 2;
    w.vy = 4.5 + Math.random() * 1.5;
    w.ax = -w.vz;
    w.az = w.vx;
    const l = Math.hypot(w.ax, w.az) || 1;
    (w.ax /= l), (w.az /= l);
    w.spin = 0;
    w.x += w.ox;
    w.z += w.oz;
    w.ox = w.oz = w.gx = w.gz = 0;
  }
  private fly(w: Walker, dt: number): void {
    const K = WALKER_KINDS[w.kind];
    w.t += dt;
    const p = w.pose;
    const ground = Math.max(groundY(w.x, w.z), surfaceY(w.x, w.z)) + 0.1;
    if (w.vy !== 0 || w.y > ground + 0.01) {
      w.x += w.vx * dt;
      w.z += w.vz * dt;
      w.vy -= 18 * dt;
      w.y += w.vy * dt;
      w.spin += dt * 11;
      if (w.y <= ground && w.vy < 0) (w.y = ground), (w.vy = 0), (w.t = 0), (w.spin = Math.PI / 2);
      poseLimbs(p, K, 'tumble', 0, w.clock);
    } else {
      // lying on its back for a moment, then up
      poseLimbs(p, K, 'idle', 0, 0);
      w.spin = Math.max(0, Math.PI / 2 - Math.max(0, w.t - 1.1) * 4);
      if (w.t > 1.6) {
        w.spin = 0;
        this.leg(w, 'back', this.pathPoint(w));
      }
    }
    this.axis.set(w.ax, 0, w.az);
    p.q = this.q.setFromAxisAngle(this.axis, w.spin).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), w.yaw)).clone();
    p.x = w.x;
    p.y = w.y;
    p.z = w.z;
    p.s = w.size;
  }

  private render(): void {
    const D = this.draw;
    D.begin();
    let ns = 0;
    for (const w of this.ws) {
      const d = Math.hypot(w.x - this.cam.x, w.z - this.cam.z);
      if (d > FAR_CULL || !this.seen(w.x, w.y, w.z)) continue;
      w.far = d > NEAR_LOD + (w.far ? -4 : 4);
      const K = WALKER_KINDS[w.kind];
      D.add(w.kind, w.far, w.pose, K.looks[w.look]);
      if (d < 90 && ns < MAX) {
        const air = w.plan === 'fly' ? Math.max(0, w.pose.y - Math.max(groundY(w.x, w.z), surfaceY(w.x, w.z)) - 0.1) : w.hop;
        const k = w.size * Math.max(0.4, 1 - air * 0.4) * (w.act === 'sit' ? 1.3 : 1);
        this.flat.position.set(w.pose.x, w.plan === 'fly' ? w.pose.y - air + 0.03 : w.y + 0.02, w.pose.z);
        this.flat.rotation.set(0, w.yaw, 0);
        this.flat.scale.set(k, 1, k);
        this.flat.updateMatrix();
        this.shade.setMatrixAt(ns++, this.flat.matrix);
      }
    }
    D.end();
    this.shade.count = ns;
    if (ns) {
      const a = this.shade.instanceMatrix;
      a.clearUpdateRanges();
      a.addUpdateRange(0, ns * 16);
      a.needsUpdate = true;
    }
  }
}
