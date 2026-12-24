// Traffic (stage 3 part 3, user 2026-12-19: "carros que sean rectángulos" to feel how the van drives among them).
// Cars that keep to the right lane along the road graph, slow for bends, queue behind whatever is ahead (the van
// included) and, once the van hits one, turn into a loose physics body that gets knocked around. Drawn with the toy
// models of traffic-cars.ts (2026-12-21): one InstancedMesh per kind × part × LOD, a body colour per car.
import * as THREE from 'three';
import { contactGeometry, contactMaterial } from './contact.ts';
import { TRAFFIC_CAR_KINDS, TRAFFIC_CAR_PALETTE, TAIL_DIM, TAIL_BRAKE, BEACON_X, BEACON_ON, BEACON_OFF, PATROL_MAX, ASPH_LIFT, pickTrafficCarKind, trafficCarParts, trafficCarBox, type TrafficCarKind } from './traffic-cars.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import { ROAD_GRAPH, surfaceY, landDist, type P2 } from '../sim/level.ts';

/** The body's height over the road is HALF.y + 0.05 (+ ASPH_LIFT) for every kind (the models stand on it); x/z = a
 *  typical car's footprint (the contact shadow's base size, the gaps' reference length). Each kind's collider is
 *  fitted to its model (`BOX`, also `TCar.hx/hz`: lengths run from 4.0 m (compacto, burbuja) to 6.0 m (furgoneta)). */
export const HALF = { x: 1.08, y: 0.75, z: 2.3 };
let nextId = 1;
const KIND_INDEX = new Map(TRAFFIC_CAR_KINDS.map((k, i) => [k, i]));
const BOX = Object.fromEntries(TRAFFIC_CAR_KINDS.map((k) => [k, trafficCarBox(k)])) as Record<TrafficCarKind, ReturnType<typeof trafficCarBox>>;
/** Near model within this distance of the camera, the far one past it (+ a little hysteresis). */
const LOD_NEAR = 70, LOD_HYST = 4;
/** La Chiquita's half length (car.ts CHIQUITA_GEO.chassis.hz + its bumpers), for the gap kept behind it. */
const VAN_HZ = 1.9;

interface Lane { pts: P2[]; cum: number[]; len: number }
/** Junction nodes this close (m, per axis) count as one crossing for the turn-taking (some crossings are two graph
 *  nodes a few metres apart). */
// (2026-12-23: 16 → 22: a retorno's nodes sit round an ~18 m ring, so two cars turned at two of them at once and met on
// it: el retorno del usuario 10 had 38 overlap samples and 8 stuck cars in 150 s)
const JUNCTION_NEAR = 22;

export interface TCar {
  /** Stable id (the van's near-miss tips count each car once). */
  id: number;
  body: RAPIER.RigidBody;
  /** The piece it drives (its lane plus the curve onto the next edge) and how far along it is. */
  p: Piece;
  s: number;
  v: number;
  vmax: number;
  /** Its own ways: how readily it turns, how long it waits at a junction before it just goes, how much room it keeps. */
  wander: number;
  patience: number;
  gap: number;
  wait: number;
  /** The junction it holds while it turns there (-1: none). */
  lock: number;
  free: boolean;
  freeT: number;
  kind: TrafficCarKind;
  /** Half width / half length of its collider (gaps, near-miss tips). */
  hx: number;
  hz: number;
  color: number;
  /** Tail lights lit for this long still (braking or waiting at a line). */
  brake: number;
  /** Drawn with the far model. */
  far: boolean;
  x: number;
  z: number;
  fx: number;
  fz: number;
  /** The piece it takes after this one (picked early so it can look round the next curve; null: not yet). */
  np: Piece | null;
}

/** The edges cars may use (no piers), and which way: a ring only one way round (one lane). */
const edges = ROAD_GRAPH.edges;
// (nor la Salida: the depot's private yard, user 2026-12-20)
// (nor el pasaje de la Plaza: a mall's walk, user 2026-12-21 "no deben pasar carros")
const usable = edges.map((e) => e.r.kind !== 'pier' && e.r.name !== 'la Salida' && !e.r.floor && e.len > 1);
const oneWay = edges.map((e) => !!e.r.closed && e.r.w <= 12);
/** Usable edges meeting at each node: 3+ makes it a junction (cars turn on a curve there and take turns). */
const degree = ROAD_GRAPH.adj.map((a) => a.filter((e) => usable[e]).length);
/** A plain bend within 16 m of a junction (a short edge between them) takes turns too: a car going round the bend
 * drove into one turning at the junction next to it (la Salida, 2026-12-20). */
const takesTurns = ROAD_GRAPH.nodes.map((N, n) => degree[n] >= 3 || (degree[n] === 2 && ROAD_GRAPH.nodes.some((M, m) => m !== n && degree[m] >= 3 && Math.abs(M.x - N.x) < 16 && Math.abs(M.z - N.z) < 16)));
const laneCache = new Map<number, Lane>();
const mkLane = (pts: P2[]): Lane => {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  return { pts, cum, len: cum[cum.length - 1] };
};
/** The centre line of edge e run in direction dir, shifted to its right-hand lane. */
function lane(e: number, dir: 1 | -1): Lane {
  const key = e * 2 + (dir > 0 ? 0 : 1);
  let l = laneCache.get(key);
  if (l) return l;
  const E = edges[e];
  const src = dir > 0 ? E.pts : E.pts.slice().reverse();
  // in the middle of its painted lane: 16 m roads get four lanes (town.ts roadPiece, lines at ±w/4) and cars drove
  // right on the line between two of them on the highway, bridges and loops (user 2026-12-21): the outer lane now,
  // the inner one left free. (One-way rings stay on their centre line: at w/4 cars merging onto them overlapped.)
  const w = E.r.w, off = oneWay[e] ? 0 : w > 15 ? (w * 3) / 8 : w / 4;
  const pts = src.map((p, i) => {
    const a = src[Math.max(0, i - 1)], b = src[Math.min(src.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const fx = (b.x - a.x) / len, fz = (b.z - a.z) / len;
    return { x: p.x - fz * off, z: p.z + fx * off }; // right of travel = (-fz, fx)
  });
  l = mkLane(pts);
  laneCache.set(key, l);
  return l;
}
/** Mark the first n items of an instance attribute for upload (not its whole capacity). */
function upload(a: THREE.BufferAttribute, n: number): void {
  a.clearUpdateRanges();
  a.addUpdateRange(0, n * a.itemSize);
  a.needsUpdate = true;
}
type LanePoint = { x: number; z: number; fx: number; fz: number };
function at(l: Lane, s: number): LanePoint {
  return atInto(l, s, { x: 0, z: 0, fx: 0, fz: 0 });
}
/** at() into `out` (the per-step path walks: one object reused, not thousands a step) */
function atInto(l: Lane, s: number, out: LanePoint): LanePoint {
  s = Math.max(0, Math.min(l.len, s));
  let lo = 0, hi = l.cum.length - 2;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (l.cum[m] <= s) lo = m;
    else hi = m - 1;
  }
  const k = Math.max(0, lo), a = l.pts[k], b = l.pts[k + 1] ?? a, seg = l.cum[k + 1] - l.cum[k] || 1, t = (s - l.cum[k]) / seg;
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  (out.x = a.x + (b.x - a.x) * t), (out.z = a.z + (b.z - a.z) * t), (out.fx = (b.x - a.x) / len), (out.fz = (b.z - a.z) / len);
  return out;
}
/** The node an edge run in `dir` starts / ends at. */
const startNode = (e: number, dir: 1 | -1) => (dir > 0 ? edges[e].a : edges[e].b);
const endNode = (e: number, dir: 1 | -1) => (dir > 0 ? edges[e].b : edges[e].a);
/** How far back from node n a lane of edge e stops, so the turn onto the next one is a curve clear of the crossing:
 * the half width of the widest other road there, a little at plain bends, never more than ~40 % of the edge. */
/** The direction an edge leaves node n in (over its first few metres). */
function dirOut(e: number, n: number): { x: number; z: number } {
  const pts = edges[e].pts, fromA = edges[e].a === n;
  const p0 = fromA ? pts[0] : pts[pts.length - 1], p1 = fromA ? pts[Math.min(pts.length - 1, 3)] : pts[Math.max(0, pts.length - 4)];
  const l = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
  return { x: (p1.x - p0.x) / l, z: (p1.z - p0.z) / l };
}
const trimCache = new Map<number, number>();
const clearCache = new Map<number, number>();
/** The trim, pushed back at a junction while a car waiting at that stop line would stand on another car's turn
 * (a slanted street at la Salida: the cars turning across it swept right over the one waiting there). */
function trim(n: number, e: number): number {
  const key = n * 100000 + e;
  const hit = clearCache.get(key);
  if (hit !== undefined) return hit;
  let j = baseTrim(n, e);
  if (degree[n] >= 3 && edges[e].a !== edges[e].b) {
    const din: 1 | -1 = edges[e].b === n ? 1 : -1, lin = lane(e, din);
    // every turn there between two other edges (a car's curve from its stop line to the next lane)
    const curves: P2[][] = [];
    for (const a of ROAD_GRAPH.adj[n]) {
      if (a === e || !usable[a] || edges[a].a === edges[a].b) continue;
      const da: 1 | -1 = edges[a].b === n ? 1 : -1;
      if (oneWay[a] && da < 0) continue;
      const la = lane(a, da), B = at(la, la.len - baseTrim(n, a));
      for (const b of ROAD_GRAPH.adj[n]) {
        if (b === e || b === a || !usable[b] || edges[b].a === edges[b].b) continue;
        const db: 1 | -1 = edges[b].a === n ? 1 : -1;
        if (oneWay[b] && db < 0) continue;
        const C = at(lane(b, db), baseTrim(n, b)), d = Math.hypot(C.x - B.x, C.z - B.z), k = d * 0.42;
        const c1 = { x: B.x + B.fx * k, z: B.z + B.fz * k }, c2 = { x: C.x - C.fx * k, z: C.z - C.fz * k }, pts: P2[] = [];
        for (let i = 0; i <= 12; i++) {
          const t = i / 12, u = 1 - t;
          pts.push({ x: u * u * u * B.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * C.x, z: u * u * u * B.z + 3 * u * u * t * c1.z + 3 * u * t * t * c2.z + t * t * t * C.z });
        }
        curves.push(pts);
      }
    }
    // and the first metres of every other lane leaving there (a street meeting another at a shallow slant waited
    // right beside the lane the turning cars drive off along: el Malecón, 2026-12-20)
    for (const b of ROAD_GRAPH.adj[n]) {
      if (b === e || !usable[b] || edges[b].a === edges[b].b) continue;
      const db: 1 | -1 = edges[b].a === n ? 1 : -1;
      if (oneWay[b] && db < 0) continue;
      const lb = lane(b, db), t0 = baseTrim(n, b), pts: P2[] = [];
      for (let t = 0; t <= 8; t += 2) pts.push(at(lb, t0 + t));
      curves.push(pts);
    }
    const blocked = (jj: number) => [1, 3, 5].some((back) => {
      const q = at(lin, lin.len - jj - back);
      return curves.some((c) => c.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < 2 * HALF.x + 0.7)); // (two typical half widths + room)
    });
    const cap = Math.min(j + 12, lin.len * 0.45);
    while (j < cap && blocked(j)) j += 1;
  }
  clearCache.set(key, j);
  return j;
}
function baseTrim(n: number, e: number): number {
  const key = n * 100000 + e;
  const hit = trimCache.get(key);
  if (hit !== undefined) return hit;
  let j = 2;
  if (degree[n] === 2) {
    // a plain bend between two pieces: room for a ~7 m radius curve
    const o = ROAD_GRAPH.adj[n].find((o) => o !== e && usable[o]);
    if (o !== undefined) {
      const a = dirOut(e, n), b = dirOut(o, n), turn = Math.PI - Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.z * b.z)));
      j = Math.max(2, Math.min(9, 7 * Math.tan(Math.min(1.3, turn / 2))));
    }
  }
  if (degree[n] >= 3) for (const o of ROAD_GRAPH.adj[n]) if (o !== e && usable[o]) j = Math.max(j, edges[o].r.w / 2 + 1.5);
  if (degree[n] <= 1) j = 3.5; // dead end: room to turn round
  j = Math.min(j, lane(e, 1).len * 0.4);
  trimCache.set(key, j);
  return j;
}
/** A piece of a car's trip: its lane of edge e (from the trim at its start to the trim at its end) and then the curve
 * onto the next edge's lane. `conn` = where the curve starts. Cached per (edge, dir, next edge, next dir). */
interface Piece extends Lane { e: number; dir: 1 | -1; ne: number; nd: 1 | -1; node: number; conn: number; junction: boolean }
const pieceCache = new Map<number, Piece>();
function piece(e: number, dir: 1 | -1, ne: number, nd: 1 | -1): Piece {
  // (a number, not a string: a string key built every call was most of the traffic's garbage, fps-drops session)
  const key = ((e * 2 + (dir > 0 ? 1 : 0)) * edges.length + ne) * 2 + (nd > 0 ? 1 : 0);
  let p = pieceCache.get(key);
  if (p) return p;
  const l = lane(e, dir), l2 = lane(ne, nd), node = endNode(e, dir);
  const s0 = trim(startNode(e, dir), e), s1 = Math.max(s0 + 0.5, l.len - trim(node, e));
  const pts: P2[] = [];
  const A = at(l, s0);
  pts.push({ x: A.x, z: A.z });
  for (let k = 0; k < l.pts.length; k++) if (l.cum[k] > s0 + 0.3 && l.cum[k] < s1 - 0.3) pts.push(l.pts[k]);
  const B = at(l, s1), C = at(l2, trim(node, ne));
  pts.push({ x: B.x, z: B.z });
  const conn = mkLane(pts).len;
  // the curve: a cubic from the end of this lane to the start of the next, along both lanes' directions (a U-turn
  // at a dead end gets fixed handles so it swings round)
  const d = Math.hypot(C.x - B.x, C.z - B.z), uturn = B.fx * C.fx + B.fz * C.fz < -0.7;
  const k = uturn ? 5 : d * 0.42;
  const c1 = { x: B.x + B.fx * k, z: B.z + B.fz * k }, c2 = { x: C.x - C.fx * k, z: C.z - C.fz * k };
  const steps = Math.max(2, Math.min(10, Math.ceil(d / 1.5) + (uturn ? 6 : 0)));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    pts.push({
      x: u * u * u * B.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * C.x,
      z: u * u * u * B.z + 3 * u * u * t * c1.z + 3 * u * t * t * c2.z + t * t * t * C.z,
    });
  }
  p = { ...mkLane(pts), e, dir, ne, nd, node, conn, junction: takesTurns[node] };
  pieceCache.set(key, p);
  return p;
}
/** Where to go after edge e: straight on is likelier than a turn, right likelier than left; back only at a dead end
 * (each car has its own leaning, so some wander more). */
function pickNext(e: number, dir: 1 | -1, wander: number, rnd = Math.random): { e: number; dir: 1 | -1 } {
  const n = endNode(e, dir), l = lane(e, dir), f = at(l, l.len - 0.01);
  const opts: { e: number; dir: 1 | -1; w: number }[] = [];
  for (const o of ROAD_GRAPH.adj[n]) {
    if (!usable[o]) continue;
    const E = edges[o];
    for (const d of [1, -1] as const) {
      if ((d > 0 ? E.a : E.b) !== n) continue;
      if (oneWay[o] && d < 0) continue;
      if (o === e && d !== dir) continue; // no U-turn unless it's a dead end
      const g = at(lane(o, d), 0.01), dot = f.fx * g.fx + f.fz * g.fz, cross = f.fx * g.fz - f.fz * g.fx;
      const w = dot > 0.8 ? 3 : dot < -0.7 ? 0.2 : cross > 0 ? 1.4 * wander : wander;
      opts.push({ e: o, dir: d, w });
    }
  }
  if (!opts.length) return { e, dir: oneWay[e] ? dir : ((-dir) as 1 | -1) };
  let r = rnd() * opts.reduce((a, o) => a + o.w, 0);
  for (const o of opts) if ((r -= o.w) <= 0) return o;
  return opts[opts.length - 1];
}
/** Spawn candidates: usable edges weighted by length (so long roads get their share, short stubs don't fill up). */
const CARS_MIN = 6, CARS_MAX = 46;
/** Spawned up to here: ahead (in view) only past 300 m, so the ring 300–SPAWN_FAR refills the road in front (removal
 *  of cars out of view starts at 380 m). */
const SPAWN_FAR = 375;
const spawnable = edges.map((_, i) => i).filter((i) => usable[i] && edges[i].len >= 20);
/** Spawn weight per metre (user 2026-12-21): the hill roads up el Mirador and el Faro a third (seen from their tops
 *  they read crowded), la Sierra and the bridges 1.6 (the open road looked empty). */
const HILL = /^(la Subida|la calle del Faro|la glorieta del (Mirador|Faro))$/;
const spawnLen = edges.map((e) => e.len * (HILL.test(e.r.name) ? 0.35 : e.r.kind === 'highway' || e.r.kind === 'bridge' ? 1.6 : 1));

export class Traffic {
  enabled = true;
  /** Cars kept around the van per km of road near it (user 2026-12-21: a fixed 34 crowded el Faro's top, 0.6 km of
   *  road around it, and left la Sierra empty): the target is `perKm` × the road within the spawn box, clamped. */
  perKm = 8.5;
  private target = 0;
  /** Townsfolk crossing at a zebra (walkers.ts fills it each frame): the cars wait for them. */
  peds: readonly { x: number; z: number }[] = [];
  private cars: TCar[] = [];
  /** [kind][0 near | 1 far]: paint (colour per car), trim (vertex colours), tail (dim / braking per car). */
  private draws: { paint: THREE.InstancedMesh; trim: THREE.InstancedMesh; tail: THREE.InstancedMesh | null; beacon: THREE.InstancedMesh | null; n: number }[][];
  /** contact shadows under them */
  private shade: THREE.InstancedMesh;
  private flat = new THREE.Object3D();
  private tmp = new THREE.Object3D();
  private lamp = new THREE.Matrix4();
  private pv = new THREE.Matrix4();
  private col = new THREE.Color();
  private tailDim = new THREE.Color(TAIL_DIM);
  private tailBrake = new THREE.Color(TAIL_BRAKE);
  private walkPt: LanePoint = { x: 0, z: 0, fx: 0, fz: 0 };
  private h0: LanePoint = { x: 0, z: 0, fx: 0, fz: 0 };
  private h1: LanePoint = { x: 0, z: 0, fx: 0, fz: 0 };
  private kt = { x: 0, y: 0, z: 0 };
  private q = new THREE.Quaternion();
  private euler = new THREE.Euler(0, 0, 0, 'YXZ');
  /** Which car holds each junction while it turns there. */
  private locks = new Map<number, number>();
  /** What the camera sees (cars appear and go only out of view). */
  private frustum = new THREE.Frustum();
  private hasView = false;
  private sphere = new THREE.Sphere(new THREE.Vector3(), 3);
  private camPos = new THREE.Vector3();
  /** Spawn candidates near the van, weighted by length, refreshed now and then. */
  private near: { e: number; cum: number }[] = [];
  private nearAt = { x: Infinity, z: Infinity };

  private world: RAPIER.World;
  constructor(scene: THREE.Scene, world: RAPIER.World) {
    this.world = world;
    const MAX = 60;
    this.shade = new THREE.InstancedMesh(contactGeometry(HALF.x * 2 + 0.9, HALF.z * 2 + 1.1), contactMaterial(0.55), MAX);
    this.shade.renderOrder = -1;
    this.shade.frustumCulled = false;
    this.shade.count = 0;
    scene.add(this.shade);
    const paintMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, vertexColors: true });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, emissive: 0x2a0606 });
    const beaconMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, emissive: 0x303030 });
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, far: boolean, ink: boolean, tint: THREE.Color | null, max = MAX) => {
      const m = new THREE.InstancedMesh(geo, mat, max);
      m.count = 0;
      m.visible = false;
      m.frustumCulled = false;
      // (the far model only shows past LOD_NEAR, outside the sun's shadow box: no shadow pass for it)
      m.castShadow = !far && ink;
      m.receiveShadow = true;
      m.userData.ink = ink;
      if (tint) m.setColorAt(0, tint); // (allocates instanceColor before the first compile)
      scene.add(m);
      return m;
    };
    this.draws = TRAFFIC_CAR_KINDS.map((k) => [false, true].map((far) => {
      const g = trafficCarParts(k, far);
      return {
        // (ink: the body's line on both; the trim's (wheels, bumpers, roof) only near: far off the body's is enough)
        paint: mk(g.paint, paintMat, far, true, this.col.setHex(TRAFFIC_CAR_PALETTE[k][0])),
        trim: mk(g.trim, trimMat, far, !far, null),
        tail: g.tail && mk(g.tail, tailMat, far, false, this.tailDim),
        // (two lamps per patrol car)
        beacon: g.beacon && mk(g.beacon, beaconMat, far, false, this.col.setHex(BEACON_OFF), PATROL_MAX * 2),
        n: 0,
      };
    }));
  }

  /** Positions of the cars still driving (for the van's near-miss checks and the minimap later). */
  get all(): readonly TCar[] {
    return this.cars;
  }

  /** Is this point on screen (and not far off in the fog)? */
  private seen(x: number, z: number, far = 420): boolean {
    if (!this.hasView) return false;
    if (Math.hypot(x - this.camPos.x, z - this.camPos.z) > far) return false;
    this.sphere.center.set(x, surfaceY(x, z) + 1, z);
    return this.frustum.intersectsSphere(this.sphere);
  }

  private refreshNear(vx: number, vz: number): void {
    if (Math.hypot(vx - this.nearAt.x, vz - this.nearAt.z) < 40) return;
    this.nearAt = { x: vx, z: vz };
    this.near = [];
    let cum = 0;
    for (const e of spawnable) {
      const pts = edges[e].pts;
      let close = false;
      for (let i = 0; i < pts.length && !close; i += 4) close = Math.abs(pts[i].x - vx) < 360 && Math.abs(pts[i].z - vz) < 360;
      if (!close) continue;
      cum += spawnLen[e];
      this.near.push({ e, cum });
    }
    this.target = Math.round(Math.min(CARS_MAX, Math.max(CARS_MIN, (cum / 1000) * this.perKm)));
  }

  private spawn(vx: number, vz: number): void {
    const total = this.near.length ? this.near[this.near.length - 1].cum : 0;
    if (!total) return;
    for (let tries = 0; tries < 12; tries++) {
      const r = Math.random() * total;
      const e = this.near.find((n) => n.cum >= r)!.e;
      const dir: 1 | -1 = oneWay[e] || Math.random() < 0.5 ? 1 : -1;
      const wander = 0.6 + Math.random() * 0.9;
      const nx = pickNext(e, dir, wander), pc = piece(e, dir, nx.e, nx.dir);
      if (pc.conn < 6) continue;
      // (a long edge reaches far out of the ring: a few tries along it)
      let s = 0, p = at(pc, 0), d = 0;
      for (let k = 0; k < 4; k++) {
        s = Math.random() * (pc.conn - 4);
        p = at(pc, s);
        d = Math.hypot(p.x - vx, p.z - vz);
        if (d >= 90 && d <= SPAWN_FAR) break;
      }
      if (d < 90 || d > SPAWN_FAR) continue;
      if (this.seen(p.x, p.z) && d < 300) continue; // never pops up in sight
      if (this.cars.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 16)) continue;
      const y = surfaceY(p.x, p.z) + HALF.y + 0.05 + ASPH_LIFT;
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, y, p.z));
      // (the burbuja and the convertible like the coast; the patrol car is rare and never more than PATROL_MAX)
      const coastal = landDist(p.x, p.z) < 45 || edges[e].r.name.includes('Malecón');
      const kind = pickTrafficCarKind(coastal, this.cars.filter((c) => c.kind === 'patrulla').length >= PATROL_MAX);
      const B = BOX[kind], pal = TRAFFIC_CAR_PALETTE[kind];
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(B.x, B.y, B.z).setTranslation(0, B.cy, 0).setDensity(75).setFriction(0.6).setRestitution(0.2), body);
      const fast = edges[e].r.kind === 'loop' || edges[e].r.kind === 'highway';
      const vmax = (fast ? 13.5 : 9.5) * (0.85 + Math.random() * 0.3);
      this.cars.push({
        id: nextId++, body, p: pc, s, v: vmax * 0.7, vmax, wander, patience: 1.5 + Math.random() * 2.5, gap: 5.8 + Math.random() * 2.2,
        wait: 0, lock: -1, free: false, freeT: 0, kind, hx: B.x, hz: B.z, color: pal[Math.floor(Math.random() * pal.length)], brake: 0, far: false, x: p.x, z: p.z, fx: p.fx, fz: p.fz, np: null,
      });
      return;
    }
  }

  private unlock(c: TCar): void {
    if (c.lock >= 0 && this.locks.get(c.lock) === c.id) this.locks.delete(c.lock);
    c.lock = -1;
  }

  private remove(i: number): void {
    this.unlock(this.cars[i]);
    this.world.removeRigidBody(this.cars[i].body);
    this.cars.splice(i, 1);
  }

  clear(): void {
    while (this.cars.length) this.remove(this.cars.length - 1);
  }

  /** Before the physics step: drive the cars, knock the ones the van runs into. */
  step(dt: number, van: RAPIER.RigidBody): void {
    if (!this.enabled) {
      if (this.cars.length) this.clear();
      return;
    }
    const vp = van.translation(), vv = van.linvel();
    // keep the count around the van: cars leave only out of sight (or very far), loose ones a bit sooner
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i], d = Math.hypot(c.x - vp.x, c.z - vp.z);
      if (d > 520 || (d > (c.free ? 140 : 380) && !this.seen(c.x, c.z))) this.remove(i);
    }
    this.refreshNear(vp.x, vp.z);
    for (let k = 0; k < 2 && this.cars.length < this.target; k++) this.spawn(vp.x, vp.z);

    for (const c of this.cars) {
      if (c.free) {
        const t = c.body.translation();
        (c.x = t.x), (c.z = t.z);
        c.freeT += dt;
        c.brake = 0;
        continue;
      }
      // the van runs into it (a real contact in the last step, not just passing close: a near miss used to knock the
      // car loose and so never paid, user 2026-12-19): from now on a loose body
      const dist = Math.hypot(vp.x - c.x, vp.z - c.z);
      if (dist < 7 && this.touching(van, c.body)) {
        const rel = Math.hypot(vv.x - c.fx * c.v, vv.z - c.fz * c.v);
        if (rel > 2.5) {
          c.free = true;
          this.unlock(c);
          c.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
          c.body.setLinvel({ x: c.fx * c.v, y: 0, z: c.fz * c.v }, true);
          continue;
        }
      }
      const pc = c.p;
      // its pace, eased for the bend ahead (the turn over the next 16 m as a radius: v = √(a·R))
      const h0 = atInto(pc, c.s + 2, this.h0), h1 = atInto(pc, Math.min(pc.len - 0.01, c.s + 16), this.h1); // (h1: the end of this piece at most, it already holds the turn)
      const ang = Math.acos(Math.max(-1, Math.min(1, h0.fx * h1.fx + h0.fz * h1.fz)));
      let target = ang > 0.05 ? Math.min(c.vmax, Math.max(3.2, Math.sqrt(3.2 * (14 / ang)))) : c.vmax;
      // junctions: one car turns at a time; the rest wait at their stop line (a patient while, then they just go)
      if (pc.junction && c.lock !== pc.node && c.s < pc.conn) {
        // (its nose stops where a 4.2 m car's would: a long one waits a little further back)
        const toLine = pc.conn - 1 - Math.max(0, c.hz - HALF.z) - c.s;
        if (toLine < 4 + c.v * 1.3) {
          if (this.junctionFree(c, pc.node, c.wait > c.patience)) {
            this.unlock(c);
            // (an impatient car taking the junction from a holder still stopped at its line: that one asks again,
            // else both went at once when the holder moved off)
            const held = this.cars.find((o) => o.id === this.locks.get(pc.node));
            if (held && held.s < held.p.conn - 0.5) held.lock = -1;
            this.locks.set(pc.node, c.id);
            c.lock = pc.node;
            c.wait = 0;
          } else {
            target = Math.min(target, Math.max(0, toLine * 0.8));
            if (c.v < 1) c.wait += dt;
          }
        }
      }
      // whatever is ahead in its lane (the van, other cars): keep its gap
      const rx = -c.fz, rz = c.fx;
      // (only what goes its way: a car crossing or waiting across a junction is the junction's turn-taking business,
      // braking for it locked whole queues)
      // (gap = centre to centre for two 4.2 m cars: longer ones add what they have beyond that)
      if (Math.abs(vp.y - c.body.translation().y) < 4) target = this.keepGap(c, target, vp.x, vp.z, Math.max(0, vv.x * c.fx + vv.z * c.fz), VAN_HZ, c.fx, c.fz); // (not on a deck above/below)
      // (one on its turn doesn't brake for a car waiting at a line of that crossing: that one waits for it; at a
      // merge it sat 'ahead' of the turning car and the two waited for each other)
      const turningAt = c.s > pc.conn - 0.5 ? pc.node : -1;
      for (const o of this.cars) {
        if (o === c || (o.p.node === turningAt && o.s < o.p.conn && !o.free)) continue;
        if (o.free) target = this.keepGap(c, target, o.x, o.z, 0, o.hz, c.fx, c.fz);
        else target = this.keepGap(c, target, o.x, o.z, o.v, o.hz, o.fx, o.fz);
      }
      // townsfolk on a zebra in front of it (walkers.ts): stop short of them, whichever lane they're in
      for (const p of this.peds) {
        const ddx = p.x - c.x, ddz = p.z - c.z;
        if (Math.abs(ddx) > 30 || Math.abs(ddz) > 30) continue;
        const along = ddx * c.fx + ddz * c.fz;
        if (along > 0 && along < 8 + c.hz + c.v * 1.6 && Math.abs(ddx * rx + ddz * rz) < 3.4) target = Math.min(target, Math.max(0, (along - c.hz - 2) * 0.9));
      }
      // about to drive into another car whatever its heading (two cars curving into the same short edge from
      // different streets ran into each other, user 2026-12-20): the one with the higher id yields, so two of them
      // never wait for each other
      for (const o of this.cars) {
        if (o === c || o.free || o.id > c.id) continue;
        const ddx = o.x - c.x, ddz = o.z - c.z;
        if (Math.abs(ddx) > 8 || Math.abs(ddz) > 8) continue;
        const along = ddx * c.fx + ddz * c.fz, side = ddx * rx + ddz * rz, room = c.hz + o.hz + 0.4;
        if (along > 0.5 && along < room + 0.9 && Math.abs(side) < c.hx + o.hx + 0.7) target = Math.min(target, Math.max(0, (along - room) * 0.9));
      }
      // brake lights: slowing down for real, or held at a line
      c.brake = target < c.v - 0.4 || (c.v < 0.6 && target < 0.6) ? 0.35 : Math.max(0, c.brake - dt);
      c.v += Math.max(-9 * dt, Math.min(3 * dt, target - c.v));
      c.s += c.v * dt;
      while (c.s > c.p.len) {
        c.s -= c.p.len;
        this.unlock(c);
        // the piece just driven ended where the next edge's lane starts: go on from there
        c.p = this.nextPiece(c);
        c.np = null;
      }
      const p = atInto(c.p, c.s, this.h0);
      // ease the heading a little (the curves are smooth already)
      const k = 1 - Math.exp(-14 * dt);
      c.fx += (p.fx - c.fx) * k;
      c.fz += (p.fz - c.fz) * k;
      const fl = Math.hypot(c.fx, c.fz) || 1;
      (c.fx /= fl), (c.fz /= fl);
      (c.x = p.x), (c.z = p.z);
      // pitch with the road
      const yb = surfaceY(p.x - c.fx * 1.6, p.z - c.fz * 1.6), yf = surfaceY(p.x + c.fx * 1.6, p.z + c.fz * 1.6);
      this.euler.set(-Math.atan2(yf - yb, 3.2), Math.atan2(c.fx, c.fz), 0);
      this.q.setFromEuler(this.euler);
      const kt = this.kt;
      (kt.x = p.x), (kt.y = (yb + yf) / 2 + HALF.y + 0.05 + ASPH_LIFT), (kt.z = p.z);
      c.body.setNextKinematicTranslation(kt);
      c.body.setNextKinematicRotation(this.q);
    }
  }
  /** Car c's target speed kept behind something at (ox, oz) going ov m/s along (ofx, ofz), ohz its half length. */
  // (phase 8, 2026-12-23: was a closure made per car per physics step, ~250k in 90 s: the old-space garbage behind
  // the major GC pauses)
  private keepGap(c: TCar, target: number, ox: number, oz: number, ov: number, ohz: number, ofx: number, ofz: number): number {
    const rx = -c.fz, rz = c.fx;
    if (ofx * c.fx + ofz * c.fz < 0.35) return target;
    const ddx = ox - c.x, ddz = oz - c.z;
    if (Math.abs(ddx) > 40 || Math.abs(ddz) > 40) return target;
    const gap = c.gap + c.hz + ohz - 2 * HALF.z;
    const along = ddx * c.fx + ddz * c.fz, side = ddx * rx + ddz * rz, reach = gap + 2 + c.v * 1.4;
    if (along <= 0 || along >= reach) return target;
    // on a curve the car ahead is off to the side of the straight line: measure it from its own path there
    // (one coming round a bend ran into one waiting just past it)
    let lat = Math.abs(side);
    if (lat >= 2.2) {
      // (walks its path: this piece, then the next one it will take; from the first metre that can come within
      // 2.2 m of it (a point d m along the path is at most d m from the car), up to the first one that does)
      lat = Infinity;
      for (let d = Math.max(1, Math.ceil(Math.hypot(ddx, ddz) - 2.2)); d <= reach && lat >= 2.2; d += 1) {
        const q = this.pathAt(c, c.s + d);
        lat = Math.min(lat, Math.hypot(ox - q.x, oz - q.z));
      }
    }
    return lat < 2.2 ? Math.min(target, Math.max(0, Math.min(ov, (along - gap) * 0.9))) : target;
  }
  /** A point on car c's path `s` m along its piece, running on into the next piece it will take. */
  private pathAt(c: TCar, s: number): { x: number; z: number } {
    if (s <= c.p.len) return atInto(c.p, s, this.walkPt);
    return atInto(this.nextPiece(c), s - c.p.len, this.walkPt);
  }
  /** The piece car c takes after its current one (picked once). */
  private nextPiece(c: TCar): Piece {
    if (!c.np) {
      const nx = pickNext(c.p.ne, c.p.nd, c.wander);
      c.np = piece(c.p.ne, c.p.nd, nx.e, nx.dir);
    }
    return c.np;
  }
  /** May car c start its turn at junction n? Nobody else holds it or a junction right beside it (some crossings are
   * two graph nodes a few metres apart); after its patience runs out it goes anyway, unless a car is turning there. */
  private junctionFree(c: TCar, n: number, impatient: boolean): boolean {
    const N = ROAD_GRAPH.nodes[n];
    for (const [m, id] of this.locks) {
      if (id === c.id) continue;
      const M = ROAD_GRAPH.nodes[m];
      if (Math.abs(M.x - N.x) > JUNCTION_NEAR || Math.abs(M.z - N.z) > JUNCTION_NEAR) continue;
      const o = this.cars.find((o) => o.id === id);
      if (!o || o.free) continue;
      // a holder that is itself held up (queued behind a car waiting here) doesn't block: that locked whole queues
      // (a holder still rolling up to its line counts as turning: an impatient car took the lock from one doing
      // 8 m/s 4 m before it and they met in the middle, 2026-12-20)
      const turning = o.v > 0.8 && (o.s > o.p.conn - 2 || o.p.conn - o.s < 4 + o.v * 1.3);
      if (m === n ? !impatient || turning : turning) return false;
    }
    // nor while another car is still driving through the crossing: on its curve there, or just out of it with its
    // tail still in it (a long car's rear), whatever its lock (two cars merging onto one street ended up in each
    // other). Not a stopped one: queued in or just past a small ring's crossings they locked it for good.
    for (const o of this.cars) {
      if (o === c || o.free) continue;
      // (first come, first served: one waiting there longer goes first; a stream from one street starved another)
      if (o.p.node === n && o.lock !== n && o.wait > c.wait + 0.5) return false;
      if (o.v < 0.8) continue;
      const curve = o.s > o.p.conn - 0.5;
      const on = curve ? o.p.node : o.s < o.hz + 1 ? startNode(o.p.e, o.p.dir) : -1;
      if (on < 0) continue;
      const M = ROAD_GRAPH.nodes[on];
      if (on === n || (Math.abs(M.x - N.x) < JUNCTION_NEAR && Math.abs(M.z - N.z) < JUNCTION_NEAR)) return false;
    }
    return true;
  }

  /** Do the van and this car actually touch (a contact manifold with a point at ≤ 5 cm)? */
  private touching(van: RAPIER.RigidBody, car: RAPIER.RigidBody): boolean {
    const cc = car.collider(0);
    let hit = false;
    for (let i = 0; i < van.numColliders() && !hit; i++)
      this.world.contactPair(van.collider(i), cc, (m) => {
        for (let k = 0; k < m.numContacts(); k++) if (m.contactDist(k) < 0.05) hit = true;
      });
    return hit;
  }

  /** After the step: draw them. */
  sync(camera?: THREE.Camera): void {
    if (camera) {
      camera.updateMatrixWorld();
      this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      this.camPos.setFromMatrixPosition(camera.matrixWorld);
      this.hasView = true;
    }
    for (const ds of this.draws) for (const d of ds) d.n = 0;
    const n = Math.min(this.cars.length, this.shade.instanceMatrix.count), blink = performance.now() / 200;
    for (let i = 0; i < n; i++) {
      const c = this.cars[i], t = c.body.translation(), r = c.body.rotation();
      this.tmp.position.set(t.x, t.y, t.z);
      this.tmp.quaternion.set(r.x, r.y, r.z, r.w);
      this.tmp.updateMatrix();
      if (this.hasView) {
        const d = Math.hypot(t.x - this.camPos.x, t.z - this.camPos.z);
        c.far = d > LOD_NEAR + (c.far ? -LOD_HYST : LOD_HYST);
      }
      const D = this.draws[KIND_INDEX.get(c.kind)!][c.far ? 1 : 0], k = D.n++;
      D.paint.setMatrixAt(k, this.tmp.matrix);
      D.trim.setMatrixAt(k, this.tmp.matrix);
      D.paint.setColorAt(k, this.col.setHex(c.color));
      if (D.tail) {
        D.tail.setMatrixAt(k, this.tmp.matrix);
        D.tail.setColorAt(k, c.brake > 0 ? this.tailBrake : this.tailDim);
      }
      if (D.beacon && 2 * k + 1 < D.beacon.instanceMatrix.count) {
        // the light bar: left red / right blue, taking turns ~2.5 times a second (each car on its own beat)
        const on = Math.floor(blink + c.id * 0.37) % 2;
        for (const j of [0, 1]) {
          this.lamp.makeTranslation(j ? -BEACON_X : BEACON_X, 0, 0).premultiply(this.tmp.matrix);
          D.beacon.setMatrixAt(2 * k + j, this.lamp);
          D.beacon.setColorAt(2 * k + j, this.col.setHex(on === j ? BEACON_ON[j] : BEACON_OFF));
        }
      }
      // (yaw only, on the ground under the box)
      const yaw = Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.x * r.x));
      this.flat.position.set(t.x, t.y - 0.72, t.z);
      this.flat.rotation.set(0, yaw, 0);
      this.flat.scale.set(c.hx / HALF.x, 1, c.hz / HALF.z);
      this.flat.updateMatrix();
      this.shade.setMatrixAt(i, this.flat.matrix);
    }
    this.shade.count = n;
    upload(this.shade.instanceMatrix, n);
    for (const ds of this.draws) for (const d of ds) {
      this.show(d.paint, d.n);
      this.show(d.trim, d.n);
      if (d.tail) this.show(d.tail, d.n);
      if (d.beacon) this.show(d.beacon, Math.min(2 * d.n, d.beacon.instanceMatrix.count));
    }
  }
  private show(m: THREE.InstancedMesh, n: number): void {
    m.count = n;
    m.visible = n > 0;
    if (!n) return;
    // (only the instances in use go up to the GPU: the whole capacity was ~25 buffers a frame, fps-drops session)
    upload(m.instanceMatrix, n);
    if (m.instanceColor) upload(m.instanceColor, n);
  }
}
