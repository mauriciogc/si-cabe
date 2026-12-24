// The level ("las Islas", stage 3, third layout, from the user's own sketch): three islands joined by four bridges.
// A highway circuit runs around each island and over the bridges, fenced so you can't leave it except into the
// towns; inside the loops the towns are dense blocks of buildings (greybox for now) cut by warped street grids.
// North: el Pueblo with el Faro, la Sierra over the mountains through el Túnel, el Mirador's town and its hairpins.
// Centre: el Centro with la Glorieta, la Diagonal, el Estadio (a street runs through it) and the Malecón lobe.
// South: los Residenciales with el Parque, la Plaza Comercial (a street runs through it), el Puerto and la Salida.
// Deliveries go to ~40 marked zones (pads beside the streets). Pure: no three.js, runs in node for the lab.
import { nameBusinesses, type Biz } from './business.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import type { Vec3 } from './car.ts';
import { BAKE_RECORD, loadBake } from './bake.ts';
import { USER_EDITS } from './edits.ts';
import { ZONE_EDITS } from './zone-edits.ts';
import { FIXED_ZONES } from './zone-fixed.ts';
import { BUMP_LIST } from './bump-list.ts';
import { bumpHalf, bumpLiftAt, bumpMesh, type BumpPlan } from './bumps.ts';
import { makePark, makeLomaPark, bridgeLift, type Park, type LakePark } from './park.ts';

/** The jump bumps across the asphalt (user 2026-12-23; placed by the user, src/sim/bump-list.ts, bumps.ts' shape):
 *  a hump of the street itself, eased to nothing at the kerbs. Solid (buildLevel), drawn in the tiles (town.ts), and
 *  in surfaceY so the traffic and the townsfolk go over them, not through. */
export const BUMPS: readonly BumpPlan[] = BUMP_LIST;
const BUMP_BOX = BUMPS.map((b) => ({ b, r2: (bumpHalf(b) + b.w / 2) ** 2 }));
/** Roads with hand-set height profiles (see HELD below): the user's edits leave them alone. */
const HELD_NAMES = new Set(['la Subida', 'la glorieta del Mirador', 'la calle del Faro', 'la glorieta del Faro']);

/** Hash of this file's source: vite.config.ts writes it in for the browser, which then loads the baked land, heights
 * and masses made from this very source (bake.ts); node keeps 'unbaked' and computes everything. */
const LEVEL_HASH: string = 'unbaked';
const BAKE = await loadBake(LEVEL_HASH);

export interface BlockDef {
  kind: 'block';
  x: number;
  z: number;
  /** Base height (the collider runs from here up to y + h). Defaults to the ground under the centre. */
  y?: number;
  w: number; // size along local x
  d: number; // size along local z (the front looks at local +z)
  h: number;
  color: number;
  yaw?: number;
  /** How the view dresses it (the collider is always this box). */
  look?: 'plain' | 'shop' | 'stand' | 'mall' | 'faro' | 'kiosk' | 'lookout' | 'tree' | 'palm' | 'house' | 'letters' | 'hidden';
  sign?: string; // place name painted on the facade
  /** A business's look (business.ts): its colours and rooftop icon. */
  biz?: Biz;
  /** Too low or hidden to "pass close" (no near-miss tips). */
  flat?: boolean;
}

export interface PropDef {
  kind: 'cone' | 'crate' | 'barrel' | 'lamp' | 'light' | 'bench' | 'bin' | 'bollard' | 'cart' | 'table' | 'pot' | 'cooler' | 'lounger' | 'parasol'; // light = a traffic light (semáforo)
  x: number;
  y: number; // above the ground
  z: number;
  yaw?: number; // a light: the way its lamps face (toward the traffic coming at it)
  /** a light: its phase (s) in the shared cycle (`lightState`) */
  phase?: number;
  /** cart / table / pot / cooler: which colours of the view's palette it wears */
  tint?: number;
  /** a lamp: 'lantern' = the piers' and lookouts' teal post with two glass lanterns (2026-12-21, user: "faroles más bonitos") */
  style?: 'lantern';
}

/** A delivery zone: a marked pad beside a street (or a special place: the stadium field, the mall, a pier end). */
export interface ZoneRect {
  x: number;
  z: number;
  y: number;
  yaw: number; // local +z points from the street into the pad
  w: number; // along the street (local x)
  d: number; // across (local z)
}

export interface SpotDef {
  name: string;
  /** The point on the street in front of the zone (routes and pickups go here). */
  x: number;
  z: number;
  y: number;
  zone: ZoneRect;
  /** Where the customer waits: on the curb at the pad's edge. */
  curb: P2;
  /** Where the floating name label goes. */
  label?: { x: number; y: number; z: number };
  /** The name it was laid out with (zone-fixed.ts / zone-edits.ts match on it); `name` is the one shown. */
  key?: string;
  /** Its business (kind, colours, icon), if it is one (business.ts). */
  biz?: Biz;
  /** Where it lies when that isn't beside a street (World Polish 2026-12-20): inside el Estadio, in a park, on a
   *  glorieta's island, on a pier or a bridge. Picks kinds that make sense there (business.ts) and how the view marks it
   *  (no sign on a plaza, a little stall on a pier). */
  ctx?: SpotCtx;
}
export type SpotCtx = 'stadium' | 'park' | 'island' | 'pier' | 'bridge' | 'beach';

export type P2 = { x: number; z: number };

export type RoadKind = 'town' | 'loop' | 'highway' | 'bridge' | 'pier' | 'path';

export interface RoadDef {
  name: string;
  kind: RoadKind;
  w: number;
  /** Smoothing window (m) for its height profile. */
  smooth?: number;
  /** A deck over the water (bridge, pier): not cut into the ground, its own colliders. `arch` = rise mid-span. */
  /** caps: a wood deck wider than the piers it joins (la plaza de la Rueda): both ends closed by a rail, cut where
   *  another road comes in, and its rails run from its very start (it doesn't leave from a street) */
  deck?: {
    /** a point on the side left open (no rail): el Mirador del Mar opens onto the flat top */
    open?: P2;
    /** no rails at all (el mirador del Faro, a terrace on the top since 2026-12-21) */
    bare?: boolean; arch: number; wood?: boolean; towers?: boolean; caps?: boolean;
    /** its far end lands on the ground (el Malecón de la Bajada on Playa La Siesta's sand): left open, no rail across */
    landing?: boolean;
    /** no rails within r of c (la Bajada del Mirador's mouth on el Mirador's top: its zebra's ends on the paving) */
    clear?: { c: P2; r: number } };
  /** 'mall': drawn as the mall's tiled floor (no asphalt, no lines), no traffic (el pasaje de la Plaza, 2026-12-21);
   *  'park': a park's sand way (el paseo del Parque, el paseo de la Loma; drawn by park-dress.ts, no traffic) */
  floor?: 'mall' | 'park';
  surface?: 'asphalt' | 'dirt';
  closed?: boolean;
  /** Filled in at load: the centre line (4 m), the dense line (2 m) and its heights. */
  pts: P2[];
  dense: P2[];
  prof: number[];
}

// ---------------------------------------------------------------------------
// layout: the sketch is 1024 × 1536 px, 1 px = 1.955 m (v3 was 1.15: the user asked for a city 2-3× bigger, 2026-12-18).
// Distances along the sketch scale with SC; street spacing, plazas and buildings stay in metres (SM) so a bigger map
// means more streets, not bigger blocks.

export const MAP_HALF = 1564;
export const CELL = 4.6;
export const GRID_N = Math.round((MAP_HALF * 2) / CELL); // 680 subdivisions per side
export const WATER_Y = -1;
const SC = 1.955;
const SM = 1.15; // metre-sized things that used to be written in sketch px
/** Sketch pixel → world. Seen from above with north (+z) up, the world matches the sketch (+x is to the left). */
const P = (u: number, v: number): P2 => ({ x: (512 - u) * SC, z: (768 - v) * SC });

/** A jacaranda's colour mark on a tree block (the view paints its crown purple). */
const JACARANDA_C = 0xb48be0;

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}
const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const gauss = (t: number) => Math.exp(-t * t);
const xAt = (i: number) => -MAP_HALF + i * CELL;

function polyLen(pts: P2[]): number {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return l;
}

function segDist(p: P2, a: P2, b: P2): { d: number; t: number } {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2));
  return { d: Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t), t };
}

/** segDist's distance alone, with no objects made (the per-frame lookups: nearRoad, streetEdge). */
function segLen(x: number, z: number, a: P2, b: P2): number {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
}

function segCross(a: P2, b: P2, c: P2, d: P2): { p: P2; t: number } | null {
  const r = { x: b.x - a.x, z: b.z - a.z }, s = { x: d.x - c.x, z: d.z - c.z };
  const den = r.x * s.z - r.z * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * s.z - (c.z - a.z) * s.x) / den;
  const u = ((c.x - a.x) * r.z - (c.z - a.z) * r.x) / den;
  if (t < -1e-6 || t > 1 + 1e-6 || u < -1e-6 || u > 1 + 1e-6) return null;
  return { p: { x: a.x + r.x * t, z: a.z + r.z * t }, t };
}

function inPoly(p: P2, poly: P2[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) c = !c;
  }
  return c;
}

/** Catmull-Rom through the control points, sampled about every `step` m (closed: back to the start). */
function spline(c: P2[], step = 4, closed = false): P2[] {
  const n = c.length;
  const at = (i: number) => (closed ? c[((i % n) + n) % n] : c[Math.max(0, Math.min(n - 1, i))]);
  const out: P2[] = [c[0]];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const m = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / step));
    for (let k = 1; k <= m; k++) {
      const t = k / m, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, cc: number, d: number) =>
        0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) });
    }
  }
  return out;
}

/** Resample a polyline every `step` metres (ends kept). */
export function dense(pts: P2[], step = 2): P2[] {
  const out: P2[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.ceil(l / step));
    for (let k = 1; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
  }
  return out;
}

const circle = (c: P2, r: number, n = 14): P2[] =>
  Array.from({ length: n }, (_, k) => ({ x: c.x + Math.cos((k / n) * Math.PI * 2) * r, z: c.z + Math.sin((k / n) * Math.PI * 2) * r }));
/** The point of the circle (c, r) toward p. */
const onCircle = (c: P2, r: number, p: P2): P2 => {
  const l = Math.hypot(p.x - c.x, p.z - c.z) || 1;
  return { x: c.x + ((p.x - c.x) / l) * r, z: c.z + ((p.z - c.z) / l) * r };
};
const ellipse = (c: P2, a: number, b: number, n = 18): P2[] =>
  Array.from({ length: n }, (_, k) => ({ x: c.x + Math.cos((k / n) * Math.PI * 2) * a, z: c.z + Math.sin((k / n) * Math.PI * 2) * b }));
/** A rounded rectangle: |x/a|^p + |z/b|^p = 1, points spread evenly by length. */
export const superellipse = (c: P2, a: number, b: number, p: number, step = 6): P2[] => {
  const fine: P2[] = [];
  for (let k = 0; k < 720; k++) {
    const t = (k / 720) * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t);
    fine.push({ x: c.x + Math.sign(ct) * Math.abs(ct) ** (2 / p) * a, z: c.z + Math.sign(st) * Math.abs(st) ** (2 / p) * b });
  }
  const out: P2[] = [fine[0]];
  let acc = 0;
  for (let k = 1; k < fine.length; k++) {
    acc += Math.hypot(fine[k].x - fine[k - 1].x, fine[k].z - fine[k - 1].z);
    if (acc >= step) (out.push(fine[k]), (acc = 0));
  }
  return out;
};

// ---------------------------------------------------------------------------
// the islands' roads

type RoadIn = Omit<RoadDef, 'pts' | 'dense' | 'prof'> & { ctrl?: P2[]; line?: P2[] };

interface Town {
  name: string;
  loop: P2[]; // its ring road (the circuit runs along it), closed
  grid: { angle: number; a: number; b: number; warp: number; seed: number };
  holes: { c: P2; a: number; b: number; p?: number }[]; // ellipses (m) the street grid stays out of (p: superellipse power, default 2)
  /** The loop the street grid was laid out in before the town grew (user's sketch 2026-12-19): the streets stay exactly
   *  as they were and the ones that met the old edge run on straight to the new loop. */
  grownFrom?: P2[];
}

/** a real stadium (user: not a park one): field + stands inside a ring road, gates on four sides, grass inside */
const STADIUM = { c: P(296, 742), r: 82, ring: 116 };
/** Its gates (angle round the centre, 0 = +x): west where the street from el Muelle del Estadio arrives and east to the
 *  city, straight across the pitch (user's sketch 2026-12-20: the south gate closed). */
const STADIUM_GATES = [-0.17, Math.PI];
/** The pitch (World Polish 2026-12-20, user: "la cancha más grande y con más detalle"): length north-south × width (m),
 *  a running track round it (inner / outer radius) the gates' paving reaches, ad boards behind the goals and along the
 *  sides (a gap at midfield for the way between the gates), the dugouts on the east side. */
export const PITCH = { l: 116, w: 76, track: [70.5, 79.5] as [number, number], gap: 15 };
/** la Plaza Comercial (user 2026-12-19: square and longer, over the two blocks west of it): a rounded-rectangle ring
 *  (a superellipse, `MALL_P`) around two long halls with the passage between them. */
const MALL = (() => {
  const c0 = P(450, 1252), east = c0.x - 84 * SM, west = 318; // world x: the east end stays, the west one reaches the next street
  const ringA = (west - east) / 2;
  return { c: { x: (east + west) / 2, z: c0.z }, w: ringA * 2 - 34, d: 66, ringA, ringB: 47 }; // (ringB: at 56 its north side ran on top of the loop)
})();
const MALL_P = 6;
/** the way across the mall in its middle, north-south (user 2026-12-21: "en medio dos salidas") */
export const MALL_CROSS = 12;
/** la Torre de la Bahía's footprint (half the octagon's width across its flats) */
export const TORRE_FOOT = 8.5;
const GLORIETA = { c: P(545, 712), r: 26 * SM };
/** glorietas are one lane wide (user 2026-12-19) around a bigger island */
const GLOR_W = 8;
const PARQUE = { c: P(245, 1152), r: 21 * SM };
const CHICA = { c: P(555, 1238), r: 17 * SM };
const TUNNEL = { u0: 466, u1: 748 }; // sketch u range of el Túnel on la Sierra (user 2026-12-19: longer, from just past
// el Lago's west way in, where the east one was)
const MIRADOR_TOP = P(830, 72);
/** el Mirador's top (user 2026-12-19): a big roundabout on a hill, the lookout in its island, all fenced */
const MIRADOR_R = 42; // (user 2026-12-19: bigger, and you can drive up onto its middle)
/** el Parque del Lago (user 2026-12-19): in the middle of el Barrio del Lago, the north island's city. A ring road
 *  around open grass and trees with a lake in the middle (shallow, drivable slowly like the sea). */
const LAGO = {
  c: P(518, 140), ringA: 140, ringB: 80, // the ring road (m)
  // the big lake: ellipses (m). None since 2026-12-20 (user: "quitar la laguna"); since 2026-12-22 el Parque de las
  // Jacarandas has a small one of its own (park.ts, drawn over flat ground, a rail round it)
  lakes: [] as { c: P2; a: number; b: number }[],
};
/** el Parque del Lago's ring is a rounded square (user 2026-12-20: "que el parque sea cuadrado"), like la Plaza's */
const LAGO_P = 5;
/** el Parque de las Jacarandas (2026-12-22, user's brief): the whole inside of el Lago's ring, laid out in park.ts. */
export const PARK: LakePark = makePark(LAGO.c, LAGO.ringA, LAGO.ringB, LAGO_P, 14);
/** el Parque de las Jacarandas' lake bridge: its deck's height at t (0 → 1 from its south end to its north end). */
export function parkBridgeY(t: number): number {
  const D = PARK.lake.deck;
  return groundY(D.a.x, D.a.z) + (groundY(D.b.x, D.b.z) - groundY(D.a.x, D.a.z)) * t + bridgeLift(t, D.rise);
}
/** Gentle hills inside the towns so a few streets climb harder (user 2026-12-19); ~10–12 % at their steepest. */
/** el Parque de la Loma (user 2026-12-19: the hill's top showed as empty grass between the blocks): a ring street
 *  around a wooded park on top of los Residenciales' loma. */
const LOMA_PARK = { c: P(150, 1110), a: 72, b: 58 };
/** el Parque de la Loma (2026-12-22, redone like el Parque de las Jacarandas but small, no lake): laid out in park.ts. */
export const LOMA: Park = makeLomaPark(LOMA_PARK.c, LOMA_PARK.a, LOMA_PARK.b, 12);
/** Both parks laid out in park.ts: el Parque de las Jacarandas and el Parque de la Loma. */
export const PARKS: Park[] = [PARK, LOMA];
/** On a park's grass (brief: a little less speed there; game.ts, like the beaches' sand)? */
export const onParkGrass = (x: number, z: number) => PARKS.some((k) => Math.abs(x - k.c.x) < k.A + 10 && Math.abs(z - k.c.z) < k.B + 10 && k.onGrass(x, z));
/** The parks' cream sand footpaths (drawn by the view; just ground for the physics). */
export const PARK_PATHS: { pts: P2[]; w: number }[] = PARKS.flatMap((k) => k.foot);
const LOMAS = [
  { c: P(150, 1110), h: 9, r: 115 }, // los Residenciales, the west lobe
  { c: P(745, 700), h: 8, r: 105 }, // el Centro, east of la Diagonal Norte
  { c: P(842, 82), h: 18, r: 80 }, // el Mirador's hill (user 2026-12-19: the one hill up north, la Subida climbs it)
  { c: P(-50, 50), h: 26, r: 160 }, // el Faro's hill (user 2026-12-19: a long straight climb)
]; // (otherwise none on the north island: user 2026-12-19, "que no haya cerros" up there)
/** La Serrana's challenge counts deliveries on el Faro's hill and in el Mirador's town (TOWNS[1]). */
export const hillPlace = (x: number, z: number): 'faro' | 'mirador' | null =>
  Math.hypot(x - LOMAS[3].c.x, z - LOMAS[3].c.z) < LOMAS[3].r ? 'faro' : townAt(x, z) === 1 ? 'mirador' : null;
/** el Faro (user 2026-12-19): at the top of a long straight climb (~5× the old street) off el Pueblo's loop, all fenced,
 *  a roundabout up there around a plaza you park on, the lighthouse in its middle. (North-west: due north ran off the map.) */
const FARO_TOP = P(-62, 46);
/** el Hotel Brisa (2026-12-20): the street its drop-off bay is on, a point on it by the bay, a point inside its block. */
const HOTEL_STREET = 'calle los Residenciales B20.0', HOTEL_AT = { x: -251.9, z: -1091 }, HOTEL_INTO = { x: -220, z: -1086 };
const FARO_R = 30;
const FARO = FARO_TOP;
/** el Mirador del Mar (2026-12-21, user's strokes 17–19 round el Mirador: "hacerlo más grande, como un islote… a la
 *  orilla del mar un mirador largo"): a long wood lookout at the top's height from la Subida's last stretch round the
 *  hilltop's coast; the ground inside it is one flat paved top (MIR_PLAT). */
const MIRADOR_SEA: P2[] = [
  { x: -723.0, z: 1373.0 }, { x: -738.7, z: 1381.9 }, { x: -754.3, z: 1390.8 }, { x: -759.2, z: 1405.6 }, { x: -750.7, z: 1421.3 },
  { x: -743.1, z: 1437.2 }, { x: -732.0, z: 1451.3 }, { x: -720.7, z: 1465.2 }, { x: -706.3, z: 1475.3 }, { x: -690.4, z: 1483.5 },
  { x: -673.2, z: 1487.4 }, { x: -655.2, z: 1488.6 }, { x: -637.4, z: 1489.2 }, { x: -619.5, z: 1487.6 }, { x: -602.0, z: 1484.5 },
  { x: -588.2, z: 1474.9 }, { x: -577.1, z: 1461.0 }, { x: -564.1, z: 1448.6 }, { x: -552.7, z: 1434.7 }, { x: -542.5, z: 1420.0 },
  { x: -537.7, z: 1403.0 }, { x: -535.8, z: 1385.4 }, { x: -536.8, z: 1367.4 }, { x: -536.8, z: 1349.5 }, { x: -539.8, z: 1334.9 },
];
/** The flat top's rim radius round the roundabout where no lookout runs (south). */
const MIR_RIM = 56;
/** el Paseo del Faro (2026-12-21, user: "algo similar pero más grande en el Faro"): a ring of wood lookout round the
 *  headland at FARO_RING (centre line), from el mirador del Faro's end both ways round to la calle del Faro; the
 *  ground inside it one flat paved top. */
const FARO_RING = 76, FARO_RING_W = 14;

const TOWNS: Town[] = [
  {
    name: 'el Pueblo',
    loop: [P(75, 128), P(130, 120), P(182, 135), P(198, 190), P(246, 208), P(238, 246), P(180, 264), P(110, 257), P(60, 236), P(52, 182)],
    grid: { angle: 0.25, a: 52, b: 60, warp: 7, seed: 11 },
    holes: [],
  },
  {
    name: 'el Mirador',
    // (user's sketch 2026-12-19, note 80 + stroke 67: grown north up to la Subida's flat stretch)
    loop: [P(800, 133), P(852, 127), P(900, 137), P(928, 164), P(962, 232), P(930, 287), P(860, 298), P(790, 278), P(758, 232), P(768, 182), P(780, 150)],
    grownFrom: [P(790, 142), P(852, 150), P(930, 172), P(962, 232), P(930, 287), P(860, 298), P(790, 278), P(758, 232), P(768, 182)],
    grid: { angle: -0.45, a: 54, b: 58, warp: 8, seed: 23 },
    holes: [],
  },
  {
    name: 'el Malecón',
    // (its south side pulled north, user 2026-12-19: el paso del Malecón needs a real channel to cross)
    loop: [P(770, 492), P(840, 478), P(897, 506), P(888, 550), P(830, 572), P(778, 560), P(758, 526)],
    grid: { angle: 0.1, a: 50, b: 56, warp: 5, seed: 31 },
    holes: [],
  },
  {
    name: 'el Centro',
    loop: [P(240, 626), P(320, 602), P(450, 606), P(492, 652), P(560, 668), P(650, 652), P(720, 604), P(772, 606), P(828, 652), P(822, 760),
      P(786, 850), P(712, 892), P(560, 882), P(430, 876), P(300, 886), P(224, 842), P(184, 760), P(198, 680)],
    grid: { angle: 0.0, a: 62, b: 58, warp: 9, seed: 47 },
    holes: [
      { c: STADIUM.c, a: STADIUM.ring + 2, b: STADIUM.ring + 2 },
      { c: GLORIETA.c, a: GLORIETA.r + 2, b: GLORIETA.r + 2 },
    ],
  },
  {
    name: 'los Residenciales',
    loop: [P(100, 985), P(215, 975), P(255, 1040), P(262, 1140), P(330, 1195), P(430, 1213), P(540, 1218), P(600, 1170), P(640, 1110), P(690, 1170),
      P(712, 1280), P(700, 1400), P(610, 1445), P(490, 1462), P(380, 1450), P(300, 1400), P(255, 1300), P(150, 1285), P(100, 1200), P(80, 1090)],
    grid: { angle: 0.15, a: 60, b: 56, warp: 9, seed: 59 },
    holes: [
      { c: PARQUE.c, a: PARQUE.r + 2, b: PARQUE.r + 2 },
      { c: LOMA_PARK.c, a: LOMA_PARK.a + 2, b: LOMA_PARK.b + 2 },
      { c: MALL.c, a: MALL.ringA + 2, b: MALL.ringB + 2, p: MALL_P },
      { c: CHICA.c, a: CHICA.r + 2, b: CHICA.r + 2 },
    ],
  },
];
TOWNS.push({
  // the north island's city (user 2026-12-19: "arriba haz una ciudad literal"), around el Parque del Lago, between
  // la Sierra (its own fenced highway, two ways in) and the north coast
  name: 'el Barrio del Lago',
  // (user 2026-12-19: grown west over the empty land toward el Pueblo, between the coast and la Sierra)
  // (user's sketch 2026-12-19, notes 78-79: "hacer más grande la ciudad": grown south down to la Sierra, its way in
  // from la Sierra kept where it was)
  // (second sketch, note 106: down to the straightened Sierra all along, ~30 m off it)
  loop: [P(296, 186), P(300, 136), P(332, 98), P(384, 76), P(440, 68), P(520, 58), P(610, 62), P(690, 80), P(742, 120), P(750, 160), P(744, 192), P(726, 211),
    P(686, 221), P(640, 222), P(596, 223), P(553, 231), P(504, 236), P(470, 236), P(450, 236), P(430, 240), P(410, 250), P(390, 258), P(370, 262), P(350, 263),
    P(330, 258), P(312, 242), P(298, 216)],
  grownFrom: [P(296, 186), P(300, 136), P(332, 98), P(384, 76), P(440, 68), P(520, 58), P(610, 62), P(690, 80), P(742, 120), P(748, 175), P(712, 205), P(640, 212),
    P(570, 205), P(500, 195), P(440, 200), P(392, 210), P(356, 232), P(318, 224)],
  grid: { angle: 0.2, a: 56, b: 58, warp: 8, seed: 71 },
  holes: [{ c: LAGO.c, a: LAGO.ringA + 2, b: LAGO.ringB + 2, p: LAGO_P }],
});
const LOOP_PTS = TOWNS.map((t) => spline(t.loop, 4, true));

const FIXED_ROADS: RoadIn[] = [
  // the town loops: the circuit's thick line around each town
  ...TOWNS.map((t): RoadIn => ({ name: `la vuelta de ${t.name}`, kind: 'loop', w: 16, smooth: 30, closed: true, ctrl: t.loop })),
  // la Sierra: from el Pueblo over the mountains (el Túnel) to el Mirador's town
  {
    name: 'la Sierra', kind: 'highway', w: 16, smooth: 30,
    // (user's sketch 2026-12-19, strokes 104/105/109: straightened through el Túnel, the bend up north taken out)
    ctrl: [P(240, 226), P(290, 246), P(332, 280), P(372, 275), P(420, 266), P(465, 259), P(504, 253), P(548, 248), P(606, 241), P(669, 240), P(724, 240), P(754, 240), P(778, 236)],
  },
  // the four bridges
  { name: 'el Puente Coral', kind: 'bridge', w: 16, ctrl: [P(176, 262), P(188, 312), P(240, 430), P(300, 552), P(318, 604)], deck: { arch: 14, towers: true } },
  { name: 'el Puente del Mirador', kind: 'bridge', w: 16, ctrl: [P(838, 294), P(802, 340), P(800, 410), P(812, 482)], deck: { arch: 8 } },
  { name: 'el Puente Chico', kind: 'bridge', w: 16, ctrl: [P(298, 886), P(256, 930), P(218, 976)], deck: { arch: 5 } },
  { name: 'el Puente del Sur', kind: 'bridge', w: 16, ctrl: [P(712, 892), P(692, 960), P(646, 1060), P(634, 1116)], deck: { arch: 10 } },
  // la Bajada del Mirador (2026-12-22, docs/playa.md note 24, user: "de una manera elegante, algún puente"): off the
  // top's roundabout south-east past el Mirador del Mar's end, over the strait, out over the sea in one wide curve and
  // into la vuelta de el Barrio del Lago's north-east bend from the north; ~270 m down ~15 m (≈ 6 %, like la Subida)
  // (its rails start at the top's rim, 2026-12-22: the zebra over its mouth ends on the paving both sides)
  { name: 'la Bajada del Mirador', kind: 'bridge', w: 14, ctrl: [{ x: -589, z: 1334 }, { x: -550, z: 1318 }, { x: -505, z: 1320 }, { x: -463, z: 1338 }, { x: -428, z: 1362 }, { x: -396, z: 1377 }, { x: -368, z: 1371 }, { x: -345, z: 1346 }], deck: { arch: 0, clear: { c: MIRADOR_TOP, r: MIR_RIM } } },
  // el Parque del Lago: its ring and the two ways in from la Sierra
  { name: 'la vuelta del Lago', kind: 'town', w: 14, closed: true, line: superellipse(LAGO.c, LAGO.ringA, LAGO.ringB, LAGO_P) },
  // el paseo del Parque (2026-12-22): the van's sand way across el Parque de las Jacarandas, west side to east side
  { name: 'el paseo del Parque', kind: 'town', w: PARK.wayHW * 2, floor: 'park', line: PARK.way.filter((_, i) => i % 2 === 0 || i === PARK.way.length - 1) },
  // (second sketch, stroke 107: one big way in you drive into easily)
  // el Barrio del Lago's way in and way out from la Sierra (user 2026-12-19: "una entrada y una salida digna"; the
  // slanted slip of sketch 3 and their stroke 73 didn't convince): two straight two-way roads square to both roads
  // (clean T's), where the strip between them is widest (48 m just before el Túnel, 38 m further west), as wide as
  // both (w 16); fenced like la Sierra (names end in ' del Lago')
  { name: 'la entrada del Barrio del Lago', kind: 'path', w: 16, ctrl: [P(450.1, 261.1), P(448.6, 248.8), P(447.0, 236.5)] },
  { name: 'la salida del Barrio del Lago', kind: 'path', w: 16, ctrl: [P(338.1, 281.6), P(339.6, 272.0), P(341.2, 262.3)] },
  // little roads off the loops
  { name: 'la calle del Faro', kind: 'path', w: 12, line: [P(110, 121), P(104, 117.5), onCircle(FARO_TOP, FARO_R, P(104, 117.5))] },
  { name: 'la glorieta del Faro', kind: 'town', w: 12, closed: true, line: circle(FARO_TOP, FARO_R, 24) },
  // el mirador del Faro (user 2026-12-19: "le falta su parte cuadrada a la rotonda para que literal sea un mirador"):
  // a square wooden lookout off the roundabout, on the far side from the climb, out over the slope to the sea; rails on
  // its three sides, flat at the top's height
  (() => {
    const from = P(104, 117.5), l = Math.hypot(FARO_TOP.x - from.x, FARO_TOP.z - from.z);
    const ax = (FARO_TOP.x - from.x) / l, az = (FARO_TOP.z - from.z) / l;
    const at = (d: number) => ({ x: FARO_TOP.x + ax * d, z: FARO_TOP.z + az * d });
    // (2026-12-21: out to el Paseo del Faro's centre line, no rails: a terrace on the bigger top)
    return { name: 'el mirador del Faro', kind: 'pier' as const, w: 26, line: [at(FARO_R), at(FARO_RING)], deck: { arch: 0, wood: true, bare: true, caps: true } };
  })(),
  ...(() => {
    const from = P(104, 117.5), a0 = Math.atan2(FARO_TOP.z - from.z, FARO_TOP.x - from.x);
    const arc = (dir: number) => {
      const pts: P2[] = [];
      for (let i = 0; i <= 24; i++) {
        const a = a0 + (dir * Math.PI * i) / 24;
        pts.push({ x: FARO_TOP.x + Math.cos(a) * FARO_RING, z: FARO_TOP.z + Math.sin(a) * FARO_RING });
      }
      return pts;
    };
    return [
      { name: 'el Paseo del Faro', kind: 'pier' as const, w: FARO_RING_W, line: arc(1), deck: { arch: 0, wood: true, open: FARO_TOP } },
      { name: 'el Paseo del Faro Sur', kind: 'pier' as const, w: FARO_RING_W, line: arc(-1), deck: { arch: 0, wood: true, open: FARO_TOP } },
    ];
  })(),
  { name: 'el Mirador del Mar', kind: 'pier', w: 14, line: MIRADOR_SEA, deck: { arch: 0, wood: true, open: MIRADOR_TOP } },
  // el Malecón de la Bajada (2026-12-22, user's strokes 1–2: "extiende todo el malecón que llegue a la playa"): el
  // Mirador del Mar carried on from its end down beside la Bajada del Mirador (12.5 m off its centre line, on the sea
  // side: 1 m between their rails) and onto Playa La Siesta's sand by the bridge's foot, where the beach's boardwalk
  // takes over. Wood, drivable like el Mirador del Mar, its far end open onto the sand.
  {
    name: 'el Malecón de la Bajada', kind: 'pier', w: 8, deck: { arch: 0, wood: true, landing: true },
    ctrl: [MIRADOR_SEA[MIRADOR_SEA.length - 1], { x: -530, z: 1330.4 }, { x: -514.5, z: 1330.9 }, { x: -498.3, z: 1335 }, { x: -481.9, z: 1342.2 }, { x: -466, z: 1350.7 },
      { x: -450.8, z: 1361.4 }, { x: -434.4, z: 1372.7 }, { x: -421.8, z: 1380 }, { x: -404.7, z: 1387.7 }, { x: -393, z: 1389.9 }, { x: -381.1, z: 1389.1 },
      { x: -369.8, z: 1385.9 }, { x: -359.4, z: 1380.2 }, { x: -352.3, z: 1374.1 }, { x: -347.6, z: 1368.6 }],
  },
  // (it ran right past the bigger roundabout's edge: kept 30 m off it now)
  { name: 'la Subida', kind: 'path', w: 12, ctrl: [P(801, 133), P(804, 121.4), P(843, 111.3), P(881, 101.5), P(891, 86), P(877, 62), onCircle(MIRADOR_TOP, MIRADOR_R, P(877, 62))] },
  { name: 'la glorieta del Mirador', kind: 'town', w: 12, closed: true, line: circle(MIRADOR_TOP, MIRADOR_R, 24) },
  { name: 'la Salida', kind: 'path', w: 14, ctrl: [P(490, 1461), P(490, 1478), P(490, 1500)] },
  // (user 2026-12-19: a little bridge with the sea passing under it, see CHANNELS)
  { name: 'el paso del Malecón', kind: 'bridge', w: 14, ctrl: [P(806, 569), P(801, 596), P(796, 622)], deck: { arch: 4 } },
  // el Centro: la Glorieta, la Diagonal, el Estadio's ring and the street through it
  { name: 'la Glorieta', kind: 'town', w: GLOR_W, closed: true, line: circle(GLORIETA.c, GLORIETA.r, 20) },
  { name: 'la Diagonal', kind: 'town', w: 14, ctrl: [P(392, 872), P(470, 790), P(528, 728)] },
  { name: 'la Diagonal Norte', kind: 'town', w: 14, ctrl: [P(562, 696), P(620, 646), P(650, 652)] },
  { name: 'la vuelta del Estadio', kind: 'town', w: 14, closed: true, line: circle(STADIUM.c, STADIUM.ring, 24) },
  // los Residenciales: el Parque's glorieta, la Plaza Comercial's ring and the street through the mall
  { name: 'la glorieta del Parque', kind: 'town', w: GLOR_W, closed: true, line: circle(PARQUE.c, PARQUE.r, 18) },
  { name: 'la vuelta de la Plaza', kind: 'town', w: 12, closed: true, line: superellipse(MALL.c, MALL.ringA, MALL.ringB, MALL_P) },
  { name: 'el pasaje de la Plaza', kind: 'town', w: 12, floor: 'mall', line: [{ x: MALL.c.x - MALL.ringA, z: MALL.c.z }, { x: MALL.c.x + MALL.ringA, z: MALL.c.z }] },
  { name: 'la glorieta Chica', kind: 'town', w: GLOR_W, closed: true, line: circle(CHICA.c, CHICA.r, 16) },
  { name: 'la vuelta de la Loma', kind: 'town', w: 12, closed: true, line: ellipse(LOMA_PARK.c, LOMA_PARK.a, LOMA_PARK.b, 18) },
  // el paseo de la Loma (2026-12-22): el Parque de la Loma's sand way, from the ring's west side to its east-south-east
  { name: 'el paseo de la Loma', kind: 'town', w: LOMA.wayHW * 2, floor: 'park', line: LOMA.way.filter((_, i) => i % 2 === 0 || i === LOMA.way.length - 1) },
  // el Puerto: wooden piers into the sea
  { name: 'el Muelle Uno', kind: 'pier', w: 14, line: [P(708, 1300), P(806, 1300)], deck: { arch: 0, wood: true } },
  { name: 'el Muelle Dos', kind: 'pier', w: 14, line: [P(708, 1340), P(790, 1340)], deck: { arch: 0, wood: true } },
  { name: 'el Muelle Tres', kind: 'pier', w: 14, line: [P(704, 1372), P(772, 1372)], deck: { arch: 0, wood: true } },
  // los Muelles del Estadio (user 2026-12-19): off el Centro's west coast, longer and wider than el Puerto's, joined at
  // the far end: one U out and back, and a middle one out to its far side
  {
    name: 'el Muelle Grande', kind: 'pier', w: 20, deck: { arch: 0, wood: true },
    // (user 2026-12-21: the far side moved out ~90 m so the U goes round the Ferris wheel too)
    line: [P(189.5, 705), P(120, 705), P(62, 705), P(10, 705), P(2, 709), P(-5, 718), P(-6, 730), P(-6, 780), P(-5, 792), P(2, 801), P(10, 805), P(62, 805), P(120, 805), P(199, 805)],
  },
  { name: 'el Muelle del Estadio', kind: 'pier', w: 20, line: [P(183.5, 755), P(110, 755), P(40, 755)], deck: { arch: 0, wood: true } },
  // (user 2026-12-21: "la rueda dentro del muelle, no flotando") a wide wood plaza from el Muelle del Estadio's end out
  // to the U's far side; the Ferris wheel stands in its middle (`FERRIS_AT`, its feet a hidden block)
  { name: 'la plaza de la Rueda', kind: 'pier', w: 62, line: [P(40, 755), P(-6, 755)], deck: { arch: 0, wood: true, caps: true } },
  // el Malecón de la Bahía (user 2026-12-21, their yellow area off la Plaza Comercial: "un muelle bonito grande, con 3
  // entradas"): a 40 m wood deck along the coast road, 41 m out (its line parallel to the road's), three ways on from
  // the road; from the middle one el Muelle de la Torre runs out to la plaza de la Torre, where la Torre de la Bahía
  // stands (TORRE_AT; the van goes round it)
  { name: 'el Malecón de la Bahía', kind: 'pier', w: 40, line: [{ x: 17.1, z: -845.0 }, { x: 322.0, z: -807.1 }], deck: { arch: 0, wood: true, caps: true } },
  { name: 'la entrada Poniente del Malecón de la Bahía', kind: 'pier', w: 14, line: [{ x: 44, z: -883 }, { x: 38.93, z: -842.27 }], deck: { arch: 0, wood: true } },
  { name: 'la entrada Central del Malecón de la Bahía', kind: 'pier', w: 14, line: [{ x: 177, z: -868 }, { x: 171.74, z: -825.73 }], deck: { arch: 0, wood: true } },
  { name: 'la entrada Oriente del Malecón de la Bahía', kind: 'pier', w: 14, line: [{ x: 307, z: -851 }, { x: 301.83, z: -809.53 }], deck: { arch: 0, wood: true } },
  { name: 'el Muelle de la Torre', kind: 'pier', w: 14, line: [{ x: 171.74, z: -825.73 }, { x: 163.34, z: -758.24 }], deck: { arch: 0, wood: true } },
  // los malecones del Estadio (user 2026-12-21, rects 3 and 4: "otro malecón ahí que se junte"): wood boardwalks on the
  // beach beside la vuelta de el Centro (20.5 m off its line), from el Muelle del Estadio to el Muelle Grande's arms
  { name: 'el Malecón Norte del Estadio', kind: 'pier', w: 18, line: [{ x: 662.5, z: 25.4 }, { x: 663.5, z: 41 }, { x: 663.4, z: 58 }, { x: 661.2, z: 80 }, { x: 658.4, z: 96 }, { x: 654.8, z: 112 }, { x: 652, z: 123.2 }], deck: { arch: 0, wood: true } },
  { name: 'el Malecón Sur del Estadio', kind: 'pier', w: 18, line: [{ x: 662.5, z: 25.4 }, { x: 660.8, z: 10 }, { x: 657.6, z: -7 }, { x: 653.6, z: -21 }, { x: 645.6, z: -45 }, { x: 637.6, z: -65 }, { x: 634, z: -72.3 }], deck: { arch: 0, wood: true } },
  { name: 'la plaza de la Torre', kind: 'pier', w: 52, line: [{ x: 163.34, z: -758.24 }, { x: 157.16, z: -708.62 }], deck: { arch: 0, wood: true, caps: true } },
];

/** Where la Torre de la Bahía stands (2026-12-21, the user's spec): the middle of la plaza de la Torre; yaw = the
 *  way out to sea. */
let TORRE_MEMO: { x: number; z: number; y: number; yaw: number } | null | undefined;
export function torreAt() {
  if (TORRE_MEMO !== undefined) return TORRE_MEMO;
  const r = ROADS.find((q) => q.name === 'la plaza de la Torre');
  if (!r) return (TORRE_MEMO = null);
  const a = r.dense[0], b = r.dense[r.dense.length - 1], k = r.dense.length >> 1;
  return (TORRE_MEMO = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: r.prof[k], yaw: Math.atan2(b.x - a.x, b.z - a.z) });
}
/** Where the Ferris wheel stands (2026-12-21): on la plaza de la Rueda, 40 m out from el Muelle del Estadio's end;
 *  yaw = the plaza's way out (the wheel turns across it). */
let FERRIS_MEMO: { x: number; z: number; y: number; yaw: number } | null | undefined;
export function ferrisAt() {
  if (FERRIS_MEMO !== undefined) return FERRIS_MEMO;
  const r = ROADS.find((q) => q.name === 'la plaza de la Rueda');
  if (!r) return (FERRIS_MEMO = null);
  const a = r.dense[0], b = r.dense[r.dense.length - 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
  return (FERRIS_MEMO = { x: a.x + dx * 40, z: a.z + dz * 40, y: r.prof[0], yaw: Math.atan2(dx, dz) });
}

/** A town's streets: a warped grid clipped to its loop and holes. Ends land exactly on the loop. */
function townStreets(t: Town, loop: P2[]): RoadIn[] {
  const runs: { name: string; fam: number; pts: P2[] }[] = [];
  const rnd = rng(t.grid.seed);
  let cx = 0, cz = 0;
  for (const p of loop) (cx += p.x), (cz += p.z);
  cx /= loop.length;
  cz /= loop.length;
  let R = 0;
  for (const p of loop) R = Math.max(R, Math.hypot(p.x - cx, p.z - cz));
  const inHole = (p: P2) => t.holes.some((h) => Math.abs((p.x - h.c.x) / h.a) ** (h.p ?? 2) + Math.abs((p.z - h.c.z) / h.b) ** (h.p ?? 2) < 1);
  const inside = (p: P2) => inPoly(p, loop) && !inHole(p);
  const hitLoop = (a: P2, b: P2): P2 | null => {
    let best: { p: P2; t: number } | null = null;
    for (let k = 0; k < loop.length - 1; k++) {
      const c = segCross(a, b, loop[k], loop[k + 1]);
      if (c && (!best || c.t < best.t)) best = c;
    }
    return best?.p ?? null;
  };
  const hitHole = (a: P2, b: P2): P2 => {
    let lo = 0, hi = 1;
    const ina = inHole(a);
    for (let k = 0; k < 20; k++) {
      const m = (lo + hi) / 2;
      if (inHole({ x: a.x + (b.x - a.x) * m, z: a.z + (b.z - a.z) * m }) === ina) lo = m;
      else hi = m;
    }
    return { x: a.x + (b.x - a.x) * hi, z: a.z + (b.z - a.z) * hi };
  };
  for (const fam of [0, 1]) {
    const ang = t.grid.angle + (fam ? Math.PI / 2 : 0);
    const dir = { x: Math.cos(ang), z: Math.sin(ang) }, nrm = { x: -dir.z, z: dir.x };
    const gap = (fam ? t.grid.b : t.grid.a) * SM;
    let line = 0;
    for (let o = -R + rnd() * gap; o < R; o += gap * (0.85 + rnd() * 0.3)) {
      line++;
      const ph = rnd() * 6.28, lam = 40 + rnd() * 30, warp = t.grid.warp * SM;
      const samples: P2[] = [];
      for (let s = -R; s <= R; s += 4) {
        const off = o + warp * Math.sin(s / lam + ph);
        samples.push({ x: cx + dir.x * s + nrm.x * off, z: cz + dir.z * s + nrm.z * off });
      }
      let run: P2[] | null = null;
      let runN = 0;
      const flush = (end?: P2) => {
        if (!run) return;
        if (end) run.push(end);
        if (polyLen(run) > 34) runs.push({ name: `calle ${t.name} ${fam ? 'B' : 'A'}${line}.${runN++}`, fam, pts: run });
        run = null;
      };
      let prevIn = inside(samples[0]);
      if (prevIn) run = [samples[0]];
      for (let k = 1; k < samples.length; k++) {
        const p = samples[k], q = samples[k - 1];
        const inP = inside(p);
        if (inP && !prevIn) run = [inHole(q) ? hitHole(q, p) : (hitLoop(q, p) ?? q), p];
        else if (!inP && prevIn) flush(inHole(p) ? hitHole(q, p) : (hitLoop(q, p) ?? p));
        else if (inP && run) run.push(p);
        prevIn = inP;
      }
      flush();
    }
  }
  return breakGrid(t, runs);
}

/** Cul-de-sacs per town (user: very few, each ending in a round turnaround). */
const CUL_DE_SACS: Record<string, number> = { 'el Pueblo': 1, 'el Mirador': 1, 'el Malecón': 0, 'el Centro': 1, 'los Residenciales': 3, 'el Barrio del Lago': 1 };
const TURN_R = 9; // the turnaround's radius (its centre line)

/**
 * Break the warped grid (user 2026-12-19: "romper cuadrícula", fewer 4-way crossings, no straights past ~3 blocks):
 * along every street, after 2–3 blocks one block between two crossings is left out (never two in a row, never the
 * first or last stretch to the loop). The buildings fill the gap, so its crossings become T's or corners and no street
 * is left hanging. A few of those gaps keep a stub from one crossing that ends in a round turnaround (a cul-de-sac).
 */
function breakGrid(t: Town, runs: { name: string; fam: number; pts: P2[] }[]): RoadIn[] {
  const rnd = rng(t.grid.seed * 7 + 3);
  // the other family's segments in a 16 m grid
  const SG = new Map<number, [number, number][]>();
  runs.forEach((r, ri) => {
    for (let k = 0; k + 1 < r.pts.length; k++) {
      const a = r.pts[k], b = r.pts[k + 1];
      for (let gx = Math.floor(Math.min(a.x, b.x) / 16); gx <= Math.floor(Math.max(a.x, b.x) / 16); gx++)
        for (let gz = Math.floor(Math.min(a.z, b.z) / 16); gz <= Math.floor(Math.max(a.z, b.z) / 16); gz++) {
          let l = SG.get(gx * 100000 + gz);
          if (!l) SG.set(gx * 100000 + gz, (l = []));
          l.push([ri, k]);
        }
    }
  });
  // crossings along each run: (segment index, t, point)
  const xs = runs.map((r) => {
    const out: { k: number; t: number; p: P2 }[] = [];
    for (let k = 0; k + 1 < r.pts.length; k++) {
      const a = r.pts[k], b = r.pts[k + 1];
      const seen = new Set<number>();
      for (let gx = Math.floor(Math.min(a.x, b.x) / 16); gx <= Math.floor(Math.max(a.x, b.x) / 16); gx++)
        for (let gz = Math.floor(Math.min(a.z, b.z) / 16); gz <= Math.floor(Math.max(a.z, b.z) / 16); gz++)
          for (const [oi, ok] of SG.get(gx * 100000 + gz) ?? []) {
            if (runs[oi].fam === r.fam || seen.has(oi * 100000 + ok)) continue;
            seen.add(oi * 100000 + ok);
            const c = segCross(a, b, runs[oi].pts[ok], runs[oi].pts[ok + 1]);
            if (c) out.push({ k, t: c.t, p: c.p });
          }
    }
    out.sort((p, q) => p.k - q.k || p.t - q.t);
    return out.filter((c, i) => i === 0 || Math.hypot(c.p.x - out[i - 1].p.x, c.p.z - out[i - 1].p.z) > 4);
  });
  // the part of a run between two crossings (or a crossing and an end)
  const slice = (pts: P2[], from: { k: number; p: P2 } | null, to: { k: number; p: P2 } | null): P2[] => {
    const k0 = from ? from.k + 1 : 0, k1 = to ? to.k : pts.length - 1;
    return [...(from ? [from.p] : []), ...pts.slice(k0, k1 + 1), ...(to ? [to.p] : [])];
  };
  const out: RoadIn[] = [];
  let sacs = CUL_DE_SACS[t.name] ?? 0;
  runs.forEach((r, ri) => {
    const c = xs[ri];
    // blocks are the stretches between consecutive crossings: 0 .. c.length - 2
    const gaps: number[] = [];
    let b = 1 + Math.floor(rnd() * 3); // the first gap may come early, so neighbouring streets don't line up
    while (b < c.length - 2) {
      gaps.push(b);
      b += 3 + Math.floor(rnd() * 2); // then 2–3 blocks kept
    }
    let from: { k: number; p: P2 } | null = null, piece = 0;
    const push = (pts: P2[]) => {
      if (polyLen(pts) > 20) out.push({ name: `${r.name}${piece++ ? '·' + piece : ''}`, kind: 'town', w: 12, line: pts });
    };
    for (const g of gaps) {
      push(slice(r.pts, from, c[g]));
      // a cul-de-sac: from one end of the gap, a stub that stops short of the far street in a round turnaround
      const a = c[g].p, e = c[g + 1].p, len = Math.hypot(e.x - a.x, e.z - a.z);
      const dx = (e.x - a.x) / len, dz = (e.z - a.z) / len, stub = len - 24 - 2 * TURN_R;
      const end = { x: a.x + dx * stub, z: a.z + dz * stub }, tc = { x: end.x + dx * TURN_R, z: end.z + dz * TURN_R };
      // only a real dead end: its turnaround well clear of every other street (one that touched them turned into a
      // little roundabout with streets all round it, user 2026-12-19)
      const clear = runs.every((o, oi) => oi === ri || o.pts.every((q, k) => k === 0 || segDist(tc, o.pts[k - 1], q).d > TURN_R + 22));
      if (sacs > 0 && len > 60 && clear && rnd() < 0.3) {
        sacs--;
        out.push({ name: `la cerrada ${r.name.replace('calle ', '')}`, kind: 'town', w: 12, line: [a, end] });
        out.push({ name: `el retorno ${r.name.replace('calle ', '')}`, kind: 'town', w: 10, closed: true, line: circle({ x: end.x + dx * TURN_R, z: end.z + dz * TURN_R }, TURN_R, 12) });
      }
      from = c[g + 1];
    }
    push(slice(r.pts, from, null));
  });
  return out;
}

/** A grown town's streets: laid out in its old loop, then each end on the old edge (where the town grew) runs on
 *  straight to the new loop (stopping at a road it meets first). */
function grownStreets(t: Town, loop: P2[]): RoadIn[] {
  if (!t.grownFrom) return townStreets(t, loop);
  const old = spline(t.grownFrom, 4, true);
  const roads = townStreets(t, old);
  const distTo = (p: P2, l: P2[]) => {
    let d = Infinity;
    for (let k = 0; k + 1 < l.length; k++) d = Math.min(d, segDist(p, l[k], l[k + 1]).d);
    return d;
  };
  for (const r of roads) {
    if (!r.line || r.closed) continue;
    for (const start of [true, false]) {
      const L = r.line, e = start ? L[0] : L[L.length - 1], q = start ? L[Math.min(2, L.length - 1)] : L[Math.max(0, L.length - 3)];
      if (distTo(e, old) > 1.5 || distTo(e, loop) < 10) continue; // (not on the old edge, or the old edge is still the loop there)
      const l = Math.hypot(e.x - q.x, e.z - q.z) || 1, dx = (e.x - q.x) / l, dz = (e.z - q.z) / l;
      const far = { x: e.x + dx * 160, z: e.z + dz * 160 };
      let best: { t: number; p: P2 } | null = null;
      for (let k = 0; k + 1 < loop.length; k++) {
        const c = segCross(e, far, loop[k], loop[k + 1]);
        if (c && (!best || c.t < best.t)) best = c;
      }
      if (!best) continue;
      if (start) L.unshift(best.p);
      else L.push(best.p);
    }
  }
  return roads;
}
// (baked, 2026-12-20: every pass from here to the road graph (the grids, overlap cuts, junction clean-up, the user's
// edits, axes) only shapes ROADS and uses its own random streams: the bake keeps their result (meta.roads, JSON keeps
// every number exact) and the page skips them all, ~2 s of the first frame)
const BAKED_ROADS = BAKE?.meta.roads as RoadDef[] | undefined;
const ROAD_IN: RoadIn[] = BAKED_ROADS ? [] : [...FIXED_ROADS, ...TOWNS.flatMap((t, i) => grownStreets(t, LOOP_PTS[i]))];

export const ROADS: RoadDef[] = BAKED_ROADS ?? ROAD_IN.map((r) => {
  let p4: P2[];
  if (r.line) p4 = r.closed ? spline(r.line, 4, true) : dense(r.line, 4);
  else p4 = spline(r.ctrl!, 4, !!r.closed);
  const { ctrl: _c, line: _l, ...rest } = r;
  return { ...rest, pts: p4, dense: dense(p4, 2), prof: [] };
});

if (!BAKED_ROADS) {
// a grid street that runs alongside another road, overlapping it or too close for houses between (user 2026-12-19:
// doubled lane lines), is cut there; each cut end turns into that road
{
  // every road's segments in 32 m cells (each in every cell its box, grown by 24 m, touches)
  const G = new Map<number, [RoadDef, number][]>();
  for (const o of ROADS)
    for (let k = 0; k + 1 < o.pts.length; k++) {
      const a = o.pts[k], b = o.pts[k + 1];
      for (let gx = Math.floor((Math.min(a.x, b.x) - 24) / 32); gx <= Math.floor((Math.max(a.x, b.x) + 24) / 32); gx++)
        for (let gz = Math.floor((Math.min(a.z, b.z) - 24) / 32); gz <= Math.floor((Math.max(a.z, b.z) + 24) / 32); gz++) {
          let l = G.get(gx * 100000 + gz);
          if (!l) G.set(gx * 100000 + gz, (l = []));
          l.push([o, k]);
        }
    }
  const near = (r: RoadDef, p: P2, dx: number, dz: number): { o: RoadDef; q: P2 } | null => {
    for (const [o, k] of G.get(Math.floor(p.x / 32) * 100000 + Math.floor(p.z / 32)) ?? []) {
      if (o === r) continue;
      const lim = (r.w + o.w) / 2 + 6;
      {
        const a = o.pts[k], b = o.pts[k + 1];
        const { d, t } = segDist(p, a, b);
        if (d > lim) continue;
        const ex = b.x - a.x, ez = b.z - a.z, el = Math.hypot(ex, ez) || 1;
        if (Math.abs((dx * ex + dz * ez) / el) > 0.8) return { o, q: { x: a.x + ex * t, z: a.z + ez * t } };
      }
    }
    return null;
  };
  const add: RoadDef[] = [];
  for (let ri = ROADS.length - 1; ri >= 0; ri--) {
    const r = ROADS[ri];
    if (r.kind !== 'town' || r.closed || !r.name.startsWith('calle ')) continue;
    const pts = r.pts, n = pts.length;
    const bad = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return near(r, p, (b.x - a.x) / l, (b.z - a.z) / l);
    });
    if (!bad.some(Boolean)) continue;
    ROADS.splice(ri, 1);
    let piece: P2[] = [], np = 0;
    const flush = () => {
      if (piece.length > 1 && polyLen(piece) > 20) {
        const pp = piece;
        add.push({ ...r, name: `${r.name}${np++ ? '~' + np : ''}`, pts: dense(pp, 4), dense: dense(pp, 2), prof: [] });
      }
      piece = [];
    };
    for (let i = 0; i < n; i++) {
      if (bad[i]) {
        // turn into the road it was running along: from the last good point straight onto it
        if (piece.length) (piece.push(bad[i]!.q), flush());
        continue;
      }
      if (!piece.length && i > 0 && bad[i - 1]) piece.push(bad[i - 1]!.q);
      piece.push(pts[i]);
    }
    flush();
  }
  ROADS.push(...add);
}

// streets that stop near another road (a hole's ring, a loop they just missed) reach over to it
for (const r of ROADS) {
  if (r.closed) continue;
  for (const which of r.kind === 'pier' ? (['start'] as const) : (['start', 'end'] as const)) {
    const p = which === 'start' ? r.pts[0] : r.pts[r.pts.length - 1];
    let best = { d: Infinity, q: p };
    for (const o of ROADS) {
      if (o === r) continue;
      for (let k = 0; k < o.pts.length - 1; k++) {
        if (Math.abs(o.pts[k].x - p.x) > 30 || Math.abs(o.pts[k].z - p.z) > 30) continue;
        const { d, t } = segDist(p, o.pts[k], o.pts[k + 1]);
        if (d < best.d) best = { d, q: { x: o.pts[k].x + (o.pts[k + 1].x - o.pts[k].x) * t, z: o.pts[k].z + (o.pts[k + 1].z - o.pts[k].z) * t } };
      }
    }
    if (best.d > 0.01 && best.d < 14) {
      // the road it reaches may lie ahead (a pier starting on the land side of the loop it crosses): drop the points
      // up to it first, else the line folds back on itself
      const q = best.q, pts = which === 'start' ? r.pts : r.pts.reverse();
      while (pts.length > 2 && (q.x - pts[0].x) * (pts[1].x - pts[0].x) + (q.z - pts[0].z) * (pts[1].z - pts[0].z) > 0) pts.shift();
      pts.unshift(q);
      if (which === 'end') pts.reverse();
      r.dense = dense(r.pts, 2);
    }
  }
}

// junction clean-up (user 2026-12-19: "calles juntas y pegadas feas", retornos melting into the loop): seen from above,
// two streets meeting the same road a few metres apart, or one meeting it at a slant, left big wedges of asphalt; and a
// turnaround near another road melted into it.
{
  // each road's box, kept per points array (a cut road gets a new array, so a new box)
  const boxes = new WeakMap<P2[], { x0: number; x1: number; z0: number; z1: number }>();
  const box = (pts: P2[]) => {
    let b = boxes.get(pts);
    if (!b) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const p of pts) (x0 = Math.min(x0, p.x)), (x1 = Math.max(x1, p.x)), (z0 = Math.min(z0, p.z)), (z1 = Math.max(z1, p.z));
      boxes.set(pts, (b = { x0: x0 - 2, x1: x1 + 2, z0: z0 - 2, z1: z1 + 2 }));
    }
    return b;
  };
  const closest = (o: RoadDef, p: P2) => {
    let best = { d: Infinity, q: p, k: 0 };
    const bb = box(o.pts);
    if (p.x < bb.x0 - 80 || p.x > bb.x1 + 80 || p.z < bb.z0 - 80 || p.z > bb.z1 + 80) return best;
    for (let k = 0; k + 1 < o.pts.length; k++) {
      const a = o.pts[k], b = o.pts[k + 1];
      if (Math.abs(a.x - p.x) > 80 && Math.abs(b.x - p.x) > 80) continue;
      if (Math.abs(a.z - p.z) > 80 && Math.abs(b.z - p.z) > 80) continue;
      const { d, t } = segDist(p, a, b);
      if (d < best.d) best = { d, q: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, k };
    }
    return best;
  };
  const refresh = (r: RoadDef) => {
    r.pts = dense(r.pts, 4);
    r.dense = dense(r.pts, 2);
  };
  // 1. turnarounds: only well clear of every road but their own stub (the loop and the fixed roads too)
  for (let i = ROADS.length - 1; i >= 0; i--) {
    const r = ROADS[i];
    if (!r.closed || !r.name.startsWith('el retorno ')) continue;
    let cx = 0, cz = 0;
    for (const p of r.pts) (cx += p.x), (cz += p.z);
    const c = { x: cx / r.pts.length, z: cz / r.pts.length };
    const stubName = r.name.replace('el retorno ', 'la cerrada ');
    const crowded = ROADS.some((o) => o !== r && o.name !== stubName && closest(o, c).d < TURN_R + o.w / 2 + 16);
    if (!crowded) continue;
    ROADS.splice(i, 1);
    const si = ROADS.findIndex((o) => o.name === stubName);
    if (si >= 0) ROADS.splice(si, 1);
  }
  // the ends of grid streets that meet another road (host)
  type End = { r: RoadDef; start: boolean; p: P2; host: RoadDef; cos: number };
  const ends: End[] = [];
  const fixedPts: { host: RoadDef; p: P2 }[] = [];
  for (const r of ROADS) {
    if (r.closed) continue;
    for (const start of [true, false]) {
      const p = start ? r.pts[0] : r.pts[r.pts.length - 1];
      const q = start ? r.pts[Math.min(3, r.pts.length - 1)] : r.pts[Math.max(0, r.pts.length - 4)];
      let host: RoadDef | null = null, hk = 0;
      for (const o of ROADS) {
        if (o === r) continue;
        const c = closest(o, p);
        if (c.d < 1.5 && (!host || o.w > host.w)) (host = o), (hk = c.k);
      }
      if (!host) continue;
      const a = host.pts[hk], b = host.pts[hk + 1];
      const tl = Math.hypot(b.x - a.x, b.z - a.z) || 1, dl = Math.hypot(p.x - q.x, p.z - q.z) || 1;
      const cos = Math.abs(((b.x - a.x) * (p.x - q.x) + (b.z - a.z) * (p.z - q.z)) / (tl * dl));
      if (r.kind === 'town' && r.name.startsWith('calle ')) ends.push({ r, start, p, host, cos });
      else if (r.deck) fixedPts.push({ host, p }); // (only bridges and piers: a fixed street's end is often the one a grid street continues straight across, e.g. el pasaje de la Plaza, user 2026-12-19)
    }
  }
  // the points where a street meets r away from r's own ends (to cut back to)
  // (boxes first: comparing every segment with every other took ~50 s of the level's load)
  const boxOf = box;
  const crossings = (r: RoadDef): { s: number; p: P2 }[] => {
    const out: { s: number; p: P2 }[] = [];
    const B = boxOf(r.pts);
    const others = ROADS.filter((o) => {
      if (o === r) return false;
      const b = boxOf(o.pts);
      return b.x0 <= B.x1 && b.x1 >= B.x0 && b.z0 <= B.z1 && b.z1 >= B.z0;
    });
    let acc = 0;
    for (let k = 0; k + 1 < r.pts.length; k++) {
      const a = r.pts[k], b = r.pts[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      const sx0 = Math.min(a.x, b.x) - 2, sx1 = Math.max(a.x, b.x) + 2, sz0 = Math.min(a.z, b.z) - 2, sz1 = Math.max(a.z, b.z) + 2;
      for (const o of others) {
        for (let j = 0; j + 1 < o.pts.length; j++) {
          const c0 = o.pts[j], c1 = o.pts[j + 1];
          if (Math.max(c0.x, c1.x) < sx0 || Math.min(c0.x, c1.x) > sx1 || Math.max(c0.z, c1.z) < sz0 || Math.min(c0.z, c1.z) > sz1) continue;
          const c = segCross(a, b, c0, c1);
          if (c) out.push({ s: acc + l * c.t, p: c.p });
        }
        // a street that ends on r (a T)
        for (const e of [o.pts[0], o.pts[o.pts.length - 1]]) {
          if (e.x < sx0 || e.x > sx1 || e.z < sz0 || e.z > sz1) continue;
          const { d, t } = segDist(e, a, b);
          if (d < 1.5 && !o.closed) out.push({ s: acc + l * t, p: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t } });
        }
      }
      acc += l;
    }
    return out.sort((p, q) => p.s - q.s);
  };
  // 2. two street ends on the same road closer than this: the more slanted one is cut back to its last crossing
  const NEAR = 24, STUB = 38;
  const drop = new Set<End>();
  const hostCross = new Map<RoadDef, { s: number; p: P2 }[]>();
  for (const e of ends) {
    // (only on town streets and loops: an end on la Sierra, a path or a bridge can be a whole town's only way out)
    if (drop.has(e) || (e.host.kind !== 'town' && e.host.kind !== 'loop') || e.host.name.startsWith('la cerrada ')) continue; // (a cerrada carries its street on to the retorno)
    const rivals = ends.filter((o) => o !== e && !drop.has(o) && o.host === e.host && !o.host.name.startsWith('la cerrada ') && (o.host.kind === 'town' || o.host.kind === 'loop') && Math.hypot(o.p.x - e.p.x, o.p.z - e.p.z) < NEAR);
    const nearFixed = fixedPts.some((f) => f.host === e.host && Math.hypot(f.p.x - e.p.x, f.p.z - e.p.z) < NEAR);
    if (nearFixed) drop.add(e);
    for (const o of rivals) drop.add(o.cos > e.cos ? o : e);
    // meeting its road at a slant (< ~37°) left a long wedge of asphalt: cut back too (bending its last stretch in
    // square made dog-legs, user 2026-12-19)
    if (e.cos > 0.8) drop.add(e);
    // a short last stretch (a crossing just before it meets its road) or meeting its road right beside another
    // crossing there: two junctions melted into one big blot of asphalt with zebras all over (user 2026-12-19)
    let rx = hostCross.get(e.r); // (no road changes in this loop: one look per road, it ran ~2× per street, ~0.5 s)
    if (!rx) hostCross.set(e.r, (rx = crossings(e.r)));
    const len = polyLen(e.r.pts), xs = rx.filter((c) => c.s > 6 && c.s < len - 6);
    const stub = xs.length ? (e.start ? xs[0].s : len - xs[xs.length - 1].s) : Infinity;
    // (never on a ring of the town's own: glorietas, retornos, el Lago's park keep every way in, user 2026-12-19)
    const ring = (e.host.closed && e.host.kind === 'town') || ends.some((o) => o.r === e.r && o.host.closed && o.host.kind === 'town'); // (nor a street that leads to one)
    if (!ring && stub < STUB) drop.add(e);
    let hx = hostCross.get(e.host);
    if (!hx) hostCross.set(e.host, (hx = crossings(e.host)));
    if (!ring && hx.some((c) => { const d = Math.hypot(c.p.x - e.p.x, c.p.z - e.p.z); return d > 4 && d < NEAR; })) drop.add(e);
  }
  for (const e of drop) {
    const r = e.r;
    if (!ROADS.includes(r)) continue;
    const len = polyLen(r.pts);
    const xs = crossings(r).filter((c) => c.s > 6 && c.s < len - 6);
    const cut = e.start ? xs[0] : xs[xs.length - 1];
    if (!cut) {
      ROADS.splice(ROADS.indexOf(r), 1); // nothing else on it: the houses take its place
      continue;
    }
    let acc = 0;
    const keep: P2[] = [];
    for (let k = 0; k < r.pts.length; k++) {
      if (k > 0) acc += Math.hypot(r.pts[k].x - r.pts[k - 1].x, r.pts[k].z - r.pts[k - 1].z);
      if (e.start ? acc > cut.s : acc < cut.s) keep.push(r.pts[k]);
    }
    r.pts = e.start ? [cut.p, ...keep] : [...keep, cut.p];
    if (polyLen(r.pts) < 20) ROADS.splice(ROADS.indexOf(r), 1);
    else refresh(r);
  }
  // 3. no dead ends at all (user 2026-12-19: "habíamos acordado que no iba a haber calles cerradas así"): a grid
  // street end that touches no other road is cut back to its last crossing, until none is left (cutting one can leave
  // another hanging)
  const touches = (r: RoadDef, p: P2) => ROADS.some((o) => o !== r && closest(o, p).d < 1.5);
  const prune = (protect: Set<RoadDef> = new Set()) => {
    for (let pass = 0; pass < 6; pass++) {
      let changed = false;
      for (const r of ROADS.slice()) {
        if (r.closed || r.kind !== 'town' || !ROADS.includes(r) || protect.has(r)) continue;
        for (const start of [true, false]) {
          const p = start ? r.pts[0] : r.pts[r.pts.length - 1];
          if (touches(r, p)) continue;
          changed = true;
          const len = polyLen(r.pts);
          const xs = crossings(r).filter((c) => c.s > 2 && c.s < len - 2);
          const cut = start ? xs[0] : xs[xs.length - 1];
          if (!cut) {
            ROADS.splice(ROADS.indexOf(r), 1);
            break;
          }
          let acc = 0;
          const keep: P2[] = [];
          for (let k = 0; k < r.pts.length; k++) {
            if (k > 0) acc += Math.hypot(r.pts[k].x - r.pts[k - 1].x, r.pts[k].z - r.pts[k - 1].z);
            if (start ? acc > cut.s : acc < cut.s) keep.push(r.pts[k]);
          }
          r.pts = start ? [cut.p, ...keep] : [...keep, cut.p];
          if (polyLen(r.pts) < 20) {
            ROADS.splice(ROADS.indexOf(r), 1);
            break;
          }
          refresh(r);
        }
      }
      if (!changed) break;
    }
  };
  prune();
  // a turnaround whose street was cut away above is left alone in the houses: gone too
  for (let i = ROADS.length - 1; i >= 0; i--) {
    const r = ROADS[i];
    if (r.closed && r.name.startsWith('el retorno ') && !ROADS.some((o) => o !== r && !o.closed && [o.pts[0], o.pts[o.pts.length - 1]].some((e) => closest(r, e).d < 1.5))) ROADS.splice(i, 1);
  }
  // a road that had reached over to a street cut away above (el paso del Malecón) reaches over again to the nearest
  for (const r of ROADS) {
    if (r.closed) continue;
    for (const start of r.kind === 'pier' ? [true] : [true, false]) {
      const p = start ? r.pts[0] : r.pts[r.pts.length - 1];
      if (touches(r, p)) continue;
      let best = { d: Infinity, q: p };
      for (const o of ROADS) if (o !== r) {
        const c = closest(o, p);
        if (c.d < best.d) best = { d: c.d, q: c.q };
      }
      if (best.d < 14) {
        // the road it reaches may lie ahead (a pier starting on the land side of the loop it crosses): drop the points
        // up to it first, else the line folds back on itself
        const q = best.q, pts = start ? r.pts : r.pts.reverse();
        while (pts.length > 2 && (q.x - pts[0].x) * (pts[1].x - pts[0].x) + (q.z - pts[0].z) * (pts[1].z - pts[0].z) > 0) pts.shift();
        pts.unshift(q);
        if (!start) pts.reverse();
        r.dense = dense(r.pts, 2);
      }
    }
  }
  // 4. the user's own edits (src/sim/edits.ts, drawn with the dev pen): last, so none of the above undoes them
  {
    const mine = new Set<RoadDef>();
    /** Split r, keeping what lies outside [s0, s1] (arc length); pieces under 20 m go. */
    const cutOut = (r: RoadDef, s0: number, s1: number, p0?: P2, p1?: P2) => {
      const before: P2[] = [], after: P2[] = [];
      let acc = 0;
      for (let k = 0; k < r.pts.length; k++) {
        if (k > 0) acc += Math.hypot(r.pts[k].x - r.pts[k - 1].x, r.pts[k].z - r.pts[k - 1].z);
        if (acc < s0 - 0.5) before.push(r.pts[k]);
        else if (acc > s1 + 0.5) after.push(r.pts[k]);
      }
      const at = (sv: number) => {
        let acc2 = 0;
        for (let k = 1; k < r.pts.length; k++) {
          const a = r.pts[k - 1], b = r.pts[k], l = Math.hypot(b.x - a.x, b.z - a.z);
          if (acc2 + l >= sv) return { x: a.x + ((b.x - a.x) * (sv - acc2)) / (l || 1), z: a.z + ((b.z - a.z) * (sv - acc2)) / (l || 1) };
          acc2 += l;
        }
        return r.pts[r.pts.length - 1];
      };
      if (before.length) before.push(p0 ?? at(s0));
      if (after.length) after.unshift(p1 ?? at(s1));
      const i = ROADS.indexOf(r);
      ROADS.splice(i, 1);
      let piece = 0;
      for (const part of [before, after])
        if (part.length >= 2 && polyLen(part) >= 20) {
          const nr: RoadDef = { ...r, name: piece++ ? r.name + '~u' : r.name, pts: part, dense: [], prof: [] };
          refresh(nr);
          ROADS.splice(i, 0, nr);
        }
    };
    const cur = new Set<RoadDef>(); // what the sketch being applied added itself
    const editable = (r: RoadDef) => !r.closed && !r.deck && (r.kind === 'town' || r.kind === 'path') && !HELD_NAMES.has(r.name) && !cur.has(r);
    /** A freehand line made straight (user 2026-12-19: drawn by hand, put them straight): one piece unless it clearly
     *  bends, else its corners (Douglas-Peucker, 5 m). */
    const straighten = (pts: P2[]): P2[] => {
      const a = pts[0], b = pts[pts.length - 1];
      let dev = 0;
      for (const p of pts) dev = Math.max(dev, segDist(p, a, b).d);
      if (dev <= Math.max(5, 0.1 * polyLen(pts))) return [a, b];
      const dp = (lo: number, hi: number): P2[] => {
        let m = -1, md = 5;
        for (let k = lo + 1; k < hi; k++) {
          const d = segDist(pts[k], pts[lo], pts[hi]).d;
          if (d > md) (md = d), (m = k);
        }
        return m < 0 ? [pts[lo]] : [...dp(lo, m), ...dp(m, hi)];
      };
      return [...dp(0, pts.length - 1), b];
    };
    // each sketch in turn, on the map as it was when it was drawn (a later red stroke may take away a street an earlier
    // green one added): sketch 1 is n < 85, sketch 2 n < 200, sketch 3 n < 300, sketch 4 n < 400, sketch 5 (el Estadio)
    // n < 500, el Hotel Brisa n < 600, sketch 7 (la playa) n < 700, sketch 8 (the hotel's south street) n < 800, sketch 9 (the beach's street) n >= 800
    let un = 0;
    for (const batch of [USER_EDITS.filter((e) => e.n < 85), USER_EDITS.filter((e) => e.n >= 85 && e.n < 200), USER_EDITS.filter((e) => e.n >= 200 && e.n < 300), USER_EDITS.filter((e) => e.n >= 300 && e.n < 400), USER_EDITS.filter((e) => e.n >= 400 && e.n < 500), USER_EDITS.filter((e) => e.n >= 500 && e.n < 600), USER_EDITS.filter((e) => e.n >= 600 && e.n < 700), USER_EDITS.filter((e) => e.n >= 700 && e.n < 800), USER_EDITS.filter((e) => e.n >= 800)]) {
      cur.clear();
      // red rings: what lies inside goes (a retorno or glorieta whose middle is inside, with its stub; streets cut there)
      for (const ed of batch) {
        if (ed.kind !== 'clear') continue;
        const c = { x: ed.c[0], z: ed.c[1] }, R = ed.r + 4;
        for (let i = ROADS.length - 1; i >= 0; i--) {
          const r = ROADS[i];
          if (!r.closed || r.kind !== 'town' || !/retorno|lorieta/.test(r.name) || HELD_NAMES.has(r.name)) continue;
          let cx = 0, cz = 0;
          for (const p of r.pts) (cx += p.x), (cz += p.z);
          if (Math.hypot(cx / r.pts.length - c.x, cz / r.pts.length - c.z) > R + 6) continue;
          ROADS.splice(i, 1);
          const si = ROADS.findIndex((o) => o.name === r.name.replace('el retorno ', 'la cerrada '));
          if (si >= 0) ROADS.splice(si, 1);
        }
        for (const r of ROADS.slice()) {
          if (!editable(r)) continue;
          let acc = 0, s0 = -1, s1 = -1;
          for (let k = 0; k < r.pts.length; k++) {
            if (k > 0) acc += Math.hypot(r.pts[k].x - r.pts[k - 1].x, r.pts[k].z - r.pts[k - 1].z);
            if (Math.hypot(r.pts[k].x - c.x, r.pts[k].z - c.z) < R) {
              if (s0 < 0) s0 = acc;
              s1 = acc;
            }
          }
          if (s0 >= 0) cutOut(r, s0, s1);
        }
      }
      // circles: a little roundabout (named a retorno: it gets its island, no spokes); streets inside it are cut at its ring
      for (const ed of batch) {
        if (ed.kind !== 'circle') continue;
        const c = { x: ed.c[0], z: ed.c[1] }, R = Math.max(10, Math.min(16, ed.r));
        for (const r of ROADS.slice()) {
          if (!editable(r)) continue;
          let acc = 0, s0 = -1, s1 = -1;
          for (let k = 0; k < r.pts.length; k++) {
            if (k > 0) acc += Math.hypot(r.pts[k].x - r.pts[k - 1].x, r.pts[k].z - r.pts[k - 1].z);
            if (Math.hypot(r.pts[k].x - c.x, r.pts[k].z - c.z) < R) {
              if (s0 < 0) s0 = acc;
              s1 = acc;
            }
          }
          if (s0 >= 0) cutOut(r, s0 - 2, s1 + 2);
        }
        for (const r of ROADS) {
          if (!editable(r)) continue; // the cut ends: right on the ring
          for (const start of [true, false]) {
            const i = start ? 0 : r.pts.length - 1, p = r.pts[i];
            if (Math.hypot(p.x - c.x, p.z - c.z) < R + 6) {
              r.pts[i] = onCircle(c, R, p);
              refresh(r);
            }
          }
        }
        const ring: RoadDef = { name: `el retorno del usuario ${++un}`, kind: 'town', w: 10, closed: true, pts: spline(circle(c, R, 12), 4, true), dense: [], prof: [] };
        ring.dense = dense(ring.pts, 2);
        ROADS.push(ring);
        mine.add(ring), cur.add(ring);
      }
      // red: the stretch of street under the stroke goes, from the crossing before it to the crossing after
      const near = (p: P2, line: P2[], d: number) => {
        for (let k = 0; k + 1 < line.length; k++) if (segDist(p, line[k], line[k + 1]).d < d) return true;
        return false;
      };
      for (const ed of batch) {
        if (ed.kind !== 'remove') continue;
        const line = ed.pts.map(([x, z]) => ({ x, z }));
        for (const r of ROADS.slice()) {
          if (!editable(r) || !ROADS.includes(r)) continue;
          let acc = 0, s0 = -1, s1 = -1;
          for (let k = 0; k < r.dense.length; k++) {
            if (k > 0) acc += Math.hypot(r.dense[k].x - r.dense[k - 1].x, r.dense[k].z - r.dense[k - 1].z);
            if (near(r.dense[k], line, r.w / 2 + 3)) {
              if (s0 < 0) s0 = acc;
              s1 = acc;
            }
          }
          if (s0 < 0 || s1 - s0 < 6) continue;
          // (only the street the stroke runs along: half of it at least near r, not one it merely ends on)
          const samp = dense(line, 2);
          let on = 0;
          for (const q of samp) if (r.dense.some((d) => Math.hypot(d.x - q.x, d.z - q.z) < r.w / 2 + 3)) on++;
          if (on < samp.length * 0.5 && (s1 - s0 < 20 || s1 - s0 < 0.6 * polyLen(r.pts))) continue; // (or most of r lies under it)
          const len = polyLen(r.pts), xs = crossings(r).filter((x) => x.s > 3 && x.s < len - 3);
          const a = xs.filter((x) => x.s < s0 + 2).pop(), b = xs.find((x) => x.s > s1 - 2);
          cutOut(r, a ? a.s : 0, b ? b.s : len, a?.p, b?.p);
        }
      }
      // green: a new street along the stroke; each end stops at the last road it crosses near there, or reaches the
      // nearest one within 25 m
      for (const ed of batch) {
        if (ed.kind !== 'add') continue;
        let pts = dense(straighten(ed.pts.map(([x, z]) => ({ x, z }))), 4);
        let w = 12; // (as wide as the town's streets: user 2026-12-19, they went from 3 lanes to 2 across a crossing)
        for (const start of [true, false]) {
          if (!start) pts.reverse();
          // ending in the middle of a ring (a glorieta, a retorno): stop where the line meets it
          const ring = ROADS.find((o) => o.closed && /retorno|lorieta/.test(o.name) && inPoly(pts[0], o.pts));
          if (ring) {
            let cut = null as { k: number; p: P2 } | null;
            for (let k = 0; k + 1 < pts.length && !cut; k++)
              for (let j = 0; j < ring.pts.length; j++) {
                const x = segCross(pts[k], pts[k + 1], ring.pts[j], ring.pts[(j + 1) % ring.pts.length]);
                if (x) { cut = { k, p: x.p }; break; }
              }
            if (cut) {
              pts = [cut.p, ...pts.slice(cut.k + 1)];
              if (!start) pts.reverse();
              continue;
            }
          }
          // started right on a road (within 6 m): from there
          let on = { d: Infinity, q: pts[0], o: null as RoadDef | null, k: 0 };
          for (const o of ROADS) {
            const c = closest(o, pts[0]);
            if (c.d < on.d) on = { d: c.d, q: c.q, o, k: c.k };
          }
          if (on.d < 6) {
            // carrying straight on from a street's end: just as wide as it
            const o = on.o!;
            if (!o.closed && (on.k === 0 || on.k === o.pts.length - 2)) {
              const e = on.k === 0 ? o.pts[0] : o.pts[o.pts.length - 1], f = on.k === 0 ? o.pts[1] : o.pts[o.pts.length - 2];
              const ux = e.x - f.x, uz = e.z - f.z, vx = pts[1].x - pts[0].x, vz = pts[1].z - pts[0].z;
              if (Math.hypot(e.x - on.q.x, e.z - on.q.z) < 3 && (ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1) > 0.85) w = o.w;
            }
            pts = [on.q, ...pts.slice(1)];
            if (!start) pts.reverse();
            continue;
          }
          // a crossing within the first 30 m: start there
          let acc = 0, cut = null as { k: number; p: P2 } | null;
          const reach = Math.min(30, polyLen(pts) * 0.4); // (a crossing near the other end is that end's business)
          for (let k = 0; k + 1 < pts.length && acc < reach; k++) {
            for (const o of ROADS) {
              if (!o.pts.length) continue;
              for (let j = 0; j + 1 < o.pts.length; j++) {
                const x = segCross(pts[k], pts[k + 1], o.pts[j], o.pts[j + 1]);
                if (x && (!cut || k < cut.k)) cut = { k, p: x.p };
              }
            }
            if (cut) break;
            acc += Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].z - pts[k].z);
          }
          if (cut) pts = [cut.p, ...pts.slice(cut.k + 1)];
          else {
            let best = { d: Infinity, q: pts[0] };
            for (const o of ROADS) {
              const c = closest(o, pts[0]);
              if (c.d < best.d) best = { d: c.d, q: c.q };
            }
            if (best.d < 25) pts = [best.q, ...pts];
          }
          if (!start) pts.reverse();
        }
        if (polyLen(pts) < 8) continue;
        const nr: RoadDef = { name: `calle del usuario ${ed.n}`, kind: 'town', w, pts, dense: [], prof: [] };
        refresh(nr);
        ROADS.push(nr);
        mine.add(nr), cur.add(nr);
      }
      // blue: the street(s) under the stroke made straight along it (the stroke's best-fit line). Whatever hung on the
      // stretch (streets ending on it) and the street's own ends (on a ring, a loop) are carried over to the new line.
      const sAt = (r: RoadDef, k: number, q: P2) => {
        let acc = 0;
        for (let j = 1; j <= k; j++) acc += Math.hypot(r.pts[j].x - r.pts[j - 1].x, r.pts[j].z - r.pts[j - 1].z);
        return acc + Math.hypot(q.x - r.pts[k].x, q.z - r.pts[k].z);
      };
      /** Move an end of `o` onto `host` along o's own last stretch (or to the nearest point if that misses). */
      const attach = (o: RoadDef, start: boolean, host: RoadDef) => {
        const pts = start ? o.pts.slice().reverse() : o.pts.slice();
        const e = pts[pts.length - 1], f = pts[pts.length - 2];
        const l = Math.hypot(e.x - f.x, e.z - f.z) || 1, ux = (e.x - f.x) / l, uz = (e.z - f.z) / l;
        const a = { x: e.x - ux * 20, z: e.z - uz * 20 }, b = { x: e.x + ux * 20, z: e.z + uz * 20 };
        let q: P2 | null = null, best = Infinity;
        const n = host.pts.length;
        for (let j = 0; j < (host.closed ? n : n - 1); j++) {
          const x = segCross(a, b, host.pts[j], host.pts[(j + 1) % n]);
          if (x && Math.abs(x.t - 0.5) < best) (best = Math.abs(x.t - 0.5)), (q = x.p);
        }
        q ??= closest(host, e).q;
        pts.pop();
        while (pts.length > 1 && (pts[pts.length - 1].x - q.x) * ux + (pts[pts.length - 1].z - q.z) * uz > -0.5) pts.pop();
        pts.push(q);
        o.pts = start ? pts.reverse() : pts;
        refresh(o);
      };
      for (const ed of batch) {
        if (ed.kind !== 'align') continue;
        const line = ed.pts.map(([x, z]) => ({ x, z })), samp = dense(line, 2);
        let mx = 0, mz = 0;
        for (const p of samp) (mx += p.x), (mz += p.z);
        (mx /= samp.length), (mz /= samp.length);
        let sxx = 0, sxz = 0, szz = 0;
        for (const p of samp) (sxx += (p.x - mx) ** 2), (sxz += (p.x - mx) * (p.z - mz)), (szz += (p.z - mz) ** 2);
        const th = 0.5 * Math.atan2(2 * sxz, sxx - szz), dx = Math.cos(th), dz = Math.sin(th);
        const proj = (p: P2) => {
          const t = (p.x - mx) * dx + (p.z - mz) * dz;
          return { x: mx + dx * t, z: mz + dz * t };
        };
        for (const r of ROADS.slice()) {
          if (r.closed || r.deck || (r.kind !== 'town' && r.kind !== 'path') || HELD_NAMES.has(r.name) || !ROADS.includes(r)) continue;
          // the stretch of r near the stroke and running along it
          let acc = 0, s0 = -1, s1 = -1;
          for (let k = 0; k < r.dense.length; k++) {
            if (k > 0) acc += Math.hypot(r.dense[k].x - r.dense[k - 1].x, r.dense[k].z - r.dense[k - 1].z);
            const a = r.dense[Math.max(0, k - 2)], b = r.dense[Math.min(r.dense.length - 1, k + 2)];
            const cos = Math.abs((b.x - a.x) * dx + (b.z - a.z) * dz) / (Math.hypot(b.x - a.x, b.z - a.z) || 1);
            if (cos > 0.85 && near(r.dense[k], line, r.w / 2 + 4)) {
              if (s0 < 0) s0 = acc;
              s1 = acc;
            }
          }
          if (s0 < 0 || s1 - s0 < 10) continue;
          const len = polyLen(r.pts);
          // (an end of r where the stroke starts or stops: from there, even the bent bit that turns onto a pier, a ring)
          const atEnd = (e: P2) => [line[0], line[line.length - 1]].some((q) => Math.hypot(q.x - e.x, q.z - e.z) < 8);
          if (s0 < 10 || atEnd(r.pts[0])) s0 = 0;
          if (s1 > len - 10 || atEnd(r.pts[r.pts.length - 1])) s1 = len;
          // what hangs on that stretch, and what r's own ends hang on
          const hang: { o: RoadDef; start: boolean }[] = [];
          for (const o of ROADS)
            if (o !== r && !o.closed && !o.deck)
              for (const start of [true, false]) {
                const e = start ? o.pts[0] : o.pts[o.pts.length - 1], c = closest(r, e);
                if (c.d < 2.5) {
                  const sv = sAt(r, c.k, c.q);
                  if (sv > s0 - 3 && sv < s1 + 3) hang.push({ o, start });
                }
              }
          const hosts: { start: boolean; host: RoadDef }[] = [];
          for (const start of [true, false]) {
            if (start ? s0 > 0 : s1 < len) continue;
            const e = start ? r.pts[0] : r.pts[r.pts.length - 1];
            let best = { d: 2.5, o: null as RoadDef | null };
            for (const o of ROADS) if (o !== r) {
              const c = closest(o, e);
              if (c.d < best.d) best = { d: c.d, o };
            }
            if (best.o) hosts.push({ start, host: best.o });
          }
          const before: P2[] = [], after: P2[] = [];
          acc = 0;
          let A = r.pts[0], B = r.pts[r.pts.length - 1];
          for (let k = 0; k < r.pts.length; k++) {
            if (k > 0) acc += Math.hypot(r.pts[k].x - r.pts[k - 1].x, r.pts[k].z - r.pts[k - 1].z);
            if (acc < s0 - 0.5) (before.push(r.pts[k]), (A = r.pts[k]));
            else if (acc > s1 + 0.5) after.push(r.pts[k]);
            else if (s1 < len) B = r.pts[k];
          }
          if (s0 === 0) A = proj(r.pts[0]);
          if (s1 === len) B = proj(r.pts[r.pts.length - 1]);
          r.pts = [...before.slice(0, s0 === 0 ? 0 : -1), A, B, ...after];
          refresh(r);
          for (const h of hosts) attach(r, h.start, h.host);
          for (const h of hang) attach(h.o, h.start, r);
        }
      }
    }
    // what the red strokes left hanging goes (the new streets first: they may be what still holds a stub)
    prune(cur); // (only the last sketch's own streets are kept: an older one a later sketch left hanging goes too)
  }
}

// glorietas with fewer than three streets reaching them get short spokes out to the nearest streets around (a bigger
// island, user 2026-12-19, left some cut off by the houses between)
for (const g of ROADS.filter((r) => r.closed && /lorieta/.test(r.name) && !/Mirador|Faro/.test(r.name))) {
  let cx = 0, cz = 0;
  for (const p of g.pts) (cx += p.x), (cz += p.z);
  (cx /= g.pts.length), (cz /= g.pts.length);
  const R = Math.hypot(g.pts[0].x - cx, g.pts[0].z - cz);
  const onRing = (p: P2) => Math.abs(Math.hypot(p.x - cx, p.z - cz) - R) < 1.5;
  const dirs: number[] = []; // directions (angle) streets already come in from
  for (const r of ROADS) if (r !== g && !r.closed) for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) if (onRing(p)) dirs.push(Math.atan2(p.z - cz, p.x - cx));
  if (dirs.length >= 3) continue;
  // candidates: a ray out of the ring every 15°, to the first other road within 40 m of the ring's edge
  const cands: { a: number; d: number; q: P2 }[] = [];
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    const o = { x: cx + dx * R, z: cz + dz * R }, e = { x: cx + dx * (R + g.w / 2 + 40), z: cz + dz * (R + g.w / 2 + 40) };
    let best: { d: number; q: P2 } | null = null;
    for (const r of ROADS) {
      if (r === g) continue;
      for (let i = 0; i + 1 < r.pts.length; i++) {
        const c = segCross(o, e, r.pts[i], r.pts[i + 1]);
        if (c && (!best || c.t < best.d)) best = { d: c.t, q: c.p };
      }
    }
    if (best) cands.push({ a, d: best.d, q: best.q });
  }
  cands.sort((p, q) => p.d - q.d);
  const far = (a: number) => dirs.every((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > 1.2);
  for (const c of cands) {
    if (dirs.length >= 3) break;
    if (!far(c.a)) continue;
    dirs.push(c.a);
    const o = { x: cx + Math.cos(c.a) * R, z: cz + Math.sin(c.a) * R };
    const pts = dense([o, c.q], 4);
    ROADS.push({ name: `la entrada ${dirs.length} de ${g.name}`, kind: 'town', w: 10, pts, dense: dense(pts, 2), prof: [] });
  }
}

// a deck whose end runs on past the road it starts from and stops there, joined to nothing (2026-12-20, map audit:
// el Muelle Tres began 21 m inland, beyond la vuelta de los Residenciales: a stub of pier among the houses, a 76 cm
// step at its foot, loose bits of sidewalk around it) starts at that crossing instead. Decks that run on into a
// street (a bridge becoming a town street) are joined there and keep their line.
{
  const ends = ROADS.filter((r) => !r.closed).flatMap((r) => [{ r, p: r.pts[0] }, { r, p: r.pts[r.pts.length - 1] }]);
  for (const r of ROADS) {
    if (!r.deck || r.closed) continue;
    for (const atStart of [true, false]) {
      const pts = atStart ? r.pts : r.pts.slice().reverse();
      const tip = pts[0];
      if (ends.some((e) => e.r !== r && Math.hypot(e.p.x - tip.x, e.p.z - tip.z) < 3)) continue; // joined: keep
      const total = polyLen(pts);
      let s = 0, cut: { k: number; p: P2; s: number } | null = null;
      for (let k = 0; k + 1 < pts.length && s < 60 && !cut; k++) {
        const a = pts[k], b = pts[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
        let best: { p: P2; t: number } | null = null;
        for (const o of ROADS) {
          if (o === r || o.deck) continue;
          for (let j = 0; j + 1 < o.pts.length; j++) {
            const c = o.pts[j], d = o.pts[j + 1];
            if (Math.max(c.x, d.x) < Math.min(a.x, b.x) - 1 || Math.min(c.x, d.x) > Math.max(a.x, b.x) + 1) continue;
            if (Math.max(c.z, d.z) < Math.min(a.z, b.z) - 1 || Math.min(c.z, d.z) > Math.max(a.z, b.z) + 1) continue;
            const x = segCross(a, b, c, d);
            if (x && (!best || x.t < best.t)) best = x;
          }
        }
        if (best) cut = { k, p: best.p, s: s + l * best.t };
        s += l;
      }
      // only a stub short against the deck (the far end of a short pier crosses its own start's road: keep it)
      if (!cut || cut.s < 1 || total - cut.s < 20 || cut.s > total * 0.6) continue;
      const kept = [cut.p, ...pts.slice(cut.k + 1)];
      r.pts = atStart ? kept : kept.reverse();
      r.dense = dense(r.pts, 2);
    }
  }
}

// the streets' centre lines bend round, never at a point (2026-12-20, map audit stage 2: "quiebre en el eje", 60–93°
// kinks where a street's end hooked onto the road it met, or where a grid street turned): (1) an end that hooks onto
// another road through a short last piece arrives straight instead, along its own line, if that line meets the road
// within 12 m; (2) every bend left over is rounded with the street class's radius (the inner kerb's radius,
// kerbRadius, plus half the street), as far as the pieces on either side allow. Not where another road ends on that
// bend (a crossing), nor on decks, rings or roads with hand-set profiles.
{
  const turnAt = (a: P2, b: P2, c: P2) => {
    const l1 = Math.hypot(b.x - a.x, b.z - a.z), l2 = Math.hypot(c.x - b.x, c.z - b.z);
    if (l1 < 1e-6 || l2 < 1e-6) return 0;
    return Math.acos(Math.max(-1, Math.min(1, ((b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z)) / (l1 * l2))));
  };
  const ends = () => ROADS.filter((r) => !r.closed).flatMap((r) => [{ r, p: r.pts[0] }, { r, p: r.pts[r.pts.length - 1] }]);
  const own = (r: RoadDef) => !r.closed && !r.deck && !HELD_NAMES.has(r.name) && r.pts.length >= 3;
  // (0) clean up: points closer than 0.3 m merged (the fillets and the edits left runs of the same point)
  const dedupe = () => {
    for (const r of ROADS) {
      if (r.closed || r.pts.length < 3) continue;
      const pts = [r.pts[0]];
      for (let k = 1; k < r.pts.length - 1; k++) if (Math.hypot(r.pts[k].x - pts[pts.length - 1].x, r.pts[k].z - pts[pts.length - 1].z) > 0.3) pts.push(r.pts[k]);
      const last = r.pts[r.pts.length - 1];
      if (pts.length > 1 && Math.hypot(last.x - pts[pts.length - 1].x, last.z - pts[pts.length - 1].z) < 0.3) pts.pop();
      pts.push(last);
      if (pts.length >= 2 && pts.length !== r.pts.length) r.pts = pts;
    }
  };
  dedupe();
  /** The nearest point of road o's centre line to p, the way along it there and how far. */
  // (a box test first, `lim` m round the road: every road end looked at every road's every segment, ~0.4 s)
  const fBoxes = new WeakMap<P2[], number[]>();
  const footOn = (o: RoadDef, p: P2, lim = Infinity) => {
    let best = { d: Infinity, p: p, dx: 0, dz: 1 };
    if (lim < Infinity) {
      let b = fBoxes.get(o.pts);
      if (!b) {
        b = [Infinity, -Infinity, Infinity, -Infinity];
        for (const q of o.pts) (b[0] = Math.min(b[0], q.x)), (b[1] = Math.max(b[1], q.x)), (b[2] = Math.min(b[2], q.z)), (b[3] = Math.max(b[3], q.z));
        fBoxes.set(o.pts, b);
      }
      if (p.x < b[0] - lim || p.x > b[1] + lim || p.z < b[2] - lim || p.z > b[3] + lim) return best;
    }
    for (let j = 0; j + 1 < o.pts.length; j++) {
      const a = o.pts[j], b = o.pts[j + 1], q = segDist(p, a, b);
      if (q.d < best.d) {
        const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        best = { d: q.d, p: { x: a.x + (b.x - a.x) * q.t, z: a.z + (b.z - a.z) * q.t }, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l };
      }
    }
    return best;
  };
  // (0a) a street leaving a point at < 35° alongside another road (a V: it ran on top of that road and then turned off
  // it beside it, a crossing with no node: no outline, no zebras, lane lines through it): trimmed back to where it's
  // clear of that road and joined square onto it there (a T). The narrower (or, as wide, the later named) one moves.
  for (const r of ROADS) {
    if (!own(r)) continue;
    for (const atStart of [true, false]) {
      const pts = atStart ? r.pts : r.pts.slice().reverse();
      const p0 = pts[0];
      // r's way out over its first 6 m
      let k6 = 1;
      while (k6 + 1 < pts.length && Math.hypot(pts[k6].x - p0.x, pts[k6].z - p0.z) < 6) k6++;
      const l6 = Math.hypot(pts[k6].x - p0.x, pts[k6].z - p0.z) || 1, ux = (pts[k6].x - p0.x) / l6, uz = (pts[k6].z - p0.z) / l6;
      for (const o of ROADS) {
        if (o === r || o.deck) continue;
        const f = footOn(o, p0, 1.5);
        if (f.d > 1) continue;
        if (Math.abs(ux * f.dx + uz * f.dz) < Math.cos((35 * Math.PI) / 180)) continue; // (a real crossing)
        // which one moves: the one that turns off (its sharpest bend over the first 30 m is the bigger); a road just
        // passing by, or a ring, stays
        const oEnd = !o.closed && [o.pts[0], o.pts[o.pts.length - 1]].some((q) => Math.hypot(q.x - p0.x, q.z - p0.z) < 1);
        if (oEnd && own(o)) {
          const bend = (l: P2[]) => {
            let m = 0, acc = 0;
            for (let k = 1; k + 1 < l.length && acc < 30; k++) {
              acc += Math.hypot(l[k].x - l[k - 1].x, l[k].z - l[k - 1].z);
              m = Math.max(m, turnAt(l[k - 1], l[k], l[k + 1]));
            }
            return m;
          };
          const op = Math.hypot(o.pts[0].x - p0.x, o.pts[0].z - p0.z) < 1 ? o.pts : o.pts.slice().reverse();
          const br = bend(pts), bo = bend(op);
          if (br < bo || (br === bo && r.name < o.name)) continue; // (o moves, when its turn comes)
        }
        // along r until clear of o's asphalt (40 m at most)
        const clear = (r.w + o.w) / 2 + 1;
        let s = 0, cut: { k: number; q: P2 } | null = null;
        for (let k = 0; k + 1 < pts.length && s < 40 && !cut; k++) {
          const a = pts[k], b = pts[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
          for (let t = 0; t < l; t += 1) {
            const q = { x: a.x + ((b.x - a.x) * t) / (l || 1), z: a.z + ((b.z - a.z) * t) / (l || 1) };
            if (footOn(o, q).d > clear) {
              cut = { k, q };
              break;
            }
          }
          s += l;
        }
        if (!cut) continue;
        const foot = footOn(o, cut.q).p;
        const kept = [foot, cut.q, ...pts.slice(cut.k + 1)];
        r.pts = atStart ? kept : kept.reverse();
        break;
      }
    }
  }
  // (0b) a street's end lying inside another road's asphalt, joined to nothing: carried on to that road's centre line
  {
    const E0 = ends();
    for (const r of ROADS) {
      if (!own(r)) continue;
      for (const atStart of [true, false]) {
        const pts = atStart ? r.pts : r.pts.slice().reverse();
        const p0 = pts[0];
        if (E0.some((e) => e.r !== r && Math.hypot(e.p.x - p0.x, e.p.z - p0.z) < 1)) continue;
        let best: { d: number; p: P2 } | null = null;
        for (const o of ROADS) {
          if (o === r || o.deck) continue;
          const f = footOn(o, p0, o.w / 2 + 1);
          if (f.d < 1) {
            best = null; // (already on a road's line)
            break;
          }
          if (f.d < o.w / 2 && (!best || f.d < best.d)) best = { d: f.d, p: f.p };
        }
        if (!best) continue;
        const kept = [best.p, ...pts];
        r.pts = atStart ? kept : kept.reverse();
      }
    }
  }
  // (1) hooks
  let E = ends();
  for (const r of ROADS) {
    if (!own(r)) continue;
    for (const atStart of [true, false]) {
      const pts = atStart ? r.pts : r.pts.slice().reverse();
      if (pts.length < 3) continue;
      const [p0, p1, p2] = pts;
      const l0 = Math.hypot(p1.x - p0.x, p1.z - p0.z);
      if (l0 > 10 || turnAt(p2, p1, p0) < (35 * Math.PI) / 180) continue;
      if (l0 < 2.5) {
        // a tail under 2.5 m left where two streets' ends met: noise, the end stays where it is and the bend goes
        const kept = [p0, ...pts.slice(2)];
        r.pts = atStart ? kept : kept.reverse();
        continue;
      }
      // another road's end on this one's: a node shared with it, leave it
      if (E.some((e) => e.r !== r && Math.hypot(e.p.x - p0.x, e.p.z - p0.z) < 1)) continue;
      const l = Math.hypot(p1.x - p2.x, p1.z - p2.z) || 1, dx = (p1.x - p2.x) / l, dz = (p1.z - p2.z) / l;
      const far = { x: p1.x + dx * 12, z: p1.z + dz * 12 };
      let best: { p: P2; t: number } | null = null;
      for (const o of ROADS) {
        if (o === r || o.deck) continue;
        for (let j = 0; j + 1 < o.pts.length; j++) {
          const c = o.pts[j], d = o.pts[j + 1];
          if (Math.max(c.x, d.x) < Math.min(p1.x, far.x) - 1 || Math.min(c.x, d.x) > Math.max(p1.x, far.x) + 1) continue;
          if (Math.max(c.z, d.z) < Math.min(p1.z, far.z) - 1 || Math.min(c.z, d.z) > Math.max(p1.z, far.z) + 1) continue;
          const x = segCross(p1, far, c, d);
          if (x && (!best || x.t < best.t)) best = x;
        }
      }
      if (!best) continue;
      const kept = [best.p, ...pts.slice(2)];
      r.pts = atStart ? kept : kept.reverse();
      E = ends();
    }
  }
  // (2) bends
  for (const r of ROADS) {
    if (!own(r)) continue;
    const R = kerbRadius(r) + r.w / 2;
    const out: P2[] = [r.pts[0]];
    let changed = false;
    for (let k = 1; k + 1 < r.pts.length; k++) {
      const a = r.pts[k - 1], b = r.pts[k], c = r.pts[k + 1];
      const phi = turnAt(a, b, c);
      if (phi < (25 * Math.PI) / 180 || E.some((e) => e.r !== r && Math.hypot(e.p.x - b.x, e.p.z - b.z) < r.w / 2 + 2)) {
        out.push(b);
        continue;
      }
      const l1 = Math.hypot(b.x - a.x, b.z - a.z), l2 = Math.hypot(c.x - b.x, c.z - b.z);
      // (a piece shared by two bends gives each half of it)
      const tan = Math.tan(phi / 2), t = Math.min(R * tan, 0.45 * l1, 0.45 * l2);
      if (t < 0.5) {
        out.push(b);
        continue;
      }
      const u1 = { x: (b.x - a.x) / l1, z: (b.z - a.z) / l1 }, u2 = { x: (c.x - b.x) / l2, z: (c.z - b.z) / l2 };
      const A = { x: b.x - u1.x * t, z: b.z - u1.z * t }, C = { x: b.x + u2.x * t, z: b.z + u2.z * t };
      // a quadratic Bézier from A to C through the corner's pull: close to the circle, tangent at both ends
      const steps = Math.max(2, Math.ceil(phi / 0.15));
      for (let i = 0; i <= steps; i++) {
        const s = i / steps, w0 = (1 - s) * (1 - s), w1 = 2 * s * (1 - s), w2 = s * s;
        out.push({ x: A.x * w0 + b.x * w1 + C.x * w2, z: A.z * w0 + b.z * w1 + C.z * w2 });
      }
      changed = true;
    }
    out.push(r.pts[r.pts.length - 1]);
    if (changed) r.pts = out;
  }
  dedupe();
  for (const r of ROADS) if (own(r)) r.dense = dense(r.pts, 2);
}
} // (!BAKED_ROADS)
if (BAKE_RECORD) BAKE_RECORD.meta.roads = JSON.parse(JSON.stringify(ROADS));

// ---------------------------------------------------------------------------
// the road graph (nodes at every end, crossing and T): routing, and one shared height at each crossing

interface Edge { a: number; b: number; pts: P2[]; len: number; r: RoadDef }
interface Graph { nodes: P2[]; edges: Edge[]; adj: number[][] }

const GRAPH: Graph = (() => {
  const roads = ROADS.map((r) => r.pts);
  const nodes: P2[] = [];
  const nodeAt = (p: P2) => {
    for (let i = 0; i < nodes.length; i++) if (Math.abs(nodes[i].x - p.x) < 3 && Math.abs(nodes[i].z - p.z) < 3 && Math.hypot(nodes[i].x - p.x, nodes[i].z - p.z) < 3) return i;
    nodes.push({ x: p.x, z: p.z });
    return nodes.length - 1;
  };
  ROADS.forEach((r, i) => {
    if (r.closed) return;
    nodeAt(roads[i][0]);
    nodeAt(roads[i][roads[i].length - 1]);
  });
  const bbox = roads.map((pts) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of pts) (x0 = Math.min(x0, p.x)), (x1 = Math.max(x1, p.x)), (z0 = Math.min(z0, p.z)), (z1 = Math.max(z1, p.z));
    return { x0, x1, z0, z1 };
  });
  for (let i = 0; i < roads.length; i++)
    for (let j = i + 1; j < roads.length; j++) {
      const A = bbox[i], B = bbox[j];
      if (A.x1 < B.x0 - 2 || B.x1 < A.x0 - 2 || A.z1 < B.z0 - 2 || B.z1 < A.z0 - 2) continue;
      for (let a = 0; a < roads[i].length - 1; a++) {
        const p = roads[i][a], q = roads[i][a + 1];
        if (Math.max(p.x, q.x) < B.x0 - 2 || Math.min(p.x, q.x) > B.x1 + 2 || Math.max(p.z, q.z) < B.z0 - 2 || Math.min(p.z, q.z) > B.z1 + 2) continue;
        for (let b = 0; b < roads[j].length - 1; b++) {
          const c = segCross(p, q, roads[j][b], roads[j][b + 1]);
          if (c) nodeAt(c.p);
        }
      }
    }
  ROADS.forEach((r) => {
    if (r.closed) nodeAt(r.pts[0]); // a ring with nothing on it still needs a node
  });
  const edges: Edge[] = [];
  ROADS.forEach((r, ri) => {
    const pts = roads[ri];
    const cum = [0];
    for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z));
    const B = bbox[ri];
    const on: { s: number; n: number }[] = [];
    nodes.forEach((n, ni) => {
      if (n.x < B.x0 - 4 || n.x > B.x1 + 4 || n.z < B.z0 - 4 || n.z > B.z1 + 4) return;
      let best = { d: Infinity, s: 0 };
      for (let k = 0; k < pts.length - 1; k++) {
        const { d, t } = segDist(n, pts[k], pts[k + 1]);
        if (d < best.d) best = { d, s: cum[k] + (cum[k + 1] - cum[k]) * t };
      }
      if (best.d < 3.2) on.push({ s: best.s, n: ni });
    });
    on.sort((p, q) => p.s - q.s);
    let path = pts, cumP = cum;
    if (r.closed && on.length) {
      // around the ring: the first node again at the end
      const total = cum[cum.length - 1];
      on.push({ s: on[0].s + total, n: on[0].n });
      path = [...pts, ...pts.slice(1)];
      cumP = [...cum, ...cum.slice(1).map((c) => c + total)];
    }
    for (let q = 0; q < on.length - 1; q++) {
      const s0 = on[q].s, s1 = on[q + 1].s;
      if (s1 - s0 < 0.5 || (!r.closed && on[q].n === on[q + 1].n)) continue;
      const mid = path.filter((_, k) => cumP[k] > s0 + 0.01 && cumP[k] < s1 - 0.01);
      const ep = [nodes[on[q].n], ...mid, nodes[on[q + 1].n]];
      edges.push({ a: on[q].n, b: on[q + 1].n, pts: ep, len: polyLen(ep), r });
    }
  });
  const adj: number[][] = nodes.map(() => []);
  edges.forEach((e, i) => {
    adj[e.a].push(i);
    if (e.b !== e.a) adj[e.b].push(i);
  });
  return { nodes, edges, adj };
})();

export const ROAD_GRAPH = GRAPH;

// ---------------------------------------------------------------------------
// terrain: land is the towns plus a shore around every road, the rest is a shallow sea you can (slowly) drive under

const S1 = GRID_N + 1;
/** Which town's loop each height-field vertex is inside (index + 1; 0 = none): scanline-filled, much cheaper than inPoly. */
const TOWN_MASK = (() => {
  const m = new Uint8Array(S1 * S1);
  LOOP_PTS.forEach((loop, t) => {
    for (let i = 0; i <= GRID_N; i++) {
      const x = xAt(i);
      const zs: number[] = [];
      for (let k = 0; k < loop.length; k++) {
        const a = loop[k], b = loop[(k + 1) % loop.length];
        if ((a.x > x) !== (b.x > x)) zs.push(a.z + ((x - a.x) / (b.x - a.x)) * (b.z - a.z));
      }
      zs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < zs.length; k += 2) {
        const j0 = Math.max(0, Math.ceil((zs[k] + MAP_HALF) / CELL)), j1 = Math.min(GRID_N, Math.floor((zs[k + 1] + MAP_HALF) / CELL));
        for (let j = j0; j <= j1; j++) m[i * S1 + j] = t + 1;
      }
    }
  });
  return m;
})();
/** Town index at (x, z) or -1 (nearest grid vertex: ±2.3 m at the loop's edge). */
export function townAt(x: number, z: number): number {
  const i = Math.round((x + MAP_HALF) / CELL), j = Math.round((z + MAP_HALF) / CELL);
  if (i < 0 || j < 0 || i > GRID_N || j > GRID_N) return -1;
  return TOWN_MASK[i * S1 + j] - 1;
}
// ---- the beaches (user 2026-12-21/22, docs/playa.md note 23): a town's shore pushed out into a wide sand beach
// between its loop and the sea, driven onto through gaps in the coast fence (`BEACH_GATES`). Playa La Siesta on el Barrio
// del Lago's north shore; Playa El Chapuzón (sketch 10, 2026-12-22: "la misma playa, el concepto, el muelle y todo")
// in the bay north of el Centro. Each beach lies north (+z) of its loop's arc.
export type BeachRole = 'hammocks' | 'kids' | 'tower' | 'loungers' | 'bar' | 'surf' | 'court';
export interface BeachDef {
  name: string;
  /** its loop road and the z its north arc stays above */
  loop: string; zMin: number;
  /** the waterline's control points, west → east (its ends meet the old coast) */
  shore: P2[];
  box: { x0: number; x1: number; z0: number; z1: number };
  /** flat sand fades in over [a, b] and out over [c, d] (x) */
  fade: [number, number, number, number];
  gates: { x: number; open: number; main: boolean }[];
  /** the compacted sand track: u of its middle line (0 fence … 1 waterline), width, x span, turnaround radius */
  track: { u: number; w: number; x0: number; x1: number; turnR: number };
  /** each a stop on the track at x, its dress on the sea side (side 1) or the town side (-1) */
  places: { name: string; x: number; side: number; role: BeachRole }[];
  /** the rock jetties closing its ends: a line from the fence out to sea each */
  groynes: [P2, P2][];
  boats: [number, number][]; rocks: number[]; seed: number;
  /** the boardwalk carried on past the small ways in to the jetties (sketch 11, strokes 1–2) */
  walkOut?: boolean;
  /** a pier whose far end lands on this beach: the boardwalk starts from it (el Malecón de la Bajada) */
  walkFrom?: string;
}
export const BEACHES: BeachDef[] = [
  {
    name: 'Playa La Siesta', loop: 'la vuelta de el Barrio del Lago', zMin: 1330,
    // (2026-12-22, user's strokes 5–6: its east jetty moved ~100 m east to la Bajada del Mirador's foot, the sand with it)
    shore: [
      { x: -354, z: 1398 }, { x: -335, z: 1408 }, { x: -310, z: 1417 }, { x: -285, z: 1425 }, { x: -258, z: 1432 }, { x: -232, z: 1438 },
      { x: -208, z: 1444 }, { x: -176, z: 1452 }, { x: -140, z: 1460 }, { x: -100, z: 1463 },
      { x: -60, z: 1462 }, { x: -20, z: 1460 }, { x: 20, z: 1457 }, { x: 60, z: 1452 }, { x: 100, z: 1445 }, { x: 132, z: 1432 },
      { x: 160, z: 1412 }, { x: 186, z: 1392 },
    ],
    box: { x0: -362, x1: 196, z0: 1330, z1: 1475 }, fade: [-345, -318, 156, 186],
    // the main one (big: an arch over it) in line with the street from el Parque del Lago's north path (edits 803)
    gates: [{ x: -11.8, open: 8, main: true }, { x: -200, open: 6, main: false }, { x: 129, open: 6, main: false }],
    track: { u: 0.4, w: 7, x0: -292, x1: 138, turnR: 10 }, walkOut: true, walkFrom: 'el Malecón de la Bajada',
    places: [
      { name: 'Las Hamacas', x: -162, side: -1, role: 'hammocks' },
      { name: 'La Playita', x: -130, side: 1, role: 'kids' },
      { name: 'El Salvavidas Poniente', x: -98, side: 1, role: 'tower' },
      { name: 'Los Camastros', x: -66, side: 1, role: 'loungers' },
      { name: 'El Coco Loco', x: -40, side: -1, role: 'bar' },
      { name: 'El Salvavidas', x: 20, side: 1, role: 'tower' },
      { name: 'La Escuelita de Surf', x: 52, side: 1, role: 'surf' },
      { name: 'El Salvavidas Oriente', x: 84, side: 1, role: 'tower' },
      { name: 'La Cancha', x: 112, side: -1, role: 'court' },
    ],
    groynes: [[{ x: -351.5, z: 1376 }, { x: -348, z: 1440 }], [{ x: 191, z: 1370 }, { x: 173, z: 1399 }]],
    boats: [[-300, 0.84], [-150, 0.86], [-30, 0.86], [-22, 0.88], [96, 0.84], [132, 0.75]], rocks: [-334, -324, 160, 168], seed: 20261222,
  },
  {
    name: 'Playa El Chapuzón', loop: 'la vuelta de el Centro', zMin: 150,
    shore: [
      // (sketch 11: the sand cut back ~20 m in the middle, a flatter line from jetty to jetty)
      { x: -298, z: 281 }, { x: -282, z: 285 }, { x: -256, z: 287 }, { x: -220, z: 288 }, { x: -180, z: 289 }, { x: -140, z: 289 },
      { x: -100, z: 289 }, { x: -60, z: 288 }, { x: -26, z: 286 }, { x: 0, z: 282 }, { x: 20, z: 276 }, { x: 40, z: 268 },
    ],
    box: { x0: -306, x1: 48, z0: 190, z1: 318 }, fade: [-298, -268, 12, 40],
    // the main one in line with calle del usuario 44, the small ones with calles 258 and 253
    gates: [{ x: -159, open: 8, main: true }, { x: -249.8, open: 6, main: false }, { x: -67.2, open: 6, main: false }],
    track: { u: 0.47, w: 7, x0: -258, x1: 12, turnR: 10 }, walkOut: true,
    places: [
      { name: 'Las Palmeras', x: -232, side: -1, role: 'hammocks' },
      { name: 'Los Castillitos', x: -207, side: 1, role: 'kids' },
      { name: 'El Vigía Poniente', x: -184, side: 1, role: 'tower' },
      { name: 'Las Sombrillas', x: -132, side: 1, role: 'loungers' },
      { name: 'La Palapa', x: -108, side: -1, role: 'bar' },
      { name: 'El Vigía', x: -90, side: 1, role: 'tower' },
      { name: 'Los Kayaks', x: -42, side: 1, role: 'surf' },
      { name: 'El Vigía Oriente', x: -18, side: 1, role: 'tower' },
      { name: 'La Canchita', x: 4, side: -1, role: 'court' },
    ],
    groynes: [[{ x: -287, z: 232 }, { x: -292, z: 272 }], [{ x: 30, z: 222 }, { x: 35, z: 262 }]],
    boats: [[-222, 0.86], [-120, 0.86], [-113, 0.88], [-30, 0.84], [-2, 0.76]], rocks: [-272, -264, 22, 28], seed: 20261223,
  },
];
const BEACH_SHORE = BEACHES.map((b) => spline(b.shore, 3));
/** Each beach: its waterline, then back along its loop's centre line (the north arc) east → west. */
const BEACH_POLY: P2[][] = BEACHES.map((b, i) => {
  const loop = LOOP_PTS[TOWNS.findIndex((t) => b.loop === 'la vuelta de ' + t.name)];
  const arc = loop.filter((p) => p.z > b.zMin && p.x > b.box.x0 + 6 && p.x < b.box.x1 - 6).sort((p, q) => q.x - p.x);
  return [...BEACH_SHORE[i], ...arc];
});
/** Which beach's sand (x, z) is on (between its loop's centre line and its waterline), -1 none. */
export function beachAt(x: number, z: number): number {
  for (let i = 0; i < BEACHES.length; i++) {
    const B = BEACHES[i].box;
    if (x > B.x0 && x < B.x1 && z > B.z0 && z < B.z1 && inPoly({ x, z }, BEACH_POLY[i])) return i;
  }
  return -1;
}
export function inPlaya(x: number, z: number): boolean {
  return beachAt(x, z) >= 0;
}
/** Distance to beach i's waterline (m). */
function playaShoreDist(i: number, x: number, z: number): number {
  const S = BEACH_SHORE[i];
  let d = Infinity;
  for (let k = 0; k + 1 < S.length; k++) d = Math.min(d, segDist({ x, z }, S[k], S[k + 1]).d);
  return d;
}
/** How much (x, z) is a beach's flat sand (1) rather than the rolling land (0): faded over 30 m at its ends, never in
 *  the town. */
function playaW(x: number, z: number): number {
  for (const b of BEACHES) {
    const B = b.box, f = b.fade;
    if (x < B.x0 - 30 || x > B.x1 + 30 || z < B.z0 || z > B.z1 + 40) continue;
    if (townAt(x, z) >= 0) return 0;
    return smooth(f[0], f[1], x) * (1 - smooth(f[2], f[3], x));
  }
  return 0;
}

/** Signed distance inland (m) at each height-field vertex: negative = sea. */
const LAND = new Float32Array(S1 * S1);
const LAND_BLOBS = [
  { c: P(520, 180), r: 95 * SC },
  { c: P(660, 175), r: 110 * SC },
  { c: P(380, 215), r: 70 * SC },
  { c: P(850, 90), r: 75 * SC },
  { c: P(-62, 46), r: 42 * SC }, // el Faro's headland
];
/** Channels of sea cut through the land between two loops, under a little bridge (user 2026-12-19: el paso del
 *  Malecón): `a`→`b` is the bridge; the water runs across it, `hw` m to each side of its middle, out to the open sea,
 *  and stays `guard` m off every fenced road. */
const CHANNELS = [{ a: P(806, 569), b: P(796, 622), hw: 40, guard: 12 }]; // (wider, user 2026-12-19: it did not read as a bridge)
/** The towns' lomas, and el Mirador's hill (the only one up north: user 2026-12-19, el Barrio del Lago is flat). */
function hillsY(x: number, z: number): number {
  let y = 0;
  for (const l of LOMAS) y += l.h * gauss(Math.hypot(x - l.c.x, z - l.c.z) / l.r);
  return y;
}
/** Distance (m, roughly) outside el Parque del Lago's lake: negative in the water. */
function lakeDist(x: number, z: number): number {
  let d = Infinity;
  for (const e of LAGO.lakes) d = Math.min(d, (Math.hypot((x - e.c.x) / e.a, (z - e.c.z) / e.b) - 1) * Math.min(e.a, e.b));
  return d;
}
const coastR = (x: number, z: number) => 36 + 9 * Math.sin(x / 41 + z / 57) + 6 * Math.sin(z / 23 - x / 31);

if (BAKE) LAND.set(BAKE.bins.LAND);
else (() => {
  const RMAX = 80;
  const dRoad = new Float32Array(S1 * S1).fill(RMAX);
  for (const r of ROADS) {
    if (r.deck || r.kind === 'town') continue;
    for (let k = 0; k < r.pts.length - 1; k++) {
      const a = r.pts[k], b = r.pts[k + 1];
      const i0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - RMAX + MAP_HALF) / CELL));
      const i1 = Math.min(GRID_N, Math.ceil((Math.max(a.x, b.x) + RMAX + MAP_HALF) / CELL));
      const j0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - RMAX + MAP_HALF) / CELL));
      const j1 = Math.min(GRID_N, Math.ceil((Math.max(a.z, b.z) + RMAX + MAP_HALF) / CELL));
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          const d = segDist({ x: xAt(i), z: xAt(j) }, a, b).d;
          const v = i * S1 + j;
          if (d < dRoad[v]) dRoad[v] = d;
        }
    }
  }
  for (let i = 0; i <= GRID_N; i++)
    for (let j = 0; j <= GRID_N; j++) {
      const x = xAt(i), z = xAt(j), v = i * S1 + j;
      let L = coastR(x, z) - dRoad[v];
      if (TOWN_MASK[v]) L = Math.max(L, coastR(x, z) + 10);
      for (const b of LAND_BLOBS) L = Math.max(L, b.r - Math.hypot(x - b.c.x, z - b.c.z));
      // the beaches: its waterline is the shore there (out past it the sea floor falls away from it)
      for (let bi = 0; bi < BEACHES.length; bi++) {
        const B = BEACHES[bi].box;
        if (!(x > B.x0 - 40 && x < B.x1 + 40 && z > B.z0 && z < B.z1 + 60)) continue;
        const d = playaShoreDist(bi, x, z);
        L = Math.max(L, beachAt(x, z) === bi ? d : -d);
      }
      L = Math.min(L, Math.max(-10, lakeDist(x, z))); // el Parque's lake, ~3 m deep
      if (!TOWN_MASK[v])
        for (const ch of CHANNELS) {
          const mx = (ch.a.x + ch.b.x) / 2, mz = (ch.a.z + ch.b.z) / 2, l = Math.hypot(ch.b.x - ch.a.x, ch.b.z - ch.a.z);
          const dx = (ch.b.x - ch.a.x) / l, dz = (ch.b.z - ch.a.z) / l;
          const along = Math.abs((x - mx) * dx + (z - mz) * dz), across = Math.abs((x - mx) * -dz + (z - mz) * dx);
          L = Math.min(L, Math.max(along - ch.hw, ch.guard - dRoad[v], across - 170));
        }
      LAND[v] = L;
    }
})();
if (BAKE_RECORD) BAKE_RECORD.bins.LAND = LAND.slice();

/** Distance inland from the shore (negative = in the water), roughly in metres. */
export function landDist(x: number, z: number): number {
  const fx = Math.max(0, Math.min(GRID_N - 1e-6, (x + MAP_HALF) / CELL));
  const fz = Math.max(0, Math.min(GRID_N - 1e-6, (z + MAP_HALF) / CELL));
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j;
  const a = LAND[i * S1 + j], b = LAND[(i + 1) * S1 + j], c = LAND[i * S1 + j + 1], d = LAND[(i + 1) * S1 + j + 1];
  return a * (1 - u) * (1 - w) + b * u * (1 - w) + c * (1 - u) * w + d * u * w;
}

function baseFrom(L: number, x: number, z: number, hills = 1): number {
  // the sea floor: shallow enough to drive (slowly); off the beaches shallower still, for the bathers
  if (L < 0) return Math.max(-9, -0.4 + L * (0.28 - 0.18 * playaW(x, z)));
  // (the beaches: a long gentle slope up to a flat top the height of its loop, no rolls)
  const pw = playaW(x, z);
  const beach = -0.4 + Math.min(L, 14) * 0.24 * (1 - pw) + Math.min(L, 26) * 0.14 * pw;
  const inland = smooth(12, 60, L) * (1 - pw);
  const rolls = 2.2 * Math.sin(x / 83 + z / 121) + 1.6 * Math.sin(z / 67 - x / 97) + 2;
  return beach + inland * (rolls + hills * hillsY(x, z));
}
function baseY(x: number, z: number, hills = 1): number {
  return baseFrom(landDist(x, z), x, z, hills);
}

// ---------------------------------------------------------------------------
// height profiles: each road's own (smoothed ground, an even climb, or a deck's arch), pinned so all roads meeting
// at a crossing share its height, with crests rounded off so the roads only launch you where they mean to

const roadNamed = (n: string) => ROADS.find((r) => r.name === n)!;
/** the stadium's field sits at its ring road's mean height */
const stadiumY = () => {
  const p = roadNamed('la vuelta del Estadio').prof;
  return p.reduce((a, b) => a + b, 0) / Math.max(1, p.length);
};
const tunnelX = [P(TUNNEL.u0, 0).x, P(TUNNEL.u1, 0).x].sort((a, b) => a - b);
/** the height of el Mirador's roundabout (the hill's top, a little cut in) */
const mirY = () => baseY(MIRADOR_TOP.x, MIRADOR_TOP.z) - 1.5;
/** roads whose profile is set by hand (no smoothing, no rounded crests) */
const HELD = HELD_NAMES;
const faroY = () => baseY(FARO_TOP.x, FARO_TOP.z) - 1.5;
/** la Plaza Comercial sits on one flat terrace (user 2026-12-19: its passage followed the slope, the halls didn't: it
 *  looked sunk at one end): the average ground along the passage. */
const mallY = (() => {
  let s = 0;
  for (let k = 0; k <= 20; k++) s += baseY(MALL.c.x - MALL.ringA + (2 * MALL.ringA * k) / 20, MALL.c.z);
  return s / 21;
})();
HELD.add('el pasaje de la Plaza');
/** Decks that take the heights of the roads they meet and never pull them (2026-12-21: los malecones del Estadio
 *  pulled el Muelle del Estadio's start into a 22 % ramp): left out of the node averages, then set piecewise-linear
 *  between the heights where they meet the others (flat past their last meeting). */
const FOLLOW = new Set(['el Malecón Norte del Estadio', 'el Malecón Sur del Estadio', 'el Malecón de la Bahía', 'el Muelle de la Torre', 'la plaza de la Torre']);
HELD.add('la vuelta de la Plaza');
/** How far outside el Túnel (along x) a point of la Sierra is: 0 inside. */
const outTunnel = (x: number) => Math.max(0, tunnelX[0] - x, x - tunnelX[1]);

// (the road profiles, baked 2026-12-20: every road's prof, one after another in PROF)
if (BAKE?.bins.PROF) {
  const P = BAKE.bins.PROF;
  let o = 0;
  for (const r of ROADS) (r.prof = Array.from(P.subarray(o, o + r.dense.length))), (o += r.dense.length);
} else (() => {
  const cums: number[][] = [];
  const sierra = roadNamed('la Sierra');
  for (const r of ROADS) {
    const pts = r.dense;
    const acc = [0];
    for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    cums.push(acc);
    const total = acc[acc.length - 1];
    const a = baseY(pts[0].x, pts[0].z), b = baseY(pts[pts.length - 1].x, pts[pts.length - 1].z);
    if (r.name === 'el mirador del Faro') {
      r.prof = acc.map(() => faroY()); // level with the roundabout it leaves from
    } else if (r.name.startsWith('el Paseo del Faro')) {
      r.prof = acc.map(() => faroY());
    } else if (r.name === 'el Mirador del Mar') {
      r.prof = acc.map(() => mirY()); // level with the top it rings
    } else if (r.name === 'la Bajada del Mirador') {
      // level with the top until clear of its rim and the paved wedge beside it, then one even slope down to the loop
      let f = 0;
      // (2026-12-22: level on to past el Malecón de la Bajada's start, MIR_RIM + 32: the paved wedge beside it, note 8)
      while (f < pts.length - 1 && Math.hypot(pts[f].x - MIRADOR_TOP.x, pts[f].z - MIRADOR_TOP.z) < MIR_RIM + 32) f++;
      const yb = Math.max(b, 1.2);
      r.prof = acc.map((s) => (s <= acc[f] ? mirY() : mirY() + ((yb - mirY()) * (s - acc[f])) / (total - acc[f])));
    } else if (r.name === 'el Malecón de la Bajada') {
      // level with el Mirador del Mar over its first metres, down at 8.5 % until it meets la Bajada's height beside it,
      // then with the bridge to its end on the bridge's embankment, by the beach (the boardwalk runs on down from there)
      const baj = roadNamed('la Bajada del Mirador');
      const bridgeY = (p: P2) => {
        let bd = Infinity, y = 0;
        baj.dense.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) (bd = d), (y = baj.prof[i]); });
        return y;
      };
      r.prof = acc.map((s, i) => Math.min(mirY(), Math.max(bridgeY(pts[i]), mirY() - 0.085 * Math.max(0, s - 6))));
    } else if (r.deck) {
      const ya = Math.max(a, 1.2), yb = r.deck.wood ? ya : Math.max(b, 1.2);
      r.prof = acc.map((s) => ya + ((yb - ya) * s) / total + (r.deck!.arch * (1 - Math.cos((2 * Math.PI * s) / total))) / 2);
    } else if (r.name === 'la Subida') {
      // climbs evenly up el Mirador's hill, flat once on the top (2026-12-21: from where el Mirador del Mar leaves it)
      const top = MIRADOR_SEA[0];
      let f = 0, fd = Infinity;
      pts.forEach((p, i) => { const d = Math.hypot(p.x - top.x, p.z - top.z); if (d < fd) (fd = d), (f = i); });
      const reach = acc[f] || total;
      r.prof = acc.map((s) => a + (mirY() - a) * Math.min(1, s / reach));
    } else if (r.name === 'la calle del Faro') {
      // one straight, even climb, flat from el Paseo del Faro in (2026-12-21)
      let f = pts.length - 1;
      while (f > 0 && Math.hypot(pts[f - 1].x - FARO_TOP.x, pts[f - 1].z - FARO_TOP.z) <= FARO_RING + FARO_RING_W / 2 + 2) f--;
      const reach = acc[f] || total;
      r.prof = acc.map((s) => a + (faroY() - a) * Math.min(1, s / reach));
    } else if (r.name === 'el pasaje de la Plaza' || r.name === 'la vuelta de la Plaza') {
      r.prof = acc.map(() => mallY);
    } else if (r.name === 'la glorieta del Faro') {
      r.prof = acc.map(() => faroY());
    } else if (r.name === 'la glorieta del Mirador') {
      r.prof = acc.map(() => mirY()); // flat, on the top
    } else {
      // la Sierra rides the foothills, then keeps low through the mountain (that's el Túnel)
      const raw = pts.map((p) => (r === sierra ? baseY(p.x, p.z, 0.45 * smooth(0, 110, outTunnel(p.x))) : baseY(p.x, p.z)));
      // la Sierra runs sunk in a cut between banks (user's idea): the countryside hides itself, less to see and draw
      if (r === sierra) for (let i = 0; i < raw.length; i++) raw[i] = Math.max(raw[i] - 4.5 * smooth(30, 90, Math.min(acc[i], total - acc[i])), Math.min(raw[i], 3));
      const half = Math.round((r.smooth ?? 12) / 4);
      r.prof = raw.map((_, i) => {
        let s = 0, c = 0;
        for (let k = i - half; k <= i + half; k++) {
          const kk = r.closed ? ((k % raw.length) + raw.length) % raw.length : k;
          if (kk >= 0 && kk < raw.length) (s += raw[kk]), c++;
        }
        return s / c;
      });
    }
  }
  // where is each node on each road
  const byNode: { r: number; i: number; n: number }[][] = GRAPH.nodes.map(() => []);
  const byRoad: { r: number; i: number; n: number }[][] = ROADS.map(() => []);
  const DG = new Map<number, [number, number][]>(); // 8 m cells -> [road, dense index]
  ROADS.forEach((r, ri) =>
    r.dense.forEach((p, i) => {
      const key = Math.floor(p.x / 8) * 100000 + Math.floor(p.z / 8);
      let l = DG.get(key);
      if (!l) DG.set(key, (l = []));
      l.push([ri, i]);
    }),
  );
  GRAPH.nodes.forEach((n, ni) => {
    const bestBy = new Map<number, { d: number; i: number }>();
    for (let gx = Math.floor((n.x - 4) / 8); gx <= Math.floor((n.x + 4) / 8); gx++)
      for (let gz = Math.floor((n.z - 4) / 8); gz <= Math.floor((n.z + 4) / 8); gz++)
        for (const [ri, i] of DG.get(gx * 100000 + gz) ?? []) {
          const p = ROADS[ri].dense[i];
          const d = Math.hypot(p.x - n.x, p.z - n.z);
          const b = bestBy.get(ri);
          if (!b || d < b.d) bestBy.set(ri, { d, i });
        }
    bestBy.forEach((best, ri) => {
      if (best.d < 3.5) {
        const a = { r: ri, i: best.i, n: ni };
        byNode[ni].push(a);
        byRoad[ri].push(a);
      }
    });
  });
  const pin = () => {
    // (a hand-set road at a node sets its height: the others meet it)
    const H = byNode.map((list) => {
      const held = list.find((a) => HELD.has(ROADS[a.r].name));
      if (held) return ROADS[held.r].prof[held.i];
      const lead = list.filter((a) => !FOLLOW.has(ROADS[a.r].name));
      return lead.length ? lead.reduce((s, a) => s + ROADS[a.r].prof[a.i], 0) / lead.length : NaN;
    });
    ROADS.forEach((r, ri) => {
      if (HELD.has(r.name) || FOLLOW.has(r.name)) return;
      const pins = byRoad[ri].slice().sort((p, q) => p.i - q.i).filter((p) => !Number.isNaN(H[p.n]));
      if (!pins.length) return;
      const acc = cums[ri];
      const ds = pins.map((p) => ({ s: acc[p.i], d: H[p.n] - r.prof[p.i] }));
      r.prof = r.prof.map((y, i) => {
        const s = acc[i];
        let d: number;
        if (s <= ds[0].s) d = ds[0].d * Math.max(0, 1 - (ds[0].s - s) / 40);
        else if (s >= ds[ds.length - 1].s) d = ds[ds.length - 1].d * Math.max(0, 1 - (s - ds[ds.length - 1].s) / 40);
        else {
          let k = 0;
          while (ds[k + 1].s < s) k++;
          const t = (s - ds[k].s) / (ds[k + 1].s - ds[k].s || 1);
          d = ds[k].d + (ds[k + 1].d - ds[k].d) * t;
        }
        return y + d;
      });
    });
  };
  /** Round off crests tighter than radius R (2 m samples): at full speed the van stays on the road. */
  const crests = (R: number) => {
    const k = 4 / (2 * R);
    for (const r of ROADS) {
      if (r.deck || HELD.has(r.name)) continue;
      const y = r.prof;
      for (let it = 0; it < 80; it++)
        for (let i = 1; i < y.length - 1; i++) {
          const avg = (y[i - 1] + y[i + 1]) / 2;
          if (y[i] > avg + k) y[i] = avg + k;
        }
    }
  };
  pin();
  for (const r of ROADS) {
    if (r.deck || HELD.has(r.name)) continue;
    const raw = r.prof.slice();
    r.prof = raw.map((_, i) => {
      let s = 0, c = 0;
      for (let k = i - 6; k <= i + 6; k++) if (k >= 0 && k < raw.length) (s += raw[k]), c++;
      return s / c;
    });
  }
  crests(150);
  pin();
  // nothing below the waterline but the sea floor
  for (const r of ROADS) if (!r.deck) r.prof = r.prof.map((y) => Math.max(y, 1.2));
  // the followers (FOLLOW): from the others' heights where they meet, then from each other
  {
    const done = new Set<number>();
    for (let it = 0; it < 4; it++)
      ROADS.forEach((r, ri) => {
        if (!FOLLOW.has(r.name) || done.has(ri)) return;
        const pins: { i: number; y: number }[] = [];
        for (const a of byRoad[ri]) {
          const others = byNode[a.n].filter((b) => b.r !== ri && (!FOLLOW.has(ROADS[b.r].name) || done.has(b.r)));
          if (others.length) pins.push({ i: a.i, y: others.reduce((s, b) => s + ROADS[b.r].prof[b.i], 0) / others.length });
        }
        if (!pins.length) return;
        pins.sort((p, q) => p.i - q.i);
        const acc = cums[ri];
        r.prof = r.prof.map((_, i) => {
          if (i <= pins[0].i) return pins[0].y;
          if (i >= pins[pins.length - 1].i) return pins[pins.length - 1].y;
          let k = 0;
          while (pins[k + 1].i < i) k++;
          const t = (acc[i] - acc[pins[k].i]) / (acc[pins[k + 1].i] - acc[pins[k].i] || 1);
          return pins[k].y + (pins[k + 1].y - pins[k].y) * t;
        });
        done.add(ri);
      });
  }
  // a deck's ends share the street they lie on (2026-12-20, map audit: where a bridge still crossed its loop, its
  // collider kept its own profile, 13 cm over the loop's asphalt at el Puente del Mirador's end, an unseen lip for
  // whoever drove along the loop): over another road at its height the deck takes that road's height, and the
  // difference fades into the deck's own profile over 14 m
  const box = ROADS.map((o) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const p of o.dense) (x0 = Math.min(x0, p.x)), (z0 = Math.min(z0, p.z)), (x1 = Math.max(x1, p.x)), (z1 = Math.max(z1, p.z));
    return { x0: x0 - o.w, z0: z0 - o.w, x1: x1 + o.w, z1: z1 + o.w };
  });
  ROADS.forEach((r, ri) => {
    if (!r.deck || HELD.has(r.name) || r.name === 'el mirador del Faro' || r.name === 'el Mirador del Mar' || r.name.startsWith('el Paseo del Faro')) return;
    const pts = r.dense, acc = cums[ri];
    const shift: (number | null)[] = pts.map((p, k) => {
      let best: number | null = null;
      ROADS.forEach((o, oi) => {
        if (o.deck || oi === ri) return;
        const B = box[oi];
        if (p.x < B.x0 || p.x > B.x1 || p.z < B.z0 || p.z > B.z1) return;
        // that road's height across here: at its nearest centre-line point (its cross-section)
        let bd = Infinity, y = 0;
        for (let j = 0; j + 1 < o.dense.length; j++) {
          const { d, t } = segDist(p, o.dense[j], o.dense[j + 1]);
          if (d < bd) (bd = d), (y = o.prof[j] + (o.prof[j + 1] - o.prof[j]) * t);
        }
        if (bd < o.w / 2 && Math.abs(y - r.prof[k]) < 1.5 && (best === null || y > best)) best = y; // (not a road passing under it)
      });
      return best === null ? null : best - r.prof[k];
    });
    const FADE = 14;
    const on = shift.map((v) => v !== null);
    if (!on.some(Boolean)) return;
    r.prof = r.prof.map((y, k) => {
      if (shift[k] !== null) return y + shift[k]!;
      // the nearest covered point along the deck, and its shift, faded out
      let bd = Infinity, bv = 0;
      for (let q = 0; q < pts.length; q++)
        if (shift[q] !== null && Math.abs(acc[q] - acc[k]) < bd) (bd = Math.abs(acc[q] - acc[k])), (bv = shift[q]!);
      return bd >= FADE ? y : y + bv * (1 - smooth(0, FADE, bd));
    });
  });
})();
if (BAKE_RECORD) BAKE_RECORD.bins.PROF = Float64Array.from(ROADS.flatMap((r) => r.prof));

/** The paved wedge at la Bajada del Mirador's mouth (2026-12-22, note 8): el Mirador del Mar's inner end corner, its
 *  end's middle (el Malecón de la Bajada's start), along the malecón's bridge-side edge to where its rail starts, across
 *  to la Bajada's rail (APRON_CROSS: a short rail; la Bajada is level this far), that rail back in to the rim
 *  (APRON_RIM), the rim's arc back round to the start. */
let APRON_RIM: P2 = { x: 0, z: 0 };
const APRON_CROSS: P2[] = [];
const MIR_APRON: P2[] = (() => {
  const sea = roadNamed('el Mirador del Mar'), mal = roadNamed('el Malecón de la Bajada'), baj = roadNamed('la Bajada del Mirador'), c = MIRADOR_TOP;
  const end = sea.dense[sea.dense.length - 1], n0 = mitreAt(sea.dense, sea.dense.length - 1), hw = sea.w / 2;
  const ins = [1, -1].map((s) => ({ x: end.x + n0.nx * s * hw, z: end.z + n0.nz * s * hw }));
  const e = Math.hypot(ins[0].x - c.x, ins[0].z - c.z) < Math.hypot(ins[1].x - c.x, ins[1].z - c.z) ? ins[0] : ins[1];
  // el Malecón de la Bajada's bridge-side edge: from its start's corner to where its rail starts (clear of el Mirador
  // del Mar's end, as deckRails cuts it)
  const mo = mal.w / 2 + 0.2, side = (k: number, sg: number) => { const n = mitreAt(mal.dense, k); return { x: mal.dense[k].x + n.nx * sg * mo, z: mal.dense[k].z + n.nz * sg * mo }; };
  const bq = baj.dense[baj.dense.length >> 3];
  const sg = Math.hypot(side(0, 1).x - bq.x, side(0, 1).z - bq.z) < Math.hypot(side(0, -1).x - bq.x, side(0, -1).z - bq.z) ? 1 : -1;
  const edge: P2[] = [];
  for (let k = 0; k < mal.dense.length; k++) {
    const q = side(k, sg);
    edge.push(q);
    if (Math.hypot(q.x - end.x, q.z - end.z) > hw + 1.2) break;
  }
  const S = edge[edge.length - 1];
  // la Bajada's rail on the same side, from the rim out to across from S
  const bn = (k: number, o: number) => {
    const n = mitreAt(baj.dense, k), q = baj.dense[k];
    const a = { x: q.x + n.nx * o, z: q.z + n.nz * o }, b = { x: q.x - n.nx * o, z: q.z - n.nz * o };
    return Math.hypot(a.x - end.x, a.z - end.z) < Math.hypot(b.x - end.x, b.z - end.z) ? a : b;
  };
  const o = baj.w / 2 + 0.2, rail: P2[] = [];
  let best = Infinity, bk = 0;
  baj.dense.forEach((q, k) => { const d = Math.hypot(q.x - S.x, q.z - S.z); if (d < best) (best = d), (bk = k); });
  for (let k = 0; k <= bk; k++) if (Math.hypot(bn(k, o).x - c.x, bn(k, o).z - c.z) >= MIR_RIM) rail.push(bn(k, o));
  APRON_CROSS.push(rail[rail.length - 1], S);
  APRON_RIM = rail[0];
  const out: P2[] = [e, end, ...edge, ...rail.slice().reverse()];
  // back round the rim to the lookout's end's angle
  const ang = (p: P2) => Math.atan2(p.z - c.z, p.x - c.x);
  let a0 = ang(APRON_RIM), a1 = ang(e);
  while (a1 < a0) a1 += 2 * Math.PI;
  for (let a = a0 + 0.08; a < a1; a += 0.08) out.push({ x: c.x + Math.cos(a) * MIR_RIM, z: c.z + Math.sin(a) * MIR_RIM });
  return out;
})();
/** el Mirador's flat top (2026-12-21): inside el Mirador del Mar's inner edge, round the roundabout's south at MIR_RIM
 *  and along la Subida's far edge from the roundabout back to where the lookout leaves it. */
const MIR_PLAT: P2[] = (() => {
  const sea = roadNamed('el Mirador del Mar'), sub = roadNamed('la Subida'), c = MIRADOR_TOP;
  const hw = sea.w / 2, out: P2[] = [];
  const side = (pts: P2[], k: number, s: number, o: number) => { const n = mitreAt(pts, k); return { x: pts[k].x + n.nx * s * o, z: pts[k].z + n.nz * s * o }; };
  const mid = sea.dense.length >> 1;
  const sIn = Math.hypot(side(sea.dense, mid, 1, hw).x - c.x, side(sea.dense, mid, 1, hw).z - c.z) < Math.hypot(side(sea.dense, mid, -1, hw).x - c.x, side(sea.dense, mid, -1, hw).z - c.z) ? 1 : -1;
  for (let k = 0; k < sea.dense.length; k += 2) out.push(side(sea.dense, k, sIn, hw));
  const e = out[out.length - 1];
  const ang = (p: P2) => Math.atan2(p.z - c.z, p.x - c.x);
  // la Subida from the roundabout out to the lookout's start, along its far edge
  const sd = sub.dense, top = MIRADOR_SEA[0];
  let f = 0, fd = Infinity;
  sd.forEach((p, i) => { const d = Math.hypot(p.x - top.x, p.z - top.z); if (d < fd) (fd = d), (f = i); });
  let g = sd.length - 1;
  while (g > f && Math.hypot(sd[g].x - c.x, sd[g].z - c.z) < MIR_RIM) g--;
  const far = Math.hypot(side(sd, f, 1, 6).x - out[3].x, side(sd, f, 1, 6).z - out[3].z) > Math.hypot(side(sd, f, -1, 6).x - out[3].x, side(sd, f, -1, 6).z - out[3].z) ? 1 : -1;
  const sub0 = side(sd, g, far, sub.w / 2 - 1);
  // (2026-12-22, user's note 8: "aplana y continúa el piso") the wedge between the lookout's end, el Malecón de la
  // Bajada's start and la Bajada del Mirador paved too: from the lookout's end past the malecón's start to la Bajada's
  // rail where it starts down (MIR_APRON), then along that rail back in to the rim
  out.push(...MIR_APRON.slice(1, MIR_APRON.findIndex((p) => p === APRON_RIM) + 1));
  // round the south from the lookout's end to la Subida
  let a0 = ang(APRON_RIM), a1 = ang(sub0);
  while (a1 > a0) a1 -= 2 * Math.PI;
  for (let a = a0; a > a1; a -= 0.08) out.push({ x: c.x + Math.cos(a) * MIR_RIM, z: c.z + Math.sin(a) * MIR_RIM });
  for (let k = g; k >= f; k -= 2) out.push(side(sd, k, far, sub.w / 2 - 1));
  return out;
})();
const inMirPlat = (p: P2) => inPoly(p, MIR_PLAT);
const FARO_PLAT: P2[] = circle(FARO_TOP, FARO_RING - FARO_RING_W / 2, 72).slice(0, 72);

// ---------------------------------------------------------------------------
// height field: base terrain + roads cut in. HEIGHTS[i * (N + 1) + j], i along x, j along z (Rapier's layout).
// PAVED marks the vertices next to town streets (sidewalk).

const SHOULDER = 9;
export const PAVED = new Uint8Array(S1 * S1);
/** Terrain height before the roads were cut (el Túnel's lid is drawn from it). */
export const BASE_HEIGHTS = new Float32Array(S1 * S1);

/** Road segments bucketed in 40 m cells (each segment in every cell its box touches). */
const SEG_CELL = 40;
const SEG_GRID = (() => {
  const g = new Map<number, [RoadDef, number][]>();
  for (const r of ROADS)
    for (let k = 0; k < r.pts.length - 1; k++) {
      const a = r.pts[k], b = r.pts[k + 1];
      const pad = r.w / 2 + 12;
      for (let cx = Math.floor((Math.min(a.x, b.x) - pad) / SEG_CELL); cx <= Math.floor((Math.max(a.x, b.x) + pad) / SEG_CELL); cx++)
        for (let cz = Math.floor((Math.min(a.z, b.z) - pad) / SEG_CELL); cz <= Math.floor((Math.max(a.z, b.z) + pad) / SEG_CELL); cz++) {
          const key = cx * 100000 + cz;
          let l = g.get(key);
          if (!l) g.set(key, (l = []));
          l.push([r, k]);
        }
    }
  return g;
})();

/** Is (x, z) on or within `margin` (up to 12 m) of any road (but `except`)? */
export function nearRoad(x: number, z: number, margin = 0, except?: RoadDef, solidOnly = false): boolean {
  const l = SEG_GRID.get(Math.floor(x / SEG_CELL) * 100000 + Math.floor(z / SEG_CELL));
  if (!l) return false;
  for (const [r, k] of l) if (r !== except && !(solidOnly && r.deck) && segLen(x, z, r.pts[k], r.pts[k + 1]) < r.w / 2 + margin && (!r.deck?.caps || squareIn(x, z, r, k))) return true;
  return false;
}
/** A capped deck (la plaza de la Rueda) is square-ended: its round end cap would reach 31 m past its end. */
function squareIn(x: number, z: number, r: RoadDef, _k: number): boolean {
  // (a straight deck: measured along its whole line, its points are resampled)
  const a = r.pts[0], b = r.pts[r.pts.length - 1], dx = b.x - a.x, dz = b.z - a.z;
  const t = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1);
  return t >= 0 && t <= 1;
}

/** How far (x, z) lies past the nearest road's edge (negative: on it), looking ~12 m around; and that road. */
export function streetEdge(x: number, z: number): { d: number; r: RoadDef | null } {
  const l = SEG_GRID.get(Math.floor(x / SEG_CELL) * 100000 + Math.floor(z / SEG_CELL));
  let d = Infinity, best: RoadDef | null = null;
  if (l)
    for (const [r, k] of l) {
      const e = segLen(x, z, r.pts[k], r.pts[k + 1]) - r.w / 2;
      if (e < d) (d = e), (best = r);
    }
  return { d, r: best };
}

/** per deck road: dense indices where it leaves / rejoins the embankment at its ends */
const EMBANK = new Map<RoadDef, [number, number]>();
/** Is the deck's point k over open ground/water (not on the embankment at either end)? There it has a slab. */
export function deckSpan(r: RoadDef, k: number): boolean {
  const e = EMBANK.get(r);
  return !e || (k > e[0] && k < e[1]);
}

/** Each beach's ways in (docs/playa.md; sketch 9, 2026-12-22): where the coast fence opens off its loop. The main one
 *  (big: an arch over it), two small ones. c = on the loop's centre line, n = out toward the sea, open = the gap's half
 *  width, edge = the fence line's point. */
export interface BeachGate { road: ReturnType<typeof roadNamed>; c: P2; n: P2; y: number; hw: number; open: number; main: boolean; edge: P2 }
export const BEACH_GATES: BeachGate[][] = BEACHES.map((bd) => bd.gates.map((g) => {
  const r = roadNamed(bd.loop);
  let k = 0;
  // (on its north arc, the point nearest to x)
  let best = Infinity;
  r.dense.forEach((p, i) => { if (p.z > bd.zMin && p.x > bd.box.x0 && p.x < bd.box.x1 && Math.abs(p.x - g.x) < best) { best = Math.abs(p.x - g.x); k = i; } });
  const a = r.dense[Math.max(0, k - 2)], b = r.dense[Math.min(r.dense.length - 1, k + 2)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  let n = { x: -(b.z - a.z) / l, z: (b.x - a.x) / l };
  if (n.z < 0) n = { x: -n.x, z: -n.z };
  const c = r.dense[k], hw = r.w / 2;
  return { road: r, c, n, y: r.prof[k], hw, open: g.open, main: g.main, edge: { x: c.x + n.x * (hw + 0.6), z: c.z + n.z * (hw + 0.6) } };
}));
const ALL_GATES = BEACH_GATES.flat();

export const HEIGHTS: Float32Array = BAKE ? fromBake() : (() => {
  const N = GRID_N, S = S1;
  const H = new Float32Array(S * S);
  for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) H[i * S + j] = baseFrom(LAND[i * S + j], xAt(i), xAt(j));
  BASE_HEIGHTS.set(H);
  const base = H.slice();
  const sumW = new Float32Array(S * S);
  const sumWY = new Float32Array(S * S);
  const bestD = new Float32Array(S * S).fill(Infinity);
  const bestY = new Float32Array(S * S);
  const touched: number[] = [];
  const carve = (pts: P2[], prof: number[], hw: number, paved: boolean, shoulder = SHOULDER) => {
    touched.length = 0;
    // flat across one whole grid cell past the edge: a bank vertex just outside must not tilt triangles inside the road
    const core = hw + CELL + 0.5;
    const reach = core + shoulder;
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1];
      const i0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - reach + MAP_HALF) / CELL));
      const i1 = Math.min(N, Math.ceil((Math.max(a.x, b.x) + reach + MAP_HALF) / CELL));
      const j0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - reach + MAP_HALF) / CELL));
      const j1 = Math.min(N, Math.ceil((Math.max(a.z, b.z) + reach + MAP_HALF) / CELL));
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          const x = xAt(i), z = xAt(j);
          const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
          const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
          if (d > reach) continue;
          const v = i * S + j;
          if (bestD[v] === Infinity) touched.push(v);
          if (d < bestD[v]) {
            bestD[v] = d;
            bestY[v] = prof[k] + (prof[k + 1] - prof[k]) * t;
          }
        }
    }
    for (const v of touched) {
      const d = bestD[v];
      const w = 1 - smooth(core, reach, d);
      sumW[v] += w;
      sumWY[v] += w * bestY[v];
      if (paved && d < hw + 5) PAVED[v] = 1;
      bestD[v] = Infinity;
    }
  };
  // (el paseo del Parque is sand on grass: no sidewalk tint round it)
  for (const r of ROADS) if (!r.deck) carve(r.dense, r.prof, r.w / 2, (r.kind === 'town' || r.kind === 'loop') && r.floor !== 'park');
  // the beaches' ways in: a gentle ramp from the loop down onto the sand (the loop stands up to 1.7 m over it)
  for (const g of ALL_GATES) {
    const pts = [0, 10, 20, 32].map((d) => ({ x: g.c.x + g.n.x * d, z: g.c.z + g.n.z * d })), end = pts[3];
    const yb = baseFrom(LAND[Math.round((end.x + MAP_HALF) / CELL) * S + Math.round((end.z + MAP_HALF) / CELL)], end.x, end.z);
    carve(pts, [g.y, g.y, g.y + (yb - g.y) * 0.45, yb], g.open - 1, false, 8);
  }
  // a deck's ends that run low over the shore become an embankment: the ground rises to the road there, so no slab
  // stands beside the street with a step the van gets wedged against
  const baseAt = (x: number, z: number) => base[Math.round((x + MAP_HALF) / CELL) * S + Math.round((z + MAP_HALF) / CELL)];
  for (const r of ROADS) {
    if (!r.deck) continue;
    const pts = r.dense, n = pts.length;
    // low over the ground, or still beside the street it starts from (no rails there, so no slab either)
    // (another deck is no ground: a pier that ends on another pier got a sand tongue under its end)
    const low = (k: number) => baseAt(pts[k].x, pts[k].z) > r.prof[k] - 3 || nearRoad(pts[k].x, pts[k].z, 2 + r.w / 2, r, true);
    let a = 0;
    while (a < n - 1 && low(a)) a++;
    let b = n - 1;
    while (b > a && low(b)) b--;
    EMBANK.set(r, [a, b]);
    // just under the deck surface (the wheels ride the deck's own collider): the drawn deck stays on top, with no step
    // at its sides (at 0.35 m the deck's slab showed as a lip across the road where the bridge starts)
    // (a wooden pier's beach end is sunk further below its boards in the clamp below, cell by cell off the streets:
    // carved here it dug into the loop the pier starts from and the van got stuck at the edge)
    // (on another road the ground is that road's own, the deck now shares its height: no dip under it)
    const under = (ys: number[], k0 = 0) => ys.map((y, i) => (nearRoad(pts[k0 + i].x, pts[k0 + i].z, -0.3, r, true) ? y : y - 0.15));
    const hw = r.w / 2;
    if (a > 0) carve(pts.slice(0, Math.min(n, a + 2)), under(r.prof.slice(0, Math.min(n, a + 2))), hw, false);
    if (b < n - 1) carve(pts.slice(Math.max(0, b - 1)), under(r.prof.slice(Math.max(0, b - 1)), Math.max(0, b - 1)), hw, false);
  }
  // flat pads: el Mirador's top, the stadium's field
  const pad = (c: P2, r: number, y: number) => {
    const ring: P2[] = [];
    for (let k = 0; k <= 8; k++) ring.push({ x: c.x + Math.cos(k) * 0.01, z: c.z + Math.sin(k) * 0.01 });
    carve(ring, ring.map(() => y), r, false, 14);
  };
  pad(MIRADOR_TOP, MIRADOR_R + 4, mirY()); // the whole top flat, the roundabout and its island
  // el Mirador's bigger top (MIR_PLAT): flat out under el Mirador del Mar's inner edge, falling away under its outer
  // half; kept off la Subida where it still climbs
  {
    const sea = roadNamed('el Mirador del Mar').dense, sub = roadNamed('la Subida');
    const xs = MIR_PLAT.map((p) => p.x), zs = MIR_PLAT.map((p) => p.z), y = mirY();
    const near = (x: number, z: number, pts: P2[]) => { let b = Infinity; for (const q of pts) b = Math.min(b, (q.x - x) ** 2 + (q.z - z) ** 2); return Math.sqrt(b); };
    const low = sub.dense.filter((_, i) => sub.prof[i] < y - 0.3);
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 5)
      for (let z = Math.min(...zs); z <= Math.max(...zs); z += 5) {
        const p = { x, z };
        if (!inMirPlat(p) || near(x, z, sea) < 12 || near(x, z, low) < 22) continue;
        const ring = [{ x, z }, { x: x + 0.01, z }];
        carve(ring, [y, y], 1, false, 8);
      }
  }
  // (and flat under the south rim's railing, from el Mirador del Mar's end round to la Subida: it ran down the slope)
  {
    const k0 = MIR_PLAT.findIndex((p) => Math.abs(Math.hypot(p.x - MIRADOR_TOP.x, p.z - MIRADOR_TOP.z) - MIR_RIM) < 0.5);
    if (k0 > 0) {
      const line = MIR_PLAT.slice(k0 - 1).filter((p, i) => i === 0 || Math.abs(Math.hypot(p.x - MIRADOR_TOP.x, p.z - MIRADOR_TOP.z) - MIR_RIM) < 0.5);
      carve(line, line.map(() => mirY()), 2.5, false, 8);
    }
  }
  // the paved wedge at la Bajada's mouth (note 8): flat at the top's height out to its rails
  {
    const A = MIR_APRON, xs = A.map((p) => p.x), zs = A.map((p) => p.z), y = mirY();
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 3)
      for (let z = Math.min(...zs); z <= Math.max(...zs); z += 3)
        if (inPoly({ x, z }, A)) carve([{ x, z }, { x: x + 0.01, z }], [y, y], 0.5, false, 5);
  }
  // el Faro's bigger top: the same out to el Paseo del Faro (kept off la calle del Faro where it still climbs)
  {
    const st = roadNamed('la calle del Faro'), y = faroY(), Rin = FARO_RING - FARO_RING_W / 2;
    const low = st.dense.filter((_, i) => st.prof[i] < y - 0.3);
    for (let x = FARO_TOP.x - Rin; x <= FARO_TOP.x + Rin; x += 5)
      for (let z = FARO_TOP.z - Rin; z <= FARO_TOP.z + Rin; z += 5) {
        if (Math.hypot(x - FARO_TOP.x, z - FARO_TOP.z) > Rin - 5) continue;
        if (low.some((q) => Math.hypot(q.x - x, q.z - z) < 22)) continue;
        carve([{ x, z }, { x: x + 0.01, z }], [y, y], 1, false, 8);
      }
  }
  // (2026-12-21, user's picture: the setts dipped up to 2 m under the boards' inner edge, a step with a gap under it):
  // flat at the boards' height along the inner edge of el Mirador del Mar and el Paseo del Faro, 6 m either side
  for (const nm of ['el Mirador del Mar', 'el Paseo del Faro', 'el Paseo del Faro Sur']) {
    const r = roadNamed(nm), c = (r.deck as { open: P2 }).open, hw = r.w / 2;
    const line = r.dense.map((p, k) => {
      const n = mitreAt(r.dense, k), a = { x: p.x + n.nx * hw, z: p.z + n.nz * hw }, b = { x: p.x - n.nx * hw, z: p.z - n.nz * hw };
      return Math.hypot(a.x - c.x, a.z - c.z) < Math.hypot(b.x - c.x, b.z - c.z) ? a : b;
    });
    carve(line, r.prof, 1, false, 6);
  }
  pad(FARO_TOP, FARO_R + 4, faroY());
  for (let x = MALL.c.x - MALL.ringA + MALL.ringB; x <= MALL.c.x + MALL.ringA - MALL.ringB + 0.1; x += 12) pad({ x, z: MALL.c.z }, MALL.ringB + 8, mallY);
  pad(STADIUM.c, STADIUM.r + 10, stadiumY());
  // Jalón's depot (DEPOT): the yard, the buildings and the arch's trees on flat ground at the road's height (user
  // 2026-12-20: "cuidado con el terreno chueco": the yard's sides fell 1.7 m away from the road)
  {
    const sal = ROADS.find((r) => r.name === 'la Salida')!, n = sal.dense.length;
    for (let k = n - 1; k >= Math.max(0, n - 48); k -= 3) {
      const p = sal.dense[k];
      for (const dx of [-14, 0, 14]) pad({ x: p.x + dx, z: p.z }, 10, sal.prof[k]);
    }
    const e = sal.dense[n - 1];
    for (const dx of [-14, 0, 14]) pad({ x: e.x + dx, z: e.z - 10 }, 10, sal.prof[n - 1]);
  }
  for (let v = 0; v < S * S; v++) {
    if (sumW[v] <= 0) continue;
    H[v] = base[v] + (sumWY[v] - sumW[v] * base[v]) / Math.max(1, sumW[v]);
  }
  // under the decks the ground stays below the slab (the shore used to poke through bridges), except at their ends
  for (const r of ROADS) {
    if (!r.deck) continue;
    const pts = r.dense, n = pts.length, reach = r.w / 2 + CELL;
    for (let k = 0; k < n; k++) {
      const [ea, eb] = EMBANK.get(r)!;
      const p = pts[k];
      // a wooden pier's boards are drawn over its beach end too: the ground stays under them there as well (blended
      // with the coast road's bank it rose through their edges), but not on the street it starts from
      const woodEnd = !!r.deck.wood && !nearRoad(p.x, p.z, 1.5, r, true);
      if (!woodEnd && (k <= ea + 12 || k >= eb - 12)) continue; // ~14 m: past the clamp's reach, so it never digs into the embankment
      if (r.deck.landing && k >= eb - 12) continue; // (a deck landing on the ground: its embankment meets the boards, no step)
      const drop = woodEnd && (k <= ea + 12 || k >= eb - 12) ? 0.75 : 1.6;
      const i0 = Math.max(0, Math.floor((p.x - reach + MAP_HALF) / CELL)), i1 = Math.min(N, Math.ceil((p.x + reach + MAP_HALF) / CELL));
      const j0 = Math.max(0, Math.floor((p.z - reach + MAP_HALF) / CELL)), j1 = Math.min(N, Math.ceil((p.z + reach + MAP_HALF) / CELL));
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          if (Math.hypot(xAt(i) - p.x, xAt(j) - p.z) > reach) continue;
          if (woodEnd && nearRoad(xAt(i), xAt(j), 1, r, true)) continue; // never into the street beside it
          // (within 9 m of that street only just under the boards, like a bridge's embankment: sunk 0.75 m there the
          // asphalt dropped into a dip and the boards' front stood up as a lip across the road, and the rails' corner
          // with the coast fence stood over a hole, so it was never rounded; user 2026-12-20 "no te olvides de los muelles")
          let dc = woodEnd && drop < 1 && nearRoad(xAt(i), xAt(j), 9, r, true) ? 0.15 : drop;
          // (on el Mirador's and el Faro's flat tops only just under the boards: the paving runs on under them, and a
          // 1.6 m dip under el mirador del Faro showed as strips of grass through the setts, 2026-12-21)
          if (inMirPlat({ x: xAt(i), z: xAt(j) }) || Math.hypot(xAt(i) - FARO_TOP.x, xAt(j) - FARO_TOP.z) < FARO_RING) dc = 0.15;
          // (and under the inner half of a lookout open onto a top: sunk 1.6 m there, the 4.6 m cells dragged the
          // paving beside the boards down into a dip, 2026-12-21)
          const open = (r.deck as { open?: P2 }).open;
          if (open && Math.hypot(xAt(i) - open.x, xAt(j) - open.z) < Math.hypot(p.x - open.x, p.z - open.z) + 1) dc = 0.15;
          const v = i * S + j;
          H[v] = Math.min(H[v], r.prof[k] - dc);
        }
    }
  }
  return H;
})();
if (BAKE_RECORD) {
  Object.assign(BAKE_RECORD.bins, { HEIGHTS: HEIGHTS.slice(), BASE_HEIGHTS: BASE_HEIGHTS.slice(), PAVED: PAVED.slice() });
  BAKE_RECORD.meta.embank = ROADS.flatMap((r, i) => (EMBANK.has(r) ? [[i, ...EMBANK.get(r)!]] : []));
}
/** HEIGHTS and what its pass leaves behind (PAVED, BASE_HEIGHTS, EMBANK), from the bake. */
function fromBake(): Float32Array {
  const b = BAKE!;
  PAVED.set(b.bins.PAVED);
  BASE_HEIGHTS.set(b.bins.BASE_HEIGHTS);
  for (const [i, a, z] of b.meta.embank as [number, number, number][]) EMBANK.set(ROADS[i], [a, z]);
  return new Float32Array(b.bins.HEIGHTS);
}

// (phase 8, 2026-12-23: every baked array has been copied out by now (LAND, PROF, HEIGHTS & co.): let go of the
// ~11 MB buffer they were views of; the meta's objects are the live ones and stay)
if (BAKE) BAKE.bins = {};

/** Ground height at (x, z), exactly as the physics height field triangulates it. */
export function groundY(x: number, z: number): number {
  const S = S1;
  const fx = Math.max(0, Math.min(GRID_N - 1e-6, (x + MAP_HALF) / CELL));
  const fz = Math.max(0, Math.min(GRID_N - 1e-6, (z + MAP_HALF) / CELL));
  const i = Math.floor(fx), j = Math.floor(fz);
  const u = fx - i, v = fz - j;
  const h00 = HEIGHTS[i * S + j], h10 = HEIGHTS[(i + 1) * S + j], h01 = HEIGHTS[i * S + j + 1], h11 = HEIGHTS[(i + 1) * S + j + 1];
  // each cell is split along the (1,0)-(0,1) diagonal
  if (u + v <= 1) return h00 + (h10 - h00) * u + (h01 - h00) * v;
  return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
}

export const DECKS = ROADS.filter((r) => r.deck);
const DECK_BOX = DECKS.map((r) => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of r.dense) (x0 = Math.min(x0, p.x)), (x1 = Math.max(x1, p.x)), (z0 = Math.min(z0, p.z)), (z1 = Math.max(z1, p.z));
  return { x0: x0 - r.w, x1: x1 + r.w, z0: z0 - r.w, z1: z1 + r.w };
});

/** Height of a deck (bridge, pier) under (x, z), or null. */
export function deckY(x: number, z: number): number | null {
  for (let di = 0; di < DECKS.length; di++) {
    const B = DECK_BOX[di];
    if (x < B.x0 || x > B.x1 || z < B.z0 || z > B.z1) continue;
    const r = DECKS[di], pts = r.dense;
    for (let k = 0; k < pts.length - 1; k++) {
      let d = segLen(x, z, pts[k], pts[k + 1]); // (no objects in the walk: surfaceY runs many times a frame)
      if (d >= r.w / 2 + 0.3) continue;
      // (the nearest piece, not the first one within the half-width: dense pieces are ~2 m, so on a steep deck the
      // first one in reach lay up to w/2 along the deck, and el paso del Malecón's zebra floated 1 m over its boards,
      // user 2026-12-21; the pieces in reach are contiguous, so walk on while they get nearer)
      while (k + 2 < pts.length) {
        const n = segLen(x, z, pts[k + 1], pts[k + 2]);
        if (n > d) break;
        (d = n), k++;
      }
      const a = pts[k], b = pts[k + 1], dx = b.x - a.x, dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      return r.prof[k] + (r.prof[k + 1] - r.prof[k]) * t;
    }
  }
  return null;
}

/** What you stand on at (x, z): a deck or the ground. */
export function surfaceY(x: number, z: number): number {
  return streetY(x, z) + bumpLift(x, z);
}
/** The ground or the deck over it, whichever is higher: the street a jump bump stands on. */
export function streetY(x: number, z: number): number {
  const g = groundY(x, z);
  const d = deckY(x, z);
  return d !== null && d > g ? d : g;
}

/** Height of a bump over the ground at (x, z) (0 off every bump). */
export function bumpLift(x: number, z: number): number {
  for (let i = 0; i < BUMP_BOX.length; i++) {
    const { b, r2 } = BUMP_BOX[i], dx = x - b.x, dz = z - b.z;
    if (dx * dx + dz * dz < r2) return bumpLiftAt(b, x, z);
  }
  return 0;
}

/** Lowest ground under a footprint (so buildings on a slope never float). */
function groundMin(x: number, z: number, w: number, d: number, yaw = 0): number {
  let m = Infinity;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const a of [-0.5, 0, 0.5])
    for (const b of [-0.5, 0, 0.5]) {
      const lx = a * w, lz = b * d;
      m = Math.min(m, groundY(x + lx * c + lz * s, z - lx * s + lz * c));
    }
  return m;
}

/** A deck's rail on `side` (±1) along a piece, only where the rail itself is off every other road: where a bridge
 *  leaves a street at a shallow angle, its rail used to run across that street's lanes (user 2026-12-19). */
/** A deck's rails: per side, continuous runs along its edge, cut exactly where they reach another road's fence line
 *  (0.6 m past its edge: the fence there is cut at this rail's line, so both meet in one corner). Cached. */
export interface Rail { side: number; pts: P2[]; ys: number[] }
const RAILS = new Map<RoadDef, Rail[]>();
/** A line's mitred side normal at k (= (cos yaw, -sin yaw) on a straight), lengthened round bends to keep the width. */
function mitreAt(pts: P2[], k: number): { nx: number; nz: number } {
  const a = pts[Math.max(0, k - 2)], b = pts[k], c = pts[Math.min(pts.length - 1, k + 2)];
  const l1 = Math.hypot(b.x - a.x, b.z - a.z), l2 = Math.hypot(c.x - b.x, c.z - b.z);
  const t1x = l1 ? (b.x - a.x) / l1 : 0, t1z = l1 ? (b.z - a.z) / l1 : 0, t2x = l2 ? (c.x - b.x) / l2 : 0, t2z = l2 ? (c.z - b.z) / l2 : 0;
  let tx = t1x + t2x, tz = t1z + t2z;
  const tl = Math.hypot(tx, tz) || 1;
  (tx /= tl), (tz /= tl);
  const cos = Math.max(0.5, l1 ? tx * t1x + tz * t1z : 1);
  return { nx: tz / cos, nz: -tx / cos };
}
export function deckRails(r: RoadDef): Rail[] {
  let out = RAILS.get(r);
  if (out) return out;
  out = [];
  if (r.deck?.bare) return RAILS.set(r, out), out;
  const pts = r.dense, o = r.w / 2 + 0.2, clear = r.deck?.clear;
  const blocked = (p: P2) => nearRoad(p.x, p.z, 0.6, r) || (!!clear && Math.hypot(p.x - clear.c.x, p.z - clear.c.z) < clear.r);
  const openSide = (() => {
    const q = r.deck?.open;
    if (!q) return 0;
    const m = pts.length >> 1, n = mitreAt(pts, m);
    const d = (s: number) => Math.hypot(pts[m].x + n.nx * s * o - q.x, pts[m].z + n.nz * s * o - q.z);
    return d(1) < d(-1) ? 1 : -1;
  })();
  for (const side of [-1, 1]) {
    if (side === openSide) continue;
    let cur: Rail | null = null;
    for (let k = 0; k + 1 < pts.length; k += 2) {
      const k2 = Math.min(pts.length - 1, k + 2);
      const a = pts[k], b = pts[k2];
      // mitred offsets (one normal per segment opened a gap on the outside of every bend, user 2026-12-19: el Muelle
      // Grande's rails)
      const na = mitreAt(pts, k), nb = mitreAt(pts, k2);
      const cut = clipSeg({ x: a.x + na.nx * side * o, z: a.z + na.nz * side * o }, { x: b.x + nb.nx * side * o, z: b.z + nb.nz * side * o }, blocked);
      const y = (t: number) => r.prof[k] + (r.prof[k2] - r.prof[k]) * t;
      // a pier gets its rails only once it has crossed the coast road (its start lay in a zone pad, user 2026-12-19)
      if (r.deck?.wood && deckOnRoad(r, k2)) {
        if (cur && cur.pts.length > 1) out.push(cur);
        cur = null;
        continue;
      }
      if (cut && cur && cut.t0 === 0) {
        // (the offset points of two pieces differ at a bend: join at the new piece's start)
        cur.pts.push(cut.b);
        cur.ys.push(y(cut.t1));
      } else if (cut) {
        if (cur && cur.pts.length > 1) out.push(cur);
        cur = { side, pts: [cut.a, cut.b], ys: [y(cut.t0), y(cut.t1)] };
      }
      if (!cut || cut.t1 < 1) {
        if (cur && cur.pts.length > 1) out.push(cur);
        cur = null;
      }
    }
    if (cur && cur.pts.length > 1) out.push(cur);
  }
  if (r.deck?.caps)
    for (const [ia, ib] of [[1, 0], [pts.length - 2, pts.length - 1]]) {
      // both ends across, cut where another road comes in (el Muelle del Estadio, the U's far side)
      const a = pts[ia], b = pts[ib], y = r.prof[ib];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l, N = Math.ceil(o);
      let run: P2[] = [];
      const flush = () => { if (run.length > 1) out!.push({ side: 0, pts: run, ys: run.map(() => y) }); run = []; };
      for (let i = -N; i <= N; i++) {
        const t = (i / N) * o, q = { x: b.x + nx * t, z: b.z + nz * t };
        if (blocked(q)) flush();
        else run.push(q);
      }
      flush();
    }
  else if (r.deck?.wood && !r.deck.landing && !nearRoad(pts[pts.length - 1].x, pts[pts.length - 1].z, 1, r)) {
    // the pier's end: closed (user 2026-12-19) unless it runs into another road (los Muelles del Estadio)
    const a = pts[pts.length - 2], b = pts[pts.length - 1], y = r.prof[pts.length - 1];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = ((b.z - a.z) / l) * o, nz = (-(b.x - a.x) / l) * o;
    out.push({ side: 0, pts: [{ x: b.x - nx, z: b.z - nz }, { x: b.x + nx, z: b.z + nz }], ys: [y, y] });
  }
  RAILS.set(r, out);
  return out;
}
/** Per deck: the last point of its start that lies on (or behind) the street it leaves from. */
const DECK_START = new Map<RoadDef, number>();
/** Is the deck's point k still on the street it leaves from (that street is the floor there)? A pier that starts on
 *  the town side of the coast road counts as on it until it has crossed it. */
export function deckOnRoad(r: RoadDef, k: number): boolean {
  let s = DECK_START.get(r);
  if (s === undefined) {
    s = -1;
    // (only a ground street counts: el Muelle de la Torre starts on another deck, el Malecón de la Bahía's ways on end on
    // one, and with decks counted they were 'on the street' all along: no slab, asphalt under them)
    if (!r.deck?.caps) for (let i = 0; i < Math.min(r.dense.length, 40); i++) if (nearRoad(r.dense[i].x, r.dense[i].z, 1, r, true)) s = i;
    DECK_START.set(r, s);
  }
  const p = r.dense[k];
  return k <= s || nearRoad(p.x, p.z, 1, r, true);
}

// ---------------------------------------------------------------------------
// fences: la Sierra on both sides, the loops on the sea side, except at the beaches (into the water, if you dare)

export interface Fence { a: P2; b: P2; ya: number; yb: number; run: number }
const BEACH_GAPS: P2[] = []; // (user 2026-12-18: the coast is closed all along)

/** The part of a→b outside `blocked` (one piece: from a's end or b's end), the cut found by bisection; null if all blocked. */
function clipSeg(a: P2, b: P2, blocked: (p: P2) => boolean): { a: P2; b: P2; t0: number; t1: number } | null {
  const at = (t: number) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  const ba = blocked(a), bb = blocked(b);
  if (!ba && !bb) return blocked(at(0.5)) ? null : { a, b, t0: 0, t1: 1 };
  if (ba && bb) return null;
  let lo = 0, hi = 1; // lo: the free end's side
  const free = ba ? 1 : 0;
  for (let i = 0; i < 18; i++) {
    const m = (lo + hi) / 2, t = free ? 1 - m : m;
    if (blocked(at(t))) hi = m;
    else lo = m;
  }
  const t = free ? 1 - lo : lo;
  return free ? { a: at(t), b, t0: t, t1: 1 } : { a, b: at(t), t0: 0, t1: t };
}

/** Jalón's depot (World Polish 2026-12-20, user's picture: "falta la casa de donde inicio"): a house and an open garage
 *  across the end of la Salida, a paved yard in front with low walls, la Salida fenced both sides from the yard up to
 *  the town (user: "cercar todo el camino hasta la entrada al pueblo"). Local frame: +z toward the town (north). */
/** la Salida's arch, in dense points back from the depot end (~60 m: the spawn moved forward, user 2026-12-20). */
const ARCH_AT = 34;
export const DEPOT = (() => {
  const s = roadNamed('la Salida'), e = s.dense[s.dense.length - 1];
  return {
    c: { x: e.x, z: e.z - 1 }, y: s.prof[s.prof.length - 1], yaw: 0,
    /** the yard: half width, how far it reaches toward the town; the walls bend in to the fence lines over `neck` m */
    yardHW: 16.5, yardD: 18, neck: 7, roadHW: s.w / 2 + 0.6,
  };
})();
/** Inside the depot's yard or building (fences and barrier ends keep out of it). */
function inDepot(p: P2, m = 0): boolean {
  const D = DEPOT, lx = p.x - D.c.x, lz = p.z - D.c.z;
  return lz < D.yardD + D.neck + m && lz > -14 && Math.abs(lx) < D.yardHW + 2 + m;
}

/** z of a polyline at x (linear between its points; it must run monotonic in x there). */
function zAtX(pts: P2[], x: number): number {
  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k], b = pts[k + 1];
    if ((a.x - x) * (b.x - x) <= 0 && a.x !== b.x) return a.z + ((x - a.x) / (b.x - a.x)) * (b.z - a.z);
  }
  return Math.abs(pts[0].x - x) < Math.abs(pts[pts.length - 1].x - x) ? pts[0].z : pts[pts.length - 1].z;
}
/** A point across beach bi at x: u 0 = the coast fence's line, 1 = the waterline. */
export function beachPoint(bi: number, x: number, u: number): P2 {
  const bd = BEACHES[bi], loop = BEACH_GATES[bi][0].road;
  const zf = zAtX(loop.dense.filter((p) => p.z > bd.zMin && Math.abs(p.x - x) < 12), x) + loop.w / 2 + 0.6;
  return { x, z: zf + (zAtX(BEACH_SHORE[bi], x) - zf) * u };
}
/** The boardwalk for people along the back of each beach (sketch 9, notes 5 and 6: "pedazo de muelle", a malecón for
 *  the townsfolk): wood on the sand between the ways in, u of its middle, its width. */
export const PLAYA_BOARDWALK = { u: 0.075, w: 6 }; // (6 m: user 2026-12-22, "un poco más gruesos")

export const FENCES: Fence[] = (() => {
  if (BAKE?.meta.fences) return BAKE.meta.fences as Fence[]; // (baked: as BRIDGE_JOINS left them)
  const out: Fence[] = [];
  let run = 0;
  for (const r of ROADS) {
    // (el Lago's two ways in are fenced like la Sierra: off them the grass reaches the open coast)
    // (la Subida and el Mirador's roundabout too, user 2026-12-19: no way off the hill)
    if (r.kind !== 'loop' && r.kind !== 'highway' && !(r.name.endsWith(' del Lago') && !r.closed) && !/Subida|glorieta del Mirador|Faro|^la Salida$/.test(r.name)) continue;
    const lastK = [-9, -9];
    const ti = TOWNS.findIndex((t) => r.name === `la vuelta de ${t.name}`);
    const loop = ti >= 0 ? LOOP_PTS[ti] : r.closed ? r.dense : null; // (el Lago's ring: its park side stays open)
    const pts = r.dense, hw0 = r.w / 2 + 0.6;
    // (la Sierra at el Túnel, World Polish 2026-12-20, user's photo of a mouth: the fence ran on inside the tunnel and
    // stopped loose in front of the portal. Now it ends at the mouth and flares out over its last 16 m to meet the
    // portal's pier, whose inner face is the tunnel's wall line, w/2 + 3)
    const sierra = r.name === 'la Sierra';
    const hwAt = (k: number) => (sierra ? hw0 + (r.w / 2 + 3.3 - hw0) * (1 - smooth(0, 16, outTunnel(pts[k].x))) : hw0);
    // each point out along its own (mitred) normal, so the pieces of a run share their ends (2026-12-20, map audit
    // stage 3: with each piece's own normal, round a curve the outer side opened 0.3–0.6 m gaps: a dashed fence)
    const N = pts.length;
    const nrm = (k: number) => {
      const i0 = r.closed ? (k - 2 + N - 1) % (N - 1) : Math.max(0, k - 2), i1 = r.closed ? (k + 2) % (N - 1) : Math.min(N - 1, k + 2);
      const p0 = pts[i0], p1 = pts[i1], l = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
      return { x: -(p1.z - p0.z) / l, z: (p1.x - p0.x) / l };
    };
    for (let k = 0; k + 2 < pts.length; k += 2) {
      const a = pts[k], b = pts[k + 2];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
      const na = nrm(k), nb = nrm(k + 2);
      for (const s of [-1, 1]) {
        if (sierra && outTunnel((a.x + b.x) / 2) === 0) continue; // (inside el Túnel: its walls)
        const ha = hwAt(k), hb = hwAt(k + 2);
        const pa = { x: a.x + na.x * ha * s, z: a.z + na.z * ha * s }, pb = { x: b.x + nb.x * hb * s, z: b.z + nb.z * hb * s };
        const si = s < 0 ? 0 : 1;
        const mid = { x: (pa.x + pb.x) / 2, z: (pa.z + pb.z) / 2 };
        if (loop && inPoly({ x: mid.x + nx * s * 6, z: mid.z + nz * s * 6 }, loop)) continue; // the town side stays open
        if (BEACH_GAPS.some((g) => Math.hypot(g.x - mid.x, g.z - mid.z) < 26)) continue;
        if (ALL_GATES.some((g) => r === g.road && Math.hypot(g.edge.x - mid.x, g.edge.z - mid.z) < g.open)) { lastK[si] = -9; continue; } // (the beaches' ways in)
        if (inDepot(mid)) continue; // (the depot's yard walls take over)
        if (/Subida|glorieta del Mirador/.test(r.name) && inMirPlat(mid)) { lastK[si] = -9; continue; } // (el Mirador's open top)
        if (/Faro/.test(r.name) && Math.hypot(mid.x - FARO_TOP.x, mid.z - FARO_TOP.z) < FARO_RING) { lastK[si] = -9; continue; } // (el Faro's)
        // only where a road really leaves this side: cut exactly at that road's rail line, so the fence and the
        // other road's rail (cut at this fence's line, see deckRails) meet in one corner
        const cut = clipSeg(pa, pb, (p) => nearRoad(p.x, p.z, 0.2, r));
        if (!cut) continue;
        if (lastK[si] !== k - 2 || cut.t0 > 0) run++; // a new continuous run after a gap
        lastK[si] = cut.t1 < 1 ? -9 : k;
        const y = (t: number) => r.prof[k] + (r.prof[k + 2] - r.prof[k]) * t;
        out.push({ a: cut.a, b: cut.b, ya: y(cut.t0), yb: y(cut.t1), run: run * 2 + si });
      }
    }
  }
  // short leftover runs standing alone (< 10 m with the runs they touch): bits of guard rail at the town
  // corners where streets cut a fence up (user 2026-12-20, la vuelta de el Pueblo by la Sierra).
  const runs = new Map<number, Fence[]>();
  for (const f of out) (runs.get(f.run) ?? runs.set(f.run, []).get(f.run)!).push(f);
  const ends = [...runs.entries()].map(([id, l]) => ({ id, a: l[0].a, b: l[l.length - 1].b, len: l.reduce((s, f) => s + Math.hypot(f.b.x - f.a.x, f.b.z - f.a.z), 0) }));
  // (runs whose ends touch form one group: a group under 10 m in all goes)
  const parent = ends.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const near = (p: P2, q: P2) => Math.hypot(p.x - q.x, p.z - q.z) < 1.5;
  for (let i = 0; i < ends.length; i++)
    for (let j = i + 1; j < ends.length; j++) {
      const A = ends[i], B = ends[j];
      if (near(A.a, B.a) || near(A.a, B.b) || near(A.b, B.a) || near(A.b, B.b)) parent[find(i)] = find(j);
    }
  const total = new Map<number, number>();
  ends.forEach((e, i) => total.set(find(i), (total.get(find(i)) ?? 0) + e.len));
  const drop = new Set(ends.filter((_, i) => total.get(find(i))! < 10).map((e) => e.id));
  const kept = out.filter((f) => !drop.has(f.run));
  // two runs stopping < 3 m apart with no road going out between them (the fences of two roads, or of one road
  // either side of a cut that took nothing): one more piece joins them (map audit stage 3: 2.2 m gaps)
  const keptEnds = ends.filter((e) => !drop.has(e.id));
  const ys = new Map<number, { ya: number; yb: number }>();
  for (const f of kept) {
    const o = ys.get(f.run);
    if (!o) ys.set(f.run, { ya: f.ya, yb: f.yb });
    else o.yb = f.yb;
  }
  let extra = (run + 1) * 2 + 2;
  const used = new Set<string>();
  for (let i = 0; i < keptEnds.length; i++)
    for (let j = i + 1; j < keptEnds.length; j++) {
      const A = keptEnds[i], B = keptEnds[j];
      for (const [pa, ea] of [[A.a, 'a'], [A.b, 'b']] as const)
        for (const [pb, eb] of [[B.a, 'a'], [B.b, 'b']] as const) {
          const d = Math.hypot(pa.x - pb.x, pa.z - pb.z);
          if (d < 1.5 || d > 3 || used.has(A.id + ea) || used.has(B.id + eb)) continue;
          const mid = { x: (pa.x + pb.x) / 2, z: (pa.z + pb.z) / 2 };
          if (nearRoad(mid.x, mid.z, 0.3)) continue;
          used.add(A.id + ea), used.add(B.id + eb);
          const yA = ys.get(A.id)!, yB = ys.get(B.id)!;
          kept.push({ a: pa, b: pb, ya: ea === 'a' ? yA.ya : yA.yb, yb: eb === 'a' ? yB.ya : yB.yb, run: extra++ });
        }
    }
  return kept;
})();

// ---------------------------------------------------------------------------
// covered stretches: el Túnel and the mall's passage (the camera stays under the roof)

export interface Cover { pts: P2[]; prof: number[]; hw: number; height: number; kind: 'tunnel' | 'mall' | 'hotel' }
export const COVERS: Cover[] = (() => {
  const out: Cover[] = [];
  const s = roadNamed('la Sierra');
  const idx = s.dense.map((p, i) => (outTunnel(p.x) === 0 ? i : -1)).filter((i) => i >= 0);
  if (idx.length) {
    const i0 = idx[0], i1 = idx[idx.length - 1];
    out.push({ pts: s.dense.slice(i0, i1 + 1), prof: s.prof.slice(i0, i1 + 1), hw: s.w / 2 + 3, height: 12, kind: 'tunnel' }); // (bigger mouths: user 2026-12-19)
  }
  const m = roadNamed('el pasaje de la Plaza');
  const sel = m.dense.map((p, i) => (Math.abs(p.x - MALL.c.x) < MALL.w / 2 ? i : -1)).filter((i) => i >= 0);
  out.push({ pts: sel.map((i) => m.dense[i]), prof: sel.map((i) => m.prof[i]), hw: m.w / 2 + 3, height: 14, kind: 'mall' });
  return out;
})();

/** Ceiling height over (x, z) if it is under a roof, else null. */
export function coverAt(x: number, z: number): number | null {
  for (const c of COVERS) {
    let B = COVER_BOX.get(c);
    if (!B) COVER_BOX.set(c, (B = coverBox(c)));
    if (x < B.x0 || x > B.x1 || z < B.z0 || z > B.z1) continue;
    for (let k = 0; k < c.pts.length - 1; k++) {
      if (segLen(x, z, c.pts[k], c.pts[k + 1]) >= c.hw) continue;
      const { t } = segDist({ x, z }, c.pts[k], c.pts[k + 1]);
      return c.prof[k] + (c.prof[k + 1] - c.prof[k]) * t + c.height;
    }
  }
  return null;
}
/** Each cover's box, its half width around, made on first use (the camera asks several times a frame; more covers
 * are pushed further down this file). */
const COVER_BOX = new Map<Cover, { x0: number; x1: number; z0: number; z1: number }>();
function coverBox(c: Cover): { x0: number; x1: number; z0: number; z1: number } {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of c.pts) (x0 = Math.min(x0, p.x)), (x1 = Math.max(x1, p.x)), (z0 = Math.min(z0, p.z)), (z1 = Math.max(z1, p.z));
  return { x0: x0 - c.hw, x1: x1 + c.hw, z0: z0 - c.hw, z1: z1 + c.hw };
}

// ---------------------------------------------------------------------------
// buildings and zones: special places first, zone pads, then a row of lots along every street (no gaps), then the
// inside of each block filled in, so the streets are the only way through

const GREY = [0xe9e4da, 0xe2ddd3, 0xdcd7ce, 0xefeae1, 0xd6d1c8];

const ZONE_NAMES = [
  'el Mercado', 'la Escuela', 'el Hospital', 'la Taquería', 'la Panadería', 'la Farmacia', 'el Cine', 'el Gimnasio', 'el Hotel', 'la Iglesia',
  'la Biblioteca', 'el Correo', 'el Banco', 'la Lavandería', 'la Tortillería', 'la Ferretería', 'la Papelería', 'la Florería', 'la Veterinaria',
  'el Dentista', 'la Pizzería', 'la Heladería', 'la Cafetería', 'la Peluquería', 'la Zapatería', 'la Mueblería', 'la Juguetería', 'el Museo',
  'el Ayuntamiento', 'los Bomberos', 'la Estación', 'el Taller', 'la Gasolinera', 'la Lonchería', 'el Tianguis', 'el Kínder', 'la Universidad',
  'la Carnicería', 'la Pollería', 'la Frutería', 'la Paletería', 'la Nevería', 'la Dulcería', 'la Pastelería', 'la Cremería', 'la Recaudería',
  'la Tlapalería', 'la Vidriería', 'la Herrería', 'la Carpintería', 'la Imprenta', 'la Óptica', 'la Clínica', 'el Laboratorio', 'el Consultorio',
  'la Notaría', 'la Comandancia', 'el Juzgado', 'la Aduana', 'el Archivo', 'la Radio', 'el Periódico', 'el Teatro', 'la Galería', 'el Acuario',
  'el Zoológico', 'el Planetario', 'el Boliche', 'el Billar', 'la Arena', 'el Lienzo Charro', 'la Alberca', 'el Club', 'el Salón de Fiestas',
  'la Funeraria', 'la Capilla', 'el Convento', 'el Seminario', 'la Prepa', 'la Secundaria', 'la Primaria', 'la Guardería', 'el Asilo',
  'el Hostal', 'el Motel', 'la Posada', 'el Mesón', 'la Fonda', 'la Cantina', 'la Marisquería', 'la Birriería', 'la Torería', 'el Café Internet',
  'la Tienda de Música', 'la Sastrería', 'la Mercería', 'la Joyería', 'la Relojería', 'la Llantera', 'el Autolavado', 'el Desponchado',
  'la Refaccionaria', 'el Vivero', 'la Bodega', 'la Fábrica', 'el Almacén', 'la Purificadora', 'la Gasera', 'la Central de Autobuses',
  'el Estacionamiento', 'la Unidad Deportiva', 'el Mercado de Artesanías', 'la Casa de Cultura', 'el Kiosco',
];

interface CityOut { blocks: BlockDef[]; spots: SpotDef[]; decor: BlockDef[]; lamps: PropDef[] }

function buildCity(): CityOut {
  const rnd = rng(4242);
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const blocks: BlockDef[] = [];
  const decor: BlockDef[] = [];
  const spots: SpotDef[] = [];
  const lamps: PropDef[] = [];
  // occupancy (2 m cells) so lots never overlap
  const OCC = new Set<number>();
  const key = (x: number, z: number) => Math.floor(x / 2 + 1000) * 4000 + Math.floor(z / 2 + 1000);
  const cellsOf = (x: number, z: number, w: number, d: number, yaw: number) => {
    const out: number[] = [];
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let a = -w / 2; a <= w / 2 + 0.01; a += 1.5)
      for (let b = -d / 2; b <= d / 2 + 0.01; b += 1.5) out.push(key(x + a * c + b * s, z - a * s + b * c));
    return out;
  };
  const corners = [[0, 0], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0, 0.5], [0, -0.5], [0.5, 0], [-0.5, 0]];
  const free = (x: number, z: number, w: number, d: number, yaw: number, roadMargin = 1.5) => {
    // a little inset: neighbours may share an edge (back to back, no gaps)
    if (cellsOf(x, z, Math.max(0.5, w - 2.4), Math.max(0.5, d - 2.4), yaw).some((k) => OCC.has(k))) return false;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [a, b] of corners) {
      const px = x + a * w * c + b * d * s, pz = z - a * w * s + b * d * c;
      if (nearRoad(px, pz, roadMargin) || landDist(px, pz) < 6) return false;
    }
    return true;
  };
  const claim = (x: number, z: number, w: number, d: number, yaw: number) => {
    for (const k of cellsOf(x, z, w, d, yaw)) OCC.add(k);
  };
  const put = (b: BlockDef) => {
    b.y ??= groundMin(b.x, b.z, b.w, b.d, b.yaw ?? 0) - 0.6;
    blocks.push(b);
    claim(b.x, b.z, b.w, b.d, b.yaw ?? 0);
    return b;
  };
  const zone = (name: string, road: P2, z: ZoneRect, curb: P2, label?: { x: number; y: number; z: number }) =>
    spots.push({ name, x: road.x, z: road.z, y: surfaceY(road.x, road.z), zone: z, curb, label });

  // ---- landmarks ----
  // el Estadio: a big ring of tall stands around a grass field, one gate on the south (user 2026-12-19: one way in and out)
  {
    const c = STADIUM.c, r = STADIUM.r, n = 48, y = stadiumY();
    const gate = (a: number) => STADIUM_GATES.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.13);
    for (let k = 0; k < n; k++) {
      const a = ((k + 0.5) / n) * Math.PI * 2;
      if (gate(a)) continue;
      const x = c.x + Math.cos(a) * (r + 8), z = c.z + Math.sin(a) * (r + 8);
      blocks.push({ kind: 'block', look: 'stand', x, z, y: y - 0.6, w: (2 * Math.PI * (r + 8)) / n + 0.8, d: 16, h: 24, yaw: Math.atan2(c.x - x, c.z - z), color: 0xd8d2c8 });
    }
    claim(c.x, c.z, r * 2 + 40, r * 2 + 40, 0);
    // the goals (2026-12-20, Estadio Bahía): solid frames at both ends of the pitch; its long side runs north-south so
    // the way between the gates (west-east) crosses the middle, clear of them
    const hl = PITCH.l / 2, hw = PITCH.w / 2;
    for (const sz of [-1, 1]) blocks.push({ kind: 'block', look: 'hidden', x: c.x, z: c.z + sz * (hl + 1), y, w: 7.6, d: 2.2, h: 2.5, color: 0xffffff });
    // the ad boards (low, solid): behind each goal line and along both touchlines, open at midfield
    for (const sz of [-1, 1]) blocks.push({ kind: 'block', look: 'hidden', x: c.x, z: c.z + sz * (hl + 4.5), y, w: PITCH.w + 6, d: 0.3, h: 1, color: 0xffffff });
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const z0 = PITCH.gap, z1 = hl + 4.5, zc = (z0 + z1) / 2;
        blocks.push({ kind: 'block', look: 'hidden', x: c.x + sx * (hw + 3), z: c.z + sz * zc, y, w: 0.3, d: z1 - z0, h: 1, color: 0xffffff });
      }
    // the two dugouts behind the east boards
    for (const sz of [-1, 1]) blocks.push({ kind: 'block', look: 'hidden', x: c.x - (hw + 6.2), z: c.z + sz * (PITCH.gap + 9), y, w: 2.4, d: 9, h: 2.4, color: 0xffffff });
    // the drop-off: the south gate, on the ring road
    const ring = roadNamed('la vuelta del Estadio');
    let gi = 0;
    ring.dense.forEach((p, i) => p.z < ring.dense[gi].z && Math.abs(p.x - c.x) < 30 && (gi = i));
    const road = ring.dense[gi];
    zone('el Estadio', road, { x: c.x, z: c.z - r - 4, y, yaw: 0, w: 26, d: 22 }, { x: c.x + 9, z: c.z - r - 2 }, { x: c.x, y: y + 34, z: c.z - r });
  }
  // la Plaza Comercial: two long halls on both sides of the passage, a roof over it (drawn by the view)
  {
    const c = MALL.c;
    const street = roadNamed('el pasaje de la Plaza');
    const y = street.prof[street.prof.length >> 1];
    const side = (MALL.d - street.w) / 2 - 3;
    for (const s of [-1, 1]) {
      const z = c.z + s * (street.w / 2 + 3 + side / 2);
      // down to the lowest ground under the hall (it floated where the ground falls away from the passage), the roof
      // stays 11 m over the passage
      const base = Math.min(y, groundMin(c.x, z, MALL.w, side)) - 0.6;
      // (Plaza Marea, World Polish 2026-12-20: three floors, 16.6 m over the passage; game/mall.ts dresses it)
      // (user 2026-12-21: two ways out in the middle: each hall is two halves either side of a MALL_CROSS-wide way)
      const hw = (MALL.w / 2 - MALL_CROSS / 2) / 2;
      for (const e of [-1, 1])
        put({ kind: 'block', look: 'mall', x: c.x + e * (MALL_CROSS / 2 + hw), z, y: base, w: hw * 2, d: side, h: y + 16.6 - base, yaw: s > 0 ? Math.PI : 0, color: 0xe4ded4, sign: s > 0 && e < 0 ? 'la Plaza Comercial' : undefined });
    }
    // palms in planters at both mouths, beside the way in (solid)
    for (const ex of [-1, 1]) for (const ez of [-1, 1]) blocks.push({ kind: 'block', look: 'hidden', x: c.x + ex * (MALL.w / 2 + 3), z: c.z + ez * (street.w / 2 + 5), y: groundY(c.x + ex * (MALL.w / 2 + 3), c.z + ez * (street.w / 2 + 5)) - 0.3, w: 3, d: 3, h: 1.5, color: 0xffffff });
    claim(c.x, c.z, MALL.w + 4, MALL.d + 4, 0);
    zone('la Plaza Comercial', c, { x: c.x, z: c.z, y, yaw: 0, w: 30, d: street.w }, { x: c.x + 8, z: c.z + street.w / 2 + 1 }, { x: c.x, y: y + 16, z: c.z });
  }
  // el Faro: the lighthouse in the middle of the plaza on top of its hill; you park on the plaza, on the sea side
  {
    const c = FARO_TOP, y = faroY(), st = roadNamed('la calle del Faro').dense[0];
    put({ kind: 'block', look: 'faro', x: c.x, z: c.z, y: y - 0.4, w: 7, d: 7, h: 26, color: 0xffffff });
    claim(c.x, c.z, FARO_R * 2 + 20, FARO_R * 2 + 20, 0);
    const l = Math.hypot(c.x - st.x, c.z - st.z), nx = (c.x - st.x) / l, nz = (c.z - st.z) / l; // away from the climb
    const isl = FARO_R - 6.2, d = isl * 0.6;
    const zc = { x: c.x + nx * d, z: c.z + nz * d };
    // the keeper's little house beside the tower, off the drop-off's side (2026-12-20)
    blocks.push({ kind: 'block', look: 'house', x: c.x - nz * 11, z: c.z + nx * 11, y: y - 0.3, w: 8, d: 6, h: 4.6, yaw: Math.atan2(nz, -nx), color: 0xfaf4ea });
    zone('el Faro', zc, { x: zc.x, z: zc.z, y, yaw: Math.atan2(nx, nz), w: 18, d: 12 }, { x: zc.x - nz * 7, z: zc.z + nx * 7 }, { x: c.x, y: y + 32, z: c.z });
  }
  // el Mirador: the roundabout on top of the hill, the lookout (a kiosk) in its island; the drop-off is the far side of
  // the ring, over the sea
  {
    const c = MIRADOR_TOP, y = mirY(), ring = roadNamed('la glorieta del Mirador');
    // (2026-12-22, user: "en el centro de ese mirador pon uno más grande, más bonito"): a two-storey lookout tower in
    // place of the bandstand; its stair (a block of its own) toward la Subida
    {
      const s = roadNamed('la Subida').dense.at(-1)!, l = Math.hypot(s.x - c.x, s.z - c.z), ux = (s.x - c.x) / l, uz = (s.z - c.z) / l;
      put({ kind: 'block', look: 'lookout', x: c.x, z: c.z, y: y + 0.1, w: 14, d: 14, h: 13, yaw: Math.atan2(-ux, -uz), color: 0xfff1dc });
      put({ kind: 'block', look: 'hidden', x: c.x + ux * 10.5, z: c.z + uz * 10.5, y: y + 0.1, w: 2.4, d: 7, h: 4, yaw: Math.atan2(ux, uz), color: 0 });
    }
    claim(c.x, c.z, MIRADOR_R * 2 + 20, MIRADOR_R * 2 + 20, 0);
    // the ring's point farthest from where la Subida arrives
    const s = roadNamed('la Subida').dense.at(-1)!;
    let fi = 0;
    ring.dense.forEach((p, i) => Math.hypot(p.x - s.x, p.z - s.z) > Math.hypot(ring.dense[fi].x - s.x, ring.dense[fi].z - s.z) && (fi = i));
    const p = ring.dense[fi], l = Math.hypot(p.x - c.x, p.z - c.z), nx = (p.x - c.x) / l, nz = (p.z - c.z) / l;
    // the big ¡SÍ CABE! letters over the view (a photo spot, 2026-12-20), facing the plaza; jacarandas round the kiosk
    blocks.push({ kind: 'block', look: 'letters', x: c.x + nx * 22, z: c.z + nz * 22, y: y + 0.1, w: 21, d: 1.8, h: 4.6, yaw: Math.atan2(-nx, -nz), color: 0xffffff, sign: '¡SÍ CABE!' });
    for (const a of [1.25, -1.25, 2.3, -2.3]) {
      const ca = Math.cos(a), sa = Math.sin(a), tx = c.x + (nx * ca - nz * sa) * 17, tz = c.z + (nz * ca + nx * sa) * 17;
      blocks.push({ kind: 'block', look: 'tree', x: tx, z: tz, y: y + 0.1, w: 0.9, d: 0.9, h: 5, color: JACARANDA_C });
    }
    zone('el Mirador', p, { x: p.x, z: p.z, y, yaw: Math.atan2(nx, nz), w: 24, d: ring.w + 1 }, { x: p.x + nx * (ring.w / 2 + 1.2), z: p.z + nz * (ring.w / 2 + 1.2) }, { x: c.x, y: y + 12, z: c.z });
  }
  // el Hotel Brisa (2026-12-20, user's sketch + picture: the town's one tall landmark, art déco tropical): it takes the
  // whole block east of calle los Residenciales B20.0 by el Puerto; its drop-off bay is a zone pad on that street
  // (the block's outline gets the notch like any pad); the view drops the block's houses and draws the hotel
  {
    const r = ROADS.find((q) => q.name === HOTEL_STREET);
    if (r) {
      let k = 0;
      r.dense.forEach((p, i) => Math.hypot(p.x - HOTEL_AT.x, p.z - HOTEL_AT.z) < Math.hypot(r.dense[k].x - HOTEL_AT.x, r.dense[k].z - HOTEL_AT.z) && (k = i));
      k = Math.min(k, r.dense.length - 2);
      const p = r.dense[k], q = r.dense[k + 1], l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      let nx = (q.z - p.z) / l, nz = -(q.x - p.x) / l;
      if (nx * (HOTEL_INTO.x - p.x) + nz * (HOTEL_INTO.z - p.z) < 0) (nx = -nx), (nz = -nz);
      const hw = r.w / 2, padD = 10, padW = 26;
      const pc = { x: p.x + nx * (hw + 0.6 + padD / 2), z: p.z + nz * (hw + 0.6 + padD / 2) };
      const y = surfaceY(pc.x, pc.z);
      claim(pc.x + nx * 20, pc.z + nz * 20, 40, 40, Math.atan2(nx, nz));
      zone('el Hotel Brisa', p, { x: pc.x, z: pc.z, y, yaw: Math.atan2(-nx, -nz), w: padW, d: padD }, { x: pc.x + nx * (padD / 2 - 1.5), z: pc.z + nz * (padD / 2 - 1.5) }, { x: pc.x + nx * 20, y: y + 62, z: pc.z + nz * 20 });
    }
  }
  // el Puerto: the end of the long pier
  {
    const s = roadNamed('el Muelle Uno');
    const i = s.dense.length - 4, e = s.dense[i];
    const yaw = Math.atan2(s.dense[i + 1].x - e.x, s.dense[i + 1].z - e.z);
    zone('el Puerto', e, { x: e.x, z: e.z, y: s.prof[i], yaw: yaw + Math.PI / 2, w: 14, d: 10 }, { x: e.x, z: e.z + 3.5 }, { x: e.x, y: 10, z: e.z });
  }
  // la Torre de la Bahía's feet: an octagon (two squares) round its four legs; its zone on the plaza's sea side
  {
    const T = torreAt();
    if (T) {
      for (const yaw of [T.yaw, T.yaw + Math.PI / 4]) blocks.push({ kind: 'block', look: 'hidden', x: T.x, z: T.z, y: T.y - 0.3, w: TORRE_FOOT * 2, d: TORRE_FOOT * 2, h: 8, yaw, color: 0xffffff });
      const s2 = roadNamed('la plaza de la Torre'), ox = Math.sin(T.yaw), oz = Math.cos(T.yaw);
      const e = { x: T.x + ox * 18.5, z: T.z + oz * 18.5 };
      zone('la Torre de la Bahía', e, { x: e.x, z: e.z, y: T.y, yaw: T.yaw + Math.PI / 2, w: 24, d: 9 }, { x: e.x + oz * 6, z: e.z - ox * 6 }, { x: T.x, y: T.y + 64, z: T.z });
      void s2;
    }
  }
  // the Ferris wheel's feet and ticket booth on la plaza de la Rueda (the van goes round it, not through its legs)
  {
    const F = ferrisAt();
    if (F) {
      const ox = Math.sin(F.yaw), oz = Math.cos(F.yaw); // (local +z)
      blocks.push({ kind: 'block', look: 'hidden', x: F.x + ox * 3, z: F.z + oz * 3, y: F.y - 0.3, w: 38, d: 22, h: 6, yaw: F.yaw, color: 0xffffff });
    }
  }
  // la Salida: the end of the road out
  {
    const s = roadNamed('la Salida');
    const e = s.dense[s.dense.length - 3];
    // the start arch's two pillars (2026-12-20), beside the road a little ahead of the van (drawn by the view)
    {
      const a = s.dense[s.dense.length - ARCH_AT], b = s.dense[s.dense.length - ARCH_AT - 2], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l, yaw = Math.atan2(b.x - a.x, b.z - a.z);
      for (const sd of [-1, 1]) blocks.push({ kind: 'block', look: 'hidden', x: a.x + nx * sd * (s.w / 2 + 2.2), z: a.z + nz * sd * (s.w / 2 + 2.2), y: groundY(a.x, a.z) - 0.4, w: 2.4, d: 2.4, h: 10.5, yaw, color: 0xffffff });
    }
    // the depot (DEPOT): the house, the garage's walls (open front: you could drive in), the yard's low walls
    {
      const D = DEPOT, c = D.c, y = D.y - 0.4;
      blocks.push({ kind: 'block', look: 'hidden', x: c.x + 13.5, z: c.z - 6, y, w: 13, d: 10, h: 7, color: 0xffffff }); // house
      blocks.push({ kind: 'block', look: 'hidden', x: c.x, z: c.z - 11, y, w: 14, d: 1, h: 6.5, color: 0xffffff }); // garage back
      for (const sd of [-1, 1]) blocks.push({ kind: 'block', look: 'hidden', x: c.x + sd * 6.6, z: c.z - 5.5, y, w: 0.8, d: 11, h: 6.5, color: 0xffffff });
      blocks.push({ kind: 'block', look: 'hidden', x: c.x - 11.5, z: c.z - 6, y, w: 9, d: 10, h: 4, color: 0xffffff }); // the shed
      for (const sd of [-1, 1]) {
        const ax = c.x + sd * D.yardHW, a = { x: ax, z: c.z }, b = { x: ax, z: c.z + D.yardD }, f = { x: c.x + sd * D.roadHW, z: c.z + D.yardD + D.neck };
        for (const [p, q] of [[a, b], [b, f]]) {
          const l = Math.hypot(q.x - p.x, q.z - p.z);
          blocks.push({ kind: 'block', look: 'hidden', x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, y: groundY((p.x + q.x) / 2, (p.z + q.z) / 2) - 0.3, w: 0.7, d: l + 0.7, h: 1.6, yaw: Math.atan2(q.x - p.x, q.z - p.z), color: 0xffffff });
        }
      }
    }
    zone('la Salida', e, { x: e.x, z: e.z, y: s.prof.at(-3)!, yaw: 0, w: 18, d: 10 }, { x: e.x + 8.5, z: e.z }, { x: e.x, y: s.prof.at(-1)! + 9, z: e.z - 6 });
    claim(e.x, e.z, 30, 30, 0);
  }
  // el Parque de las Jacarandas (2026-12-22, user's brief; was el Parque del Lago's grid of ~330 trees round a kiosk)
  // and el Parque de la Loma (2026-12-22, the same but small; was trees all over the hilltop): laid out in park.ts.
  // Here: the kiosk, its trees (solid trunks), hidden boxes for what's drawn solid (picnic tables, the slide tower, the
  // swings' frames, the planters, the carts) and its places, each on a lay-by off its sand way on the side of the thing
  // it's named after
  for (const [pk, ringName] of [[PARK, 'la vuelta del Lago'], [LOMA, 'la vuelta de la Loma']] as const) {
    const hw = roadNamed(ringName).w / 2, c = pk.c, a = pk.A + 20, b = pk.B + 20;
    // the park is no lots: claim its inside before the rows of houses come
    for (let x = c.x - a; x <= c.x + a; x += 3)
      for (let z = c.z - b; z <= c.z + b; z += 3) if (pk.inside(x, z, hw + 2)) claim(x, z, 3, 3, 0);
    const K = pk.kiosk, ky = surfaceY(K.x, K.z), S = pk.kioskSize;
    put({ kind: 'block', look: 'kiosk', x: K.x, z: K.z, y: ky - 0.3, w: S.w, d: S.w, h: S.h, color: 0xfff0d4 });
    for (const t of pk.trees) put({ kind: 'block', look: 'tree', x: t.x, z: t.z, w: 0.9, d: 0.9, h: t.h, color: t.color });
    for (const q of pk.solids) put({ kind: 'block', look: 'hidden', x: q.x, z: q.z, y: groundY(q.x, q.z) - 0.3, w: q.w, d: q.d, h: q.h + 0.3, yaw: q.yaw, color: 0xffffff });
    for (const pd of pk.pads) {
      const D = 6.5, o = pk.wayHW + D / 2 - 0.5, q = { x: pd.at.x + pd.n.x * o, z: pd.at.z + pd.n.z * o };
      zone(pd.name, pd.at, { x: q.x, z: q.z, y: surfaceY(q.x, q.z), yaw: Math.atan2(pd.n.x, pd.n.z), w: 12, d: D },
        { x: pd.at.x + pd.n.x * (pk.wayHW + D + 0.4), z: pd.at.z + pd.n.z * (pk.wayHW + D + 0.4) }, { x: pd.mark.x, y: groundY(pd.mark.x, pd.mark.z) + 10, z: pd.mark.z });
    }
  }
  // el Parque: trees around its glorieta
  {
    const c = PARQUE.c;
    claim(c.x, c.z, PARQUE.r * 2, PARQUE.r * 2, 0);
    for (let k = 0; k < 8; k++) decor.push({ kind: 'block', look: 'tree', x: c.x + Math.cos(k * 0.8) * PARQUE.r * 0.45, z: c.z + Math.sin(k * 0.8) * PARQUE.r * 0.45, w: 0.7, d: 0.7, h: 3, color: 0x6fbf5a });
  }

  // (no houses along el Túnel: user 2026-12-19, nobody sees or uses them)

  // ---- zone pads beside the town streets: a paved lot, its building behind ----
  const cands: { p: P2; yaw: number; r: RoadDef; side: number }[] = [];
  for (const r of ROADS) {
    if (r.kind !== 'town' || r.closed || polyLen(r.pts) < 60) continue;
    for (let k = 6; k < r.pts.length - 6; k += 7) {
      const a = r.pts[k], b = r.pts[k + 1];
      cands.push({ p: a, yaw: Math.atan2(b.x - a.x, b.z - a.z), r, side: rnd() < 0.5 ? 1 : -1 });
    }
  }
  for (let i = cands.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [cands[i], cands[j]] = [cands[j], cands[i]];
  }
  const names = ZONE_NAMES.slice();
  // frozen (zone-fixed.ts): each pad back beside the nearest town street, on the same side; the random draw below is
  // only for when there is no frozen list
  const used = new Set<string>();
  for (const f of FIXED_ZONES) {
    let best: { r: RoadDef; k: number; d: number } | null = null;
    for (const r of ROADS) {
      if (r.deck || r.kind !== 'town' || r.closed) continue;
      for (let k = 0; k + 1 < r.dense.length; k++) {
        const p = r.dense[k];
        if (Math.abs(p.x - f.x) > 40 || Math.abs(p.z - f.z) > 40) continue;
        const d = Math.hypot(p.x - f.x, p.z - f.z);
        if (!best || d < best.d) best = { r, k, d };
      }
    }
    if (!best) continue; // (its street is gone and none near)
    const { r, k } = best, p = r.dense[k], q = r.dense[k + 1];
    const yaw = Math.atan2(q.x - p.x, q.z - p.z);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw), side = (f.px - p.x) * rx + (f.pz - p.z) * rz >= 0 ? 1 : -1;
    const nx = rx * side, nz = rz * side;
    const hw = r.w / 2, padD = 14, padW = 20, bD = 14, bW = 22;
    const pc = { x: p.x + nx * (hw + 0.6 + padD / 2), z: p.z + nz * (hw + 0.6 + padD / 2) };
    const bc = { x: p.x + nx * (hw + 0.6 + padD + bD / 2), z: p.z + nz * (hw + 0.6 + padD + bD / 2) };
    const face = Math.atan2(-nx, -nz);
    used.add(f.name);
    claim(pc.x, pc.z, padW + 2, padD + 1, face);
    const by = groundMin(bc.x, bc.z, bW, bD, face) - 0.6;
    put({ kind: 'block', look: 'shop', x: bc.x, z: bc.z, y: by, w: bW, d: bD, h: 9 + rnd() * 5, yaw: face, color: pick(GREY), sign: f.name });
    const dd = hw + 0.6 + padD;
    zone(f.name, p, { x: p.x + nx * dd * 0.5, z: p.z + nz * dd * 0.5, y: surfaceY(p.x, p.z), yaw: Math.atan2(nx, nz), w: padW, d: dd }, { x: p.x + nx * (hw + 1.2), z: p.z + nz * (hw + 1.2) }, { x: bc.x, y: by + 17, z: bc.z });
  }
  if (FIXED_ZONES.length) for (let i = names.length - 1; i >= 0; i--) if (used.has(names[i])) names.splice(i, 1);
  for (const c of cands) {
    if (!names.length || FIXED_ZONES.length) break;
    if (spots.some((s) => Math.hypot(s.x - c.p.x, s.z - c.p.z) < 62)) continue; // dense enough that there are places everywhere
    for (const side of [c.side, -c.side]) {
      const nx = Math.cos(c.yaw) * side, nz = -Math.sin(c.yaw) * side;
      const hw = c.r.w / 2, padD = 14, padW = 20, bD = 14, bW = 22;
      const pc = { x: c.p.x + nx * (hw + 0.6 + padD / 2), z: c.p.z + nz * (hw + 0.6 + padD / 2) };
      const bc = { x: c.p.x + nx * (hw + 0.6 + padD + bD / 2), z: c.p.z + nz * (hw + 0.6 + padD + bD / 2) };
      const face = Math.atan2(-nx, -nz); // the building looks at the street
      if (!free(pc.x, pc.z, padW, padD, face, 0.4) || !free(bc.x, bc.z, bW, bD, face)) continue;
      // (never by a bridge's or a pier's start: its rail stood across la Primaria's pad, user 2026-12-19)
      if (DECKS.some((d) => d.dense.some((q) => Math.hypot(q.x - pc.x, q.z - pc.z) < 26))) continue;
      const name = names.splice(Math.floor(rnd() * names.length), 1)[0];
      claim(pc.x, pc.z, padW + 2, padD + 1, face);
      const by = groundMin(bc.x, bc.z, bW, bD, face) - 0.6;
      put({ kind: 'block', look: 'shop', x: bc.x, z: bc.z, y: by, w: bW, d: bD, h: 9 + rnd() * 5, yaw: face, color: pick(GREY), sign: name });
      const y = surfaceY(c.p.x, c.p.z);
      // the zone rect: from the street's centre line to the back of the pad
      const dd = hw + 0.6 + padD;
      zone(name, c.p, { x: c.p.x + nx * dd * 0.5, z: c.p.z + nz * dd * 0.5, y, yaw: Math.atan2(nx, nz), w: padW, d: dd }, { x: c.p.x + nx * (hw + 1.2), z: c.p.z + nz * (hw + 1.2) }, { x: bc.x, y: by + 17, z: bc.z });
      break;
    }
  }

  // ---- the user's zone edits (src/sim/zone-edits.ts, dev page: fly F, O = zonas) ----
  // removed: the zone and its shop go (the block's houses fill the pad); matched by name near where it was, else nearest
  for (const e of ZONE_EDITS.remove) {
    let i = spots.findIndex((s) => s.name === e.name && Math.hypot(s.x - e.x, s.z - e.z) < 40);
    if (i < 0) {
      let bd = 25;
      spots.forEach((s, k) => {
        const d = Math.hypot(s.x - e.x, s.z - e.z);
        if (d < bd) (bd = d), (i = k);
      });
    }
    if (i < 0) continue;
    const [s] = spots.splice(i, 1);
    const bi = blocks.findIndex((b) => b.look === 'shop' && b.sign === s.name);
    if (bi >= 0) blocks.splice(bi, 1);
    if (ZONE_NAMES.includes(s.name)) names.push(s.name);
  }
  // added (user 2026-12-20: also on the piers and in the middle of the parks):
  //  · on a deck (pier, bridge) when clicked on it: the zone lies on the deck itself, like el Puerto;
  //  · inside a ring (el Parque del Lago, la Loma, el Estadio, a glorieta's island): a plaza right where clicked, its
  //    trees cleared, the route ends on the ring's nearest point;
  //  · else a pad beside the nearest street (town, loop or path), on the side of the click; no shop (the houses stay,
  //    the pad is cut out of their block). Clicks in the water are skipped.
  const nearestOn = (e: P2, ok: (r: RoadDef) => boolean, R: number) => {
    let best: { r: RoadDef; k: number; d: number } | null = null;
    for (const r of ROADS) {
      if (!ok(r)) continue;
      for (let k = 0; k + 1 < r.dense.length; k++) {
        const p = r.dense[k];
        if (Math.abs(p.x - e.x) > R || Math.abs(p.z - e.z) > R) continue;
        const d = Math.hypot(p.x - e.x, p.z - e.z);
        if (!best || d < best.d) best = { r, k, d };
      }
    }
    return best;
  };
  const street = (r: RoadDef) => !r.deck && (r.kind === 'town' || r.kind === 'loop' || r.kind === 'path');
  const clearTrees = (z: ZoneRect, m: number) => {
    const c = Math.cos(z.yaw), sn = Math.sin(z.yaw);
    const inside = (b: BlockDef) => {
      const dx = b.x - z.x, dz = b.z - z.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c;
      return b.look === 'tree' && Math.abs(lx) < z.w / 2 + m && Math.abs(lz) < z.d / 2 + m;
    };
    for (const l of [blocks, decor]) for (let i = l.length - 1; i >= 0; i--) if (inside(l[i])) l.splice(i, 1);
  };
  ZONE_EDITS.add.forEach((e, ai) => {
    // (a name given by hand to another added pad is not drawn from the pool again)
    let pooled = e.name ? undefined : names.shift();
    while (!e.name && pooled && ZONE_EDITS.add.some((o) => o.name === pooled)) pooled = names.shift();
    const name = e.name ?? pooled ?? `el Local ${ai + 1}`;
    // (deep inside a park laid out in park.ts: its own places replace it, 2026-12-22; the name is still used up so the
    // later pads keep theirs)
    if (PARKS.some((k) => k.inside(e.x, e.z, 16))) return;
    // on a deck
    const dk = nearestOn(e, (r) => !!r.deck, 30);
    if (dk && dk.d < dk.r.w / 2 + 5) {
      const { r, k } = dk, p = r.dense[k], q = r.dense[k + 1];
      const yaw = Math.atan2(q.x - p.x, q.z - p.z), nx = Math.cos(yaw), nz = -Math.sin(yaw), y = r.prof[k];
      const dd = Math.min(r.w, 20); // (la plaza de la Rueda is 62 m wide: a pad across the middle, not out to the rails)
      zone(name, p, { x: p.x, z: p.z, y, yaw: Math.atan2(nx, nz), w: 16, d: dd }, { x: p.x + nx * (dd / 2 - 1.5), z: p.z + nz * (dd / 2 - 1.5) }, { x: p.x, y: y + 9, z: p.z });
      return;
    }
    if (surfaceY(e.x, e.z) < WATER_Y + 0.3) return; // (the sea)
    // inside a ring: a plaza where clicked
    const ring = ROADS.find((r) => r.closed && r.kind === 'town' && !/Plaza/.test(r.name) && inPoly(e, r.pts));
    // 'here' (user 2026-12-21: points off the streets, on plazas, hilltops, paseos): the zone stays exactly where it
    // was clicked unless that is right by a street (then the usual pad) or on a glorieta's island (monuments centred);
    // the route ends on the nearest road of any kind but the highway
    const island = ring && /lorieta|retorno/.test(ring.name) && !/Parque|Mirador|Faro/.test(ring.name);
    if (e.here && !island) {
      const st = nearestOn(e, street, 80);
      if (!st || st.d > st.r.w / 2 + 3) {
        const rd = nearestOn(e, (r) => r.kind !== 'highway', 400);
        if (!rd) return;
        const p = rd.r.dense[rd.k], y = surfaceY(e.x, e.z), face = Math.atan2(p.x - e.x, p.z - e.z);
        const z: ZoneRect = { x: e.x, z: e.z, y, yaw: face, w: 16, d: 12 };
        clearTrees(z, 3);
        claim(e.x, e.z, 20, 16, face);
        zone(name, p, z, { x: e.x, z: e.z }, { x: e.x, y: y + 10, z: e.z });
        return;
      }
    }
    if (ring) {
      const nr = nearestOn(e, (r) => r === ring, 1e9)!;
      const p = ring.dense[nr.k], hw = ring.w / 2;
      // a glorieta's / retorno's island (World Polish 2026-12-20, user: the monuments stay centred): the zone sits on
      // the island's rim on the clicked side, half on the ring road, facing the middle
      if (/lorieta|retorno/.test(ring.name) && !/Parque|Mirador|Faro/.test(ring.name) && nr.d > hw) {
        let cx = 0, cz = 0;
        const pts = ring.pts.slice(0, -1);
        for (const q of pts) (cx += q.x / pts.length), (cz += q.z / pts.length);
        let R = Infinity;
        for (const q of ring.dense) R = Math.min(R, Math.hypot(q.x - cx, q.z - cz));
        const dl = Math.hypot(e.x - cx, e.z - cz) || 1, ux = (e.x - cx) / dl, uz = (e.z - cz) / dl;
        const rim = R - hw - 3, zx = cx + ux * rim, zz = cz + uz * rim, y = surfaceY(zx, zz);
        const z: ZoneRect = { x: zx, z: zz, y, yaw: Math.atan2(-ux, -uz), w: 16, d: 10 };
        const rp = { x: cx + ux * R, z: cz + uz * R };
        zone(name, rp, z, { x: cx + ux * (rim - 3), z: cz + uz * (rim - 3) }, { x: zx, y: y + 10, z: zz });
        return;
      }
      if (nr.d > hw + 12) {
        const ex = e.x, ez = e.z;
        const y = surfaceY(ex, ez), face = Math.atan2(p.x - ex, p.z - ez);
        const z: ZoneRect = { x: ex, z: ez, y, yaw: face, w: 18, d: 14 };
        clearTrees(z, 3);
        claim(ex, ez, 22, 18, face);
        zone(name, p, z, { x: ex, z: ez }, { x: ex, y: y + 10, z: ez });
        return;
      }
    }
    const best = nearestOn(e, street, 80);
    if (!best) return;
    const { r, k } = best, p = r.dense[k], q = r.dense[k + 1];
    const yaw = Math.atan2(q.x - p.x, q.z - p.z);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const side = (e.x - p.x) * rx + (e.z - p.z) * rz >= 0 ? 1 : -1;
    const nx = rx * side, nz = rz * side, hw = r.w / 2, padD = 14, padW = 20, dd = hw + 0.6 + padD;
    const pc = { x: p.x + nx * (hw + 0.6 + padD / 2), z: p.z + nz * (hw + 0.6 + padD / 2) };
    claim(pc.x, pc.z, padW + 2, padD + 1, Math.atan2(-nx, -nz));
    const z: ZoneRect = { x: p.x + nx * dd * 0.5, z: p.z + nz * dd * 0.5, y: surfaceY(p.x, p.z), yaw: Math.atan2(nx, nz), w: padW, d: dd };
    clearTrees(z, 2);
    zone(name, p, z, { x: p.x + nx * (hw + 1.2), z: p.z + nz * (hw + 1.2) }, { x: pc.x + nx * 10, y: surfaceY(pc.x, pc.z) + 14, z: pc.z + nz * 10 });
  });
  // more zones at the special places (to-do 0g a, 2026-12-21): the end of el Muelle Tres (el Muelle Dos has la Radio
  // there, Muelle Alegría's end the user's 'el Local 7') and el mirador del Faro's boards (clear middle, between the cocos cart and the telescopes). Kinds by name:
  // business.ts gives them a pier kind and a name of their own. (Last in the list: the naming runs in order, so
  // the places before keep the names they had.)
  {
    const s = roadNamed('el Muelle Tres');
    const i = s.dense.length - 4, e = s.dense[i];
    const yaw = Math.atan2(s.dense[i + 1].x - e.x, s.dense[i + 1].z - e.z);
    zone('la Pescadería', e, { x: e.x, z: e.z, y: s.prof[i], yaw: yaw + Math.PI / 2, w: 14, d: 10 }, { x: e.x, z: e.z + 3.5 }, { x: e.x, y: 10, z: e.z });
  }
  {
    const s = roadNamed('el mirador del Faro'), D = FARO_R + 26;
    let i = 0;
    s.dense.forEach((p, k) => Math.abs(Math.hypot(p.x - FARO_TOP.x, p.z - FARO_TOP.z) - D) < Math.abs(Math.hypot(s.dense[i].x - FARO_TOP.x, s.dense[i].z - FARO_TOP.z) - D) && (i = k));
    const e = s.dense[i], a = s.dense[0], b = s.dense[s.dense.length - 1], yaw = Math.atan2(b.x - a.x, b.z - a.z);
    zone('la Tienda de Recuerdos', e, { x: e.x, z: e.z, y: s.prof[i], yaw, w: 16, d: 8 }, { x: e.x + Math.cos(yaw) * 6, z: e.z - Math.sin(yaw) * 6 }, { x: e.x, y: s.prof[i] + 10, z: e.z });
  }

  // (the towns' houses are no longer boxes: each block between streets is one mass, see MASSES below)

  // ---- street lamps along the loops, town side (they fall over when hit) ----
  TOWNS.forEach((t, ti) => {
    const r = roadNamed(`la vuelta de ${t.name}`), loop = LOOP_PTS[ti];
    for (let k = 10; k < r.dense.length - 2; k += 26) {
      const a = r.dense[k], b = r.dense[k + 1];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      for (const s of [-1, 1]) {
        // on the 1 m sidewalk, right at the asphalt's edge
        const x = a.x + nx * s * (r.w / 2 + 0.5), z = a.z + nz * s * (r.w / 2 + 0.5);
        if (!inPoly({ x: x + nx * s * 4, z: z + nz * s * 4 }, loop)) continue;
        if (nearRoad(x, z, 1.2, r) || OCC.has(key(x, z))) continue;
        lamps.push({ kind: 'lamp', x, z, y: 0 });
      }
    }
  });

  // the beaches' places (2026-12-22): a stop on the sand track each, facing along it; the route ends at the nearest
  // way in (last in the list, as above: the places before keep their names)
  BEACHES.forEach((bd, bi) => {
    const u = bd.track.u;
    for (const pl of bd.places) {
      const c = beachPoint(bi, pl.x, u), a = beachPoint(bi, pl.x - 4, u), b = beachPoint(bi, pl.x + 4, u);
      const y = surfaceY(c.x, c.z), yaw = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2;
      const curb = beachPoint(bi, pl.x, u + pl.side * 0.12);
      const gate = BEACH_GATES[bi].reduce((g, o) => (Math.abs(o.c.x - pl.x) < Math.abs(g.c.x - pl.x) ? o : g));
      zone(pl.name, gate.c, { x: c.x, z: c.z, y, yaw, w: 16, d: 12 }, curb, { x: c.x, y: y + 10, z: c.z });
    }
  });

  return { blocks, spots, decor, lamps };
}

/** The houses between la vuelta de la Plaza and the coast road went (MALL_PLAZA, below): this box. */
const MALL_CLEAR = { x0: 72, x1: 330, z0: -893, z1: -845 };
/** Every place its name and business look (run live even with the bake: src/sim/business.ts changes on its own). */
function nameCity({ blocks, spots }: CityOut) {
  // ---- every place its own name and look (visual pass 2, phase 6, docs/negocios.md): no 'el Local 35' ----
  // where each place lies (user 2026-12-20: "no puede haber una tintorería adentro del estadio")
  const ctxOf = (s: SpotDef): SpotCtx | undefined => {
    const z = s.zone;
    if (inPlaya(z.x, z.z)) return 'beach';
    if (Math.hypot(z.x - STADIUM.c.x, z.z - STADIUM.c.z) < STADIUM.ring - 8) return 'stadium';
    // (2026-12-21, user: "wtf" at la Lavandería's post sign alone in the middle of the plaza where the houses went: a
    // place there is a plaza's now, no shop kind, no post sign)
    if (z.x > MALL_CLEAR.x0 && z.x < MALL_CLEAR.x1 && z.z > MALL_CLEAR.z0 && z.z < MALL_CLEAR.z1) return 'park';
    const dk = ROADS.find((r) => r.deck && r.dense.some((p) => Math.hypot(p.x - z.x, p.z - z.z) < r.w / 2 + 2));
    if (dk && !nearRoad(z.x, z.z, 0, dk)) return dk.kind === 'pier' ? 'pier' : 'bridge';
    const ring = ROADS.find((r) => r.closed && r.kind === 'town' && inPoly(z, r.pts) && !nearRoad(z.x, z.z, 0.5));
    if (ring) return /lorieta|retorno/.test(ring.name) && !/Parque/.test(ring.name) ? 'island' : /Plaza|Estadio/.test(ring.name) ? undefined : 'park';
    return undefined;
  };
  for (const s of spots) s.ctx = ctxOf(s);
  const named = nameBusinesses(spots.map((s) => ({ name: s.name, town: townAt(s.x, s.z), x: s.x, z: s.z, ctx: s.ctx })));
  spots.forEach((s, i) => {
    const n = named[i];
    const shopBlock = blocks.find((b) => b.look === 'shop' && b.sign === s.name);
    s.key = s.name;
    s.name = n.name;
    s.biz = n.biz;
    if (shopBlock) {
      shopBlock.sign = n.name;
      shopBlock.biz = n.biz;
      if (n.biz) shopBlock.color = n.biz.main;
    }
  });
}

// (baked 2026-12-20 up to the naming, which stays live)
const CITY: CityOut = (BAKE?.meta.city as CityOut | undefined) ?? buildCity();
if (BAKE_RECORD) BAKE_RECORD.meta.city = JSON.parse(JSON.stringify(CITY));
nameCity(CITY);
export const BLOCKS: BlockDef[] = CITY.blocks;
/** Visual-only scenery. */
export const DECOR: BlockDef[] = CITY.decor;
/** Pick-up / drop-off zones. */
export const SPOTS: SpotDef[] = CITY.spots;

// ---------------------------------------------------------------------------
// the towns' blocks (user 2026-12-19: "figuras que cubran todo y luego con texturas hacer casas", like the big games'
// long building rows): every piece of land between streets is ONE mass whose outline follows the streets' edges at a
// sidewalk's distance, curves around the glorietas included, so there are no gaps between houses at all. The view
// dresses its outline as a row of houses of different heights; the physics is the outline as one wall.

export interface Mass {
  /** Outline loops: [0] the outer one (positive area), then courtyards (negative area). The material is on the left
   *  of each loop's direction, so the outward normal of an edge (dx, dz) is (dz, -dx). */
  loops: P2[][];
  town: number;
  area: number;
}
/** Sidewalk between a street's edge and the houses. */
export const SIDEWALK = 1; // (user 2026-12-19: the houses right at the street; was 3)
/** Sidewalk width beside a road (2026-12-20, user-approved: 2 m along streets 12 m and wider, 1 m on narrower ones;
 * the visible sidewalk + 12 cm kerb is drawn in town.ts, no collider). */
export const sidewalkOf = (r: RoadDef) => (r.w >= 12 ? 2 : SIDEWALK);
/** The blocks' corners at the streets are rounded off (user 2026-12-20: "la esquina me empuja y no me deja darla
 *  cerrada": a square corner 1 m from the street caught the van turning tight and the wall assist turned it along
 *  the wall). */
const CORNER_R = 5;
/** The kerb's corner radius where a street of this kind turns a block's corner (2026-12-20, user's table: residential
 *  2–4, commercial 4–6, avenue 6–10, bridge access 8–15, fast road 15–30; the block's own corner is this less the
 *  sidewalk, never under 4 m: sharper corners shoved the van on tight turns, user 2026-12-20). */
export function kerbRadius(r: RoadDef): number {
  if (r.deck) return 13;
  if (r.kind === 'highway') return 20;
  if (r.kind === 'loop' || r.w >= 14) return 9;
  return r.w >= 12 ? 6 : 5;
}
const DECK_ENDS: P2[] = ROADS.filter((r) => r.deck).flatMap((r) => [r.dense[0], r.dense[r.dense.length - 1]]);
/** The block corner's radius at p, from the streets on either side of it (points a before and b after the corner). */
function cornerRadius(p: P2, a: P2, b: P2): number {
  let rk = 5, sw = SIDEWALK;
  for (const q of [a, b]) {
    // a point beside the edge, 4 m back from the corner, a little out from the block: its street
    const l = Math.hypot(q.x - p.x, q.z - p.z) || 1, t = Math.min(4, l * 0.5);
    const x = p.x + ((q.x - p.x) / l) * t, z = p.z + ((q.z - p.z) / l) * t;
    // (out = right of the loop's direction; a before the corner runs a->p, b after runs p->b)
    const dx = q === a ? (p.x - q.x) / l : (q.x - p.x) / l, dz = q === a ? (p.z - q.z) / l : (q.z - p.z) / l;
    const e = streetEdge(x + dz * 1.5, z - dx * 1.5);
    if (e.r && e.d < 6) {
      const k = kerbRadius(e.r);
      if (k > rk) (rk = k), (sw = sidewalkOf(e.r));
    }
  }
  if (DECK_ENDS.some((d) => Math.hypot(d.x - p.x, d.z - p.z) < 30)) rk = Math.max(rk, 13);
  return Math.max(4, rk - sw);
}
/** Round a loop's convex corners (material on the left: a left turn) with arcs of radius ≤ r (each tangent at most
 *  45 % of its edges, so short edges keep their shape). */
function roundCorners(loop: P2[], r: number): P2[] {
  const n = loop.length;
  if (n < 4) return loop;
  const out: P2[] = [];
  for (let k = 0; k < n; k++) {
    const p = loop[k], a = loop[(k - 1 + n) % n], b = loop[(k + 1) % n];
    const l1 = Math.hypot(p.x - a.x, p.z - a.z), l2 = Math.hypot(b.x - p.x, b.z - p.z);
    if (l1 < 1e-6 || l2 < 1e-6) continue;
    const d1 = { x: (p.x - a.x) / l1, z: (p.z - a.z) / l1 }, d2 = { x: (b.x - p.x) / l2, z: (b.z - p.z) / l2 };
    const cross = d1.x * d2.z - d1.z * d2.x, phi = Math.acos(Math.max(-1, Math.min(1, d1.x * d2.x + d1.z * d2.z)));
    if (cross <= 0 || phi < 0.3) {
      out.push(p);
      continue;
    }
    const tan = Math.tan(phi / 2);
    const t = Math.min(r * tan, 0.45 * l1, 0.45 * l2), R = t / tan;
    const A = { x: p.x - d1.x * t, z: p.z - d1.z * t };
    const C = { x: A.x - d1.z * R, z: A.z + d1.x * R }; // left of d1: inside the material
    const a0 = Math.atan2(A.z - C.z, A.x - C.x), steps = Math.max(2, Math.ceil(phi / 0.35));
    // turning left along the boundary = the radius vector turns by +phi
    for (let i = 0; i <= steps; i++) {
      const ang = a0 + (phi * i) / steps;
      out.push({ x: C.x + Math.cos(ang) * R, z: C.z + Math.sin(ang) * R });
    }
  }
  return out;
}
const MG = 2; // field raster (m)

/** Scanline fill of a polygon over a raster (x0, z0, cell, nx, nz): calls fn(i, j) for every cell centre inside. */
function fillPoly(poly: P2[], x0: number, z0: number, cell: number, nx: number, nz: number, fn: (i: number, j: number) => void) {
  let px0 = Infinity, px1 = -Infinity;
  for (const p of poly) (px0 = Math.min(px0, p.x)), (px1 = Math.max(px1, p.x));
  const i0 = Math.max(0, Math.ceil((px0 - x0) / cell)), i1 = Math.min(nx - 1, Math.floor((px1 - x0) / cell));
  const zs: number[] = [];
  for (let i = i0; i <= i1; i++) {
    const x = x0 + i * cell;
    zs.length = 0;
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length];
      if ((a.x > x) !== (b.x > x)) zs.push(a.z + ((x - a.x) / (b.x - a.x)) * (b.z - a.z));
    }
    zs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < zs.length; k += 2) {
      const j0 = Math.max(0, Math.ceil((zs[k] - z0) / cell)), j1 = Math.min(nz - 1, Math.floor((zs[k + 1] - z0) / cell));
      for (let j = j0; j <= j1; j++) fn(i, j);
    }
  }
}

const loopArea = (l: P2[]) => {
  let a = 0;
  for (let i = 0; i < l.length; i++) {
    const p = l[i], q = l[(i + 1) % l.length];
    a += p.x * q.z - q.x * p.z;
  }
  return a / 2;
};

/** Douglas–Peucker on a closed loop, then no edge longer than `maxSeg`. */
/** Where the line through o→a meets the line through b→c (null if about parallel). */
function segLineCross(o: P2, a: P2, b: P2, c: P2): P2 | null {
  const r = { x: a.x - o.x, z: a.z - o.z }, q = { x: c.x - b.x, z: c.z - b.z };
  const den = r.x * q.z - r.z * q.x;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((b.x - o.x) * q.z - (b.z - o.z) * q.x) / den;
  return { x: o.x + r.x * t, z: o.z + r.z * t };
}
/** roundCorners with a radius per corner. */
function roundCornersBy(loop: P2[], radius: (p: P2, a: P2, b: P2) => number): P2[] {
  const n = loop.length;
  if (n < 4) return loop;
  const out: P2[] = [];
  for (let k = 0; k < n; k++) {
    const p = loop[k], a = loop[(k - 1 + n) % n], b = loop[(k + 1) % n];
    const l1 = Math.hypot(p.x - a.x, p.z - a.z), l2 = Math.hypot(b.x - p.x, b.z - p.z);
    if (l1 < 1e-6 || l2 < 1e-6) continue;
    const d1 = { x: (p.x - a.x) / l1, z: (p.z - a.z) / l1 }, d2 = { x: (b.x - p.x) / l2, z: (b.z - p.z) / l2 };
    const cross = d1.x * d2.z - d1.z * d2.x, phi = Math.acos(Math.max(-1, Math.min(1, d1.x * d2.x + d1.z * d2.z)));
    if (cross <= 0 || phi < 0.3) {
      out.push(p);
      continue;
    }
    const tan = Math.tan(phi / 2);
    const t = Math.min(radius(p, a, b) * tan, 0.45 * l1, 0.45 * l2), R = t / tan;
    const A = { x: p.x - d1.x * t, z: p.z - d1.z * t };
    const C = { x: A.x - d1.z * R, z: A.z + d1.x * R };
    const a0 = Math.atan2(A.z - C.z, A.x - C.x), steps = Math.max(2, Math.ceil(phi / 0.2));
    for (let i = 0; i <= steps; i++) {
      const ang = a0 + (phi * i) / steps;
      out.push({ x: C.x + Math.cos(ang) * R, z: C.z + Math.sin(ang) * R });
    }
  }
  return out;
}
function simplifyLoop(l: P2[], tol: number, maxSeg: number, round?: (p: P2, a: P2, b: P2) => number): P2[] {
  const dp = (pts: P2[]): P2[] => {
    if (pts.length < 3) return pts;
    let bi = 0, bd = -1;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = segDist(pts[i], pts[0], pts[pts.length - 1]).d;
      if (d > bd) (bd = d), (bi = i);
    }
    if (bd <= tol) return [pts[0], pts[pts.length - 1]];
    const a = dp(pts.slice(0, bi + 1)), b = dp(pts.slice(bi));
    return [...a.slice(0, -1), ...b];
  };
  // split at the point farthest from the first
  let far = 0;
  for (let i = 1; i < l.length; i++) if (Math.hypot(l[i].x - l[0].x, l[i].z - l[0].z) > Math.hypot(l[far].x - l[0].x, l[far].z - l[0].z)) far = i;
  const s0 = [...dp(l.slice(0, far + 1)).slice(0, -1), ...dp([...l.slice(far), l[0]]).slice(0, -1)];
  // sharp tips of the block (under ~70°) cut square: houses there were knife blades
  const s: P2[] = [];
  for (let i = 0; i < s0.length; i++) {
    const a = s0[(i - 1 + s0.length) % s0.length], v = s0[i], b = s0[(i + 1) % s0.length];
    const la = Math.hypot(a.x - v.x, a.z - v.z), lb = Math.hypot(b.x - v.x, b.z - v.z);
    const cross = (v.x - a.x) * (b.z - v.z) - (v.z - a.z) * (b.x - v.x); // > 0: a convex corner (material on the left)
    const cos = ((a.x - v.x) * (b.x - v.x) + (a.z - v.z) * (b.z - v.z)) / (la * lb || 1);
    if (cross > 0 && cos > Math.cos((70 * Math.PI) / 180) && la > 1 && lb > 1) {
      const c = Math.min(5, la * 0.4, lb * 0.4);
      s.push({ x: v.x + ((a.x - v.x) / la) * c, z: v.z + ((a.z - v.z) / la) * c }, { x: v.x + ((b.x - v.x) / lb) * c, z: v.z + ((b.z - v.z) / lb) * c });
    } else s.push(v);
  }
  // round the corners here, on the long edges (2026-12-20, map audit: rounded after the split into ≤ 6 m pieces, an
  // arc could take at most 45 % of a piece: no corner got past ~2.7 m, and one split over two vertices came out half
  // round, half cut): first a corner the raster left as two turns with a short edge between becomes one vertex
  let rs = s;
  if (round) {
    for (let pass = 0; pass < 3; pass++) {
      const m: P2[] = [];
      const N = rs.length;
      let skip = -1;
      for (let i = 0; i < N; i++) {
        if (i === skip) continue;
        const o = rs[(i - 1 + N) % N], a = rs[i], b = rs[(i + 1) % N], c = rs[(i + 2) % N];
        const lab = Math.hypot(b.x - a.x, b.z - a.z);
        const turn = (p: P2, q: P2, r: P2) => (q.x - p.x) * (r.z - q.z) - (q.z - p.z) * (r.x - q.x);
        if (N > 4 && i + 1 < N && lab < 3 && turn(o, a, b) > 0 && turn(a, b, c) > 0) {
          const x = segLineCross(o, a, b, c);
          if (x && Math.hypot(x.x - a.x, x.z - a.z) < 4 && Math.hypot(x.x - b.x, x.z - b.z) < 4) {
            m.push(x);
            skip = i + 1;
            continue;
          }
        }
        m.push(a);
      }
      if (m.length === rs.length) break;
      rs = m;
    }
    rs = roundCornersBy(rs, round);
  }
  const out: P2[] = [];
  for (let i = 0; i < rs.length; i++) {
    const a = rs[i], b = rs[(i + 1) % rs.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / maxSeg));
    for (let k = 0; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
  }
  return out;
}

/** Pieces of land between streets too small or thin for houses (wedges at slanted crossings): paved like the street. */
export const PAVED_GAPS: P2[][] = [];
/** Block fronts set back by hand at tight crossings (2026-12-22, user: "abre las esquinas"; La Larga touched them on
 *  turn-check): the houses stand `cut` m further back at `c`, fading to nothing `fade` m away. la glorieta del Parque ↔
 *  calle del usuario 17 (both corners), la Glorieta ↔ calle el Centro A11.1 and B11.0 (the corner and the front past it). */
const OPEN_CORNERS: { c: P2; cut: number; fade: number }[] = [
  { c: { x: 552.5, z: -761 }, cut: 4, fade: 14 },
  { c: { x: 538, z: -778 }, cut: 3.5, fade: 14 },
  { c: { x: -22, z: 116 }, cut: 3.5, fade: 16 },
  { c: { x: -67.5, z: 66 }, cut: 3.5, fade: 16 },
];
export const MASSES: Mass[] = BAKE ? (PAVED_GAPS.push(...(BAKE.meta.pavedGaps as P2[][])), BAKE.meta.masses as Mass[]) : (() => {
  const out: Mass[] = [];
  const rings = ROADS.filter((r) => r.closed && r.kind === 'town'); // glorietas, retornos, the park/stadium/mall rings: open inside
  TOWNS.forEach((_t, ti) => {
    const loop = LOOP_PTS[ti];
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of loop) (x0 = Math.min(x0, p.x)), (x1 = Math.max(x1, p.x)), (z0 = Math.min(z0, p.z)), (z1 = Math.max(z1, p.z));
    (x0 -= 6), (z0 -= 6), (x1 += 6), (z1 += 6);
    const nx = Math.ceil((x1 - x0) / MG) + 1, nz = Math.ceil((z1 - z0) / MG) + 1;
    const CAP = 12;
    const F = new Float32Array(nx * nz).fill(CAP);
    // distance past every street's edge
    for (const r of ROADS) {
      // (around the small rings, glorietas and retornos, the houses stand back 2.5 m more: at 1 m their curved front
      // shoved the van into the middle, user 2026-12-20)
      const small = r.closed && r.kind === 'town' && /retorno|lorieta/.test(r.name) ? 2.5 : 0;
      const hw = r.w / 2 + small, sw = sidewalkOf(r), reach = hw + sw + CAP;
      for (let k = 0; k + 1 < r.pts.length; k++) {
        const a = r.pts[k], b = r.pts[k + 1];
        if (Math.max(a.x, b.x) + reach < x0 || Math.min(a.x, b.x) - reach > x1 || Math.max(a.z, b.z) + reach < z0 || Math.min(a.z, b.z) - reach > z1) continue;
        const i0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - reach - x0) / MG)), i1 = Math.min(nx - 1, Math.ceil((Math.max(a.x, b.x) + reach - x0) / MG));
        const j0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - reach - z0) / MG)), j1 = Math.min(nz - 1, Math.ceil((Math.max(a.z, b.z) + reach - z0) / MG));
        for (let i = i0; i <= i1; i++)
          for (let j = j0; j <= j1; j++) {
            const d = segDist({ x: x0 + i * MG, z: z0 + j * MG }, a, b).d - hw - sw;
            const v = i * nz + j;
            if (d < F[v]) F[v] = d;
          }
      }
    }
    for (const o of OPEN_CORNERS) {
      if (o.c.x + o.fade < x0 || o.c.x - o.fade > x1 || o.c.z + o.fade < z0 || o.c.z - o.fade > z1) continue;
      for (let i = Math.max(0, Math.floor((o.c.x - o.fade - x0) / MG)); i <= Math.min(nx - 1, Math.ceil((o.c.x + o.fade - x0) / MG)); i++)
        for (let j = Math.max(0, Math.floor((o.c.z - o.fade - z0) / MG)); j <= Math.min(nz - 1, Math.ceil((o.c.z + o.fade - z0) / MG)); j++) {
          const d = Math.hypot(x0 + i * MG - o.c.x, z0 + j * MG - o.c.z);
          if (d < o.fade) F[i * nz + j] -= o.cut * (1 - d / o.fade);
        }
    }
    // only inside this town's loop, not inside the rings, not on the zone pads, never on the beach
    const inside = new Uint8Array(nx * nz);
    fillPoly(loop, x0, z0, MG, nx, nz, (i, j) => (inside[i * nz + j] = 1));
    for (const r of rings) fillPoly(r.pts, x0, z0, MG, nx, nz, (i, j) => (inside[i * nz + j] = 0));
    for (let v = 0; v < nx * nz; v++) if (!inside[v]) F[v] = Math.min(F[v], -1);
    for (const s of SPOTS) {
      const q = s.zone, R = Math.hypot(q.w, q.d) / 2 + 4;
      if (q.x + R < x0 || q.x - R > x1 || q.z + R < z0 || q.z - R > z1) continue;
      const c = Math.cos(q.yaw), sn = Math.sin(q.yaw);
      for (let i = Math.max(0, Math.floor((q.x - R - x0) / MG)); i <= Math.min(nx - 1, Math.ceil((q.x + R - x0) / MG)); i++)
        for (let j = Math.max(0, Math.floor((q.z - R - z0) / MG)); j <= Math.min(nz - 1, Math.ceil((q.z + R - z0) / MG)); j++) {
          const dx = x0 + i * MG - q.x, dz = z0 + j * MG - q.z;
          const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
          const d = Math.max(Math.abs(lx) - q.w / 2, Math.abs(lz) - q.d / 2) - 0.5;
          const v = i * nz + j;
          if (d < F[v]) F[v] = d;
        }
    }
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const v = i * nz + j;
        if (F[v] > -1) F[v] = Math.min(F[v], landDist(x0 + i * MG, z0 + j * MG) - 8);
        if (i === 0 || j === 0 || i === nx - 1 || j === nz - 1) F[v] = -1;
      }
    // marching squares: the 0 contour, stitched into loops (each crossing is keyed by its grid edge)
    const XP = new Map<number, P2>();
    const next = new Map<number, number>();
    const edgeH = (i: number, j: number) => (i * nz + j) * 2; // (i,j)-(i+1,j)
    const edgeV = (i: number, j: number) => (i * nz + j) * 2 + 1; // (i,j)-(i,j+1)
    const cross = (id: number) => {
      let p = XP.get(id);
      if (p) return p;
      const v = id >> 1, i = Math.floor(v / nz), j = v % nz;
      const a = F[v], b = id & 1 ? F[v + 1] : F[v + nz];
      const t = a / (a - b);
      p = id & 1 ? { x: x0 + i * MG, z: z0 + (j + t) * MG } : { x: x0 + (i + t) * MG, z: z0 + j * MG };
      XP.set(id, p);
      return p;
    };
    // per cell: segments with the material (F > 0) on their right (each loop is reversed below)
    for (let i = 0; i < nx - 1; i++)
      for (let j = 0; j < nz - 1; j++) {
        const a = F[i * nz + j], b = F[(i + 1) * nz + j], c = F[(i + 1) * nz + j + 1], d = F[i * nz + j + 1];
        // corners counter-clockwise in (x, z): a(i,j) b(i+1,j) c(i+1,j+1) d(i,j+1); edges: ab, bc, cd, da
        const code = (a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0);
        if (code === 0 || code === 15) continue;
        const AB = edgeH(i, j), BC = edgeV(i + 1, j), CD = edgeH(i, j + 1), DA = edgeV(i, j);
        const seg = (from: number, to: number) => {
          cross(from), cross(to);
          next.set(from, to);
        };
        switch (code) {
          case 1: seg(DA, AB); break;
          case 2: seg(AB, BC); break;
          case 3: seg(DA, BC); break;
          case 4: seg(BC, CD); break;
          case 6: seg(AB, CD); break;
          case 7: seg(DA, CD); break;
          case 8: seg(CD, DA); break;
          case 9: seg(CD, AB); break;
          case 11: seg(CD, BC); break;
          case 12: seg(BC, DA); break;
          case 13: seg(BC, AB); break;
          case 14: seg(AB, DA); break;
          case 5: { // a and c inside: joined through the middle or not
            if ((a + b + c + d) / 4 > 0) (seg(DA, CD), seg(BC, AB));
            else (seg(DA, AB), seg(BC, CD));
            break;
          }
          case 10: {
            if ((a + b + c + d) / 4 > 0) (seg(AB, DA), seg(CD, BC));
            else (seg(AB, BC), seg(CD, DA));
            break;
          }
        }
      }
    const loops: P2[][] = [];
    const seen = new Set<number>();
    for (const start of next.keys()) {
      if (seen.has(start)) continue;
      const l: P2[] = [];
      let e: number | undefined = start;
      while (e !== undefined && !seen.has(e)) {
        seen.add(e);
        l.push(XP.get(e)!);
        e = next.get(e);
      }
      if (e !== start || l.length < 4) continue;
      const s = simplifyLoop(l.reverse(), 0.25, 6, cornerRadius);
      const A = loopArea(s);
      let per = 0;
      for (let k = 0; k < s.length; k++) per += Math.hypot(s[(k + 1) % s.length].x - s[k].x, s[(k + 1) % s.length].z - s[k].z);
      // crumbs, slivers and the little wedges where two streets cross at a slant stay open ground (user 2026-12-19:
      // they stood loose in the middle of the crossing)
      if (Math.abs(A) < 320 || Math.abs(A) / per < 2.5) {
        if (A > 0) PAVED_GAPS.push(s); // (the view paves them: a bare pale wedge in a crossing read as a stain)
        continue;
      }
      loops.push(s);
    }
    // outer loops (positive area) take the courtyards (negative) that sit inside them
    const outers = loops.filter((l) => loopArea(l) > 0).map((l) => ({ loops: [l], town: ti, area: loopArea(l) }));
    for (const h of loops.filter((l) => loopArea(l) < 0)) {
      const o = outers.filter((m) => inPoly(h[0], m.loops[0])).sort((p, q) => p.area - q.area)[0];
      if (o) o.loops.push(h);
    }
    // (corners rounded in simplifyLoop, per street class: cornerRadius)
    out.push(...outers);
  });
  return out;
})();
if (BAKE_RECORD) Object.assign(BAKE_RECORD.meta, { masses: MASSES.slice(), pavedGaps: PAVED_GAPS }); // (a copy: HOTEL_PASS splits one live)

/** el Hotel Brisa's door: its offset along the tower's front from the pad's centre, facing the street that ends across
 *  from it (the user's 500, from el Muelle Dos), within the lobby's front. */
function hotelDoor(s: SpotDef): number {
  const q = s.zone, fx = Math.sin(q.yaw), fz = Math.cos(q.yaw);
  const yaw = Math.atan2(fx, fz), ax = Math.cos(yaw), az = -Math.sin(yaw);
  let door = 2, best = 30;
  for (const r of ROADS) {
    if (r.name === HOTEL_STREET || r.closed) continue;
    for (const e of [r.dense[0], r.dense[r.dense.length - 1]]) {
      const d = Math.hypot(e.x - s.x, e.z - s.z), t = (e.x - q.x) * ax + (e.z - q.z) * az;
      if (d < best && Math.abs(t) < 18) (best = d), (door = t);
    }
  }
  return Math.max(-8, Math.min(8, door));
}
/** The drive-through under el Hotel Brisa (user 2026-12-21: "una abertura por abajo para salir del otro lado"): its
 *  block is split in two along a HOTEL_PASS_HW-wide way from the door straight through to the street behind; the two
 *  halves are ordinary masses (their walls are the way's walls), a cover keeps the camera under the roof. */
/** The houses between la vuelta de la Plaza and the coast road go (user 2026-12-21, red stroke: an open plaza now,
 *  MALL_PLAZA): masses there are cut back to x ≥ MALL_CLEAR.x1 (one wraps round the ring's east end), shops removed. */
(() => {
  const { x0, x1, z0, z1 } = MALL_CLEAR;
  const inR = (p: P2) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1;
  for (let i = MASSES.length - 1; i >= 0; i--) {
    const m = MASSES[i], l = m.loops[0];
    if (!l.some(inR)) continue;
    // the part east of x1 stays (if any), the rest goes
    const kept = clipLoop(l, (p) => p.x - x1);
    const area = Math.abs(kept.reduce((acc, p, j) => { const q = kept[(j + 1) % kept.length]; return acc + (p.x * q.z - q.x * p.z) / 2; }, 0));
    if (kept.length > 2 && area > 320 && !kept.some(inR)) MASSES.splice(i, 1, { loops: [kept], town: m.town, area });
    else if (l.every((p) => p.x > x0 - 30 && p.z > z0 - 60)) MASSES.splice(i, 1);
  }
  for (let i = BLOCKS.length - 1; i >= 0; i--) if (BLOCKS[i].look !== 'hidden' && BLOCKS[i].look !== 'mall' && inR(BLOCKS[i])) BLOCKS.splice(i, 1);
})();
/** The paseos: a street whose blocks either side are cut back ~14 m from its edges; the strips are paved, railed along
 *  the street and dressed (PLAZAS, town.ts). el Paseo del Estadio (user 2026-12-21, rect 1-2: "más ancha, en vez de
 *  casas un malecón con cerca y sombrillas, una bonita vista a la rueda y los muelles") along calle del usuario 401;
 *  el Paseo de la Siesta (user 2026-12-22: "ampliar más esta calle y volverla como" el del Estadio) along calle del
 *  usuario 803, from el Parque del Lago to Playa La Siesta's arch. `along` = the street's axis, [a0, a1] its stretch,
 *  [lo, hi] across it (the strips' outer edges); rail / dress = how far in from a0 / a1 the railing and the dress
 *  start. */
const PASEOS = [
  { street: 'calle del usuario 401', along: 'x', a0: 532, a1: 650, lo: 11, hi: 51, rail: [10, 14], dress: [14, 16] },
  { street: 'calle del usuario 803', along: 'z', a0: 1316, a1: 1379, lo: -31.7, hi: 8.3, rail: [0, 0], dress: [4, 4] },
] as const;
const alongOf = (P: (typeof PASEOS)[number], p: P2) => (P.along === 'x' ? p.x : p.z);
const acrossOf = (P: (typeof PASEOS)[number], p: P2) => (P.along === 'x' ? p.z : p.x);
for (const P of PASEOS) {
  const { a0, a1, lo, hi } = P, al = (p: P2) => alongOf(P, p), ac = (p: P2) => acrossOf(P, p);
  for (let i = MASSES.length - 1; i >= 0; i--) {
    const m = MASSES[i], l = m.loops[0];
    if (!l.some((p) => al(p) > a0 && al(p) < a1 && ac(p) > lo && ac(p) < hi)) continue;
    const c = l.reduce((a, p) => a + ac(p), 0) / l.length;
    const kept = clipLoop(l, c < (lo + hi) / 2 ? (p) => lo - ac(p) : (p) => ac(p) - hi);
    const area = Math.abs(kept.reduce((acc, p, j) => { const q = kept[(j + 1) % kept.length]; return acc + (p.x * q.z - q.x * p.z) / 2; }, 0));
    if (kept.length > 2 && area > 320) MASSES.splice(i, 1, { loops: [kept], town: m.town, area });
    else MASSES.splice(i, 1);
  }
  for (let i = BLOCKS.length - 1; i >= 0; i--) {
    const b = BLOCKS[i];
    if (b.look !== 'hidden' && b.look !== 'stand' && al(b) > a0 && al(b) < a1 && ac(b) > lo && ac(b) < hi) BLOCKS.splice(i, 1);
  }
}
/** A polygon clipped to the half-plane keep(p) ≥ 0 (Sutherland–Hodgman). */
function clipLoop(poly: P2[], keep: (p: P2) => number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const A = poly[i], B = poly[(i + 1) % poly.length], ka = keep(A), kb = keep(B);
    if (ka >= 0) out.push(A);
    if (ka >= 0 !== kb >= 0) {
      const t = ka / (ka - kb);
      out.push({ x: A.x + (B.x - A.x) * t, z: A.z + (B.z - A.z) * t });
    }
  }
  return out;
}
export const HOTEL_PASS_HW = 5.5;
export const HOTEL_PASS: { a: P2; b: P2; masses: Mass[] } | null = (() => {
  const s = SPOTS.find((q) => q.name === 'el Hotel Brisa');
  if (!s) return null;
  const q = s.zone, fx = Math.sin(q.yaw), fz = Math.cos(q.yaw);
  const mi = MASSES.findIndex((m) => inPoly({ x: q.x - fx * 20, z: q.z - fz * 20 }, m.loops[0]));
  if (mi < 0) return null;
  const yaw = Math.atan2(fx, fz), ax = Math.cos(yaw), az = -Math.sin(yaw), door = hotelDoor(s);
  const o = { x: q.x + ax * door, z: q.z + az * door }, u = (p: P2) => (p.x - o.x) * ax + (p.z - o.z) * az;
  const clip = clipLoop;
  const area = (l: P2[]) => l.reduce((acc, p, i) => { const n = l[(i + 1) % l.length]; return acc + (p.x * n.z - n.x * p.z) / 2; }, 0);
  // the hotel takes its own part of the block only: 26 m either way along its street from the tower's middle (W 36)
  // on a side where the block runs on past 50 m (user 2026-12-21: with the street along its south side taken out the
  // block joined the one beyond, and the hotel's podium covered all of it); the rest stays a block with houses
  const M0 = MASSES[mi], al = (p: P2) => (p.x - q.x) * ax + (p.z - q.z) * az, rest: Mass[] = [];
  // (and in depth up to the first street behind its door: the joined block also ran on behind that street)
  const dep = (p: P2) => -((p.x - o.x) * fx + (p.z - o.z) * fz);
  let tS = q.d / 2 + 5;
  while (tS < 200 && !nearRoad(o.x - fx * tS, o.z - fz * tS, 0, undefined, true)) tS += 0.5;
  // the cut planes (g ≥ 0 = beyond the hotel); A / D: where each lies along the street / in depth
  const cuts: { g: (p: P2) => number; A?: number; D?: number }[] = [];
  let hl = M0.loops[0];
  if (Math.max(...hl.map(dep)) > tS + 2) cuts.push({ g: (p) => dep(p) - tS, D: tS }), (hl = clip(hl, (p) => tS - dep(p)));
  for (const sd of [-1, 1])
    if (Math.max(...hl.map((p) => sd * al(p))) > 50) cuts.push({ g: (p) => sd * al(p) - 26, A: sd * 26 }), (hl = clip(hl, (p) => 26 - sd * al(p)));
  if (cuts.length) {
    // what is left is one block round the hotel's (an L, not pieces with houses facing a seam): its inner corner put
    // back where the walk along the loop jumps from one cut to the other
    const r = clip(M0.loops[0], (p) => Math.max(...cuts.map((c) => c.g(p)))), l: P2[] = [];
    const on = (p: P2, c: (typeof cuts)[number]) => Math.abs(c.g(p)) < 0.05;
    r.forEach((p, i) => {
      l.push(p);
      const n = r[(i + 1) % r.length];
      for (const c1 of cuts)
        for (const c2 of cuts) {
          const A = c1.A ?? c2.A, D = c1.D ?? c2.D;
          if (c1 !== c2 && A !== undefined && D !== undefined && c1.D !== c2.D && on(p, c1) && on(n, c2) && !on(p, c2)) l.push({ x: q.x + ax * A - fx * D, z: q.z + az * A - fz * D });
        }
    });
    if (l.length > 2) rest.push({ loops: [l], town: M0.town, area: Math.abs(area(l)) });
  }
  const m: Mass = { loops: [hl], town: M0.town, area: Math.abs(area(hl)) }, halves: Mass[] = [];
  for (const sd of [-1, 1]) {
    const l = clip(m.loops[0], (p) => sd * u(p) - HOTEL_PASS_HW);
    if (l.length > 2) halves.push({ loops: [l], town: m.town, area: Math.abs(area(l)) });
  }
  if (halves.length < 2) return null;
  MASSES.splice(mi, 1, ...halves, ...rest);
  // the way: from the pad's back edge to the block's far side (+ 2 m)
  const depth = Math.max(...m.loops[0].map((p) => -((p.x - o.x) * fx + (p.z - o.z) * fz)));
  // (… but its porch stops 1.5 m short of the street out there: with the hotel's side street made straight, note 25,
  // the block reaches that street's kerb and the porch stood on the asphalt's edge, user 2026-12-21)
  let t = depth + 2;
  // (measured on its centre line: its sides run along calle A10 at the block's corner)
  while (t > q.d / 2 + 10 && nearRoad(o.x - fx * t, o.z - fz * t, 1.5, undefined, true)) t -= 0.25;
  const a = { x: o.x - fx * (q.d / 2), z: o.z - fz * (q.d / 2) }, b = { x: o.x - fx * t, z: o.z - fz * t };
  COVERS.push({ pts: [a, b], prof: [groundY(a.x, a.z), groundY(b.x, b.z)], hw: HOTEL_PASS_HW, height: 5.2, kind: 'hotel' });
  return { a, b, masses: halves };
})();
/** The leftover wedges big enough to stand on their own become little planted islands (kerb, grass, a tree; solid like
 *  the glorietas' islands): paved, several of them made one big blot of asphalt where streets met (user 2026-12-19:
 *  "mucho espacio" in the crossings). The crumbs stay paved. */
export const PLANTERS: P2[][] = PAVED_GAPS.filter((g) => {
  const A = loopArea(g);
  let per = 0;
  for (let k = 0; k < g.length; k++) per += Math.hypot(g[(k + 1) % g.length].x - g[k].x, g[(k + 1) % g.length].z - g[k].z);
  return A >= 40 && A / per >= 1.1;
});
/** A planted median where a town road runs alongside a loop with no block between (user 2026-12-20, img at 43,-906:
 *  la vuelta de la Plaza ran 5 m off la vuelta de los Residenciales with open ground between, a free way out onto the
 *  coast road: "cortar esa salida"). Kerb + grass, solid like the other planters. */
for (const [an, bn] of [['la vuelta de la Plaza', 'la vuelta de los Residenciales']] as const) {
  const A = ROADS.find((r) => r.name === an), B = ROADS.find((r) => r.name === bn);
  if (!A || !B) continue;
  const ha = A.w / 2 + 1.4, hb = B.w / 2 + 0.8;
  let run: { a: P2; b: P2 }[] = [];
  const flush = () => {
    if (run.length >= 3) {
      const poly = [...run.map((s) => s.a), ...run.map((s) => s.b).reverse()];
      PLANTERS.push(loopArea(poly) > 0 ? poly : poly.reverse());
    }
    run = [];
  };
  for (let i = 0; i < A.dense.length; i += 2) {
    const p = A.dense[i];
    let q = B.dense[0], d = Infinity;
    for (const c of B.dense) {
      const e = Math.hypot(c.x - p.x, c.z - p.z);
      if (e < d) (d = e), (q = c);
    }
    const ux = (q.x - p.x) / d, uz = (q.z - p.z) / d;
    const a = { x: p.x + ux * ha, z: p.z + uz * ha }, b = { x: q.x - ux * hb, z: q.z - uz * hb };
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const open = d < A.w / 2 + B.w / 2 + 12 && d > ha + hb + 0.8 && !MASSES.some((m) => inPoly(mid, m.loops[0]));
    if (open) run.push({ a, b });
    else flush();
  }
  flush();
}

/** Mass outline segments in a 24 m grid: what's the nearest house front (near-miss tips). */
const MASS_GRID = (() => {
  const g = new Map<number, [number, number, number][]>(); // mass, loop, edge
  MASSES.forEach((m, mi) =>
    m.loops.forEach((l, li) =>
      l.forEach((a, k) => {
        const b = l[(k + 1) % l.length];
        for (let gx = Math.floor(Math.min(a.x, b.x) / 24); gx <= Math.floor(Math.max(a.x, b.x) / 24); gx++)
          for (let gz = Math.floor(Math.min(a.z, b.z) / 24); gz <= Math.floor(Math.max(a.z, b.z) / 24); gz++) {
            let c = g.get(gx * 100000 + gz);
            if (!c) g.set(gx * 100000 + gz, (c = []));
            c.push([mi, li, k]);
          }
      }),
    ),
  );
  return g;
})();
/** The nearest block front within ~24 m: a stable id for its ~20 m piece and the distance to it, or null. */
export function nearestMass(x: number, z: number): { id: string; d: number } | null {
  let best: { id: string; d: number } | null = null;
  for (let gx = Math.floor(x / 24) - 1; gx <= Math.floor(x / 24) + 1; gx++)
    for (let gz = Math.floor(z / 24) - 1; gz <= Math.floor(z / 24) + 1; gz++)
      for (const [mi, li, k] of MASS_GRID.get(gx * 100000 + gz) ?? []) {
        const l = MASSES[mi].loops[li];
        const d = segDist({ x, z }, l[k], l[(k + 1) % l.length]).d;
        if (!best || d < best.d) best = { id: `m${mi}.${li}.${Math.floor((k * 4) / 20)}`, d };
      }
  return best;
}

// ---------------------------------------------------------------------------
// solid, continuous walls (user: one smooth barrier, never pieces you snag on): the fences' runs, the decks' rails and
// the towns' block outlines (MASSES)

export interface Wall { pts: P2[]; ys: number[]; h: number; show: boolean[]; kind: 'fence' | 'rail' | 'mass' | 'island' }

/** The islands in the middle of the glorietas and the retornos (user 2026-12-19: they were open ground you could cut
 *  across): a raised planter with a kerb, solid. `y0`/`y1` = lowest/highest ground around its edge. */
export interface Island { name: string; c: P2; r: number; y0: number; y1: number; drive?: boolean }
export const ISLANDS: Island[] = ROADS.filter((r) => r.closed && r.kind === 'town' && /lorieta|retorno/.test(r.name)).map((r) => {
  let cx = 0, cz = 0;
  const ring = r.pts.slice(0, -1); // (a closed spline repeats its first point)
  for (const p of ring) (cx += p.x), (cz += p.z);
  (cx /= ring.length), (cz /= ring.length);
  let R = Infinity;
  for (const p of r.dense) R = Math.min(R, Math.hypot(p.x - cx, p.z - cz));
  const rad = R - r.w / 2 - 0.2; // right at the asphalt's inner edge
  let y0 = Infinity, y1 = -Infinity;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, y = groundY(cx + Math.cos(a) * rad, cz + Math.sin(a) * rad);
    (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  }
  // every island is open (user 2026-12-19: "hay que abrir las islas": you drive onto the grass, only its trees are
  // solid); el Mirador's and el Faro's are paved plazas you drive up onto to look out
  return { name: r.name, c: { x: cx, z: cz }, r: rad, y0, y1, drive: true };
});
/** What stands in each island (2026-12-20, user's glorieta ideas, picked by size and town): one centre piece on the
 *  small ones, a monument on the bigger ones, Jalón's own (giant boxes, the tip coin, the sofa, the bear) here and there.
 *  Deterministic (hash of the island's place). `box` = its collider (none: low plants you drive over). */
export type IslandTheme =
  | 'agave' | 'nopal' | 'flores' | 'arbustos' | 'jacaranda' | 'palma' | 'palmas' | 'ancla' | 'ola' | 'obelisco'
  | 'reloj' | 'bandera' | 'fuente' | 'cajas' | 'propina' | 'sillon' | 'oso' | 'parque';
export interface Monument { island: string; c: P2; theme: IslandTheme; x: number; z: number; y: number; r: number; town: number; yaw: number; box?: { w: number; d: number; h: number } }
/** Collider sizes (m) per theme; a theme whose box doesn't fit its island falls back to flowers. */
const THEME_BOX: Partial<Record<IslandTheme, { w: number; d: number; h: number }>> = {
  agave: { w: 1.6, d: 1.6, h: 1.6 }, nopal: { w: 2.4, d: 2.4, h: 4.2 }, ancla: { w: 2.2, d: 2.2, h: 4.5 },
  ola: { w: 4.4, d: 3, h: 5.5 }, obelisco: { w: 2.8, d: 2.8, h: 12 }, reloj: { w: 3, d: 3, h: 9 }, bandera: { w: 2.4, d: 2.4, h: 14 },
  propina: { w: 3.4, d: 1.6, h: 5.4 }, sillon: { w: 6.6, d: 2.8, h: 3.2 }, oso: { w: 3.2, d: 3.2, h: 4.8 }, cajas: { w: 12, d: 12, h: 13 },
};
const THEMES_BY_TOWN: Record<number, { mini: IslandTheme[]; chica: IslandTheme[]; mediana: IslandTheme[] }> = {
  0: { mini: ['agave', 'nopal'], chica: ['nopal', 'agave', 'bandera'], mediana: ['fuente', 'bandera', 'nopal'] }, // el Pueblo
  1: { mini: ['agave', 'flores'], chica: ['obelisco', 'agave'], mediana: ['reloj', 'obelisco'] }, // el Mirador
  2: { mini: ['palma', 'ancla'], chica: ['ancla', 'palmas', 'ola'], mediana: ['ola', 'palmas', 'ancla'] }, // el Malecón
  3: { mini: ['flores', 'agave'], chica: ['obelisco', 'reloj'], mediana: ['reloj', 'fuente', 'obelisco'] }, // el Centro
  4: { mini: ['jacaranda', 'arbustos'], chica: ['jacaranda', 'arbustos', 'flores'], mediana: ['jacaranda', 'fuente'] }, // los Residenciales
  5: { mini: ['flores', 'jacaranda'], chica: ['flores', 'jacaranda', 'arbustos'], mediana: ['fuente', 'jacaranda'] }, // el Barrio del Lago
};
const JALON_THEMES: IslandTheme[] = ['propina', 'sillon', 'oso'];
export const MONUMENTS: Monument[] = (() => {
  const out: Monument[] = [];
  // (variety: of a town's candidates, the one used least so far; ties by the island's hash)
  const leastUsed = (c: IslandTheme[], h: number) => {
    const uses = (t: IslandTheme) => out.filter((m) => m.theme === t).length;
    return [...c].sort((a, b) => uses(a) - uses(b) || ((c.indexOf(a) + h) % c.length) - ((c.indexOf(b) + h) % c.length))[0];
  };
  for (const isl of ISLANDS) {
    if (/glorieta del (Mirador|Faro)/.test(isl.name)) continue; // (the lookouts: their own)
    // la glorieta del Parque (World Polish 2026-12-20, user: "hizo falta este parque"): a little park, its trees are DECOR
    if (/glorieta del Parque/.test(isl.name)) {
      out.push({ island: isl.name, c: isl.c, theme: 'parque', x: isl.c.x, z: isl.c.z, y: groundY(isl.c.x, isl.c.z) + 0.14, r: isl.r, town: Math.max(0, townAt(isl.c.x, isl.c.z)), yaw: 0, box: { w: 5.4, d: 5.4, h: 1.6 } });
      continue;
    }
    const h = Math.abs(Math.round(isl.c.x) * 73856093 ^ Math.round(isl.c.z) * 19349663);
    const town = Math.max(0, townAt(isl.c.x, isl.c.z));
    const list = THEMES_BY_TOWN[town] ?? THEMES_BY_TOWN[3];
    let theme: IslandTheme =
      isl.name === 'la Glorieta' ? 'cajas' : isl.name === 'la glorieta Chica' ? 'fuente'
        : isl.r < 5 ? list.mini[h % list.mini.length]
          : isl.r >= 6 && h % 100 < 22 ? JALON_THEMES[(h >> 7) % JALON_THEMES.length] // (about one in five: Jalón's own)
            : leastUsed(isl.r < 8 ? list.chica : list.mediana, h);
    // (no twins close by: the next one in its town's list)
    const near = (t: IslandTheme) => out.some((m) => m.theme === t && Math.hypot(m.x - isl.c.x, m.z - isl.c.z) < 450);
    const pool = [...new Set([...list.mini, ...list.chica, ...list.mediana, ...JALON_THEMES])];
    for (let k = 0; k < pool.length && near(theme) && theme !== 'cajas' && theme !== 'fuente'; k++) theme = pool[(pool.indexOf(theme) + 1) % pool.length];
    let box = THEME_BOX[theme];
    if (box && Math.hypot(box.w, box.d) / 2 > isl.r - 1.2) (theme = 'flores'), (box = undefined);
    const yaw = ((h >> 11) % 628) / 100;
    // a zone the user put on the island: the monument goes to the free side if it fits clear of it, else just flowers
    let at = { x: isl.c.x, z: isl.c.z };
    // (centred always: World Polish 2026-12-20, user; zones on islands sit on the rim now. One still on the middle
    // (an old click) shrinks the piece to flowers)
    const zs = SPOTS.filter((s) => inZone(s, isl.c.x, isl.c.z, 1));
    if (zs.length) (theme = 'flores'), (box = undefined);
    if (theme === 'fuente') {
      const rb = Math.min(6, isl.r * 0.55);
      box = { w: rb * 1.5, d: rb * 1.5, h: 2.4 };
    }
    out.push({ island: isl.name, c: isl.c, theme, x: at.x, z: at.z, y: groundY(at.x, at.z) + 0.14, r: isl.r, town, yaw, box });
  }
  return out;
})();
export const JACARANDA = JACARANDA_C;
/** The islands' trees (solid trunks: you can half crash into them): only where the island's theme has trees
 *  (jacarandas, palms; la Glorieta's palms round its boxes). el Parque's are in DECOR; the lookouts have none.
 *  `color` JACARANDA marks a jacaranda for the view. */
export const ISLAND_TREES: BlockDef[] = MONUMENTS.flatMap((m): BlockDef[] => {
  const tree = (x: number, z: number, look: 'tree' | 'palm', h: number, color = 0): BlockDef => ({ kind: 'block', look, x, z, y: groundY(x, z) + 0.14, w: 1, d: 1, h, color });
  const ring = (n: number, d: number, f: (x: number, z: number) => BlockDef) =>
    Array.from({ length: n }, (_, k) => {
      const a = (k / n) * Math.PI * 2 + m.yaw;
      return f(m.x + Math.cos(a) * d, m.z + Math.sin(a) * d);
    });
  if (m.theme === 'jacaranda') return m.r < 6 ? [tree(m.x, m.z, 'tree', 3.4, JACARANDA)] : [tree(m.x, m.z, 'tree', 5, JACARANDA), ...ring(3, m.r * 0.62, (x, z) => tree(x, z, 'tree', 3.6, 0))];
  if (m.theme === 'palma') return [tree(m.x, m.z, 'palm', 6.5)];
  if (m.theme === 'palmas') return ring(m.r < 8 ? 3 : 5, m.r * 0.5, (x, z) => tree(x, z, 'palm', 6 + ((x * 7 + z * 3) & 3)));
  if (m.theme === 'cajas') return ring(7, 9.5, (x, z) => tree(x, z, 'palm', 8 + ((Math.round(x) + Math.round(z)) & 3)));
  return [];
}).filter((t) => MONUMENTS.some((m) => Math.hypot(t.x - m.c.x, t.z - m.c.z) < m.r - 1.5)).filter((t) => !SPOTS.some((s) => inZone(s, t.x, t.z, 3))); // (a zone the user put on an island: no trees on it)
/** Where a bridge's (or pier's) rail meets the coast road's fence (map audit stage 6, 2026-12-20, user: "el mismo
 *  tratamiento de esquinas redondeadas que en las calles"): they met in a sharp corner (90° or a thin wedge of grass
 *  between them). Both are trimmed back and joined by one curve tangent to both (a fillet of the corner, radius from
 *  the deck's width like the streets' kerbs, 4–8 pieces); the curve is a fence run (drawn and collided like any
 *  fence) and the asphalt fills from the corner out to it (`fill`, drawn by town.ts). Procedural for every deck end. */
export interface BridgeJoin { deck: RoadDef | null; c: P2; tr: P2; tf: P2; arc: P2[]; ys: number[]; fill: P2[] }
/** The grass wedges between el Barrio del Lago's loop, la Sierra and the way in (user's sketch 2026-12-22, yellow
 *  strokes 11–12, "barandales redondeados… de los bonitos"): the fence runs round them are chained, every corner
 *  rounded (BRIDGE_JOINS below), and bridges.ts draws them as a balustrade instead of the guard rail. Outlines x, z. */
export const ROUND_RAILS: P2[][] = [
  [137, 1026, 157, 1018, 180, 1007, 204, 998, 230, 986, 255, 981, 279, 979, 303, 977, 320, 976, 308, 970, 288, 975, 265, 977, 239, 985, 197, 994, 157, 1005, 134, 1010],
  [354, 971, 363, 980, 373, 988, 382, 997, 394, 1006, 407, 1014, 418, 1027, 427, 1039, 437, 1048, 438, 1061, 428, 1058, 419, 1042, 408, 1030, 400, 1017, 389, 1007, 379, 997, 367, 985, 357, 977],
].map((f) => Array.from({ length: f.length / 2 }, (_, i) => ({ x: f[i * 2], z: f[i * 2 + 1] })));
/** How far (m) a fence piece may stand from a ROUND_RAILS outline and still belong to its wedge. */
export const ROUND_RAILS_REACH = 12;
/** Is this fence run (its pieces) one of a ROUND_RAILS wedge's: at least 4 m long, 40 % of its pieces by an outline. */
export function roundRailRun(l: { a: P2; b: P2 }[]): boolean {
  if (l.reduce((a, f) => a + Math.hypot(f.b.x - f.a.x, f.b.z - f.a.z), 0) < 4) return false;
  return l.filter((f) => ROUND_RAILS.some((o) => outlineDist({ x: (f.a.x + f.b.x) / 2, z: (f.a.z + f.b.z) / 2 }, o) < ROUND_RAILS_REACH)).length >= l.length * 0.4;
}
/** Distance from p to a closed outline (0 inside). */
export function outlineDist(p: P2, o: P2[]): number {
  let c = false, d = Infinity;
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
    if ((o[i].z > p.z) !== (o[j].z > p.z) && p.x < ((o[j].x - o[i].x) * (p.z - o[i].z)) / (o[j].z - o[i].z) + o[i].x) c = !c;
    d = Math.min(d, segDist(p, o[j], o[i]).d);
  }
  return c ? 0 : d;
}
export const BRIDGE_JOINS: BridgeJoin[] = (() => {
  if (BAKE?.meta.joins) {
    // (baked 2026-12-20: the joins, and the rails as they trimmed them; FENCES came baked already)
    const J = BAKE.meta.joins as { rails: Rail[][]; list: (Omit<BridgeJoin, 'deck'> & { deck: number })[] };
    DECKS.forEach((r, i) => RAILS.set(r, J.rails[i]));
    return J.list.map((j) => ({ ...j, deck: j.deck < 0 ? null : ROADS[j.deck] }));
  }
  const out: BridgeJoin[] = [];
  const len = (l: P2[]) => l.reduce((s, p, i) => (i ? s + Math.hypot(p.x - l[i - 1].x, p.z - l[i - 1].z) : 0), 0);
  /** The point t along l from its start, and l trimmed to start there. */
  const cutAt = (l: P2[], ys: number[], t: number) => {
    let acc = 0;
    for (let k = 1; k < l.length; k++) {
      const a = l[k - 1], b = l[k], d = Math.hypot(b.x - a.x, b.z - a.z);
      if (acc + d >= t) {
        const u = (t - acc) / (d || 1), p = { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u }, y = ys[k - 1] + (ys[k] - ys[k - 1]) * u;
        return { p, y, pts: [p, ...l.slice(k)], ys: [y, ...ys.slice(k)] };
      }
      acc += d;
    }
    return null;
  };
  let nextRun = FENCES.reduce((m, f) => Math.max(m, f.run), 0) + 1;
  for (const r of DECKS)
    for (const rl of deckRails(r)) {
      if (rl.side === 0) continue;
      for (const atStart of [true, false]) {
        const rp = atStart ? rl.pts.slice() : rl.pts.slice().reverse(), ry = atStart ? rl.ys.slice() : rl.ys.slice().reverse();
        const E = rp[0];
        // a fence run ending at this corner
        const runs = new Map<number, Fence[]>();
        for (const f of FENCES) (runs.get(f.run) ?? runs.set(f.run, []).get(f.run)!).push(f);
        let hit: { run: number; pts: P2[]; ys: number[] } | null = null;
        for (const [id, l] of runs) {
          const a = l[0].a, b = l[l.length - 1].b;
          const pts = [a, ...l.map((f) => f.b)], ys = [l[0].ya, ...l.map((f) => f.yb)];
          if (Math.hypot(a.x - E.x, a.z - E.z) < 2) hit = { run: id, pts, ys };
          else if (Math.hypot(b.x - E.x, b.z - E.z) < 2) hit = { run: id, pts: pts.reverse(), ys: ys.reverse() };
          if (hit) break;
        }
        if (!hit) continue;
        const F = hit.pts[0];
        // the two ways out of the corner, over ~4 m
        const dirOf = (l: P2[]) => {
          const q = cutAt(l, l.map(() => 0), Math.min(4, len(l) * 0.5))?.p ?? l[l.length - 1];
          const d = Math.hypot(q.x - l[0].x, q.z - l[0].z) || 1;
          return { x: (q.x - l[0].x) / d, z: (q.z - l[0].z) / d };
        };
        const ur = dirOf(rp), uf = dirOf(hit.pts);
        const theta = Math.acos(Math.max(-1, Math.min(1, ur.x * uf.x + ur.z * uf.z)));
        if (theta < (15 * Math.PI) / 180 || theta > (165 * Math.PI) / 180) continue;
        const R = Math.max(6, Math.min(14, r.w * 0.85));
        // only as far as both still stand on their ground (a deck rising off its embankment, or a pier over the
        // beach, would be left with an open edge over a drop)
        // (a fence stands on the road's bank, which may fall off a little where a pier's start is sunk: 1 m slack)
        const onGround = (l: P2[], ys: number[], tol = 0.35) => {
          let acc = 0;
          for (let k = 1; k < l.length; k++) {
            acc += Math.hypot(l[k].x - l[k - 1].x, l[k].z - l[k - 1].z);
            if (Math.abs(ys[k] - groundY(l[k].x, l[k].z)) > tol) return Math.max(0, acc - 1);
          }
          return acc;
        };
        const t = Math.min(R / Math.tan(theta / 2), len(rp) * 0.45, len(hit.pts) * 0.45, 18, onGround(rp, ry), onGround(hit.pts, hit.ys, 1));
        if (t < 1) continue;
        const rc = cutAt(rp, ry, t), fc = cutAt(hit.pts, hit.ys, t);
        if (!rc || !fc) continue;
        // trim the rail (in place: the cached rails are what WALLS and town.ts use) and the fence run
        rl.pts.length = 0;
        rl.ys.length = 0;
        rl.pts.push(...(atStart ? rc.pts : rc.pts.slice().reverse()));
        rl.ys.push(...(atStart ? rc.ys : rc.ys.slice().reverse()));
        const fp = fc.pts, fy = fc.ys;
        for (let i = FENCES.length - 1; i >= 0; i--) if (FENCES[i].run === hit.run) FENCES.splice(i, 1);
        for (let k = 0; k + 1 < fp.length; k++) FENCES.push({ a: fp[k], b: fp[k + 1], ya: fy[k], yb: fy[k + 1], run: hit.run });
        // the curve: from the fence's new end round the corner to the rail's
        const C = { x: (E.x + F.x) / 2, z: (E.z + F.z) / 2 };
        const n = Math.max(4, Math.min(8, Math.round((Math.PI - theta) / 0.2)));
        const arc: P2[] = [], ys: number[] = [];
        for (let i = 0; i <= n; i++) {
          const s = i / n, w0 = (1 - s) * (1 - s), w1 = 2 * s * (1 - s), w2 = s * s;
          const p = { x: fc.p.x * w0 + C.x * w1 + rc.p.x * w2, z: fc.p.z * w0 + C.z * w1 + rc.p.z * w2 };
          arc.push(p);
          // (its ends at the fence's and the rail's heights, between them on the ground: no floating bits)
          ys.push(i === 0 ? fc.y : i === n ? rc.y : Math.max(groundY(p.x, p.z), fc.y + (rc.y - fc.y) * s - 0.3));
        }
        const run = nextRun++;
        for (let k = 0; k < n; k++) FENCES.push({ a: arc[k], b: arc[k + 1], ya: ys[k], yb: ys[k + 1], run });
        // the asphalt from the corner (a little toward the road) out to the curve (a little past it, under the rail)
        let bx = ur.x + uf.x, bz = ur.z + uf.z;
        const bl = Math.hypot(bx, bz) || 1;
        (bx /= bl), (bz /= bl);
        const fill = [{ x: C.x - bx * 1.5, z: C.z - bz * 1.5 }, ...arc.map((p) => ({ x: p.x + bx * 0.4, z: p.z + bz * 0.4 }))];
        out.push({ deck: r, c: C, tr: rc.p, tf: fc.p, arc, ys, fill });
      }
    }
  // fence ↔ fence in a sharp V (World Polish 2026-12-20, user's photo at la calle del Faro's fork: the loop's fence and
  // the climb's met in a thin V with asphalt inside, a rail standing on the pavement): the same fillet, a rounded nose
  {
    const runsF = new Map<number, Fence[]>();
    for (const f of FENCES) (runsF.get(f.run) ?? runsF.set(f.run, []).get(f.run)!).push(f);
    const list = [...runsF.entries()].map(([id, l]) => ({ id, pts: [l[0].a, ...l.map((f) => f.b)], ys: [l[0].ya, ...l.map((f) => f.yb)] }));
    const done = new Set<number>();
    for (const A of list)
      for (const B of list) {
        if (A.id >= B.id || done.has(A.id) || done.has(B.id)) continue;
        for (const [ea, eb] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
          const ap = ea ? A.pts.slice().reverse() : A.pts.slice(), ay = ea ? A.ys.slice().reverse() : A.ys.slice();
          const bp = eb ? B.pts.slice().reverse() : B.pts.slice(), by = eb ? B.ys.slice().reverse() : B.ys.slice();
          if (Math.hypot(ap[0].x - bp[0].x, ap[0].z - bp[0].z) > 1) continue;
          const dirOf = (l: P2[]) => {
            const q = cutAt(l, l.map(() => 0), Math.min(4, len(l) * 0.5))?.p ?? l[l.length - 1];
            const d = Math.hypot(q.x - l[0].x, q.z - l[0].z) || 1;
            return { x: (q.x - l[0].x) / d, z: (q.z - l[0].z) / d };
          };
          const ua = dirOf(ap), ub = dirOf(bp);
          const theta = Math.acos(Math.max(-1, Math.min(1, ua.x * ub.x + ua.z * ub.z)));
          if (theta < (8 * Math.PI) / 180 || theta > (75 * Math.PI) / 180) continue;
          const t = Math.min(6 / Math.tan(theta / 2), len(ap) * 0.45, len(bp) * 0.45, 22);
          if (t < 2) continue;
          const ac = cutAt(ap, ay, t), bc = cutAt(bp, by, t);
          if (!ac || !bc) continue;
          // (the nose must stay off the streets: its middle point clear of every road's asphalt)
          const C = { x: (ap[0].x + bp[0].x) / 2, z: (ap[0].z + bp[0].z) / 2 };
          const mid = { x: 0.25 * ac.p.x + 0.5 * C.x + 0.25 * bc.p.x, z: 0.25 * ac.p.z + 0.5 * C.z + 0.25 * bc.p.z };
          if (nearRoad(mid.x, mid.z, 0.3)) continue;
          for (const [id, cpts, cys] of [[A.id, ac.pts, ac.ys], [B.id, bc.pts, bc.ys]] as const) {
            for (let i = FENCES.length - 1; i >= 0; i--) if (FENCES[i].run === id) FENCES.splice(i, 1);
            for (let k = 0; k + 1 < cpts.length; k++) FENCES.push({ a: cpts[k], b: cpts[k + 1], ya: cys[k], yb: cys[k + 1], run: id });
          }
          const n = 8, arc: P2[] = [], ys: number[] = [];
          for (let i = 0; i <= n; i++) {
            const s2 = i / n, w0 = (1 - s2) * (1 - s2), w1 = 2 * s2 * (1 - s2), w2 = s2 * s2;
            const p = { x: ac.p.x * w0 + C.x * w1 + bc.p.x * w2, z: ac.p.z * w0 + C.z * w1 + bc.p.z * w2 };
            arc.push(p);
            ys.push(i === 0 ? ac.y : i === n ? bc.y : Math.max(groundY(p.x, p.z), ac.y + (bc.y - ac.y) * s2 - 0.3));
          }
          const run = nextRun++;
          for (let k = 0; k < n; k++) FENCES.push({ a: arc[k], b: arc[k + 1], ya: ys[k], yb: ys[k + 1], run });
          let bx = ua.x + ub.x, bz = ua.z + ub.z;
          const bl = Math.hypot(bx, bz) || 1;
          (bx /= bl), (bz /= bl);
          const fill = [{ x: C.x - bx * 1.5, z: C.z - bz * 1.5 }, ...arc.map((p) => ({ x: p.x + bx * 0.4, z: p.z + bz * 0.4 }))];
          out.push({ deck: null, c: C, tr: bc.p, tf: ac.p, arc, ys, fill });
          done.add(A.id), done.add(B.id);
          break;
        }
      }
  }
  // the ROUND_RAILS wedges: their fence runs (most pieces by an outline) chained end to end (ends < 3.5 m apart),
  // then every corner (a turn of > 25° within ±3 m) cut back and bridged by a curve tangent to both sides, ~5 m radius
  {
    const byRun = new Map<number, Fence[]>();
    for (const f of FENCES) (byRun.get(f.run) ?? byRun.set(f.run, []).get(f.run)!).push(f);
    const mine: { id: number; pts: P2[]; ys: number[] }[] = [];
    const runLen = (l: Fence[]) => l.reduce((a, f) => a + Math.hypot(f.b.x - f.a.x, f.b.z - f.a.z), 0);
    for (const [id, l] of byRun) {
      if (roundRailRun(l)) mine.push({ id, pts: [l[0].a, ...l.map((f) => f.b)], ys: [l[0].ya, ...l.map((f) => f.yb)] });
    }
    // (the 1–3 m bits that bridged the old corners, some doubled, go: the chain below spans their gaps)
    const tiny = [...byRun].filter(([id, l]) => runLen(l) < 4 &&
      [l[0].a, l.at(-1)!.b].some((e) => mine.some((m) => [m.pts[0], m.pts.at(-1)!].some((q) => Math.hypot(q.x - e.x, q.z - e.z) < 3.5))));
    const lines: { pts: P2[]; ys: number[] }[] = [];
    const left = mine.slice();
    while (left.length) {
      const L = left.shift()!;
      const cur = { pts: L.pts.slice(), ys: L.ys.slice() };
      for (let grew = true; grew; ) {
        grew = false;
        for (let i = 0; i < left.length; i++) {
          const M = left[i], a = cur.pts[0], z = cur.pts.at(-1)!, m0 = M.pts[0], m1 = M.pts.at(-1)!;
          const D = (p: P2, q: P2) => Math.hypot(p.x - q.x, p.z - q.z);
          let add: { pts: P2[]; ys: number[]; atEnd: boolean } | null = null;
          if (D(z, m0) < 3.5) add = { pts: M.pts, ys: M.ys, atEnd: true };
          else if (D(z, m1) < 3.5) add = { pts: M.pts.slice().reverse(), ys: M.ys.slice().reverse(), atEnd: true };
          else if (D(a, m1) < 3.5) add = { pts: M.pts, ys: M.ys, atEnd: false };
          else if (D(a, m0) < 3.5) add = { pts: M.pts.slice().reverse(), ys: M.ys.slice().reverse(), atEnd: false };
          if (!add) continue;
          if (add.atEnd) (cur.pts.push(...add.pts.slice(1)), cur.ys.push(...add.ys.slice(1)));
          else (cur.pts.unshift(...add.pts.slice(0, -1)), cur.ys.unshift(...add.ys.slice(0, -1)));
          left.splice(i, 1), (grew = true);
          break;
        }
      }
      lines.push(cur);
    }
    const ids = new Set([...mine.map((m) => m.id), ...tiny.map(([id]) => id)]);
    for (let i = FENCES.length - 1; i >= 0; i--) if (ids.has(FENCES[i].run)) FENCES.splice(i, 1);
    for (const L of lines) {
      const closed = L.pts.length > 3 && Math.hypot(L.pts[0].x - L.pts.at(-1)!.x, L.pts[0].z - L.pts.at(-1)!.z) < 3.5;
      if (closed) (L.pts[L.pts.length - 1] = L.pts[0]), (L.ys[L.ys.length - 1] = L.ys[0]);
      const acc = [0];
      for (let i = 1; i < L.pts.length; i++) acc.push(acc[i - 1] + Math.hypot(L.pts[i].x - L.pts[i - 1].x, L.pts[i].z - L.pts[i - 1].z));
      const total = acc.at(-1)!;
      const at = (d: number) => {
        if (closed) d = ((d % total) + total) % total;
        d = Math.max(0, Math.min(total, d));
        let k = 0;
        while (k < acc.length - 2 && acc[k + 1] < d) k++;
        const u = Math.max(0, Math.min(1, (d - acc[k]) / ((acc[k + 1] - acc[k]) || 1))), a = L.pts[k], b = L.pts[k + 1];
        return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: L.ys[k] + (L.ys[k + 1] - L.ys[k]) * u };
      };
      const turnAt = (d: number) => {
        const p = at(d - 3), q = at(d), r = at(d + 3);
        const a1 = Math.atan2(q.z - p.z, q.x - p.x), a2 = Math.atan2(r.z - q.z, r.x - q.x);
        return Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1)));
      };
      // corners: the sharpest turn of each stretch turning > 25°, sampled every 0.5 m
      const corners: { d: number; turn: number }[] = [];
      for (let d = closed ? 0 : 3; d <= (closed ? total - 0.5 : total - 3); d += 0.5) {
        const t = turnAt(d);
        if (t < (25 * Math.PI) / 180) continue;
        const last = corners.at(-1);
        if (last && d - last.d < 6) { if (t > last.turn) (last.d = d), (last.turn = t); }
        else corners.push({ d, turn: t });
      }
      if (closed && corners.length > 1 && corners[0].d + total - corners.at(-1)!.d < 6) corners.shift();
      // walk the line, swapping each corner's stretch for its curve
      const out: P2[] = [], oy: number[] = [];
      const cuts = corners.map((c, i) => {
        const prev = corners[(i - 1 + corners.length) % corners.length], next = corners[(i + 1) % corners.length];
        const gapB = corners.length > 1 ? (c.d - prev.d + total) % total || total : total, gapA = corners.length > 1 ? (next.d - c.d + total) % total || total : total;
        let t = Math.min(5 * Math.tan(Math.min(c.turn, 2.6) / 2), 18, gapB * 0.45, gapA * 0.45);
        if (!closed) t = Math.min(t, c.d - 0.5, total - c.d - 0.5);
        return { ...c, t };
      });
      const emit = (p: P2, y: number) => {
        const l = out.at(-1);
        if (!l || Math.hypot(l.x - p.x, l.z - p.z) > 0.05) (out.push(p), oy.push(y));
      };
      const curve = (c: (typeof cuts)[number]) => {
        const A = at(c.d - c.t), C = at(c.d), B = at(c.d + c.t), n = 8;
        for (let i = 0; i <= n; i++) {
          const s2 = i / n, w0 = (1 - s2) * (1 - s2), w1 = 2 * s2 * (1 - s2), w2 = s2 * s2;
          const p = { x: A.x * w0 + C.x * w1 + B.x * w2, z: A.z * w0 + C.z * w1 + B.z * w2 };
          emit(p, i === 0 ? A.y : i === n ? B.y : Math.max(groundY(p.x, p.z), A.y + (B.y - A.y) * s2 - 0.3));
        }
      };
      // events along the line (a closed one unrolled to start just after its first corner's curve): the vertices
      // outside every corner's stretch, and each corner's curve where its stretch begins
      const s0 = closed && cuts.length ? cuts[0].d + cuts[0].t : 0, s1 = closed ? s0 + total : total;
      const off = (d: number, c: number) => (closed ? ((((d - c) % total) + total * 1.5) % total) - total / 2 : d - c);
      const ev: { d: number; k?: number; c?: (typeof cuts)[number] }[] = [];
      for (const lap of closed ? [0, 1] : [0])
        for (let k = 0; k < L.pts.length; k++) {
          const d = acc[k] + lap * total;
          if (d >= s0 && d <= s1 && !cuts.some((c) => Math.abs(off(acc[k], c.d)) < c.t)) ev.push({ d, k });
        }
      for (const c of cuts) {
        let d = c.d - c.t;
        while (closed && d < s0) d += total;
        ev.push({ d, c });
      }
      ev.sort((p, q) => p.d - q.d);
      if (closed) { const p0 = at(s0); emit(p0, p0.y); }
      for (const e of ev) if (e.c) curve(e.c); else emit(L.pts[e.k!], L.ys[e.k!]);
      if (closed) { const p0 = at(s0); emit(p0, p0.y); }
      const run = nextRun++;
      for (let k = 0; k + 1 < out.length; k++) FENCES.push({ a: out[k], b: out[k + 1], ya: oy[k], yb: oy[k + 1], run });
    }
  }
  // no way off the island (user 2026-12-20, el Muelle Grande's start: the coast fence stopped at one post and the
  // pier's rail began at another, grass and the sea between them): two free ends of fences / deck rails < 15 m apart
  // with no street between them are joined by one curve, leaving each along its own line (a cubic), a fence run
  type End = { p: P2; d: P2; y: number; li?: number };
  const freeEnds: End[] = [];
  const endOf = (l: P2[], ys: number[], atStart: boolean): End => {
    const p = atStart ? l[0] : l[l.length - 1], q = atStart ? l[Math.min(2, l.length - 1)] : l[Math.max(0, l.length - 3)];
    const d = Math.hypot(p.x - q.x, p.z - q.z) || 1;
    return { p, d: { x: (p.x - q.x) / d, z: (p.z - q.z) / d }, y: atStart ? ys[0] : ys[ys.length - 1] };
  };
  const runs = new Map<number, Fence[]>();
  for (const f of FENCES) (runs.get(f.run) ?? runs.set(f.run, []).get(f.run)!).push(f);
  const lines: { pts: P2[]; ys: number[] }[] = [];
  for (const l of runs.values()) lines.push({ pts: [l[0].a, ...l.map((f) => f.b)], ys: [l[0].ya, ...l.map((f) => f.yb)] });
  for (const r of DECKS) for (const rl of deckRails(r)) if (rl.side !== 0 && rl.pts.length > 1) lines.push({ pts: rl.pts, ys: rl.ys });
  lines.forEach((l, li) => {
    for (const atStart of [true, false]) {
      const e = endOf(l.pts, l.ys, atStart);
      // free: no other line passes within 1.5 m
      const met = lines.some((o, oi) => oi !== li && o.pts.some((q, k) => k + 1 < o.pts.length && segDist(e.p, q, o.pts[k + 1]).d < 1.5));
      // (the beaches' ways in stay open)
      if (!met && ALL_GATES.every((g) => Math.hypot(e.p.x - g.edge.x, e.p.z - g.edge.z) > g.open + 4)) freeEnds.push({ ...e, li });
    }
  });
  const usedE = new Set<End>();
  for (const a of freeEnds) {
    if (usedE.has(a)) continue;
    let best: { b: End; d: number } | null = null;
    for (const b of freeEnds) {
      if (b === a || usedE.has(b)) continue;
      const d = Math.hypot(b.p.x - a.p.x, b.p.z - a.p.z);
      if (d > 15 || d < 0.5 || (best && d > best.d)) continue;
      // no street between (sampled along the joining line, a little inside the asphalt's edges)
      let clear = true;
      for (let i = 1; i < 10 && clear; i++) {
        const t = i / 10;
        if (nearRoad(a.p.x + (b.p.x - a.p.x) * t, a.p.z + (b.p.z - a.p.z) * t, -0.8)) clear = false;
      }
      if (clear) best = { b, d };
    }
    if (!best) continue;
    const b = best.b, k = best.d / 3;
    usedE.add(a), usedE.add(b);
    const c1 = { x: a.p.x + a.d.x * k, z: a.p.z + a.d.z * k }, c2 = { x: b.p.x + b.d.x * k, z: b.p.z + b.d.z * k };
    const n = Math.max(2, Math.min(8, Math.ceil(best.d / 2)));
    const pts: P2[] = [], ys: number[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      const p = { x: u * u * u * a.p.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.p.x, z: u * u * u * a.p.z + 3 * u * u * t * c1.z + 3 * u * t * t * c2.z + t * t * t * b.p.z };
      pts.push(p);
      ys.push(i === 0 ? a.y : i === n ? b.y : Math.max(groundY(p.x, p.z), a.y + (b.y - a.y) * t - 0.3));
    }
    const run = nextRun++;
    for (let i = 0; i < n; i++) FENCES.push({ a: pts[i], b: pts[i + 1], ya: ys[i], yb: ys[i + 1], run });
  }
  // a free end left with no partner but another fence / rail passing within 5 m (two fences met where a pier's rail
  // started; the corner's curve took one, the other stopped 2 m short of it, el mirador del Faro): one straight piece
  // to the nearest point of that line
  for (const a of freeEnds) {
    if (usedE.has(a)) continue;
    let best: { q: P2; d: number; y: number } | null = null;
    for (const o of lines)
      for (let k = 0; k + 1 < o.pts.length; k++) {
        if (o === lines[a.li!]) break; // (not back onto its own line)
        const sd = segDist(a.p, o.pts[k], o.pts[k + 1]);
        if (sd.d < 0.3 || sd.d > 5 || (best && sd.d > best.d)) continue;
        const t = sd.t, q = { x: o.pts[k].x + (o.pts[k + 1].x - o.pts[k].x) * t, z: o.pts[k].z + (o.pts[k + 1].z - o.pts[k].z) * t };
        let clear = true;
        for (let i = 1; i < 6 && clear; i++) if (nearRoad(a.p.x + (q.x - a.p.x) * (i / 6), a.p.z + (q.z - a.p.z) * (i / 6), -0.8)) clear = false;
        if (clear) best = { q, d: sd.d, y: o.ys[k] + (o.ys[k + 1] - o.ys[k]) * t };
      }
    if (!best) continue;
    usedE.add(a);
    FENCES.push({ a: a.p, b: best.q, ya: a.y, yb: best.y, run: nextRun++ });
  }
  return out;
})();
if (BAKE_RECORD)
  Object.assign(BAKE_RECORD.meta, JSON.parse(JSON.stringify({
    fences: FENCES,
    joins: { rails: DECKS.map((r) => deckRails(r)), list: BRIDGE_JOINS.map((j) => ({ ...j, deck: j.deck ? ROADS.indexOf(j.deck) : -1 })) },
  })));

export const WALLS: Wall[] = (() => {
  const out: Wall[] = [];
  // fences: consecutive pieces of the same run become one wall
  const runs = new Map<number, Fence[]>();
  for (const f of FENCES) {
    let l = runs.get(f.run);
    if (!l) runs.set(f.run, (l = []));
    l.push(f);
  }
  runs.forEach((l) => out.push({ pts: [l[0].a, ...l.map((f) => f.b)], ys: [l[0].ya, ...l.map((f) => f.yb)], h: 1.6, show: l.map(() => false), kind: 'fence' }));
  // deck rails (and the piers' ends)
  for (const r of DECKS) for (const rl of deckRails(r)) out.push({ pts: rl.pts, ys: rl.ys, h: 1.4, show: rl.pts.slice(1).map(() => false), kind: 'rail' });
  // the towns' blocks: each outline loop is one tall wall (the houses are drawn on it)
  for (const m of MASSES)
    for (const l of m.loops) {
      // reversed: the collider's triangles face away from the material (a trimesh only stops you from its front)
      const pts = [l[0], ...l.slice().reverse()];
      out.push({ pts, ys: pts.map((p) => groundY(p.x, p.z)), h: 40, show: pts.slice(1).map(() => false), kind: 'mass' });
    }
  // the planted wedges: their outline, facing out like the blocks
  for (const l of PLANTERS) {
    const pts = [l[0], ...l.slice().reverse()];
    out.push({ pts, ys: pts.map((p) => groundY(p.x, p.z)), h: 3, show: pts.slice(1).map(() => false), kind: 'island' });
  }
  // the glorietas' islands: a ring of wall facing out (counter-clockwise, reversed like the blocks)
  for (const isl of ISLANDS) {
    if (isl.drive) continue;
    const n = Math.max(16, Math.round((isl.r * 2 * Math.PI) / 2.5));
    const l = Array.from({ length: n }, (_, k) => ({ x: isl.c.x + Math.cos((k / n) * Math.PI * 2) * isl.r, z: isl.c.z + Math.sin((k / n) * Math.PI * 2) * isl.r }));
    const pts = [l[0], ...l.slice().reverse()];
    out.push({ pts, ys: pts.map((p) => groundY(p.x, p.z)), h: 3, show: pts.slice(1).map(() => false), kind: 'island' });
  }
  return out;
})();

/** A fence's or rail's free end (2026-12-20, map audit stage 3: they just stopped): the end piece drawn there turns
 *  the beam down into the ground, away from the road, and stands a stout post with a reflector on the end. `d` is
 *  the way out of the run, already turned off the road; `len` how far the beam runs down (0: only the post, where
 *  the way on is a lane). Decoration only: the colliders end where the run ends. */
export interface BarrierEnd { x: number; z: number; y: number; dx: number; dz: number; len: number; top: number; kind: 'fence' | 'rail'; /** a wood pier railing's end: a stout post (town.ts) */ wood?: boolean }
export const BARRIER_ENDS: BarrierEnd[] = (() => {
  if (BAKE?.meta.barrierEnds) return BAKE.meta.barrierEnds as BarrierEnd[];
  const runs = WALLS.filter((w) => (w.kind === 'fence' || w.kind === 'rail') && w.pts.length >= 2);
  const out: BarrierEnd[] = [];
  const segD = (p: P2, a: P2, b: P2) => segDist(p, a, b).d;
  runs.forEach((w, wi) => {
    const n = w.pts.length;
    for (const atStart of [true, false]) {
      const e = atStart ? w.pts[0] : w.pts[n - 1], prev = atStart ? w.pts[1] : w.pts[n - 2];
      const y = atStart ? w.ys[0] : w.ys[n - 1];
      const met = runs.some((o, oi) => oi !== wi && o.pts.some((p, k) => (k + 1 < o.pts.length ? segD(e, p, o.pts[k + 1]) < 1.5 : Math.hypot(p.x - e.x, p.z - e.z) < 1.5)));
      // (nor at el Túnel's mouths: the fence ends against the portal's pier)
      const atMouth = COVERS.some((c) => c.kind === 'tunnel' && [c.pts[0], c.pts[c.pts.length - 1]].some((m) => Math.hypot(m.x - e.x, m.z - e.z) < c.hw + 4));
      if (met || atMouth || inDepot(e, 3)) continue;
      let l = Math.hypot(e.x - prev.x, e.z - prev.z) || 1, dx = (e.x - prev.x) / l, dz = (e.z - prev.z) / l;
      // turned 20° off the nearest road (its side of the run)
      const nx = -dz, nz = dx;
      let side = 0;
      for (const s of [-1, 1]) if (nearRoad(e.x + nx * s * 2, e.z + nz * s * 2, 0)) side -= s;
      const c = Math.cos(0.35), sn = Math.sin(0.35) * Math.sign(side);
      [dx, dz] = [dx * c + nx * sn, dz * c + nz * sn];
      l = Math.hypot(dx, dz);
      (dx /= l), (dz /= l);
      // the beam runs down 2.4 m unless that's on a street
      let len = 2.4;
      while (len > 0 && nearRoad(e.x + dx * len, e.z + dz * len, 0.2)) len -= 0.6;
      out.push({ x: e.x, z: e.z, y, dx, dz, len: Math.max(0, len), top: w.kind === 'fence' ? 0.85 : 1.1, kind: w.kind as 'fence' | 'rail' });
    }
  });
  return out;
})();
if (BAKE_RECORD) BAKE_RECORD.meta.barrierEnds = JSON.parse(JSON.stringify(BARRIER_ENDS));

/** Is (x, z) inside the spot's zone (pad plus the street in front)? */
export function inZone(s: SpotDef, x: number, z: number, margin = 0.8): boolean {
  const q = s.zone, dx = x - q.x, dz = z - q.z;
  const c = Math.cos(q.yaw), sn = Math.sin(q.yaw);
  const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
  return Math.abs(lx) < q.w / 2 + margin && Math.abs(lz) < q.d / 2 + margin;
}

function crateStack(x: number, z: number, layers: number): PropDef[] {
  const out: PropDef[] = [];
  const s = 1.05;
  for (let l = 0; l < layers; l++) {
    const n = layers - l;
    for (let i = 0; i < n; i++) out.push({ kind: 'crate', x: x + (i - (n - 1) / 2) * s, y: 0.5 + l * 1.0, z });
  }
  return out;
}

/** The traffic lights' shared cycle (s): green, then amber, then red (decoration for now: the traffic doesn't obey). */
export const LIGHT_CYCLE = 24;
export function lightState(t: number, phase: number): 'green' | 'amber' | 'red' {
  const u = (((t + phase) % LIGHT_CYCLE) + LIGHT_CYCLE) % LIGHT_CYCLE;
  return u < 9.5 ? 'green' : u < 12 ? 'amber' : 'red';
}

/** Things on the streets to knock over (user 2026-12-20: "semáforos en lugares aleatorios y más lámparas, quizás cajas o
 *  más cositas que destruir"): lamps along the town streets (the loops had them already), traffic lights at some
 *  crossings, crates / barrels / cones at the back corners of the zone pads. Own seed: nothing else moves. */
export const PROP_SIZE = {
  cone: { r: 0.32, h: 0.8, mass: 4 },
  crate: { s: 1.0, mass: 35 },
  barrel: { r: 0.5, h: 1.2, mass: 50 },
  lamp: { r: 0.12, h: 5, mass: 30 },
  light: { r: 0.14, h: 4.4, mass: 60 },
  bench: { w: 1.8, h: 0.9, d: 0.62, mass: 40 },
  bin: { r: 0.3, h: 0.95, mass: 12 },
  bollard: { r: 0.13, h: 0.9, mass: 25 },
  // the knockable dress (2026-12-21, user: "choca y no se mueven"; their plan: a few models reused everywhere, drawn
  // instanced): a street cart, a table under a parasol, a planter pot, a cooler. Drawn 1.35× life size (view.ts
  // knockParts); the sizes here are the drawn ones (the cart's body box, the table + stools, the pot)
  cart: { w: 2.6, h: 1.6, d: 1.35, mass: 90 },
  table: { r: 1.05, h: 1.05, mass: 30 },
  pot: { r: 1.0, h: 0.95, mass: 90 },
  cooler: { w: 0.9, h: 0.6, d: 0.56, mass: 15 },
  // Playa La Siesta (2026-12-22): a wood lounger with a striped pad, a beach parasol stuck in the sand (its pole: the
  // canopy is over the van's roof)
  lounger: { w: 0.95, h: 0.55, d: 2.55, mass: 18 },
  parasol: { r: 0.2, h: 3.1, mass: 8 },
};
/** How far round a prop's middle it reaches (near-miss tips, arming). */
export function propRadius(kind: PropDef['kind']): number {
  switch (kind) {
    case 'crate': return 0.6;
    case 'bench': return PROP_SIZE.bench.w / 2;
    case 'cart': return PROP_SIZE.cart.w / 2;
    case 'cooler': return PROP_SIZE.cooler.w / 2;
    case 'lounger': return PROP_SIZE.lounger.d / 2;
    case 'cone': return PROP_SIZE.cone.r;
    default: return (PROP_SIZE[kind] as { r: number }).r;
  }
}

/** Palms planted on the sidewalks (solid trunks; drawn by town.ts). Filled with STREET_PROPS. */
export const STREET_TREES: BlockDef[] = [];
const STREET_PROPS: PropDef[] = (() => {
  const rnd = rng(2026);
  const out: PropDef[] = [];
  const near = new Map<number, P2[]>(); // 8 m buckets, to keep things apart
  const bkey = (x: number, z: number) => Math.floor(x / 8) * 100000 + Math.floor(z / 8);
  const crowded = (x: number, z: number, d: number) => {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const q of near.get(bkey(x + i * 8, z + j * 8)) ?? []) if (Math.hypot(q.x - x, q.z - z) < d) return true;
    return false;
  };
  const mark = (x: number, z: number) => {
    const k = bkey(x, z);
    if (!near.has(k)) near.set(k, []);
    near.get(k)!.push({ x, z });
  };
  for (const l of CITY.lamps) mark(l.x, l.z);
  const onPad = (x: number, z: number, m: number) => SPOTS.some((s) => Math.abs(s.zone.x - x) < 40 && Math.abs(s.zone.z - z) < 40 && inZone(s, x, z, m));
  // the zone pads: one road's sidewalk is another one's front door; also never on a deck or in the water
  const ok = (x: number, z: number, r: RoadDef, gap: number) =>
    !nearRoad(x, z, 1.2, r) && !nearRoad(x, z, 0.2) /* (its own road too: another stretch of it at a bend) */ && !onPad(x, z, 1.5) && !crowded(x, z, gap) && landDist(x, z) > 2 && deckY(x, z) === null;
  // ---- traffic lights: ~1 crossing in 6 (town streets only, 3 or 4 ways), on the right corner of each way in ----
  GRAPH.nodes.forEach((n, ni) => {
    const es = GRAPH.adj[ni].map((e) => GRAPH.edges[e]);
    // (none on the loops, the big avenues along the shore: user 2026-12-20)
    if (es.length < 3 || es.some((e) => e.r.deck || e.r.kind === 'highway' || e.r.kind === 'loop' || e.r.closed)) return;
    if (rnd() > 0.16) return;
    let wide = 0;
    for (const e of es) wide = Math.max(wide, e.r.w);
    const base = rnd() * 40;
    es.forEach((e, k) => {
      const pts = e.a === ni ? e.pts : e.pts.slice().reverse();
      // a point ~ (widest road)/2 + 2.5 m up this way, then to its right as you drive in (toward the node)
      let acc = 0, at: { p: P2; fx: number; fz: number } | null = null;
      const want = wide / 2 + 2.5;
      for (let i = 0; i + 1 < pts.length && !at; i++) {
        const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        if (acc + l >= want) {
          const t = (want - acc) / l;
          at = { p: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, fx: (b.x - a.x) / l, fz: (b.z - a.z) / l };
        }
        acc += l;
      }
      if (!at) return;
      // driving in = -f; its right (+x of the van's frame is left, so right = (-dz, dx) of the way in) is (f.z, -f.x)
      const dx = -at.fx, dz = -at.fz, rx = -dz, rz = dx, o = e.r.w / 2 + 0.7;
      const x = at.p.x + rx * o, z = at.p.z + rz * o;
      if (!ok(x, z, e.r, 3)) return;
      mark(x, z);
      // (ways at right angles take turns: the odd ones run half a cycle late)
      out.push({ kind: 'light', x, z, y: 0, yaw: Math.atan2(-dx, -dz), phase: base + (k % 2) * (LIGHT_CYCLE / 2) });
    });
  });
  // ---- lamps along the town streets, alternating sides, ~84 m apart (fewer: every prop is its own mesh for now) ----
  for (const r of ROADS) {
    if (r.kind !== 'town' || r.closed || r.deck || r.floor || /Plaza/.test(r.name)) continue; // (none in la Plaza Comercial, user; nor on el paseo del Parque)
    let side = rnd() < 0.5 ? 1 : -1;
    for (let k = 12; k < r.dense.length - 12; k += 42) {
      const a = r.dense[k], b = r.dense[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      side = -side;
      const x = a.x + nx * side * (r.w / 2 + 0.5), z = a.z + nz * side * (r.w / 2 + 0.5);
      if (!ok(x, z, r, 14)) continue;
      mark(x, z);
      out.push({ kind: 'lamp', x, z, y: 0 });
    }
  }
  // ---- clutter at the back corners of the zone pads beside streets: crates, barrels, a cone or two ----
  for (const s of SPOTS) {
    const q = s.zone;
    if (q.d <= 14 || q.d > 30 || rnd() < 0.35) continue; // (pads beside streets only: not the plazas in the parks)
    if (s.ctx) continue; // (nor in el Estadio's gates, on the piers, in the parks)
    const c = Math.cos(q.yaw), sn = Math.sin(q.yaw);
    const corner = rnd() < 0.5 ? -1 : 1;
    const lx = corner * (q.w / 2 - 2), lz = q.d / 2 - 2; // local (x along, z away from the street)
    const cx = q.x + lx * c + lz * sn, cz = q.z - lx * sn + lz * c;
    if (landDist(cx, cz) < 2) continue;
    const pick = 0.5; // (user 2026-12-20: no crates or cones, barrels only)
    if (pick < 0.45) {
      // a little stack of crates
      out.push({ kind: 'crate', x: cx, z: cz, y: 0.5 }, { kind: 'crate', x: cx - c * 1.05 * corner, z: cz + sn * 1.05 * corner, y: 0.5 });
      if (rnd() < 0.6) out.push({ kind: 'crate', x: cx - c * 0.52 * corner, z: cz + sn * 0.52 * corner, y: 1.5 });
    } else if (pick < 0.9) {
      // barrels in a row
      // (never on a lane: a pad's back corner can reach another street or a retorno, map audit 2026-12-20)
      for (let i = 0; i < 3; i++) {
        const x = cx - c * 1.1 * i * corner, z = cz + sn * 1.1 * i * corner;
        if (!nearRoad(x, z, 0.8)) out.push({ kind: 'barrel', x, z, y: 0.6 });
      }
    } else {
      // cones along the pad's back
      for (let i = 0; i < 4; i++) out.push({ kind: 'cone', x: cx - c * 1.6 * i * corner, z: cz + sn * 1.6 * i * corner, y: 0.4 });
    }
  }
  // ---- 2026-12-20 (stage 3 phase 4): street furniture and palms; their own random stream, so the lamps and lights
  // above stay where they were ----
  const rf = rng(2027);
  const nodeNear = (x: number, z: number, d: number) => GRAPH.nodes.some((n) => Math.abs(n.x - x) < d && Math.abs(n.z - z) < d && Math.hypot(n.x - x, n.z - z) < d);
  for (const r of ROADS) {
    if (r.kind !== 'town' || r.closed || r.deck || sidewalkOf(r) < 2 || /Plaza/.test(r.name)) continue;
    const malecon = r.name.includes('el Malecón');
    let side = rf() < 0.5 ? 1 : -1;
    // palms along el Malecón's sidewalks (the test street of the look): every ~26 m, alternating
    if (malecon)
      for (let k = 8; k < r.dense.length - 8; k += 13) {
        const a = r.dense[k], b = r.dense[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
        side = -side;
        const o = r.w / 2 + 1.0, x = a.x + nx * side * o, z = a.z + nz * side * o;
        if (nodeNear(x, z, 11) || !ok(x, z, r, 7)) continue;
        mark(x, z);
        STREET_TREES.push({ kind: 'block', look: 'palm', x, z, w: 1, d: 1, h: 6 + rf() * 3, color: 0 });
      }
    // a bench facing the street with a bin beside it, every ~70 m
    for (let k = 20; k < r.dense.length - 20; k += 35) {
      if (rf() < 0.35) continue;
      const a = r.dense[k], b = r.dense[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const tx = (b.x - a.x) / l, tz = (b.z - a.z) / l, nx = -tz, nz = tx;
      side = -side;
      const o = r.w / 2 + 1.35, x = a.x + nx * side * o, z = a.z + nz * side * o;
      if (nodeNear(x, z, 12) || !ok(x, z, r, 5)) continue;
      const bx = x + tx * 1.7, bz = z + tz * 1.7;
      if (!ok(bx, bz, r, 1)) continue;
      mark(x, z);
      mark(bx, bz);
      // (its front, local +z, looks at the street: toward -side·n)
      out.push({ kind: 'bench', x, z, y: PROP_SIZE.bench.h / 2, yaw: Math.atan2(-nx * side, -nz * side) });
      out.push({ kind: 'bin', x: bx, z: bz, y: PROP_SIZE.bin.h / 2 });
    }
  }
  // the parks' benches, bins and lamps (park.ts lays them out; lanterns on the plazas)
  for (const q of PARKS.flatMap((k) => k.props)) {
    if (onPad(q.x, q.z, 1)) continue;
    mark(q.x, q.z);
    out.push(q.kind === 'lamp' ? { kind: 'lamp', x: q.x, z: q.z, y: 0, style: q.lantern ? 'lantern' : undefined } : { kind: q.kind, x: q.x, z: q.z, y: PROP_SIZE[q.kind].h / 2, yaw: q.yaw });
  }
  // bollards at the street corners of the zone pads beside streets
  for (const s of SPOTS) {
    const q = s.zone;
    if (q.d <= 14 || q.d > 30) continue;
    const c = Math.cos(q.yaw), sn = Math.sin(q.yaw);
    for (const e of [-1, 1]) {
      const lx = e * (q.w / 2 + 0.5), lz = -q.d / 2 + 0.6;
      const x = q.x + lx * c + lz * sn, z = q.z - lx * sn + lz * c;
      if (landDist(x, z) < 2 || nearRoad(x, z, 0.2) || crowded(x, z, 1)) continue;
      out.push({ kind: 'bollard', x, z, y: PROP_SIZE.bollard.h / 2 });
    }
  }
  return out;
})();

// ---- el Faro's and el Mirador's tops (2026-12-20, user: "arriba ponle más cositas… unas bancas, algún puesto") ----
export interface LookoutItem { kind: 'telescope' | 'stall' | 'table' | 'planter' | 'bed' | 'string' | 'balloons' | 'shrubs'; x: number; y: number; z: number; yaw: number; v: number; to?: { x: number; y: number; z: number }; /** a knockable street prop now (2026-12-21): kept here for the layout, drawn by view.ts */ prop?: boolean }
/** What the view draws on both tops (game/lookouts.ts): coin telescopes, stalls (v 0 cocos, 1 elotes, 2 aguas frescas),
 *  tables with parasols, planters, a flower bed (v = its radius), strings of papel picado (v 0) or bulbs (v 1) from
 *  (x, y, z) to `to` (v 2: papel picado on two poles), balloons tied to a rail post; stalls v 3–6 are carts (globos,
 *  raspados, paletas, algodones; elotes v 1 too). The piers (2026-12-20, user: "bancos, puestos ambulantes, globos y
 *  más amigable") get them as well. Drawn 1.35× life size (life size read as toys from the van). The solid ones also get a hidden block here; benches,
 *  bins and lamps are street props (knockable, fixed until the van is near). Live: cheap, after the baked city. */
export const LOOKOUT_DRESS: LookoutItem[] = [];
(() => {
  const SOLID: Partial<Record<LookoutItem['kind'], [number, number, number]>> = { telescope: [1.1, 1.1, 2], stall: [4.6, 3.3, 3.5], table: [1.6, 1.6, 1.1], planter: [2, 2, 1.1] };
  const blocks0 = BLOCKS.slice();
  const clear = (x: number, z: number, m: number) =>
    !SPOTS.some((s) => inZone(s, x, z, m)) && !blocks0.some((b) => Math.hypot(b.x - x, b.z - z) < Math.max(b.w, b.d) / 2 + m) &&
    !LOOKOUT_DRESS.some((q) => Math.hypot(q.x - x, q.z - z) < m + 1);
  const item = (kind: LookoutItem['kind'], x: number, z: number, yaw: number, v = 0, onDeck = false) => {
    if (!onDeck && (nearRoad(x, z, 1.6) || !clear(x, z, 1.2))) return false;
    const y = surfaceY(x, z);
    // the carts, the tables and the planters are knockable props (2026-12-21); big stalls and telescopes stay solid
    const pk = kind === 'stall' && v !== 0 && v !== 2 ? 'cart' : kind === 'table' ? 'table' : kind === 'planter' ? 'pot' : null;
    LOOKOUT_DRESS.push({ kind, x, y, z, yaw, v, prop: !!pk });
    if (pk) {
      STREET_PROPS.push({ kind: pk, x, z, y: PROP_SIZE[pk].h / 2, yaw, tint: v + LOOKOUT_DRESS.length });
      return true;
    }
    const s = SOLID[kind];
    if (s) BLOCKS.push({ kind: 'block', look: 'hidden', x, z, y: y - 0.3, w: s[0], d: s[1], h: s[2] + 0.3, yaw, color: 0xffffff });
    return true;
  };
  const prop = (kind: 'bench' | 'bin' | 'lamp', x: number, z: number, yaw = 0, onDeck = false) => {
    if (!onDeck && (nearRoad(x, z, 1.4) || !clear(x, z, 0.8))) return;
    STREET_PROPS.push({ kind, x, z, y: kind === 'lamp' ? 0 : PROP_SIZE[kind].h / 2, yaw });
  };
  /** A point at angle a (from the direction n, turning toward p) and radius r round c; yaw facing out. */
  const polar = (c: P2, nx: number, nz: number, a: number, r: number) => {
    const dx = nx * Math.cos(a) - nz * Math.sin(a), dz = nz * Math.cos(a) + nx * Math.sin(a);
    return { x: c.x + dx * r, z: c.z + dz * r, out: Math.atan2(dx, dz), inn: Math.atan2(-dx, -dz) };
  };
  const D = Math.PI / 180;
  // el Faro: n = away from the climb (the zone, then the wood deck over the sea); the keeper's house at +90°
  {
    const c = FARO_TOP, st = roadNamed('la calle del Faro').dense[0], l = Math.hypot(c.x - st.x, c.z - st.z);
    const nx = (c.x - st.x) / l, nz = (c.z - st.z) / l, P = (a: number, r: number) => polar(c, nx, nz, a * D, r);
    LOOKOUT_DRESS.push({ kind: 'bed', x: c.x, y: surfaceY(c.x + 7, c.z), z: c.z, yaw: 0, v: 6.6 });
    // the cocos stand across from the house, facing the lighthouse, two tables between
    { const q = P(-95, 14); item('stall', q.x, q.z, q.inn, 0); }
    for (const a of [-120, -70]) { const q = P(a, 10); item('table', q.x, q.z, 0); }
    for (const a of [180, 150, -150]) { const q = P(a, 8.6); prop('bench', q.x, q.z, q.out); }
    { const q = P(165, 9.5); prop('bin', q.x, q.z); }
    for (const a of [100, 150, 210, 255]) { const q = P(a, 20); prop('lamp', q.x, q.z); }
    for (const a of [125, 235]) { const q = P(a, 19.5); item('planter', q.x, q.z, 0, 0); }
    // el mirador del Faro (the wood deck out over the sea, FARO_R … FARO_R + 34, 26 wide): telescopes and benches at
    // its end looking out, benches along its sides, an elotes cart, two lamps
    const px = -nz, pz = nx, at = (d: number, s: number) => ({ x: c.x + nx * d + px * s, z: c.z + nz * d + pz * s });
    const out = Math.atan2(nx, nz), E = FARO_R + 34;
    for (const s of [-6, 0, 6]) { const q = at(E - 1.4, s); item('telescope', q.x, q.z, out, 0, true); }
    for (const s of [-10.5, -3, 3, 10.5]) { const q = at(E - 2.4, s); prop('bench', q.x, q.z, out, true); }
    for (const sd of [-1, 1])
      for (const d of [FARO_R + 14, FARO_R + 24]) { const q = at(d, sd * 11.9); prop('bench', q.x, q.z, Math.atan2(px * sd, pz * sd), true); }
    { const q = at(FARO_R + 19, 11.9); prop('bin', q.x, q.z, 0, true); }
    { const q = at(FARO_R + 19, -10.6); item('stall', q.x, q.z, Math.atan2(px, pz), 1, true); }
    for (const sd of [-1, 1]) { const q = at(E - 1.2, sd * 12.2); prop('lamp', q.x, q.z, 0, true); }
    // a string of bulbs between them, and papel picado from the cocos stand to the lighthouse's foot
    { const a = at(E - 1.2, -12.2), b = at(E - 1.2, 12.2), y = surfaceY(a.x, a.z) + 4.3; LOOKOUT_DRESS.push({ kind: 'string', x: a.x, y, z: a.z, yaw: 0, v: 1, to: { x: b.x, y, z: b.z } }); }
    {
      const st0 = LOOKOUT_DRESS.find((q) => q.kind === 'stall' && q.v === 0);
      if (st0) for (const a of [-80, -110]) { const q = P(a, 3.7); LOOKOUT_DRESS.push({ kind: 'string', x: st0.x, y: st0.y + 3.4, z: st0.z, yaw: 0, v: 0, to: { x: q.x, y: surfaceY(q.x, q.z) + 7, z: q.z } }); }
    }
  }
  // el Mirador: n = toward the far side of the ring (the zone, the ¡SÍ CABE! letters); la Subida comes in at 180°
  {
    const c = MIRADOR_TOP, ring = roadNamed('la glorieta del Mirador'), s = roadNamed('la Subida').dense.at(-1)!;
    let fi = 0;
    ring.dense.forEach((p, i) => Math.hypot(p.x - s.x, p.z - s.z) > Math.hypot(ring.dense[fi].x - s.x, ring.dense[fi].z - s.z) && (fi = i));
    const f = ring.dense[fi], l = Math.hypot(f.x - c.x, f.z - c.z), nx = (f.x - c.x) / l, nz = (f.z - c.z) / l;
    const P = (a: number, r: number) => polar(c, nx, nz, a * D, r);
    // a ring of benches round the kiosk looking out, a bin by every other one
    [35, 102, 160, -35, -102, -160].forEach((a, i) => {
      const q = P(a, 13.5);
      prop('bench', q.x, q.z, q.out);
      if (i % 2 === 0) { const b = P(a + 6, 13.6); prop('bin', b.x, b.z); }
    });
    // coin telescopes by the rim on the sea side, past the letters
    for (const a of [-52, -34, 34, 52]) { const q = P(a, 29.5); item('telescope', q.x, q.z, q.out); }
    // two stalls toward la Subida (aguas frescas, elotes), tables with parasols between them
    { const q = P(148, 25); item('stall', q.x, q.z, q.inn, 2); }
    { const q = P(-148, 25); item('stall', q.x, q.z, q.inn, 1); }
    for (const a of [168, -168, 138, -138]) { const q = P(a, 19); item('table', q.x, q.z, 0); }
    for (const a of [70, 110, -70, -110]) { const q = P(a, 31); prop('lamp', q.x, q.z); }
    for (const a of [88, -88, 125, -125, 165, -165, 15, -15]) { const q = P(a, 31.5); item('planter', q.x, q.z, 0, Math.abs(a) > 120 ? 0 : 1); }
    // a flower bed round each jacaranda; papel picado from the lookout's deck to them and across between the stalls
    const y0 = surfaceY(c.x, c.z);
    for (const a of [1.25, -1.25, 2.3, -2.3]) {
      const q = P(a / D, 17);
      LOOKOUT_DRESS.push({ kind: 'bed', x: q.x, y: surfaceY(q.x, q.z), z: q.z, yaw: 0, v: 1.7 });
      const k = P(a / D, 6.4);
      LOOKOUT_DRESS.push({ kind: 'string', x: k.x, y: y0 + 6.3, z: k.z, yaw: 0, v: 0, to: { x: q.x, y: y0 + 4.2, z: q.z } });
    }
    const sts = LOOKOUT_DRESS.filter((q) => q.kind === 'stall' && Math.hypot(q.x - c.x, q.z - c.z) < MIRADOR_R);
    if (sts.length === 2) LOOKOUT_DRESS.push({ kind: 'string', x: sts[0].x, y: sts[0].y + 3.5, z: sts[0].z, yaw: 0, v: 0, to: { x: sts[1].x, y: sts[1].y + 3.5, z: sts[1].z } });
  }
  // the wood piers: every ~14 m, alternating sides, against the rail: a cart (narrow: the lane stays clear on the 14 m
  // piers; the big stalls only on the 20 m ones), a bench looking out to sea (a bin by some), a planter; balloons tied
  // to the rail across from them, papel picado across the pier on two poles every third stop, a lamp now and then.
  // Nothing within 4 m of a zone, the way on (14 m: el Muelle Alegría's sign) or the closed end.
  let cart = 0;
  for (const r of ROADS) {
    if (!r.deck?.wood || r.name === 'el mirador del Faro') continue;
    const pts = r.dense, n = pts.length, hw = r.w / 2, wide = r.w >= 18;
    let k0 = 0;
    while (k0 < n - 1 && deckOnRoad(r, k0)) k0++;
    const acc = [0];
    for (let i = 1; i < n; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    const frame = (d: number) => {
      let k = 1;
      while (k < n - 1 && acc[k] < d) k++;
      const a = pts[k - 1], b = pts[k], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, u = Math.max(0, Math.min(1, (d - acc[k - 1]) / l));
      const tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
      return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, nx: tz, nz: -tx, tx, tz };
    };
    const side = (f: ReturnType<typeof frame>, sd: number, o: number) => ({ x: f.x + f.nx * sd * o, z: f.z + f.nz * sd * o });
    // el Malecón de la Bahía (40 m): an avenue of things down its middle too (user 2026-12-21: "más puestos en la parte
    // de en medio, que se vea más vivo"), 8 m wide, lanes either side to drive; carts, parasol tables, pots and flower
    // beds, a pair of lanterns and papel picado across every few
    if (r.name === 'el Malecón de la Bahía') {
      const cl = (x: number, z: number) => !SPOTS.some((sp) => inZone(sp, x, z, 4)) && !nearRoad(x, z, 6, r);
      for (let d = 16, m = 0; d < acc[n - 1] - 16; d += 11, m++) {
        let k = 1;
        while (k < n - 1 && acc[k] < d) k++;
        const a = pts[k - 1], b = pts[k], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
        const c = { x: a.x + tx * (d - acc[k - 1]), z: a.z + tz * (d - acc[k - 1]) }, nx = tz, nz = -tx, yaw = Math.atan2(tx, tz);
        const P = (o: number, f = 0) => ({ x: c.x + nx * o + tx * f, z: c.z + nz * o + tz * f });
        const what = m % 4;
        const put = (kind: 'cart' | 'table' | 'pot' | 'cooler' | 'bench', q: P2, yw: number) => cl(q.x, q.z) && STREET_PROPS.push({ kind, x: q.x, z: q.z, y: PROP_SIZE[kind].h / 2, yaw: yw, tint: m * 3 + (kind === 'cart' ? 1 : 0) });
        if (what === 0) (put('cart', P(-2.4), yaw + Math.PI / 2), put('cart', P(2.4), yaw - Math.PI / 2), put('cooler', P(0, 2.5), yaw));
        else if (what === 1) for (const [o, f] of [[-2.6, -2], [2.6, -2], [0, 2.4]]) put('table', P(o, f), 0);
        else if (what === 2) {
          const q = P(0);
          if (cl(q.x, q.z)) LOOKOUT_DRESS.push({ kind: 'bed', x: q.x, y: surfaceY(q.x, q.z), z: q.z, yaw: 0, v: 1.6 });
          for (const o of [-3.2, 3.2]) { const p2 = P(o); if (cl(p2.x, p2.z)) STREET_PROPS.push({ kind: 'lamp', x: p2.x, z: p2.z, y: 0, style: 'lantern' }); }
        } else (put('pot', P(-2.2), 0), put('bench', P(0, 0), yaw + Math.PI / 2), put('pot', P(2.2), 0));
        if (m % 3 === 1) {
          const q1 = P(-4.4, 5), q2 = P(4.4, 5), y = surfaceY(c.x, c.z);
          if (cl(q1.x, q1.z) && cl(q2.x, q2.z)) LOOKOUT_DRESS.push({ kind: 'string', x: q1.x, y: y + 4.6, z: q1.z, yaw: 0, v: 2, to: { x: q2.x, y: y + 4.6, z: q2.z } });
        }
      }
    }
    // (nor where another deck joins: a big stall stood across el Malecón Norte del Estadio's way on, 2026-12-21)
    const free = (x: number, z: number) => !SPOTS.some((sp) => inZone(sp, x, z, 4)) && !nearRoad(x, z, 5, r);
    const end = acc[n - 1] - 9;
    let st = 0;
    for (let d = acc[k0] + 14; d < end; d += 14, st++) {
      const f = frame(d), sd = st % 2 ? 1 : -1, inward = (q: number) => Math.atan2(-f.nx * q, -f.nz * q), outward = (q: number) => Math.atan2(f.nx * q, f.nz * q);
      const what = st % 4;
      // (el Malecón de la Bajada is 8 m: benches against its rail only, its lane stays clear)
      if (r.w < 10 && (what === 0 || what === 2)) { /* nothing on the narrow ones */ } else if (what === 0) {
        const big = wide && cart % 3 === 2, v = big ? (cart % 2 ? 0 : 2) : [3, 4, 1, 5, 6][cart % 5];
        const q = side(f, sd, hw - (big ? 2 : 1.25));
        if (free(q.x, q.z)) (item('stall', q.x, q.z, inward(sd), v, true), cart++);
      } else if (what === 1 || what === 3) {
        const q = side(f, sd, hw - 0.6);
        if (free(q.x, q.z)) {
          prop('bench', q.x, q.z, outward(sd), true);
          if (what === 1) { const b = side(frame(d + 1.6), sd, hw - 0.5); prop('bin', b.x, b.z, 0, true); }
        }
      } else {
        const q = side(f, sd, hw - 1.1);
        if (free(q.x, q.z)) item('planter', q.x, q.z, 0, st % 3 ? 1 : 0, true);
      }
      // balloons on the other rail, a lamp every third stop (half a stop on), papel picado across every third
      { const q = side(f, -sd, hw - 0.1); if (free(q.x, q.z)) LOOKOUT_DRESS.push({ kind: 'balloons', x: q.x, y: surfaceY(q.x, q.z), z: q.z, yaw: Math.atan2(f.tx, f.tz), v: st }); }
      if (st % 3 === 1) { const g = frame(d + 7), q = side(g, -sd, hw - 0.45); if (free(q.x, q.z)) prop('lamp', q.x, q.z, 0, true); }
      if (st % 3 === 2) {
        const g = frame(d + 5), a = side(g, 1, hw + 0.15), b = side(g, -1, hw + 0.15), y = surfaceY(g.x, g.z);
        LOOKOUT_DRESS.push({ kind: 'string', x: a.x, y: y + 5.2, z: a.z, yaw: 0, v: 2, to: { x: b.x, y: y + 5.2, z: b.z } });
      }
    }
  }
})();

// ---- the beaches' dress (2026-12-22, docs/playa.md; second pass from sketch 9): what the view draws on the sand
/** track: the compacted sand (pts, w = its width; v 1 = a turnaround's disc, w its radius) · boardwalk: the wood
 *  malecón for people along the back (pts, w) · arch: the main way in (x, z = the gap's middle on the fence line, yaw =
 *  out to the sea, w = the gap) · gate: a small way in (posts, ropes, name board) · groyne: a rock jetty closing an end
 *  of the beach (pts from the fence out into the sea) · hammock (x, z → to) · towel · castle · palapa (v 0 drinks bar,
 *  1 surf stall) · tower (the lifeguard's, facing the sea) · net (volleyball, x, z → to) · boards (v 0 a rack, 1 stuck
 *  in the sand) · boat (a panga) · rocks · shell · starfish · crab · float (an inflatable ring) · kayak · chairs (two
 *  folding chairs) · bag (a beach bag and a ball). No people here: the townsfolk walk the boardwalk and the shore
 *  (walkers.ts, PLAYA_WALKS). The solid ones get a hidden block; palms go in STREET_TREES, loungers / parasols / benches
 *  / lamps / carts / coolers / tables are street props (knockable). Live, after the baked city. */
export interface PlayaItem {
  kind: 'track' | 'boardwalk' | 'arch' | 'gate' | 'groyne' | 'mirador' | 'hammock' | 'towel' | 'castle' | 'palapa' | 'tower' | 'net' | 'boards' | 'boat' | 'rocks' | 'shell' | 'starfish' | 'crab' | 'float' | 'kayak' | 'chairs' | 'bag' | 'stack' | 'lancha';
  x: number; y: number; z: number; yaw: number; v: number; w?: number; pts?: P2[]; to?: { x: number; y: number; z: number };
  /** a sea rock's height over the water, and its length along local x (ridges, reefs, slabs; 0 = round) */
  h?: number; l?: number;
  /** an arch's / gate's beach name and its town (the board's lettering) */
  name?: string; town?: number;
}
export const PLAYA_DRESS: PlayaItem[] = [];
/** Lines the townsfolk walk on the beach (walkers.ts): the boardwalks, along the wet sand, above the loungers. */
export const PLAYA_WALKS: P2[][] = [];
BEACHES.forEach((bd, bi) => {
  const T = bd.track, BW = PLAYA_BOARDWALK, rnd = rng(bd.seed), G = BEACH_GATES[bi];
  const playaAt = (x: number, u: number) => beachPoint(bi, x, u);
  const town = TOWNS.findIndex((t) => bd.loop === 'la vuelta de ' + t.name);
  const GM = G.find((g) => g.main)!, [GW, GE] = G.filter((g) => !g.main).sort((p, q) => p.c.x - q.c.x);
  const walkBetween = [GW, GM, GE].sort((p, q) => p.c.x - q.c.x);
  const line = (u: number, x0: number, x1: number, step = 3) => {
    const out: P2[] = [];
    for (let x = x0; x <= x1 + 0.01; x += step) out.push(playaAt(x, u));
    return out;
  };
  // the track: along the beach, in from each way in, a turnaround round each end
  const main = line(T.u, T.x0, T.x1);
  const entries = G.map((g) => dense([{ x: g.edge.x - g.n.x * 0.6, z: g.edge.z - g.n.z * 0.6 }, playaAt(g.edge.x, T.u)], 2));
  const ends = [playaAt(T.x0, T.u), playaAt(T.x1, T.u)];
  PLAYA_DRESS.push({ kind: 'track', x: main[0].x, y: 0, z: main[0].z, yaw: 0, v: 0, w: T.w, pts: main });
  entries.forEach((e, i) => PLAYA_DRESS.push({ kind: 'track', x: e[0].x, y: 0, z: e[0].z, yaw: 0, v: 0, w: T.w + (G[i].main ? 2 : 1), pts: e }));
  for (const c of ends) PLAYA_DRESS.push({ kind: 'track', x: c.x, y: 0, z: c.z, yaw: 0, v: 1, w: T.turnR });
  // the boardwalks: between the ways in (notes 5 and 6), a little short of each gap
  const walks = [0, 1].map((k) => { const p = walkBetween[k], q = walkBetween[k + 1]; return line(BW.u, p.c.x + p.open + 3, q.c.x - q.open - 3, 2); });
  if (bd.walkOut) {
    const [W, , E] = walkBetween, gw = Math.min(...bd.groynes.map((g) => g[0].x)), ge = Math.max(...bd.groynes.map((g) => g[0].x));
    walks.push(line(BW.u, gw + 7, W.c.x - W.open - 3, 2), line(BW.u, E.c.x + E.open + 3, ge - 7, 2));
    for (let i = walks.length - 1; i >= 0; i--) if (walks[i].length < 3) walks.splice(i, 1);
  }
  if (bd.walkFrom) {
    // (from the pier's open end, curving into the boardwalk's line ~20 m on: one promenade, user's stroke 2)
    const pr = roadNamed(bd.walkFrom), e = pr.dense[pr.dense.length - 1], e0 = pr.dense[pr.dense.length - 3];
    const l = Math.hypot(e.x - e0.x, e.z - e0.z) || 1, h = { x: e.x + ((e.x - e0.x) / l) * 9, z: e.z + ((e.z - e0.z) / l) * 9 };
    const wi = walks.findIndex((w) => Math.abs(w[0].x - e.x) < 30);
    if (wi >= 0) {
      const w = walks[wi], rest = w.filter((p) => p.x > e.x + 20), q = rest[0], out: P2[] = [];
      for (let i = 0; i < 12; i++) {
        const t = i / 12, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t;
        out.push({ x: a * e.x + b * h.x + c * q.x, z: a * e.z + b * h.z + c * q.z });
      }
      walks[wi] = [...out, ...rest];
    }
  }
  for (const w of walks) PLAYA_DRESS.push({ kind: 'boardwalk', x: w[0].x, y: 0, z: w[0].z, yaw: 0, v: 0, w: BW.w, pts: w });
  for (const g of G) PLAYA_DRESS.push({ kind: g.main ? 'arch' : 'gate', x: g.edge.x, y: g.y, z: g.edge.z, yaw: Math.atan2(g.n.x, g.n.z), v: 0, w: g.open * 2 - 1, name: bd.name, town });
  const first = PLAYA_DRESS.length;
  const solid = (p: P2, w: number, d: number, h: number, yaw: number) =>
    BLOCKS.push({ kind: 'block', look: 'hidden', x: p.x, z: p.z, y: groundY(p.x, p.z) - 0.3, w, d, h: h + 0.3, yaw, color: 0xffffff });
  // the arch's two pillars are solid
  {
    const yaw = Math.atan2(GM.n.x, GM.n.z), c = Math.cos(yaw), sn = Math.sin(yaw), hw = GM.open + 0.6;
    for (const sd of [-1, 1]) solid({ x: GM.edge.x + c * hw * sd, z: GM.edge.z - sn * hw * sd }, 0.9, 0.9, 7, yaw);
  }
  // the ends closed (notes 9 and 10, "que solo quede dentro de la playa"): a rock jetty from the coast fence out past the
  // waterline, solid all along
  for (const [a, b] of bd.groynes) {
    const l = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / l, uz = (b.z - a.z) / l;
    // (from the fence: just off the asphalt, never across it)
    const onRoad = (t: number) => nearRoad(a.x + ux * t, a.z + uz * t, 0.8);
    let t0 = 0;
    while (t0 < l && onRoad(t0)) t0 += 0.5;
    while (t0 > -15 && !onRoad(t0 - 0.5)) t0 -= 0.5;
    let t1 = t0;
    while (t1 < 200 && landDist(a.x + ux * t1, a.z + uz * t1) > -22) t1 += 1; // (out to ~22 m past the waterline)
    const pts = dense([{ x: a.x + ux * t0, z: a.z + uz * t0 }, { x: a.x + ux * t1, z: a.z + uz * t1 }], 1.5);
    PLAYA_DRESS.push({ kind: 'groyne', x: pts[0].x, y: 0, z: pts[0].z, yaw: Math.atan2(ux, uz), v: 0, pts });
    for (let k = 0; k + 1 < pts.length; k += 2) {
      const p = pts[Math.min(pts.length - 1, k + 1)];
      solid(p, 3.2, 3.4, Math.max(2.4, WATER_Y + 1.6 - groundY(p.x, p.z) + 1.4), Math.atan2(ux, uz));
    }
  }

  // ---- room: footprints are rows of circles along an item's length (a lounger is long and thin) ----
  const trackD = (x: number, z: number) => {
    let d = Infinity;
    for (const l of [main, ...entries]) for (let k = 0; k + 1 < l.length; k++) d = Math.min(d, segDist({ x, z }, l[k], l[k + 1]).d - T.w / 2);
    for (const c of ends) d = Math.min(d, Math.hypot(x - c.x, z - c.z) - T.turnR);
    return d;
  };
  const walkD = (x: number, z: number) => {
    let d = Infinity;
    for (const l of walks) for (let k = 0; k + 1 < l.length; k++) d = Math.min(d, segDist({ x, z }, l[k], l[k + 1]).d - BW.w / 2);
    return d;
  };
  type Circle = { x: number; z: number; r: number };
  const taken: Circle[] = [];
  const zones = SPOTS.filter((s) => s.ctx === 'beach');
  /** w across, d along its facing (yaw), centred on p */
  const foot = (p: P2, w: number, d: number, yaw: number): Circle[] => {
    const r = Math.min(w, d) / 2, n = Math.max(1, Math.ceil(Math.max(w, d) / (2 * r) - 0.01)), long = d >= w;
    const ax = long ? Math.sin(yaw) : Math.cos(yaw), az = long ? Math.cos(yaw) : -Math.sin(yaw), L = Math.max(w, d);
    return Array.from({ length: n }, (_, i) => { const t = n === 1 ? 0 : -L / 2 + r + ((L - 2 * r) * i) / (n - 1); return { x: p.x + ax * t, z: p.z + az * t, r }; });
  };
  const roomFor = (cs: Circle[], wet = false, onWalk = false) => cs.every((c) =>
    (wet ? landDist(c.x, c.z) < -1 : beachAt(c.x, c.z) === bi && landDist(c.x, c.z) > 1.5 + c.r) && trackD(c.x, c.z) > c.r + 1.2 &&
    (onWalk || walkD(c.x, c.z) > c.r + 0.6) && !nearRoad(c.x, c.z, c.r + 2) && !zones.some((s) => inZone(s, c.x, c.z, c.r + 0.8)) &&
    !taken.some((t) => Math.hypot(t.x - c.x, t.z - c.z) < t.r + c.r + 0.15));
  const claim = (cs: Circle[]) => taken.push(...cs);
  for (const it of PLAYA_DRESS.slice(first)) if (it.kind === 'groyne') for (const q of it.pts!) taken.push({ x: q.x, z: q.z, r: 2.6 }); // (the jetties' rocks)
  const put = (kind: PlayaItem['kind'], p: P2, w: number, d: number, yaw: number, v = 0, extra: Partial<PlayaItem> = {}, wet = false) => {
    const cs = foot(p, w, d, yaw);
    if (!roomFor(cs, wet)) return false;
    claim(cs);
    PLAYA_DRESS.push({ kind, x: p.x, y: groundY(p.x, p.z), z: p.z, yaw, v, ...extra });
    return true;
  };
  const palm = (p: P2, h = 7 + rnd() * 3) => {
    const cs = [{ x: p.x, z: p.z, r: 0.9 }];
    if (!roomFor(cs)) return false;
    claim(cs);
    STREET_TREES.push({ kind: 'block', look: 'palm', x: p.x, z: p.z, y: groundY(p.x, p.z) - 0.1, w: 1, d: 1, h, color: 0 });
    return true;
  };
  const SIZE: Partial<Record<PropDef['kind'], [number, number]>> = { lounger: [1.05, 2.65], parasol: [0.5, 0.5], cooler: [0.6, 1.0], table: [2.2, 2.2], bench: [0.75, 1.9], cart: [1.5, 2.7], lamp: [0.4, 0.4], bin: [0.7, 0.7] };
  const prop = (kind: PropDef['kind'], p: P2, yaw: number, tint: number, onWalk = false) => {
    const [w, d] = SIZE[kind]!, cs = foot(p, w, d, yaw);
    if (!roomFor(cs, false, onWalk)) return false;
    claim(cs);
    STREET_PROPS.push({ kind, x: p.x, z: p.z, y: kind === 'lamp' ? 0 : PROP_SIZE[kind as 'cooler'].h / 2, yaw, tint, style: kind === 'lamp' ? 'lantern' : undefined });
    return true;
  };
  /** The sea's way at x (yaw facing the water) and a point near (x, u) moved (along, across) m. */
  const seaYaw = (x: number) => { const a = playaAt(x, 0.2), b = playaAt(x, 0.9); return Math.atan2(b.x - a.x, b.z - a.z); };
  const off = (x: number, u: number, along: number, across = 0) => {
    const p = playaAt(x + along, u), y = seaYaw(x);
    return { x: p.x + Math.sin(y) * across, z: p.z + Math.cos(y) * across };
  };
  const sideU = (s: number, k: number) => T.u + s * k; // u on the place's side of the track
  /** loungers in pairs facing the sea, a parasol behind each pair's heads: `cols` pairs along, `rows` back to front */
  const loungers = (x: number, u0: number, cols: number, rows: number, du = 0.12, step = 5) => {
    let n = 0;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const a = (c - (cols - 1) / 2) * step, u = u0 + r * du, sy = seaYaw(x + a), t = Math.floor(rnd() * 8);
        const pair = [off(x, u, a - 0.75), off(x, u, a + 0.75)], pole = off(x, u, a, -1.75);
        if (!roomFor([...pair.flatMap((q) => foot(q, 1.05, 2.65, sy)), ...foot(pole, 0.5, 0.5, 0)])) continue;
        for (const q of pair) prop('lounger', q, sy, t + n++);
        prop('parasol', pole, 0, t);
      }
  };
  const tower = (x: number) => {
    const p = off(x, sideU(1, 0.22), 0), sy = seaYaw(x);
    // (its ramp runs down the back: the footprint reaches 3.6 m behind)
    const back = { x: p.x - Math.sin(sy) * 1.8, z: p.z - Math.cos(sy) * 1.8 };
    if (!put('tower', back, 3, 6.4, sy, 0)) return;
    const last = PLAYA_DRESS[PLAYA_DRESS.length - 1];
    Object.assign(last, { x: p.x, z: p.z, y: groundY(p.x, p.z) });
    solid(p, 2.8, 2.8, 2.6, sy);
  };

  // the mini lookouts (sketch 11, user: in the middle of the circles): a deck on stilts in each turnaround, the van
  // drives round it; a coin telescope up on it facing the sea
  for (const x of [T.x0, T.x1]) {
    const p = playaAt(x, T.u), sy = seaYaw(x), y = groundY(p.x, p.z);
    claim([{ x: p.x, z: p.z, r: 5.6 }]);
    PLAYA_DRESS.push({ kind: 'mirador', x: p.x, y, z: p.z, yaw: sy, v: 0 });
    solid(p, 5.4, 5.4, 5.8, sy);
    solid({ x: p.x - Math.sin(sy) * 4.6, z: p.z - Math.cos(sy) * 4.6 }, 1.6, 3.6, 1.6, sy); // (its steps)
    LOOKOUT_DRESS.push({ kind: 'telescope', x: p.x + Math.sin(sy) * 1.6, y: y + 2.9, z: p.z + Math.cos(sy) * 1.6, yaw: sy, v: 0 });
  }
  for (const pl of bd.places) {
    const x = pl.x, s = pl.side, sy = seaYaw(x);
    switch (pl.role) {
      case 'hammocks': {
        // palms in a loose row with a hammock slung between each pair, a cooler, a towel in the shade
        const u = sideU(s, 0.16), pts = [-10, -3, 4, 11].map((a, i) => off(x, u + (i % 2 ? 0.02 : -0.02), a));
        const ok = pts.map((p) => palm(p, 6.5 + rnd() * 2));
        for (let i = 0; i + 1 < pts.length; i += 2)
          if (ok[i] && ok[i + 1]) {
            const a = pts[i], b = pts[i + 1], y = groundY(a.x, a.z);
            PLAYA_DRESS.push({ kind: 'hammock', x: a.x, y: y + 1.6, z: a.z, yaw: 0, v: i, to: { x: b.x, y: groundY(b.x, b.z) + 1.6, z: b.z } });
          }
        prop('cooler', off(x, sideU(s, 0.21), 0.5), sy, 1);
        put('towel', off(x, sideU(s, 0.22), -6), 1.0, 1.9, sy, 2);
        put('bag', off(x, sideU(s, 0.22), -3.8), 0.7, 0.7, sy, 1);
        break;
      }
      case 'kids': {
        // towels in the sun, sandcastles with buckets, floats, a parasol
        for (const a of [-8, -4.5, -1, 2.5, 6]) put('towel', off(x, sideU(s, 0.24 + rnd() * 0.08), a), 1.0, 1.9, sy + (rnd() - 0.5) * 0.4, Math.floor(rnd() * 6));
        put('castle', off(x, sideU(s, 0.4), -3), 2.4, 2.4, rnd() * 6, 0);
        put('castle', off(x, sideU(s, 0.42), 3), 2.4, 2.4, rnd() * 6, 1);
        put('float', off(x, sideU(s, 0.36), 8), 1.3, 1.3, rnd() * 6, Math.floor(rnd() * 4));
        put('bag', off(x, sideU(s, 0.34), -7), 0.7, 0.7, sy, 2);
        prop('parasol', off(x, sideU(s, 0.2), -2.5), 0, 2);
        prop('parasol', off(x, sideU(s, 0.2), 4.5), 0, 5);
        break;
      }
      case 'loungers':
        loungers(x, sideU(s, 0.18), 5, 3, 0.12, 4.6);
        prop('table', off(x, sideU(s, 0.16), 14), 0, 3);
        prop('cooler', off(x, sideU(s, 0.17), -14), sy, 3);
        break;
      case 'bar': {
        // the drinks palapa (solid), the coconut seller's stall, tables under parasols, palms either side
        const p = off(x, sideU(s, 0.2), 0);
        if (put('palapa', p, 8.6, 6.2, sy, 0)) solid(p, 6.2, 4.4, 3.2, sy);
        const q = off(x, sideU(s, 0.19), -11);
        if (roomFor(foot(q, 4.8, 3.6, sy))) {
          claim(foot(q, 4.8, 3.6, sy));
          LOOKOUT_DRESS.push({ kind: 'stall', x: q.x, y: groundY(q.x, q.z), z: q.z, yaw: sy, v: 0 });
          solid(q, 4.6, 3.3, 3.5, sy);
        }
        prop('table', off(x, sideU(s, 0.13), 7), 0, 1);
        prop('table', off(x, sideU(s, 0.13), 11), 0, 4);
        palm(off(x, sideU(s, 0.27), -6));
        palm(off(x, sideU(s, 0.27), 7));
        break;
      }
      case 'tower':
        tower(x);
        put('kayak', off(x, sideU(s, 0.5), -4), 0.9, 3.6, sy + 0.3, Math.floor(rnd() * 4));
        break;
      case 'surf': {
        // a little stall, a rack of boards, boards stuck in the sand, kayaks
        const p = off(x, sideU(s, 0.2), -4);
        if (put('palapa', p, 3.6, 3.0, sy + Math.PI, 1)) solid(p, 3.6, 2.4, 2.6, sy + Math.PI);
        put('boards', off(x, sideU(s, 0.2), 2), 2.6, 1.2, sy + Math.PI, 0);
        put('boards', off(x, sideU(s, 0.34), 0), 2.6, 0.8, sy, 1);
        put('kayak', off(x, sideU(s, 0.36), -6), 0.9, 3.6, sy + 1.2, 1);
        put('kayak', off(x, sideU(s, 0.36), 6), 0.9, 3.6, sy + 1.4, 2);
        break;
      }
      case 'court': {
        // the volleyball net across the court, a ball, a cooler, folding chairs to watch from
        const a = off(x, sideU(s, 0.2), -1, -4.5), b = off(x, sideU(s, 0.2), -1, 4.5), m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        const court = foot(m, 9, 14, seaYaw(x) + Math.PI / 2);
        if (roomFor(court)) {
          claim(court);
          const y = groundY(a.x, a.z);
          PLAYA_DRESS.push({ kind: 'net', x: a.x, y, z: a.z, yaw: 0, v: 0, to: { x: b.x, y: groundY(b.x, b.z), z: b.z } });
        }
        prop('cooler', off(x, sideU(s, 0.2), 10), sy, 2);
        put('chairs', off(x, sideU(s, 0.2), -11), 1.6, 1.2, sy + Math.PI / 2, 1);
        break;
      }
    }
  }
  // stalls along the boardwalks (user 2026-12-22, "mete algunos puestos"): on the sand by its sea edge, the counter
  // facing the people on the boards; drinks, elotes, aguas frescas, and carts (paletas, raspados)
  walks.forEach((w, wi) => {
    for (let k = 6 + wi * 3; k + 4 < w.length; k += 15) {
      const sy = seaYaw(w[k].x), d = BW.w / 2 + 2.7;
      const q = { x: w[k].x + Math.sin(sy) * d, z: w[k].z + Math.cos(sy) * d }, cs = foot(q, 4.8, 3.6, sy);
      if (!roomFor(cs)) continue;
      claim(cs);
      LOOKOUT_DRESS.push({ kind: 'stall', x: q.x, y: groundY(q.x, q.z), z: q.z, yaw: sy + Math.PI, v: [0, 1, 2, 5, 4][(k + wi * 2) % 5] });
      solid(q, 4.6, 3.3, 3.5, sy + Math.PI);
    }
  });
  // the rest of the sand: palms between the boardwalk and the track, more loungers in clusters along the sea side,
  // towels, floats, kayaks, chairs, bags, castles, pangas, rocks at the ends, shells / starfish / crabs by the water
  for (let x = bd.box.x0 + 24; x < bd.box.x1 - 20; x += 9 + rnd() * 7) palm(playaAt(x, 0.17 + rnd() * 0.07));
  for (let x = T.x0 + 4; x < T.x1 - 4; x += 15 + rnd() * 8) if (rnd() < 0.75) loungers(x, 0.6 + rnd() * 0.08, 1 + Math.floor(rnd() * 3), 1 + Math.floor(rnd() * 2), 0.11, 4.6);
  for (let x = T.x0; x < T.x1; x += 4 + rnd() * 5) {
    const k = rnd(), p = playaAt(x, 0.52 + rnd() * 0.36), sy = seaYaw(x);
    if (k < 0.35) put('towel', p, 1.0, 1.9, sy + (rnd() - 0.5) * 0.6, Math.floor(rnd() * 6));
    else if (k < 0.47) put('float', p, 1.3, 1.3, rnd() * 6, Math.floor(rnd() * 4));
    else if (k < 0.56) put('bag', p, 0.7, 0.7, sy, Math.floor(rnd() * 4));
    else if (k < 0.64) put('chairs', p, 1.6, 1.2, sy + Math.PI / 2, Math.floor(rnd() * 4));
    else if (k < 0.7) put('castle', p, 2.4, 2.4, rnd() * 6, Math.floor(rnd() * 2));
    else if (k < 0.76) put('kayak', p, 0.9, 3.6, sy + 1 + rnd(), Math.floor(rnd() * 4));
    else if (k < 0.82) prop('cooler', p, sy, Math.floor(rnd() * 4));
  }
  // (pangas solid, user 2026-12-22: the van drove through them)
  for (const [x, u] of bd.boats) {
    const p = playaAt(x, u), yaw = seaYaw(x) + 1.3 + rnd() * 0.5;
    if (put('boat', p, 2.2, 5, yaw, Math.floor(rnd() * 5))) solid(p, 1.9, 4.6, 1.0, yaw);
  }
  for (const x of bd.rocks) put('rocks', playaAt(x, 0.75), 4, 4, rnd() * 6, Math.floor(rnd() * 3));
  for (let x = T.x0 - 30; x < T.x1 + 30; x += 4 + rnd() * 5) {
    const k = rnd(), p = playaAt(x, 0.9 + rnd() * 0.07);
    put(k < 0.55 ? 'shell' : k < 0.8 ? 'starfish' : 'crab', p, 0.4, 0.4, rnd() * 6, Math.floor(rnd() * 4));
  }
  // on the boardwalks: benches facing the sea on its sea edge, lanterns on its town edge, a bin now and then, an ice
  // cream cart on each
  walks.forEach((w, wi) => {
    for (let k = 2; k + 2 < w.length; k++) {
      const sy = seaYaw(w[k].x), sx = Math.sin(sy), sz = Math.cos(sy), edge = BW.w / 2 - 0.6;
      const at = (t: number) => ({ x: w[k].x + sx * t, z: w[k].z + sz * t }); // (t > 0: toward the sea)
      if (k % 7 === 3) prop('bench', at(edge), sy, 0, true);
      if (k % 10 === 8) prop('lamp', at(-edge - 0.2), 0, 0, true);
      if (k % 21 === 12) prop('bin', at(-edge), 0, 0, true);
      if (k === (w.length >> 1) + wi * 5) prop('cart', at(-edge + 0.6), sy + Math.PI / 2, 3 + wi * 2, true);
    }
  });
  // leaning palms either side of each way in
  for (const g of G)
    for (const sd of [-1, 1]) palm({ x: g.edge.x - g.n.z * sd * (g.open + 3.5) + g.n.x * 9, z: g.edge.z + g.n.x * sd * (g.open + 3.5) + g.n.z * 9 }, 7.5);
  // where the townsfolk stroll: the boardwalks, along the wet sand, a line above the loungers
  PLAYA_WALKS.push(...walks, line(0.9, T.x0 - 20, T.x1 + 25), line(0.5, T.x0 + 4, T.x1 - 4));
});

/** Los Arcos (2026-12-22, user's notes 3, 4 and 7 off Playa La Siesta and el Mirador: "rocas grandes vistosas… así
 *  como la de los Cabos… unas lanchas"): weathered sandstone rocks standing out of the sea like Cabo San Lucas', and
 *  lanchas anchored round them. Drawn by playa.ts into the tiles; solid (hidden blocks: the van drives on the sea
 *  floor). w = radius at the water, h = height over it, l = length along local x (0 = round); v: ROCK_KIND.
 *  Second pass (user 2026-12-22: "unas más largas que otras… que no se vean como mini montañas… haz un arco"): more
 *  shapes (slabs, ridges, low reefs, needle clusters, arches) and the user's sketch fields scattered from ROCK_FIELDS. */
export const ROCK_KIND = { stack: 0, arch: 1, ridge: 2, reef: 3, needles: 4 } as const;
/** The user's rock fields (sketch 2026-12-22, strokes 1–12: round el Faro, off el Malecón's and el Centro's coasts,
 *  …), flat x, z lists; ROCK_CUT = the "quitar" stroke 13 over part of el Faro's (nothing goes inside it). */
const ROCK_FIELDS: number[][] = [
  [1165, 1542, 1098, 1543, 1030, 1530, 1004, 1505, 975, 1570, 1008, 1600, 1065, 1605, 1127, 1602, 1179, 1597, 1225, 1568, 1273, 1514, 1277, 1462, 1263, 1416, 1229, 1336, 1196, 1332, 1209, 1370, 1226, 1421, 1212, 1494, 1178, 1537],
  [993, 1705, 996, 1682, 999, 1660, 1001, 1647, 997, 1642, 987, 1640, 979, 1640, 969, 1639, 962, 1641, 958, 1649, 950, 1667, 946, 1682, 943, 1701, 945, 1714, 953, 1721, 962, 1725, 971, 1725, 980, 1725, 985, 1722, 988, 1715, 989, 1708],
  [1340, 1349, 1339, 1342, 1335, 1335, 1333, 1330, 1329, 1327, 1324, 1327, 1317, 1327, 1309, 1327, 1301, 1329, 1294, 1330, 1289, 1331, 1286, 1335, 1287, 1341, 1289, 1350, 1291, 1358, 1294, 1363, 1298, 1365, 1306, 1364, 1311, 1364, 1316, 1363, 1320, 1363, 1325, 1362, 1329, 1360, 1332, 1357],
  [1321, 1575, 1304, 1610, 1282, 1634, 1258, 1648, 1233, 1659, 1224, 1668, 1238, 1690, 1247, 1714, 1260, 1709, 1277, 1692, 1291, 1681, 1314, 1664, 1335, 1644, 1349, 1631, 1362, 1615, 1361, 1597, 1353, 1580, 1343, 1566, 1327, 1566, 1319, 1585],
  [675, 678, 668, 659, 654, 634, 635, 601, 604, 551, 587, 524, 575, 517, 558, 527, 573, 549, 586, 584, 599, 616, 610, 636, 626, 660, 634, 677, 645, 693, 655, 713, 674, 704, 683, 693, 677, 676],
  [1174, 203, 1160, 223, 1139, 239, 1107, 251, 1077, 252, 1041, 250, 1021, 243, 1029, 256, 1041, 276, 1051, 297, 1063, 314, 1098, 313, 1134, 308, 1155, 303, 1176, 294, 1194, 282, 1213, 263, 1233, 244, 1226, 226, 1205, 211, 1160, 200],
  [1160, -82, 1146, -118, 1131, -141, 1112, -159, 1080, -185, 1057, -196, 1003, -212, 1010, -226, 1036, -249, 1050, -263, 1073, -273, 1108, -273, 1139, -258, 1160, -233, 1181, -200, 1203, -163, 1213, -131, 1219, -106, 1196, -91, 1176, -88],
  [1248, 100, 1250, 82, 1251, 64, 1252, 51, 1251, 35, 1248, 22, 1237, 12, 1222, 8, 1208, 8, 1194, 13, 1179, 15, 1170, 24, 1170, 46, 1174, 78, 1178, 104, 1181, 118, 1204, 114, 1233, 106, 1249, 100],
  [-605, -916, -672, -914, -697, -976, -698, -1042, -686, -1120, -673, -1189, -659, -1259, -637, -1322, -613, -1367, -561, -1353, -505, -1329, -515, -1289, -545, -1238, -574, -1191, -594, -1129, -604, -1061, -613, -981, -597, -935, -620, -914],
];
/** Each field's random seed (its place in the first list): fields 8–10 (off el Centro, el Malecón's south coast and
 *  the bay by el Puente del Sur) went with the user's red strokes 0–2 (sketch 2026-12-22, second): the rest keep theirs. */
const ROCK_SEED = [0, 1, 2, 3, 4, 5, 6, 7, 11];
/** Single rocks the user struck out (same sketch, red strokes 3 and 4, in el Faro's field): a rock touching one goes. */
const ROCK_DROP: number[][] = [
  [-627, -1113, -622, -1117, -621, -1122, -621, -1128, -627, -1132, -633, -1135, -638, -1137, -644, -1137, -648, -1137, -652, -1134, -654, -1127, -653, -1118, -649, -1110, -643, -1107, -636, -1107, -629, -1107, -624, -1110],
  [-586, -1164, -578, -1164, -571, -1166, -567, -1173, -565, -1181, -566, -1184, -572, -1191, -576, -1194, -585, -1198, -591, -1199, -594, -1196, -598, -1185, -600, -1176, -602, -1163, -598, -1155, -591, -1154, -581, -1157],
];
const ROCK_CUT: number[][] = [
  [1295, 1514, 1264, 1500, 1242, 1491, 1223, 1486, 1210, 1483, 1191, 1508, 1172, 1528, 1154, 1530, 1137, 1529, 1135, 1541, 1136, 1554, 1137, 1581, 1136, 1641, 1162, 1650, 1215, 1631, 1250, 1600, 1273, 1571, 1280, 1556, 1286, 1540, 1300, 1515],
];
(() => {
  type Rock = [number, number, number, number, number, number, number?]; // x, z, radius, height, kind, yaw, length
  const { stack, arch, ridge, reef, needles } = ROCK_KIND;
  const rocks: Rock[] = [
    // note 3, in front of la Bajada del Mirador: el Arco and its company
    [-452, 1458, 6.5, 17, arch, 0.15], [-499, 1446, 4, 9, ridge, 0.6, 26], [-395, 1463, 4, 11, stack, 2.1, 13], [-422, 1441, 3.5, 2.5, reef, 1.2, 16],
    // note 4: a line of pinnacles running out to sea (el Fraile the tallest)
    [-488, 1480, 4.2, 22, stack, 0.3], [-511, 1503, 3.2, 16, needles, 1.9], [-534, 1524, 3, 7, ridge, 0.8, 20],
    // note 7, off el Mirador del Mar's far end: the big ones
    [-801, 1558, 9, 28, stack, 0.4, 24], [-829, 1522, 4.5, 13, ridge, 2.6, 34], [-781, 1597, 6.5, 15, stack, 1.1], [-818, 1603, 5, 3, reef, 0.2, 22], [-776, 1528, 3.2, 14, needles, 2.2],
  ];
  // the fields: scattered by area, an arch in each big one, the rest a mix of kinds and lengths
  const inside = (x: number, z: number, f: number[]) => {
    let c = false;
    for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2)
      if ((f[i + 1] > z) !== (f[j + 1] > z) && x < ((f[j] - f[i]) * (z - f[i + 1])) / (f[j + 1] - f[i + 1]) + f[i]) c = !c;
    return c;
  };
  const reach = (r: Rock) => Math.max(r[2], (r[6] ?? 0) / 2);
  const wet = (x: number, z: number, yaw: number, half: number, m: number) =>
    [-1, 0, 1].every((s) => { const px = x + Math.cos(yaw) * s * half, pz = z - Math.sin(yaw) * s * half; return landDist(px, pz) < -m && !nearRoad(px, pz, m + 10); });
  const boats: [number, number, number, number][] = [
    [-436, 1428, 1.3, 0], [-470, 1500, -0.7, 1], [-410, 1489, 2.6, 2], [-525, 1468, 0.4, 3],
    [-760, 1548, 2.3, 4], [-846, 1572, -0.4, 1], [-792, 1520, 1.8, 2],
  ];
  ROCK_FIELDS.forEach((f, fi) => {
    const rnd = rng(7717 + ROCK_SEED[fi] * 131);
    let A = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
      A += (f[j] * f[i + 1] - f[i] * f[j + 1]) / 2;
      x0 = Math.min(x0, f[i]); x1 = Math.max(x1, f[i]); z0 = Math.min(z0, f[i + 1]); z1 = Math.max(z1, f[i + 1]);
    }
    A = Math.abs(A);
    const mine: Rock[] = [], want = Math.max(3, Math.min(20, Math.round(A / 1500)));
    for (let t = 0; t < 2500 && mine.length < want; t++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), yaw = rnd() * 6.283, k = rnd();
      if (!inside(x, z, f) || ROCK_CUT.some((c) => inside(x, z, c))) continue;
      let r: Rock;
      if (mine.length === 0 && A > 3500) r = [x, z, 5 + rnd() * 2, 14 + rnd() * 6, arch, yaw];
      else if (k < 0.3) r = [x, z, 2.6 + rnd() * 3.4, 0, stack, yaw, rnd() < 0.55 ? 0 : 8 + rnd() * 14];
      else if (k < 0.52) r = [x, z, 2.4 + rnd() * 1.6, 6 + rnd() * 10, ridge, yaw, 16 + rnd() * 28];
      else if (k < 0.7) r = [x, z, 3 + rnd() * 3, 1.5 + rnd() * 2.5, reef, yaw, 12 + rnd() * 22];
      else if (k < 0.86) r = [x, z, 2.6 + rnd() * 1.6, 10 + rnd() * 12, needles, yaw];
      else r = [x, z, 4 + rnd() * 3.5, 18 + rnd() * 10, stack, yaw, rnd() < 0.5 ? 0 : 12 + rnd() * 10];
      if (r[4] === stack && !r[3]) r[3] = r[2] * (2 + rnd() * 1.6);
      const half = r[4] === arch ? r[2] * 1.6 : reach(r);
      if (!wet(x, z, yaw, half, r[2] + 3)) continue;
      if ([...rocks, ...mine].some((q) => Math.hypot(q[0] - x, q[1] - z) < reach(q) + half + 9)) continue;
      mine.push(r);
    }
    rocks.push(...mine);
    // lanchas among them
    const nb = Math.max(1, Math.min(4, Math.round(A / 4000)));
    for (let t = 0, got = 0; t < 1500 && got < nb; t++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (!inside(x, z, f) || ROCK_CUT.some((c) => inside(x, z, c)) || landDist(x, z) > -10 || nearRoad(x, z, 8)) continue;
      if (rocks.some((q) => Math.hypot(q[0] - x, q[1] - z) < reach(q) + 8) || boats.some((q) => Math.hypot(q[0] - x, q[1] - z) < 30)) continue;
      boats.push([x, z, rnd() * 6.283, Math.floor(rnd() * 5)]);
      got++;
    }
  });
  for (const [x, z, w, h, v, yaw, l = 0] of rocks) {
    if (landDist(x, z) > -6) continue;
    const half = Math.max(w, l / 2);
    const touches = (c: number[]) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, s2]) =>
      inside(x + Math.cos(yaw) * a * half + Math.sin(yaw) * s2 * w, z - Math.sin(yaw) * a * half + Math.cos(yaw) * s2 * w, c));
    if (ROCK_DROP.some(touches)) continue;
    const y = groundY(x, z);
    PLAYA_DRESS.push({ kind: 'stack', x, y: WATER_Y, z, yaw, v, w, h, l });
    // hidden blocks: local x along (cos yaw, −sin yaw), as playa.ts draws them
    const solid = (bx: number, bz: number, bw: number, bd: number, top: number) =>
      BLOCKS.push({ kind: 'block', look: 'hidden', x: bx, z: bz, y: y - 0.3, w: bw, d: bd, h: top - y + 0.3, yaw, color: 0xffffff });
    if (v === arch) for (const s of [-1, 1]) solid(x + Math.cos(yaw) * s * w, z - Math.sin(yaw) * s * w, w * 0.9, w * 0.9, WATER_Y + h);
    else if (v === needles) solid(x, z, w * 2.2, w * 2.2, WATER_Y + h * 0.7);
    else if (v === reef) solid(x, z, Math.max(l, w * 2) * 0.9, w * 1.8, WATER_Y + h + 0.5);
    else if (v === ridge) solid(x, z, l + w, w * 1.6, WATER_Y + h * 0.7);
    else solid(x, z, Math.max(l, w * 1.6), w * 1.6, WATER_Y + h * 0.8);
  }
  for (const [x, z, yaw, v] of boats) if (landDist(x, z) < -5) PLAYA_DRESS.push({ kind: 'lancha', x, y: WATER_Y, z, yaw, v });
})();

/** The green strip between el Mirador's hill and el Barrio del Lago's loop, down to la Bajada's foot (2026-12-22, the
 *  user's notes 9–10: "pon árboles… que se vea bonito, ahí es solo puro adorno"): a little grove along the user's line,
 *  round trees and jacarandas, palms toward the shore, clumps of shrubs and flowers between them. Street trees and
 *  lookout shrubs (baked into the tiles like the rest). */
(() => {
  const LINE: P2[] = [[-470, 1256], [-473, 1247], [-475, 1237], [-478, 1225], [-481, 1207], [-479, 1189], [-476, 1171], [-473, 1156], [-473, 1145], [-469, 1127], [-469, 1114],
    [-461, 1105], [-448, 1093], [-441, 1084], [-429, 1077], [-438, 1079], [-450, 1078], [-461, 1078], [-470, 1081], [-473, 1095], [-475, 1107], [-478, 1120], [-480, 1135],
    [-484, 1156], [-492, 1186], [-508, 1225], [-524, 1240], [-536, 1250], [-530, 1263], [-508, 1243], [-495, 1233], [-491, 1244], [-486, 1254], [-452, 1296], [-421, 1336],
    [-399, 1354], [-390, 1352], [-382, 1357], [-378, 1350], [-395, 1336], [-412, 1326], [-424, 1315], [-438, 1300], [-454, 1287], [-461, 1278], [-469, 1264]].map(([x, z]) => ({ x, z }));
  const lineD = (x: number, z: number) => { let d = Infinity; for (let i = 0; i + 1 < LINE.length; i++) d = Math.min(d, segDist({ x, z }, LINE[i], LINE[i + 1]).d); return d; };
  const rnd = rng(20261224), GREEN = 0x5fae4e;
  const placed: P2[] = [];
  const free = (x: number, z: number, m: number) =>
    landDist(x, z) > 5 && streetEdge(x, z).d > 4.5 && beachAt(x, z) < 0 && townAt(x, z) < 0 && !WALLS.some((w) => w.pts.some((q) => Math.abs(q.x - x) < 3 && Math.abs(q.z - z) < 3)) &&
    !BLOCKS.some((b) => Math.abs(b.x - x) < b.w / 2 + m && Math.abs(b.z - z) < b.d / 2 + m) && !placed.some((q) => Math.hypot(q.x - x, q.z - z) < m + 2.5);
  for (let x = -545; x <= -370; x += 7)
    for (let z = 1070; z <= 1365; z += 7) {
      const px = x + (rnd() - 0.5) * 5, pz = z + (rnd() - 0.5) * 5;
      if (lineD(px, pz) > 16 || rnd() < 0.25 || !free(px, pz, 3)) continue;
      placed.push({ x: px, z: pz });
      const y = groundY(px, pz), pick = rnd();
      if (pz > 1290 && pick < 0.4) STREET_TREES.push({ kind: 'block', look: 'palm', x: px, z: pz, y, w: 1, d: 1, h: 6.5 + rnd() * 3, color: 0 });
      else STREET_TREES.push({ kind: 'block', look: 'tree', x: px, z: pz, y: y - 0.1, w: 1, d: 1, h: 3.5 + rnd() * 2.5, color: pick < 0.55 ? JACARANDA_C : GREEN });
    }
  // shrubs and flowers in the gaps
  let shrubs = 0;
  for (let i = 0; i < 600 && shrubs < 45; i++) {
    const a = LINE[Math.floor(rnd() * (LINE.length - 1))], px = a.x + (rnd() - 0.5) * 26, pz = a.z + (rnd() - 0.5) * 26;
    if (lineD(px, pz) > 14 || !free(px, pz, 1.2)) continue;
    placed.push({ x: px, z: pz });
    const y = groundY(px, pz), gx = (groundY(px + 1, pz) - groundY(px - 1, pz)) / 2, gz = (groundY(px, pz + 1) - groundY(px, pz - 1)) / 2;
    if (rnd() < 0.3) LOOKOUT_DRESS.push({ kind: 'bed', x: px, y, z: pz, yaw: 0, v: 1.4 + rnd() * 0.6 });
    else LOOKOUT_DRESS.push({ kind: 'shrubs', x: px, y, z: pz, yaw: 0, v: 1.4 + rnd() * 0.8, to: { x: gx, y: 0, z: gz } });
    shrubs++;
  }
})();

/** Bare patches the user marked to dress (sketch 2026-12-22 second, yellow strokes 5–12, "poner vegetación y demás
 *  cositas… que no se vea tan simple"): the grass and sand at the heads of el Puente del Sur (5–6), el Puente Chico
 *  (7–8) and el Puente del Mirador (9–10), and the wedges by el Barrio del Lago's way in (11–12, see ROUND_RAILS).
 *  A few round trees and jacarandas (user: no palms, not too many trees), shrubs and flower beds between them, a
 *  bench and a bin in each of the larger ones. x, z outlines. */
const GREEN_PATCHES: number[][] = [
  [-259, -619, -259, -629, -258, -636, -259, -644, -263, -651, -272, -658, -284, -666, -290, -674, -296, -679, -303, -676, -304, -666, -301, -656, -295, -646, -288, -641, -277, -633, -269, -627, -263, -622],
  [-237, -620, -236, -632, -234, -645, -232, -654, -229, -660, -227, -668, -223, -676, -215, -678, -205, -675, -201, -667, -202, -657, -207, -649, -214, -645, -219, -640, -223, -632, -227, -624, -233, -620],
  [540, -384, 540, -389, 540, -395, 543, -400, 548, -399, 551, -397, 553, -401, 550, -406, 547, -411, 544, -415, 539, -420, 531, -422, 527, -419, 529, -409, 533, -403, 534, -397, 536, -393, 539, -388],
  [561, -366, 565, -370, 569, -374, 572, -378, 575, -383, 580, -387, 585, -389, 590, -387, 595, -381, 595, -376, 594, -370, 591, -367, 586, -366, 581, -364, 575, -364, 570, -364, 565, -365],
  [-579, 929, -594, 924, -601, 922, -605, 918, -604, 912, -601, 906, -597, 900, -588, 893, -580, 892, -568, 897, -553, 906, -542, 915, -541, 927, -546, 932, -559, 931, -566, 930, -574, 929, -581, 928],
  [-665, 910, -659, 910, -654, 911, -649, 911, -643, 909, -638, 907, -633, 903, -627, 899, -623, 897, -617, 892, -614, 886, -618, 883, -629, 883, -642, 889, -655, 896, -664, 901, -668, 905, -665, 908],
  [137, 1026, 157, 1018, 180, 1007, 204, 998, 230, 986, 255, 981, 279, 979, 303, 977, 320, 976, 308, 970, 288, 975, 265, 977, 239, 985, 197, 994, 157, 1005, 134, 1010],
  [354, 971, 363, 980, 373, 988, 382, 997, 394, 1006, 407, 1014, 418, 1027, 427, 1039, 437, 1048, 438, 1061, 428, 1058, 419, 1042, 408, 1030, 400, 1017, 389, 1007, 379, 997, 367, 985, 357, 977],
];
(() => {
  const rnd = rng(20261223), GREEN = 0x5fae4e;
  const placed: P2[] = [];
  const clearOf = (x: number, z: number, m: number) =>
    landDist(x, z) > 2.5 && streetEdge(x, z).d > 3.5 && townAt(x, z) < 0 && !SPOTS.some((s) => inZone(s, x, z, 2)) &&
    !WALLS.some((w) => w.pts.some((q) => Math.abs(q.x - x) < 2.2 && Math.abs(q.z - z) < 2.2)) &&
    !BLOCKS.some((b) => Math.abs(b.x - x) < b.w / 2 + m && Math.abs(b.z - z) < b.d / 2 + m) && !placed.some((q) => Math.hypot(q.x - x, q.z - z) < m + 2.2);
  for (const pts of GREEN_PATCHES) {
    // (each outline grown ~6 m: the user drew inside the patch, the grass reaches the fences and the shore)
    const o = Array.from({ length: pts.length / 2 }, (_, i) => ({ x: pts[i * 2], z: pts[i * 2 + 1] }));
    const inP = (x: number, z: number) => outlineDist({ x, z }, o) < 6;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const p of o) (x0 = Math.min(x0, p.x - 6)), (x1 = Math.max(x1, p.x + 6)), (z0 = Math.min(z0, p.z - 6)), (z1 = Math.max(z1, p.z + 6));
    const mine: P2[] = [];
    // trees on a jittered 10 m grid, about one cell in three left open (user: fewer, no palms; the shrubs and beds
    // do the rest)
    for (let x = x0; x <= x1; x += 10)
      for (let z = z0; z <= z1; z += 10) {
        const px = x + (rnd() - 0.5) * 6, pz = z + (rnd() - 0.5) * 6, pick = rnd();
        if (rnd() < 0.33 || !inP(px, pz) || !clearOf(px, pz, 2.6)) continue;
        placed.push({ x: px, z: pz }), mine.push({ x: px, z: pz });
        const y = groundY(px, pz);
        STREET_TREES.push({ kind: 'block', look: 'tree', x: px, z: pz, y: y - 0.1, w: 1, d: 1, h: 3.2 + rnd() * 2.6, color: pick < 0.72 ? GREEN : JACARANDA_C });
      }
    // then a random pass up to one tree per ~150 m² (the narrow wedges: the grid's points mostly fell by the kerbs)
    const area = Math.max(1, (x1 - x0) * (z1 - z0) * 0.5);
    for (let i = 0; i < 400 && mine.length < area / 150; i++) {
      const px = x0 + rnd() * (x1 - x0), pz = z0 + rnd() * (z1 - z0), pick = rnd();
      if (!inP(px, pz) || !clearOf(px, pz, 2.4)) continue;
      placed.push({ x: px, z: pz }), mine.push({ x: px, z: pz });
      const y = groundY(px, pz);
      STREET_TREES.push({ kind: 'block', look: 'tree', x: px, z: pz, y: y - 0.1, w: 1, d: 1, h: 3.2 + rnd() * 2.6, color: pick < 0.72 ? GREEN : JACARANDA_C });
    }
    // shrubs and flower beds in the gaps (beds only on the flat: on the coast's slope a bed's ring sank on one side)
    for (let i = 0, n = 0, want = Math.min(26, Math.round(area / 90)); i < 500 && n < want; i++) {
      const px = x0 + rnd() * (x1 - x0), pz = z0 + rnd() * (z1 - z0);
      if (!inP(px, pz) || !clearOf(px, pz, 1.1)) continue;
      placed.push({ x: px, z: pz }), n++;
      const y = groundY(px, pz), gx = (groundY(px + 1, pz) - groundY(px - 1, pz)) / 2, gz = (groundY(px, pz + 1) - groundY(px, pz - 1)) / 2;
      if (rnd() < 0.35 && Math.hypot(gx, gz) < 0.06) LOOKOUT_DRESS.push({ kind: 'bed', x: px, y, z: pz, yaw: 0, v: 1.3 + rnd() * 0.7 });
      else LOOKOUT_DRESS.push({ kind: 'shrubs', x: px, y, z: pz, yaw: 0, v: 1.3 + rnd() * 0.9, to: { x: gx, y: 0, z: gz } });
    }
    // a bench (facing the patch's middle) and a bin beside it in the larger ones
    if (area > 700 && mine.length) {
      const c = { x: mine.reduce((a, p) => a + p.x, 0) / mine.length, z: mine.reduce((a, p) => a + p.z, 0) / mine.length };
      for (let i = 0; i < 80; i++) {
        const a = rnd() * Math.PI * 2, r = 3 + rnd() * 6, bx = c.x + Math.cos(a) * r, bz = c.z + Math.sin(a) * r;
        if (!inP(bx, bz) || !clearOf(bx, bz, 1.6)) continue;
        const yaw = Math.atan2(c.x - bx, c.z - bz), sx = Math.cos(yaw) * 1.6, sz = -Math.sin(yaw) * 1.6;
        placed.push({ x: bx, z: bz });
        STREET_PROPS.push({ kind: 'bench', x: bx, z: bz, y: PROP_SIZE.bench.h / 2, yaw });
        if (clearOf(bx + sx, bz + sz, 0.6)) STREET_PROPS.push({ kind: 'bin', x: bx + sx, z: bz + sz, y: PROP_SIZE.bin.h / 2, yaw });
        break;
      }
    }
  }
})();

/** Estadio Bahía's esplanade (2026-12-21, user's picture: "como si hubiera puestos"): stalls built against the foot of
 *  the stands' facade, one per stand block: beside each gate a team shop (jerseys in the cases, a wide striped awning)
 *  on one side and a food stall (three windows, striped awnings) on the other, ticket booths next, then food / shop /
 *  nothing round the rest; an agave planter at every pilaster between blocks. Local +z (yaw) faces out, x across the
 *  facade; (x, z) is the item's middle. The solid ones get a hidden block. Live, after the baked city. */
export interface StadiumItem { kind: 'food' | 'shop' | 'tickets' | 'planter'; x: number; y: number; z: number; yaw: number; w: number; d: number; v: number; s: number }
export const STADIUM_DRESS: StadiumItem[] = [];
/** The esplanade's railing runs (points every ~1.3 m at the ground's height), drawn by landmarks.ts stadiumRail. */
export const STADIUM_RAIL: { pts: P2[]; ys: number[] }[] = [];
(() => {
  const c = STADIUM.c, r = STADIUM.r, n = 48, step = (Math.PI * 2) / n, FACE = r + 16; // the back wall's outer face (pilasters 0.6 out at the blocks' ends)
  const off = (a: number) => STADIUM_GATES.map((g) => Math.atan2(Math.sin(a - g), Math.cos(a - g))).reduce((m, d) => (Math.abs(d) < Math.abs(m) ? d : m));
  const SIZE = { food: [7.6, 2.6, 3.4], shop: [7.6, 2.6, 3.6], tickets: [4.6, 2.2, 3.2], planter: [1.7, 1.7, 1.1] } as const;
  const S = 1.3; // drawn and solid at 1.3× life size (life size read as toys beside the 24 m facade)
  const put = (kind: StadiumItem['kind'], a: number, dist: number, v: number) => {
    const [w, d, h] = SIZE[kind].map((q) => q * S), ux = Math.cos(a), uz = Math.sin(a);
    const x = c.x + ux * dist, z = c.z + uz * dist, yaw = Math.atan2(ux, uz);
    // (every corner clear of the zones and the streets)
    const tx = -uz, tz = ux;
    for (const [sx, sz] of [[-1, 0], [1, 0], [-1, 1], [1, 1], [0, 0.5]]) {
      const px = x + tx * sx * (w / 2 + 0.6) + ux * (sz - 0.5) * (d + 1.2), pz = z + tz * sx * (w / 2 + 0.6) + uz * (sz - 0.5) * (d + 1.2);
      if (SPOTS.some((s) => inZone(s, px, pz, 0.8)) || nearRoad(px, pz, 1.2)) return;
    }
    const y = groundY(x, z);
    STADIUM_DRESS.push({ kind, x, y, z, yaw, w, d, v, s: S });
    BLOCKS.push({ kind: 'block', look: 'hidden', x, z, y: y - 0.3, w, d, h: h + 0.3, yaw, color: 0xffffff });
  };
  for (let k = 0; k < n; k++) {
    const a = (k + 0.5) * step, o = off(a);
    if (Math.abs(o) < 0.13) continue; // a gate
    const rank = Math.round((Math.abs(o) - step * 1.5) / step);
    const kind = rank === 0 ? (o > 0 ? 'shop' : 'food') : rank === 1 ? 'tickets' : (['food', 'shop', null] as const)[(rank + k) % 3];
    if (kind) put(kind, a, FACE + (SIZE[kind][1] * S) / 2 + 0.05, k);
    // the planter at this block's start (the pilaster between it and the one before), unless that's a gate's side
    if (Math.abs(off(a - step)) >= 0.13) put('planter', k * step, FACE / Math.cos(step / 2) + 1.2, k);
  }
  // knockable things on the esplanade (2026-12-21): a cart and a cooler in front of each food stall, two tables in
  // front of each team shop's neighbour gap, a cart by each ticket booth; all clear of the zones and the railing
  {
    const stalls = STADIUM_DRESS.slice();
    const at = (it: StadiumItem, along: number, out: number) => {
      const tx = Math.cos(it.yaw), tz = -Math.sin(it.yaw), ux = Math.sin(it.yaw), uz = Math.cos(it.yaw);
      return { x: it.x + tx * along + ux * (it.d / 2 + out), z: it.z + tz * along + uz * (it.d / 2 + out) };
    };
    const ok = (x: number, z: number, r: number) =>
      !SPOTS.some((s) => inZone(s, x, z, r)) && !nearRoad(x, z, r + 1.5) && Math.hypot(x - c.x, z - c.z) < STADIUM.ring - 7.6 - r - 0.8;
    const add = (kind: 'cart' | 'table' | 'cooler', p: P2, yaw: number, tint: number) => {
      if (ok(p.x, p.z, propRadius(kind))) STREET_PROPS.push({ kind, x: p.x, z: p.z, y: PROP_SIZE[kind].h / 2, yaw, tint });
    };
    for (const it of stalls) {
      if (it.kind === 'food') {
        add('cart', at(it, it.v % 2 ? 2.2 : -2.2, 2.6), it.yaw, it.v);
        add('cooler', at(it, it.v % 2 ? -1.2 : 1.2, 1.4), it.yaw + 0.3, it.v);
      } else if (it.kind === 'shop') {
        for (const s of [-1, 1]) add('table', at(it, s * 2.6, 4.2), 0, it.v + s);
      } else if (it.kind === 'tickets') add('cart', at(it, 0, 3), it.yaw, it.v + 3);
    }
  }
  // the railing along the esplanade's street edge (user 2026-12-21: "barandal bonito tipo estadio"), open at the gates'
  // mouths and where a zone reaches the street; a 'rail' wall (two-sided, the slide assist) per run
  const R = STADIUM.ring - 7.6, N = 560;
  let run: { pts: P2[]; ys: number[] } | null = null;
  const end = () => { if (run && run.pts.length > 2) STADIUM_RAIL.push(run); run = null; };
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2 + STADIUM_GATES[0], o = off(a); // (starts in a gate, so no run wraps round the end)
    const x = c.x + Math.cos(a) * R, z = c.z + Math.sin(a) * R;
    if ((Math.abs(Math.sin(o)) * R < 10.4 && Math.cos(o) > 0) || SPOTS.some((s) => inZone(s, x, z, 1))) { end(); continue; }
    (run ??= { pts: [], ys: [] }).pts.push({ x, z });
    run.ys.push(groundY(x, z));
  }
  end();
  for (const r of STADIUM_RAIL) WALLS.push({ pts: r.pts, ys: r.ys, h: 1.2, show: r.pts.map(() => false), kind: 'rail' });
})();

/** el Hotel Brisa for the view: its drop-off pad (a zone), the way it faces (toward its street) and the block it fills. */
export const HOTEL = (() => {
  const s = SPOTS.find((q) => q.name === 'el Hotel Brisa');
  if (!s) return null;
  const q = s.zone, fx = Math.sin(q.yaw), fz = Math.cos(q.yaw); // (the pad faces the street: -fx/-fz goes into the block)
  // (its block: the two halves either side of the drive-through, HOTEL_PASS)
  const masses = HOTEL_PASS?.masses ?? MASSES.filter((m) => inPoly({ x: q.x - fx * 20, z: q.z - fz * 20 }, m.loops[0]));
  return { pad: q, fx, fz, masses, y: q.y, door: hotelDoor(s) };
})();

/** la Plaza Comercial's outside (user 2026-12-21: "un malecón de madera con cositas, cerrado con el barandal de
 *  muelle, fijo como el del estadio"): the ground inside la vuelta de la Plaza is a wood boardwalk (drawn by town.ts),
 *  closed by a pier railing along the ring's inner edge, open at the passage's two mouths, the two ways out in the
 *  middle and zones; a 'rail' wall per run. */
export const MALL_RAIL: Rail[] = [];
/** The plaza where the houses between la vuelta de la Plaza and the coast road were (user 2026-12-21, their red
 *  stroke: "quitarle todos los edificios, que se vea abierto y limpio"): paved, with palms and benches (town.ts). */
export const MALL_PLAZA: P2[][] = [];
/** Its dress drawn by the view (game/plaza-dress.ts): fountain, pergola, flower islands, agave clusters, the path. */
export interface PlazaPiece { kind: 'fountain' | 'pergola' | 'island' | 'agaves' | 'path'; x: number; z: number; y: number; yaw: number; pts?: P2[] }
export const PLAZA_DRESS: PlazaPiece[] = [];
/** Paved promenades (2026-12-21): el Paseo del Estadio's two strips (town.ts paves them like la Plaza Comercial's). */
export const PLAZAS: P2[][] = [];
/** Railings along the paseos' street edges ('rail' walls; drawn as pier railings). */
export const PASEO_RAIL: Rail[] = [];
(() => {
  const c = MALL.c, hw = 6 + 0.9;
  const ring = superellipse(c, MALL.ringA - hw, MALL.ringB - hw, MALL_P, 1.2);
  const open = (p: P2) =>
    (Math.abs(p.z - c.z) < 6 + 3.5 && Math.abs(p.x - c.x) > MALL.w / 2 - 4) || Math.abs(p.x - c.x) < MALL_CROSS / 2 + 3.5 || SPOTS.some((s) => inZone(s, p.x, p.z, 1));
  // (start the walk in an opening so no run wraps round the end)
  let i0 = ring.findIndex(open);
  if (i0 < 0) i0 = 0;
  let run: Rail | null = null;
  const end = () => { if (run && run.pts.length > 2) MALL_RAIL.push(run); run = null; };
  for (let j = 0; j <= ring.length; j++) {
    const p = ring[(i0 + j) % ring.length];
    if (open(p)) { end(); continue; }
    (run ??= { side: 1, pts: [], ys: [] }).pts.push(p);
    run.ys.push(groundY(p.x, p.z));
  }
  end();
  for (const r of MALL_RAIL) WALLS.push({ pts: r.pts, ys: r.ys, h: 1.2, show: r.pts.map(() => false), kind: 'rail' });
  // el Lago de los Patos (park.ts): a rail all round it out past its stones, so the van never rolls into the water,
  // open only where its bridge crosses the neck (user 2026-12-22: the van drives over it); the bridge's own railings
  // close the gap along its sides
  {
    const D = PARK.lake.deck, onDeck = (q: P2) => Math.abs(q.x - D.a.x) < D.hw + 0.4 && q.z > D.a.z && q.z < D.b.z;
    const ring = PARK.lake.rail.slice(0, -1);
    let i0 = ring.findIndex(onDeck);
    if (i0 < 0) i0 = 0;
    let run: P2[] = [];
    const end = () => { if (run.length > 1) WALLS.push({ pts: run, ys: run.map((q) => groundY(q.x, q.z)), h: 1.2, show: run.map(() => false), kind: 'rail' }); run = []; };
    for (let j = 0; j <= ring.length; j++) {
      const q = ring[(i0 + j) % ring.length];
      if (onDeck(q)) end();
      else run.push(q);
    }
    end();
    for (const e of [-1, 1]) {
      const pts: P2[] = [], ys: number[] = [];
      for (let k = 0; k <= 16; k++) {
        const t = 0.12 + (k / 16) * 0.76, x = D.a.x + e * (D.hw + 0.15), z = D.a.z + (D.b.z - D.a.z) * t;
        pts.push({ x, z });
        ys.push(parkBridgeY(t));
      }
      WALLS.push({ pts, ys, h: 1.1, show: pts.map(() => false), kind: 'rail' });
    }
  }
  woodEnds(MALL_RAIL);
  // knockable things: along both sides of the passage (clear of its middle, the cross and the mouths), on the boardwalk
  const add = (kind: 'cart' | 'table' | 'pot' | 'cooler' | 'bench', x: number, z: number, yaw: number, tint: number) => {
    if (SPOTS.some((s) => inZone(s, x, z, 1.5))) return;
    const h = kind === 'bench' ? PROP_SIZE.bench.h : PROP_SIZE[kind].h;
    STREET_PROPS.push({ kind, x, z, y: h / 2, yaw, tint });
  };
  const KINDS = ['pot', 'bench', 'table', 'pot', 'cart', 'cooler'] as const;
  let n = 0;
  for (const sz of [-1, 1])
    for (let x = c.x - MALL.w / 2 + 8; x < c.x + MALL.w / 2 - 8; x += 9) {
      if (Math.abs(x - c.x) < MALL_CROSS / 2 + 3) continue;
      const k = KINDS[n++ % KINDS.length];
      add(k, x, c.z + sz * 7.7, sz > 0 ? Math.PI : 0, n);
    }
  // the cross way: pots and benches against the halls' ends
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) for (const t of [14, 24]) add(t === 14 ? 'pot' : 'bench', c.x + sx * (MALL_CROSS / 2 - 1.2), c.z + sz * t, sx > 0 ? -Math.PI / 2 : Math.PI / 2, n++);
  // the boardwalk round the halls: tables and carts every ~16 m, halfway between the halls and the railing
  const mid = superellipse(c, MALL.ringA - hw - 3.6, MALL.ringB - hw - 3.6, MALL_P, 16);
  mid.forEach((p, i) => {
    if (open(p) || Math.abs(p.x - c.x) < MALL_CROSS / 2 + 6 || (Math.abs(p.z - c.z) < 14 && Math.abs(p.x - c.x) > MALL.w / 2 - 10)) return;
    const yaw = Math.atan2(p.x - c.x, p.z - c.z);
    add((['table', 'cart', 'pot', 'table'] as const)[i % 4], p.x, p.z, yaw, i);
  });
  // the paseos: the two strips, a railing along the street's edges (open at crossings and zones), parasol tables, palms
  // and benches on them
  for (const P of PASEOS) {
    const { a0, a1, lo, hi } = P, st = roadNamed(P.street), al = (p: P2) => alongOf(P, p), ac = (p: P2) => acrossOf(P, p);
    const pt = (a: number, c: number): P2 => (P.along === 'x' ? { x: a, z: c } : { x: c, z: a });
    const mid = ac(st.dense[st.dense.length >> 1]), e0 = mid - st.w / 2, e1 = mid + st.w / 2;
    // each strip ends short of the first other street across it, at its inner and outer edge both (a coast road
    // running across at a slant left a sliver of tiles past it, by the pier's start, user 2026-12-22)
    const reach = (c0: number, c1: number, dir: number) => {
      const am = al(st.dense[st.dense.length >> 1]);
      let best: number = dir > 0 ? a1 : a0;
      for (const c of [c0 + 0.5, (c0 + c1) / 2, c1 - 0.5])
        for (let a = am; dir > 0 ? a < a1 : a > a0; a += dir * 0.5) {
          const q = pt(a, c);
          if (nearRoad(q.x, q.z, 0.3, st)) { best = dir > 0 ? Math.min(best, a - 0.5) : Math.max(best, a + 0.5); break; }
        }
      return best;
    };
    for (const [c0, c1] of [[lo, e0], [e1, hi]]) {
      const s0 = reach(c0, c1, -1), s1 = reach(c0, c1, 1);
      PLAZAS.push([pt(s0, c0), pt(s1, c0), pt(s1, c1), pt(s0, c1)]);
    }
    const o = st.w / 2 + 0.9;
    for (const side of [-1, 1]) {
      let run: Rail | null = null;
      const end = () => { if (run && run.pts.length > 2) PASEO_RAIL.push(run); run = null; };
      for (let k = 0; k + 1 < st.dense.length; k++) {
        const a = st.dense[k], b = st.dense[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const p = { x: a.x - ((b.z - a.z) / l) * side * o, z: a.z + ((b.x - a.x) / l) * side * o };
        const bad = al(p) < a0 + P.rail[0] || al(p) > a1 - P.rail[1] || nearRoad(p.x, p.z, 2.5, st) || SPOTS.some((q) => inZone(q, p.x, p.z, 1.5));
        if (bad) { end(); continue; }
        (run ??= { side, pts: [], ys: [] }).pts.push(p);
        run.ys.push(groundY(p.x, p.z));
      }
      end();
    }
    let i = 0;
    for (let a = a0 + P.dress[0]; a < a1 - P.dress[1]; a += 11)
      for (const [c, face] of [[lo + 6, 1], [hi - 6, -1]] as const) {
        const { x, z } = pt(a, c), yaw = P.along === 'x' ? (face > 0 ? 0 : Math.PI) : face * (Math.PI / 2);
        if (streetEdge(x, z).d < 2.5 || SPOTS.some((q) => inZone(q, x, z, 2)) || MASSES.some((m) => inPoly({ x, z }, m.loops[0]))) continue;
        const k = i++ % 4;
        if (k === 1) STREET_TREES.push({ kind: 'block', look: 'palm', x, z, w: 1, d: 1, h: 7 + (i % 3), color: 0 });
        else add(k === 3 ? 'bench' : 'table', x, z, k === 3 ? yaw : 0, i);
      }
  }
  for (const r of PASEO_RAIL) WALLS.push({ pts: r.pts, ys: r.ys, h: 1.2, show: r.pts.map(() => false), kind: 'rail' });
  woodEnds(PASEO_RAIL);
  // la Torre de la Bahía's plaza: four lamps on the diagonals and a bench facing the tower on each side
  {
    const T = torreAt();
    if (T) {
      const ox = Math.sin(T.yaw), oz = Math.cos(T.yaw);
      for (let i = 0; i < 4; i++) {
        const a = T.yaw + Math.PI / 4 + (i * Math.PI) / 2;
        STREET_PROPS.push({ kind: 'lamp', x: T.x + Math.sin(a) * 15, z: T.z + Math.cos(a) * 15, y: 0 });
        const b = T.yaw + (i * Math.PI) / 2, bx = T.x + Math.sin(b) * 12.5, bz = T.z + Math.cos(b) * 12.5;
        if (i !== 0) add('bench', bx, bz, b + Math.PI, i);
      }
      void ox, oz;
    }
  }
  // the plaza: the red stroke's area south of the ring (+z north: the ring's south side is at c.z + ringB)
  const { x0, x1, z0, z1 } = MALL_CLEAR;
  MALL_PLAZA.push([{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }]);
  // its dress (2026-12-21, user's picture: "puestos, alguna fuente… y del lado del pasto plantas y faros"): between the
  // ring and the coast road a row of things along it, the way across (la entrada Central) kept clear: flower islands
  // with a palm and a curved bench, food carts with parasol tables, a pergola with benches, a fountain with dolphins
  // where it's deep enough, lanterns along the coast road; past the coast road, on the grass strip before el Malecón de
  // la Bahía, a winding sand path with agaves, flower beds, palms, benches and lanterns along it
  const coast = roadNamed('la vuelta de los Residenciales'), ringR = roadNamed('la vuelta de la Plaza'), mal = roadNamed('el Malecón de la Bahía');
  const zAt = (r: RoadDef, x: number, pick: (z: number) => boolean) => {
    let b: P2 | null = null, bd = Infinity;
    for (const p of r.dense) if (pick(p.z) && Math.abs(p.x - x) < bd) (bd = Math.abs(p.x - x)), (b = p);
    return b ? b.z : NaN;
  };
  const zr = (x: number) => zAt(ringR, x, (z) => z > c.z) + ringR.w / 2 + 1, zc = (x: number) => zAt(coast, x, (z) => z > -930 && z < -780) - coast.w / 2 - 1;
  const zg0 = (x: number) => zAt(coast, x, (z) => z > -930 && z < -780) + coast.w / 2 + 1.5, zg1 = (x: number) => zAt(mal, x, () => true) - mal.w / 2 - 1.5;
  const clear = (x: number, z: number, m: number) => streetEdge(x, z).d > m && !SPOTS.some((q) => inZone(q, x, z, 2)) && Math.abs(x - c.x) > MALL_CROSS / 2 + 6;
  const mods: [number, PlazaPiece['kind'] | 'food'][] = [[95, 'island'], [122, 'food'], [146, 'island'], [205, 'food'], [236, 'pergola'], [268, 'island'], [297, 'fountain'], [324, 'island']];
  let i = 0;
  for (const [x, kind] of mods) {
    const a = zr(x), b = zc(x), z = (a + b) / 2, depth = b - a;
    if (!(depth > 9)) continue;
    if (kind === 'food') {
      for (const dx of [-4.5, 4.5]) if (clear(x + dx, z - 2.5, 2)) add('cart', x + dx, z - 2.5, 0, i++);
      for (const [dx, dz] of [[-6, 3.5], [0, 4], [6, 3.5]]) if (clear(x + dx, z + dz, 2)) add('table', x + dx, z + dz, 0, i++);
      continue;
    }
    if (kind === 'fountain' && depth < 16) continue;
    if (!clear(x, z, kind === 'fountain' ? 6 : 4.5)) continue;
    const y = groundY(x, z);
    PLAZA_DRESS.push({ kind, x, z, y, yaw: 0 });
    if (kind === 'fountain') BLOCKS.push({ kind: 'block', look: 'hidden', x, z, y, w: 9.6, d: 9.6, h: 1.1, color: 0 });
    else if (kind === 'island') {
      BLOCKS.push({ kind: 'block', look: 'hidden', x, z, y, w: 7, d: 3.4, h: 0.7, color: 0 });
      STREET_TREES.push({ kind: 'block', look: 'palm', x: x + 1.6, z, w: 1, d: 1, h: 7 + (i % 3), color: 0 });
      add('bench', x - 1.2, z + 2.6, 0, i++);
    } else {
      for (const [dx, dz] of [[-4.6, -1.8], [4.6, -1.8], [-4.6, 1.8], [4.6, 1.8]]) BLOCKS.push({ kind: 'block', look: 'hidden', x: x + dx, z: z + dz, y, w: 0.35, d: 0.35, h: 3, color: 0 });
      add('bench', x - 2.2, z, 0, i++);
      add('bench', x + 2.2, z, Math.PI, i++);
    }
  }
  // lanterns along the coast road's side and the ring's
  for (let x = x0 + 6; x < x1 - 2; x += 24)
    for (const z of [zc(x) - 1.5, zr(x) + 1.5]) if (clear(x, z, 1)) STREET_PROPS.push({ kind: 'lamp', x, z, y: 0, style: 'lantern' });
  // the grass strip
  const path: P2[] = [];
  for (let x = 22; x < 322; x += 2) {
    const a = zg0(x), b = zg1(x);
    if (!(b - a > 7)) continue;
    path.push({ x, z: (a + b) / 2 + Math.sin(x / 13) * Math.min(3, (b - a) / 2 - 3) });
  }
  PLAZA_DRESS.push({ kind: 'path', x: 0, z: 0, y: 0, yaw: 0, pts: path });
  let j = 0;
  for (let x = 28; x < 318; x += 6) {
    const a = zg0(x), b = zg1(x);
    if (!(b - a > 9)) continue;
    const pz = (a + b) / 2 + Math.sin(x / 13) * Math.min(3, (b - a) / 2 - 3), side = j % 2 ? 1 : -1, z = pz + side * 3.4;
    if (nearRoad(x, z, 2) || z < a + 1.2 || z > b - 1.2) { j++; continue; }
    const k = j++ % 5;
    if (k === 0) PLAZA_DRESS.push({ kind: 'agaves', x, z, y: groundY(x, z), yaw: x });
    else if (k === 1) LOOKOUT_DRESS.push({ kind: 'bed', x, y: groundY(x, z), z, yaw: 0, v: 1.3 });
    else if (k === 2) STREET_TREES.push({ kind: 'block', look: 'palm', x, z, w: 1, d: 1, h: 6 + (j % 3), color: 0 });
    else if (k === 3) add('bench', x, z, side > 0 ? Math.PI : 0, j);
    else STREET_PROPS.push({ kind: 'lamp', x, z, y: 0, style: 'lantern' });
  }
})();

/** el Mirador's bigger top (2026-12-21, MIR_PLAT): the paving (town.ts sets it, the roundabout's island left as it
 *  was), a pier railing round the south rim from el Mirador del Mar's end to la Subida's fence, the big lamp in the middle
 *  of the top and things to sit at and knock over. */
export const TOP_PLAZAS: { poly: P2[]; c: P2; hole: number; centre: P2; dilateFrom: number }[] = [
  { poly: MIR_PLAT, c: MIRADOR_TOP, hole: MIRADOR_R - 6 + 0.5, centre: MIRADOR_TOP as P2, dilateFrom: 60 },
  { poly: FARO_PLAT, c: FARO_TOP, hole: FARO_R - 6 + 0.5, centre: FARO_TOP as P2, dilateFrom: 0 },
];
export const MIRADOR_RAIL: Rail[] = [];
/** A post at both ends of each wood railing run (2026-12-21). */
function woodEnds(runs: Rail[]) {
  for (const r of runs)
    for (const [i, j] of [[0, 1], [r.pts.length - 1, r.pts.length - 2]]) {
      const a = r.pts[i], b = r.pts[j], l = Math.hypot(a.x - b.x, a.z - b.z) || 1;
      BARRIER_ENDS.push({ x: a.x, z: a.z, y: r.ys[i], dx: (a.x - b.x) / l, dz: (a.z - b.z) / l, len: 0, top: 1.2, kind: 'rail', wood: true });
    }
}
export const MIRADOR_LIGHT = { x: MIRADOR_TOP.x, z: MIRADOR_TOP.z + 86, y: 0 };
TOP_PLAZAS[0].centre = MIRADOR_LIGHT;
(() => {
  const c = MIRADOR_TOP, y = mirY();
  MIRADOR_LIGHT.y = groundY(MIRADOR_LIGHT.x, MIRADOR_LIGHT.z);
  // the rim: the outline's arc points (MIR_RIM off the centre) from the lookout's end on
  const rim = MIR_PLAT.filter((p) => Math.abs(Math.hypot(p.x - c.x, p.z - c.z) - MIR_RIM) < 0.5);
  const sea = roadNamed('el Mirador del Mar');
  const k0 = MIR_PLAT.findIndex((p) => rim.includes(p));
  // (2026-12-22) la Bajada del Mirador's mouth: its rails start at the rim (deck.clear), the wedge north of it is paved
  // and level with it (MIR_APRON). Two runs: a short one across from la Bajada's rail to el Malecón de la Bajada's
  // where they part, and the rim from la Bajada's other rail round to la Subida's fence
  const baj = roadNamed('la Bajada del Mirador');
  MIRADOR_RAIL.push({ side: 1, pts: APRON_CROSS.slice(), ys: APRON_CROSS.map(() => y) });
  if (k0 > 0) {
    const o = baj.w / 2 + 0.2;
    const off = (p: P2) => baj.dense.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > o + 0.3);
    const pts = MIR_PLAT.slice(k0).filter((p) => rim.includes(p) && off(p));
    // (from la Bajada's rail on the far side of its mouth from the wedge)
    const start = deckRails(baj).filter((rl) => rl.side !== 0).map((rl) => rl.pts[0]).sort((p, q) => Math.hypot(p.x - pts[0].x, p.z - pts[0].z) - Math.hypot(q.x - pts[0].x, q.z - pts[0].z))[0];
    if (start && Math.hypot(start.x - pts[0].x, start.z - pts[0].z) < 8) pts.unshift(start);
    // (closed onto the nearest fence end: la Subida's far side)
    const last = pts[pts.length - 1];
    let best: P2 | null = null, bd = 12;
    for (const f of FENCES) for (const q of [f.a, f.b]) { const d = Math.hypot(q.x - last.x, q.z - last.z); if (d < bd) (bd = d), (best = q); }
    if (best) pts.push(best);
    MIRADOR_RAIL.push({ side: 1, pts, ys: pts.map(() => y) });
  }
  MIRADOR_RAIL.forEach((r, k) => {
    WALLS.push({ pts: r.pts, ys: r.ys, h: 1.2, show: r.pts.map(() => false), kind: 'rail' });
    // its free ends: a post (user 2026-12-21: "ponle el remate"); the last run's far end closes onto la Subida's fence
    const ends = k === MIRADOR_RAIL.length - 1 ? [[0, 1]] : [[0, 1], [r.pts.length - 1, r.pts.length - 2]];
    for (const [i, j] of ends) {
      const a = r.pts[i], b = r.pts[j], l = Math.hypot(a.x - b.x, a.z - b.z) || 1;
      BARRIER_ENDS.push({ x: a.x, z: a.z, y: r.ys[i], dx: (a.x - b.x) / l, dz: (a.z - b.z) / l, len: 0, top: 1.2, kind: 'rail', wood: true });
    }
  });
  void sea;
  // the big lamp (collider: a hidden block)
  BLOCKS.push({ kind: 'block', look: 'hidden', x: MIRADOR_LIGHT.x, z: MIRADOR_LIGHT.z, y: MIRADOR_LIGHT.y, w: 3.4, d: 3.4, h: 14, color: 0 });
  const add = (kind: 'cart' | 'table' | 'pot' | 'cooler' | 'bench', x: number, z: number, yaw: number, tint: number) => {
    if (SPOTS.some((s) => inZone(s, x, z, 1.5)) || streetEdge(x, z).d < 2.5 || (!inPoly({ x, z }, MIR_PLAT) && Math.hypot(x - FARO_TOP.x, z - FARO_TOP.z) > FARO_RING - FARO_RING_W / 2)) return;
    STREET_PROPS.push({ kind, x, z, y: PROP_SIZE[kind].h / 2, yaw, tint });
  };
  // round the lamp: six palms and four benches looking at it
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.3, x = MIRADOR_LIGHT.x + Math.cos(a) * 13, z = MIRADOR_LIGHT.z + Math.sin(a) * 13;
    STREET_TREES.push({ kind: 'block', look: 'palm', x, z, w: 1, d: 1, h: 7 + (i % 3), color: 0 });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4, x = MIRADOR_LIGHT.x + Math.sin(a) * 7.5, z = MIRADOR_LIGHT.z + Math.cos(a) * 7.5;
    add('bench', x, z, a + Math.PI, i);
  }
  // along the lookout's inner edge, 3 m in: benches looking out to sea, pots, tables, a cart now and then; lamps
  const edge = MIR_PLAT.slice(0, k0 > 0 ? k0 : MIR_PLAT.length);
  const KINDS = ['bench', 'pot', 'table', 'bench', 'cart', 'table', 'pot', 'cooler'] as const;
  let n = 0, acc = 0;
  for (let i = 1; i < edge.length - 1; i++) {
    acc += Math.hypot(edge[i].x - edge[i - 1].x, edge[i].z - edge[i - 1].z);
    if (acc < 13) continue;
    acc = 0;
    const a = edge[i - 1], b = edge[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    let nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
    if (!inPoly({ x: edge[i].x + nx * 3, z: edge[i].z + nz * 3 }, MIR_PLAT)) (nx = -nx), (nz = -nz);
    const x = edge[i].x + nx * 3, z = edge[i].z + nz * 3, yaw = Math.atan2(-nx, -nz); // (facing out)
    if (n % 3 === 1 && !SPOTS.some((s) => inZone(s, x, z, 1.5))) STREET_PROPS.push({ kind: 'lamp', x, z, y: 0 });
    else add(KINDS[n % KINDS.length], x, z, yaw, n);
    n++;
  }
  // el Faro's top: the same round its rim, 3 m in from el Paseo del Faro, and a few palms
  {
    const Rr = FARO_RING - FARO_RING_W / 2 - 3, N = Math.round((2 * Math.PI * Rr) / 13);
    for (let i = 0; i < N; i++) {
      const t = (i / N) * 2 * Math.PI, x = FARO_TOP.x + Math.cos(t) * Rr, z = FARO_TOP.z + Math.sin(t) * Rr;
      if (streetEdge(x, z).d < 3) continue;
      const yaw = Math.atan2(Math.cos(t), Math.sin(t));
      if (i % 3 === 1) STREET_PROPS.push({ kind: 'lamp', x, z, y: 0 });
      else if (i % 6 === 3) STREET_TREES.push({ kind: 'block', look: 'palm', x, z, w: 1, d: 1, h: 7 + (i % 3), color: 0 });
      else add(KINDS[i % KINDS.length], x, z, yaw, i);
    }
  }
  // lamps round the rim, 3 m in
  for (const r of MIRADOR_RAIL)
    for (let i = 4; i < r.pts.length - 2; i += 9) {
      const p = r.pts[i], d = Math.hypot(p.x - c.x, p.z - c.z), x = p.x - ((p.x - c.x) / d) * 3, z = p.z - ((p.z - c.z) / d) * 3;
      if (streetEdge(x, z).d > 2 && !SPOTS.some((s) => inZone(s, x, z, 1.5))) STREET_PROPS.push({ kind: 'lamp', x, z, y: 0 });
    }
})();

/** el Mirador's boardwalk (2026-12-20, user: "en las orillas un mirador" like el mirador del Faro, all round): the
 *  ring's outer fence lines (balustrade) and, out from them, a wood walk up to 9 m wide (narrower where another road
 *  or its fence comes near; none where < 3 m). Draw only: the balustrade keeps the van off it. */
export const MIRADOR_WALK: { pts: P2[]; ys: number[]; out: P2[]; ws: number[] }[] = (() => {
  const c = MIRADOR_TOP, R = MIRADOR_R + 6, out: { pts: P2[]; ys: number[]; out: P2[]; ws: number[] }[] = [];
  let cur: { pts: P2[]; ys: number[] } | null = null;
  const lines: { pts: P2[]; ys: number[] }[] = [];
  for (const f of FENCES) {
    const da = Math.hypot(f.a.x - c.x, f.a.z - c.z), db = Math.hypot(f.b.x - c.x, f.b.z - c.z);
    const ok = da > R - 0.5 && da < R + 2.5 && db > R - 0.5 && db < R + 2.5;
    if (!ok) { cur = null; continue; }
    const last = cur?.pts.at(-1);
    if (cur && last && Math.hypot(last.x - f.a.x, last.z - f.a.z) < 0.05) (cur.pts.push(f.b), cur.ys.push(f.yb));
    else lines.push((cur = { pts: [f.a, f.b], ys: [f.ya, f.yb] }));
  }
  for (const L of lines) {
    const o = L.pts.map((p) => { const d = Math.hypot(p.x - c.x, p.z - c.z) || 1; return { x: (p.x - c.x) / d, z: (p.z - c.z) / d }; });
    const raw = L.pts.map((p, i) => {
      let w = 0;
      for (let t = 2; t <= 9.01; t += 0.5) {
        if (nearRoad(p.x + o[i].x * t, p.z + o[i].z * t, 1.4)) break;
        w = t;
      }
      return w;
    });
    // (smoothed: the narrowest within ~6 m either side)
    const ws = raw.map((_w, i) => Math.min(...raw.slice(Math.max(0, i - 3), i + 4)));
    // split where it's too narrow
    let seg: number[] = [];
    const flush = () => {
      if (seg.length >= 3) out.push({ pts: seg.map((i) => L.pts[i]), ys: seg.map((i) => L.ys[i]), out: seg.map((i) => o[i]), ws: seg.map((i) => ws[i]) });
      seg = [];
    };
    ws.forEach((w, i) => (w >= 3 ? seg.push(i) : flush()));
    flush();
  }
  return out;
})();

// ---- more life (2026-12-21, user's pictures): "faltan más objetos en el muelle de la rueda de la fortuna"; el
// Mirador's and el Faro's plazas "poner más cosas"; "alrededor de su subida adornar más… flores y árboles" ----
(() => {
  const GREEN = 0x5fae4e;
  const busy = (x: number, z: number, m: number) =>
    SPOTS.some((s) => inZone(s, x, z, 2.5)) ||
    STREET_PROPS.some((p) => Math.abs(p.x - x) < m && Math.abs(p.z - z) < m) ||
    LOOKOUT_DRESS.some((q) => q.kind !== 'string' && Math.abs(q.x - x) < m && Math.abs(q.z - z) < m) ||
    STREET_TREES.some((t) => Math.abs(t.x - x) < m && Math.abs(t.z - z) < m) ||
    BLOCKS.some((b) => Math.abs(b.x - x) < Math.max(b.w, b.d) / 2 + m && Math.abs(b.z - z) < Math.max(b.w, b.d) / 2 + m);
  const prop = (kind: 'cart' | 'table' | 'pot' | 'cooler' | 'bench' | 'bin' | 'lamp', x: number, z: number, yaw: number, tint: number) =>
    STREET_PROPS.push(kind === 'lamp' ? { kind, x, z, y: 0, style: 'lantern' } : { kind, x, z, y: PROP_SIZE[kind].h / 2, yaw, tint });
  const look = (kind: LookoutItem['kind'], x: number, z: number, v: number, yaw = 0) => LOOKOUT_DRESS.push({ kind, x, y: surfaceY(x, z), z, yaw, v });
  const string = (a: P2, b: P2, h: number, v: number) => {
    const y = Math.max(surfaceY(a.x, a.z), surfaceY(b.x, b.z)) + h;
    LOOKOUT_DRESS.push({ kind: 'string', x: a.x, y, z: a.z, yaw: 0, v, to: { x: b.x, y, z: b.z } });
  };
  const palm = (x: number, z: number, h: number) => STREET_TREES.push({ kind: 'block', look: 'palm', x, z, y: surfaceY(x, z), w: 1, d: 1, h, color: 0 });
  const tree = (x: number, z: number, h: number, jac: boolean) =>
    STREET_TREES.push({ kind: 'block', look: 'tree', x, z, y: surfaceY(x, z) - 0.1, w: 1, d: 1, h, color: jac ? JACARANDA : GREEN });

  // la plaza de la Rueda (62 m wide, the wheel's 38 × 22 base in its middle): a fair round the wheel. u along the
  // plaza from the pier it leaves (0 … 90), v across (±31); kept clear: the way in (u < 14, its zone), 8 m lanes round
  // the base (|v| 11–19, u 59–67) and the rail's own dress (|v| > 26)
  {
    const r = ROADS.find((q) => q.name === 'la plaza de la Rueda'), f = ferrisAt();
    if (r && f) {
      const a = r.dense[0], e = r.dense[r.dense.length - 1], L = Math.hypot(e.x - a.x, e.z - a.z);
      const tx = (e.x - a.x) / L, tz = (e.z - a.z) / L, nx = tz, nz = -tx;
      const P = (u: number, v: number) => ({ x: a.x + tx * u + nx * v, z: a.z + tz * u + nz * v });
      const yawTo = (dx: number, dz: number) => Math.atan2(dx, dz);
      const along = yawTo(tx, tz);
      let m = 0;
      for (let u = 17; u <= 55; u += 7, m++)
        for (const sd of [-1, 1]) {
          const at = (vv: number, du = 0) => P(u + du, sd * vv), lane = yawTo(-nx * sd, -nz * sd); // (facing the lane)
          const k = (m + (sd > 0 ? 2 : 0)) % 4;
          if (k === 0) {
            const q = at(22.5), c = at(22.8, 2.6);
            if (!busy(q.x, q.z, 1.5)) prop('cart', q.x, q.z, lane, m * 5 + 1);
            if (!busy(c.x, c.z, 1)) prop('cooler', c.x, c.z, along, m);
          } else if (k === 1) {
            for (const du of [-2.2, 2.2]) { const q = at(23.5, du); if (!busy(q.x, q.z, 1.2)) prop('table', q.x, q.z, 0, m * 3 + du); }
          } else if (k === 2) {
            const q = at(23.5);
            if (!busy(q.x, q.z, 2)) {
              look('bed', q.x, q.z, 1.7);
              palm(q.x, q.z, 6 + (m % 3));
              const b = at(20.6);
              prop('bench', b.x, b.z, lane + Math.PI, m);
            }
          } else {
            const q = at(22.5), p2 = at(24.5, 2);
            if (!busy(q.x, q.z, 1.2)) look('balloons', q.x, q.z, m * 2 + 1, along);
            if (!busy(p2.x, p2.z, 1.2)) prop('pot', p2.x, p2.z, 0, m);
          }
          // a lantern at the lane's edge every other stop, papel picado from it to the rail
          if (m % 2 === 0) {
            const l = at(20.2, 3.5), rl = at(30.9, 3.5);
            if (!busy(l.x, l.z, 0.8)) (prop('lamp', l.x, l.z, 0, 0), string(l, rl, 4.4, m % 4 ? 0 : 2));
          }
        }
      // the far end past the wheel (u 70 … 88): a round flower bed with two palms, benches round it looking in,
      // carts and parasol tables either side, lanterns with bulbs between them
      {
        const c = P(79, 0);
        look('bed', c.x, c.z, 3);
        for (const v of [-1.2, 1.2]) { const q = P(79, v); palm(q.x, q.z, 7 + (v > 0 ? 1 : 0)); }
        for (let i = 0; i < 4; i++) {
          const t = (i / 4) * Math.PI * 2 + Math.PI / 4, q = { x: c.x + Math.cos(t) * 5.4, z: c.z + Math.sin(t) * 5.4 };
          prop('bench', q.x, q.z, Math.atan2(c.x - q.x, c.z - q.z) + Math.PI, i);
        }
        for (const sd of [-1, 1]) {
          const q = P(76, sd * 13), t1 = P(82, sd * 12), t2 = P(82, sd * 16.5), cl = P(73, sd * 16);
          if (!busy(q.x, q.z, 1.5)) prop('cart', q.x, q.z, yawTo(-nx * sd, -nz * sd), sd > 0 ? 3 : 4);
          for (const t of [t1, t2]) if (!busy(t.x, t.z, 1.2)) prop('table', t.x, t.z, 0, t.x);
          if (!busy(cl.x, cl.z, 1)) prop('cooler', cl.x, cl.z, along, 2);
          const l1 = P(71, sd * 8), l2 = P(87, sd * 8);
          prop('lamp', l1.x, l1.z, 0, 0), prop('lamp', l2.x, l2.z, 0, 0), string(l1, l2, 4.2, 1);
          for (const u of [72, 86]) { const q2 = P(u, sd * 21); if (!busy(q2.x, q2.z, 1.2)) look('balloons', q2.x, q2.z, u + sd, along); }
        }
      }
    }
  }

  // the two tops: groves, cafés and flower islands spread over the paving, clear of the streets, the zones, the
  // boards and what's there
  const cluster = (x: number, z: number, i: number, face: number) => {
    const k = i % 5, rot = (a: number, d: number) => ({ x: x + Math.sin(face + a) * d, z: z + Math.cos(face + a) * d });
    if (k === 0 || k === 3) {
      // a shade tree in a flower bed, benches round it looking out
      look('bed', x, z, 2.2);
      tree(x, z, 4.5 + (i % 2), k === 0);
      for (const a of [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3]) { const q = rot(a, 4.6); prop('bench', q.x, q.z, face + a, i); }
    } else if (k === 1) {
      // a little café: a cart, three parasol tables, a cooler, two lanterns with papel picado between them
      const c = rot(0, 2.5); prop('cart', c.x, c.z, face + Math.PI, i * 3 + 1);
      for (const [a, d] of [[2.3, 3], [-2.3, 3], [Math.PI, 3.6]] as const) { const q = rot(a, d); prop('table', q.x, q.z, 0, i * 2 + a); }
      const co = rot(1.2, 3.4); prop('cooler', co.x, co.z, face, i);
      const l1 = rot(Math.PI / 2, 6), l2 = rot(-Math.PI / 2, 6);
      prop('lamp', l1.x, l1.z, 0, 0), prop('lamp', l2.x, l2.z, 0, 0), string(l1, l2, 4.3, 0);
    } else if (k === 2) {
      // palms in a flower bed, pots and balloons
      look('bed', x, z, 1.8);
      palm(x + 0.5, z, 7 + (i % 3)), palm(x - 0.6, z + 0.4, 6);
      for (const a of [Math.PI / 2, -Math.PI / 2]) { const q = rot(a, 3.6); prop('pot', q.x, q.z, 0, i + a); }
      const b = rot(Math.PI, 3.4); look('balloons', b.x, b.z, i * 3, face);
    } else {
      // a ring of flowers round a lantern, a bench either side, a bin
      look('bed', x, z, 1.4);
      prop('lamp', x, z, 0, 0);
      for (const a of [Math.PI / 2, -Math.PI / 2]) { const q = rot(a, 3.8); prop('bench', q.x, q.z, face + a, i); }
      const q = rot(Math.PI, 3.2); prop('bin', q.x, q.z, 0, i);
    }
  };
  const roomFor = (x: number, z: number) => !busy(x, z, 7.5) && streetEdge(x, z).d > 7 && !nearRoad(x, z, 6);
  // el Mirador: a 22 m grid over the top, off the roundabout and the lookout's inner half
  {
    const xs = MIR_PLAT.map((p) => p.x), zs = MIR_PLAT.map((p) => p.z), c = MIRADOR_TOP;
    let i = 0;
    for (let x = Math.min(...xs) + 11; x < Math.max(...xs); x += 22)
      for (let z = Math.min(...zs) + 11; z < Math.max(...zs); z += 22) {
        const ox = x + ((Math.round(z / 22) % 2) * 11), p = { x: ox, z };
        if (!inMirPlat(p) || Math.hypot(ox - c.x, z - c.z) < MIRADOR_R + 16 || Math.hypot(ox - MIRADOR_LIGHT.x, z - MIRADOR_LIGHT.z) < 20 || !roomFor(ox, z)) continue;
        // (not on the lookout's boards, nor within 6 m of its inner edge)
        if (nearRoad(ox, z, 6, undefined) ) continue;
        cluster(ox, z, i++, Math.atan2(ox - c.x, z - c.z));
      }
  }
  // el Faro: two rings round the lighthouse's roundabout, between it and el Paseo del Faro
  {
    const c = FARO_TOP;
    let i = 1;
    for (const R of [47, 60]) {
      const n = Math.round((2 * Math.PI * R) / 24);
      for (let j = 0; j < n; j++) {
        const t = ((j + (R === 60 ? 0.5 : 0)) / n) * Math.PI * 2, x = c.x + Math.cos(t) * R, z = c.z + Math.sin(t) * R;
        if (!roomFor(x, z)) continue;
        cluster(x, z, i++, Math.atan2(x - c.x, z - c.z));
      }
    }
  }

  // the hillsides along la Subida and la calle del Faro, outside their railings: shade trees (some jacarandas, palms
  // on el Faro's sea side), flowering bushes and agaves, in two staggered rows on each side. Draw only beyond the
  // railing (the trees' trunks get colliders like every street tree: nobody gets there)
  const massNear = (x: number, z: number) => MASSES.some((ms) => {
    const l = ms.loops[0];
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const q of l) (x0 = Math.min(x0, q.x)), (x1 = Math.max(x1, q.x)), (z0 = Math.min(z0, q.z)), (z1 = Math.max(z1, q.z));
    return x > x0 - 4 && x < x1 + 4 && z > z0 - 4 && z < z1 + 4;
  });
  for (const nm of ['la Subida', 'la calle del Faro']) {
    const r = roadNamed(nm), pts = r.dense, hw = r.w / 2, faro = nm !== 'la Subida';
    let acc = 0, st = 0;
    for (let k = 1; k < pts.length - 1; k++) {
      acc += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z);
      if (acc < 8) continue;
      acc = 0;
      st++;
      const n = mitreAt(pts, k);
      for (const sd of [-1, 1])
        for (const row of [0, 1]) {
          if ((st + row) % 2 === 1 && row === 1) continue; // (the far row every other station: staggered)
          const o = hw + (row ? 11 + ((st * 7) % 5) : 3.6 + ((st * 3) % 3) * 0.6), x = pts[k].x + n.nx * sd * o, z = pts[k].z + n.nz * sd * o;
          if (landDist(x, z) < 3 || groundY(x, z) < WATER_Y + 1.5 || nearRoad(x, z, 3) || inMirPlat({ x, z }) || Math.hypot(x - FARO_TOP.x, z - FARO_TOP.z) < FARO_RING + 9) continue;
          if (massNear(x, z) || busy(x, z, 3.5)) continue;
          const kind = (st * 2 + row + (sd > 0 ? 1 : 0)) % 6, y = groundY(x, z);
          if (kind === 0 || kind === 3) tree(x, z, 4 + ((st + row) % 3) * 0.6, kind === 3 && !faro);
          else if (kind === 5 && faro) palm(x, z, 6 + (st % 3));
          else if (kind === 5) tree(x, z, 4.4, false);
          else {
            const e = 0.5, gx = (groundY(x + e, z) - groundY(x - e, z)) / (2 * e), gz = (groundY(x, z + e) - groundY(x, z - e)) / (2 * e);
            LOOKOUT_DRESS.push({ kind: 'shrubs', x, y, z, yaw: 0, v: 1.6 + ((st + row) % 3) * 0.4, to: { x: gx, y: 0, z: gz } });
          }
        }
    }
  }
})();

// lamps on the wood decks and the lookout tops: lanterns (2026-12-21)
for (const p of STREET_PROPS)
  if (p.kind === 'lamp' && (DECKS.some((r) => r.deck?.wood && nearRoad(p.x, p.z, 0.5) && segNear(r, p.x, p.z)) || inMirPlat(p) || Math.hypot(p.x - FARO_TOP.x, p.z - FARO_TOP.z) < FARO_RING)) p.style = 'lantern';
function segNear(r: RoadDef, x: number, z: number): boolean {
  for (let k = 0; k + 1 < r.pts.length; k++) if (segDist({ x, z }, r.pts[k], r.pts[k + 1]).d < r.w / 2 + 0.5) return true;
  return false;
}

export const PROPS: PropDef[] = [
  ...(() => {
    const s = roadNamed('el Muelle Dos');
    const e = s.dense[s.dense.length >> 1];
    return crateStack(e.x, e.z, 3);
  })(),
  ...CITY.lamps,
  ...STREET_PROPS,
];

const SPAWN_XZ = (() => {
  const s = roadNamed('la Salida');
  // (user 2026-12-20: 8 m off the garage the camera sat inside it; now ~21 m out, at the yard's neck)
  return s.dense[s.dense.length - 15];
})();
/** Where the view dresses the landmarks (2026-12-20 pass: Estadio Bahía, el Faro, el Mirador, la Salida's arch). */
export const MALL_INFO = { c: MALL.c, w: MALL.w, streetW: 12, ringA: MALL.ringA, ringB: MALL.ringB, p: MALL_P, cross: MALL_CROSS };
export const LANDMARKS = (() => {
  const sal = roadNamed('la Salida');
  const a = sal.dense[sal.dense.length - ARCH_AT], b = sal.dense[sal.dense.length - ARCH_AT - 2];
  return {
    stadium: { c: STADIUM.c, r: STADIUM.r, ring: STADIUM.ring, y: stadiumY(), gates: STADIUM_GATES, pitch: PITCH },
    faro: { c: FARO_TOP, y: faroY(), r: FARO_R },
    mirador: { c: MIRADOR_TOP, y: mirY(), r: MIRADOR_R },
    salida: { c: a, y: groundY(a.x, a.z), yaw: Math.atan2(b.x - a.x, b.z - a.z), w: sal.w },
  };
})();
/** At la Salida, looking north into the south island. */
export const SPAWN: { pos: Vec3; yaw: number } = { pos: { x: SPAWN_XZ.x, y: groundY(SPAWN_XZ.x, SPAWN_XZ.z) + 1.4, z: SPAWN_XZ.z }, yaw: 0 };


export interface DynamicProp {
  def: PropDef;
  body: RAPIER.RigidBody;
}

/** Is this collider the ground height field? (feelers and the camera ignore it) */
export function isTerrain(c: RAPIER.Collider): boolean {
  return c.shape.type === RAPIER.ShapeType.HeightField;
}

/** Deck pieces (bridges, piers), their rails and the fences: the camera must not treat them as walls. */
export const DECK_COLLIDERS = new WeakSet<RAPIER.Collider>();
/** The jump bumps' colliders by id (the dev bump tool turns one off while it is being moved). */
export const BUMP_COLLIDERS = new Map<string, RAPIER.Collider>();
/** The towns' blocks (one wall per outline loop). */
export const MASS_COLLIDERS = new WeakSet<RAPIER.Collider>();
/** wall colliders -> their wall (for the slide assist) */
const WALL_OF = new WeakMap<RAPIER.Collider, Wall>();
const SLIDING = new WeakMap<RAPIER.RigidBody, boolean>();
/** debug: the wall a collider belongs to */
export function wallOf(c: RAPIER.Collider): Wall | undefined {
  return WALL_OF.get(c);
}

/** Arcade assist (user 2026-12-18): grazing a wall or a fence keeps your speed along it, nudges you off a little and
 * turns the van with it (the tyres would otherwise fight the wall and stop you dead). Only a real graze: the user
 * wants to crash into things (2026-12-19: at 45° the assist used to swallow the hit), so past `SLIDE_MAX` (buildings
 * 20°, fences/rails 30°) it's left to the physics: that's a crash. Call after each world step. */
const SLIDE_MAX = { mass: 20, fence: 20, rail: 20, island: 30 } as const; // (user 2026-12-19: rails crash like the houses)
const LAST_POS = new WeakMap<RAPIER.RigidBody, { x: number; z: number }>();
export function wallSlide(world: RAPIER.World, body: RAPIER.RigidBody, before?: { x: number; y: number; z: number }): void {
  const p = body.translation();
  const last = LAST_POS.get(body);
  LAST_POS.set(body, { x: p.x, z: p.z });
  const moved = last ? Math.hypot(p.x - last.x, p.z - last.z) : Infinity;
  let best: { ox: number; oz: number; d: number; kind: Wall['kind'] } | null = null;
  for (let ci = 0; ci < body.numColliders(); ci++)
    world.contactPairsWith(body.collider(ci), (o) => {
      const w = WALL_OF.get(o);
      if (!w) return;
      // (segDist inlined, squared until a nearer one: this runs every step for every pair the van's box touches,
      // long mass outlines included, and its objects were ~3 MB/s of garbage, fps-drops session 2026-12-22)
      for (let i = 0; i + 1 < w.pts.length; i++) {
        const a = w.pts[i], b = w.pts[i + 1];
        const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2));
        const qx = a.x + dx * t, qz = a.z + dz * t, ex = p.x - qx, ez = p.z - qz, d2 = ex * ex + ez * ez;
        if (best && d2 >= best.d * best.d) continue;
        const d = Math.sqrt(d2), l = d || 1;
        best = { ox: ex / l, oz: ez / l, d, kind: w.kind };
      }
    });
  if (!best || (best as { d: number }).d > 4) {
    SLIDING.set(body, false);
    return;
  }
  const { ox, oz, kind } = best as { ox: number; oz: number; kind: Wall['kind'] };
  const v = before ?? body.linvel(); // the velocity before the step's impact, when given
  const sp = Math.hypot(v.x, v.z);
  const vn = v.x * ox + v.z * oz; // < 0: into the wall
  if (sp < 4 || vn > 0.5) return;
  // jammed in a corner (the wall's end, another wall, a kerb): the van barely moved, so don't keep shoving it
  if (moved < sp * world.timestep * 0.35) {
    SLIDING.set(body, false);
    return;
  }
  const incidence = Math.asin(Math.min(1, Math.max(0, -vn / sp)));
  if (incidence > (SLIDE_MAX[kind] * Math.PI) / 180) {
    SLIDING.set(body, false);
    return;
  }
  const tx = v.x - vn * ox, tz = v.z - vn * oz, ts = Math.hypot(tx, tz) || 1;
  const first = !SLIDING.get(body);
  SLIDING.set(body, true);
  const keep = sp * (first ? 1 - 0.25 * Math.sin(incidence) : 1); // a scrape costs a little, more the steeper it was
  body.setLinvel({ x: (tx / ts) * keep + ox * 0.2, y: body.linvel().y, z: (tz / ts) * keep + oz * 0.2 }, true);
  // turn the van along the wall
  const q = body.rotation();
  const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y); // local +z in world
  const cross = fx * (tz / ts) - fz * (tx / ts); // > 0: the wall's direction is to the van's left (+y turn)
  const along = fx * (tx / ts) + fz * (tz / ts);
  const av = body.angvel();
  body.setAngvel({ x: av.x, y: Math.sign(along) * -cross * 4 + av.y * 0.5, z: av.z }, true);
}

/** Rotation: yaw about Y, then pitch about the local X. */
function yawPitch(yaw: number, pitch: number) {
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
  return { x: cy * sp, y: sy * cp, z: -sy * sp, w: cy * cp };
}

export function buildLevel(world: RAPIER.World): DynamicProp[] {
  const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(
    RAPIER.ColliderDesc.heightfield(GRID_N, GRID_N, HEIGHTS, { x: MAP_HALF * 2, y: 1, z: MAP_HALF * 2 }).setFriction(0.9),
    fixed,
  );
  // invisible walls at the map edge
  const t = 2, H = 160;
  for (const [x, z, hx, hz] of [
    [0, MAP_HALF + t, MAP_HALF, t],
    [0, -MAP_HALF - t, MAP_HALF, t],
    [MAP_HALF + t, 0, t, MAP_HALF],
    [-MAP_HALF - t, 0, t, MAP_HALF],
  ] as const)
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, H, hz).setTranslation(x, 0, z).setFriction(0.2), fixed);
  for (const b of BLOCKS) {
    const yaw = b.yaw ?? 0;
    const y = b.y ?? groundY(b.x, b.z);
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2)
        .setTranslation(b.x, y + b.h / 2, b.z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
        .setFriction(0.2)
        .setRestitution(0.2),
      fixed,
    );
  }
  // trees standing in the open islands (and el Parque's): a solid trunk (the camera looks past it)
  // the islands' monuments (2026-12-20): a box each, the camera looks past them like the trees
  for (const m of MONUMENTS) {
    if (!m.box) continue;
    const c = world.createCollider(
      RAPIER.ColliderDesc.cuboid(m.box.w / 2, m.box.h / 2, m.box.d / 2)
        .setTranslation(m.x, m.y + m.box.h / 2, m.z)
        .setRotation({ x: 0, y: Math.sin(m.yaw / 2), z: 0, w: Math.cos(m.yaw / 2) })
        .setFriction(0.2)
        .setRestitution(0.2),
      fixed,
    );
    DECK_COLLIDERS.add(c);
  }
  for (const t of [...ISLAND_TREES, ...DECOR.filter((b) => b.look === 'tree'), ...STREET_TREES]) {
    const y = t.y ?? groundY(t.x, t.z);
    const tw = t.look === 'palm' ? 0.22 : 0.3;
    const c = world.createCollider(RAPIER.ColliderDesc.cuboid(tw, t.h / 2, tw).setTranslation(t.x, y + t.h / 2, t.z).setFriction(0.2).setRestitution(0.2), fixed);
    DECK_COLLIDERS.add(c);
  }
  // decks: one continuous surface per deck (a trimesh strip at the road's height), over the embankments too, so
  // there is no lip where it meets the street and no slab side to get wedged against
  for (const r of DECKS) {
    const pts = r.dense, hw = r.w / 2, v: number[] = [], idx: number[] = [];
    for (let k = 0; k < pts.length; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      v.push(pts[k].x + nx * hw, r.prof[k], pts[k].z + nz * hw, pts[k].x - nx * hw, r.prof[k], pts[k].z - nz * hw);
      if (k > 0) {
        const i = (k - 1) * 2;
        // (wound to face up: FIX_INTERNAL_EDGES makes a trimesh one-sided, and facing down the wheels' rays still found
        // it but every loose prop on a deck fell through it into the sea when hit, user 2026-12-21)
        idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
      }
    }
    const desc = RAPIER.ColliderDesc.trimesh(new Float32Array(v), new Uint32Array(idx), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES);
    DECK_COLLIDERS.add(world.createCollider(desc.setFriction(0.9), fixed));
  }
  // el Parque de las Jacarandas' lake bridge: its deck, the same kind of strip, wound up
  {
    const D = PARK.lake.deck, v: number[] = [], idx: number[] = [], n = 24;
    for (let k = 0; k <= n; k++) {
      const t = k / n, z = D.a.z + (D.b.z - D.a.z) * t, y = parkBridgeY(t);
      v.push(D.a.x - D.hw, y, z, D.a.x + D.hw, y, z);
      if (k > 0) { const i = (k - 1) * 2; idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }
    }
    const desc = RAPIER.ColliderDesc.trimesh(new Float32Array(v), new Uint32Array(idx), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES);
    DECK_COLLIDERS.add(world.createCollider(desc.setFriction(0.9), fixed));
  }
  // the jump bumps: the street's hump, on the physics ground (wound up, like the decks)
  BUMP_COLLIDERS.clear();
  for (const b of BUMPS) {
    const m = bumpMesh(b, streetY);
    const c = world.createCollider(RAPIER.ColliderDesc.trimesh(m.pos, m.idx, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.9), fixed);
    DECK_COLLIDERS.add(c);
    BUMP_COLLIDERS.set(b.id, c);
  }
  for (const w of WALLS) {
    const v: number[] = [], idx: number[] = [];
    w.pts.forEach((p, i) => v.push(p.x, w.ys[i] - 1.5, p.z, p.x, w.ys[i] + w.h, p.z));
    for (let i = 0; i + 1 < w.pts.length; i++) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    // a trimesh only stops you from its front: the blocks' walls are wound outward; fences and rails get a second,
    // reversed copy (user 2026-12-20 drove through el Faro's fence from its back side and down the hill)
    const sides = w.kind === 'mass' ? [idx] : [idx, idx.map((_, i) => idx[i - (i % 3) + 2 - (i % 3)])];
    for (const tri of sides) {
      const desc = RAPIER.ColliderDesc.trimesh(new Float32Array(v), new Uint32Array(tri), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES);
      // slippery, a little bounce: brushing a wall nudges you along instead of stopping you
      const c = world.createCollider(desc.setFriction(0).setRestitution(0.15), fixed);
      if (w.kind === 'fence' || w.kind === 'rail') c.setCollisionGroups(GROUP_BARRIER);
      // (fences and rails: the camera looks past them; the blocks' walls keep it out of the houses)
      (w.kind === 'mass' ? MASS_COLLIDERS : DECK_COLLIDERS).add(c);
      WALL_OF.set(c, w);
    }
  }
  const props: DynamicProp[] = [];
  for (const p of PROPS) {
    const lamp = p.kind === 'lamp' || p.kind === 'light';
    // everything stands fixed (a thin 5 m pole tipped over by itself; crates on a slope slid off) until the van comes
    // close: `armLamps` frees them (the crate stack on el Muelle Dos stays as it was, dynamic)
    const body = world.createRigidBody(
      (p.kind === 'crate' && p.y > 0.5 + 0.01 && !STREET_PROPS.includes(p) ? RAPIER.RigidBodyDesc.dynamic() : STREET_PROPS.includes(p) || lamp ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic())
        .setTranslation(p.x, surfaceY(p.x, p.z) + (lamp ? PROP_SIZE[p.kind as 'lamp' | 'light'].h / 2 + 0.02 : p.y), p.z)
        .setRotation({ x: 0, y: Math.sin((p.yaw ?? 0) / 2), z: 0, w: Math.cos((p.yaw ?? 0) / 2) })
        .setLinearDamping(0.3)
        .setAngularDamping(0.4),
    );
    let cd: RAPIER.ColliderDesc;
    if (p.kind === 'cone') {
      const s = PROP_SIZE.cone;
      cd = RAPIER.ColliderDesc.cone(s.h / 2, s.r).setMass(s.mass);
    } else if (p.kind === 'crate') {
      const s = PROP_SIZE.crate;
      cd = RAPIER.ColliderDesc.cuboid(s.s / 2, s.s / 2, s.s / 2).setMass(s.mass);
    } else if (lamp) {
      const s = PROP_SIZE[p.kind as 'lamp' | 'light'];
      cd = RAPIER.ColliderDesc.cylinder(s.h / 2, s.r).setMass(s.mass);
    } else if (p.kind === 'bench') {
      const s = PROP_SIZE.bench;
      cd = RAPIER.ColliderDesc.cuboid(s.w / 2, s.h / 2, s.d / 2).setMass(s.mass);
    } else if (p.kind === 'cart' || p.kind === 'cooler' || p.kind === 'lounger') {
      const s = PROP_SIZE[p.kind];
      cd = RAPIER.ColliderDesc.cuboid(s.w / 2, s.h / 2, s.d / 2).setMass(s.mass);
    } else if (p.kind === 'table' || p.kind === 'pot' || p.kind === 'parasol') {
      const s = PROP_SIZE[p.kind];
      cd = RAPIER.ColliderDesc.cylinder(s.h / 2, s.r).setMass(s.mass);
    } else if (p.kind === 'bin' || p.kind === 'bollard') {
      const s = PROP_SIZE[p.kind];
      cd = RAPIER.ColliderDesc.cylinder(s.h / 2, s.r).setMass(s.mass);
    } else {
      const s = PROP_SIZE.barrel;
      cd = RAPIER.ColliderDesc.cylinder(s.h / 2, s.r).setMass(s.mass);
    }
    const pc = world.createCollider(cd.setFriction(0.6).setRestitution(0.3), body);
    if (!lamp) pc.setCollisionGroups(GROUP_LOOSE);
    props.push({ def: p, body });
  }
  return props;
}

/** Collision groups (membership << 16 | filter; Rapier's default is all): the loose props (everything but lamps and
 *  traffic lights) don't touch fences and rails (2026-12-21, user: "choco y me detiene" on the piers: a cart or a bench
 *  pinned between the van and a pier's rail stopped the van dead like a wall; now it goes over the rail into the sea). */
const GROUP_BARRIER = (0x0004 << 16) | 0xfffd, GROUP_LOOSE = (0x0002 << 16) | 0xfffb;
const LAMP_ARM_R = 3.5; // (plus the prop's own reach: a 2.6 m cart armed late stopped the van dead)
/** Free the street lamps the van is about to hit (fixed until then, so they never fall by themselves). Call each step. */
export function armLamps(props: DynamicProp[], x: number, z: number): void {
  for (const p of props) {
    // (the distance first: asking Rapier isFixed() of every prop on the map each step was ~2 MB/s of garbage)
    if (Math.abs(p.def.x - x) > LAMP_ARM_R + 1.8 || Math.abs(p.def.z - z) > LAMP_ARM_R + 1.8) continue;
    const R = LAMP_ARM_R + (p.def.kind === 'cart' || p.def.kind === 'table' || p.def.kind === 'pot' || p.def.kind === 'lounger' ? 1.8 : 0);
    if (Math.abs(p.def.x - x) > R || Math.abs(p.def.z - z) > R || !p.body.isFixed()) continue;
    p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  }
}

// ---------------------------------------------------------------------------
// routes: rides are paid and timed by the shortest way along the roads, not as the crow flies

/** Edge segments bucketed for `locate`. */
const EDGE_GRID = (() => {
  const g = new Map<number, [number, number][]>();
  GRAPH.edges.forEach((e, ei) => {
    for (let k = 0; k < e.pts.length - 1; k++) {
      const a = e.pts[k], b = e.pts[k + 1];
      for (let cx = Math.floor((Math.min(a.x, b.x) - 20) / SEG_CELL); cx <= Math.floor((Math.max(a.x, b.x) + 20) / SEG_CELL); cx++)
        for (let cz = Math.floor((Math.min(a.z, b.z) - 20) / SEG_CELL); cz <= Math.floor((Math.max(a.z, b.z) + 20) / SEG_CELL); cz++) {
          const key = cx * 100000 + cz;
          let l = g.get(key);
          if (!l) g.set(key, (l = []));
          l.push([ei, k]);
        }
    }
  });
  return g;
})();

/** Where a point sits on the road graph: the closest edge, how far along it, and the way to each of its ends. */
function locate(p: P2): { e: number; s: number; pts: [P2[], P2[]] } {
  let best = { d: Infinity, e: 0, k: 0, t: 0 };
  const test = (ei: number, k: number) => {
    const ed = GRAPH.edges[ei];
    const { d, t } = segDist(p, ed.pts[k], ed.pts[k + 1]);
    if (d < best.d) best = { d, e: ei, k, t };
  };
  const near = EDGE_GRID.get(Math.floor(p.x / SEG_CELL) * 100000 + Math.floor(p.z / SEG_CELL));
  if (near) for (const [ei, k] of near) test(ei, k);
  if (best.d === Infinity) GRAPH.edges.forEach((ed, ei) => ed.pts.forEach((_, k) => k < ed.pts.length - 1 && test(ei, k)));
  const ed = GRAPH.edges[best.e];
  const a = ed.pts[best.k], b = ed.pts[best.k + 1];
  const q = { x: a.x + (b.x - a.x) * best.t, z: a.z + (b.z - a.z) * best.t };
  const toA = [q, ...ed.pts.slice(0, best.k + 1).reverse()];
  const toB = [q, ...ed.pts.slice(best.k + 1)];
  return { e: best.e, s: polyLen(toA), pts: [toA, toB] };
}

function dijkstra(from: number): { dist: Float64Array; prev: Int32Array } {
  const n = GRAPH.nodes.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1); // edge index used to arrive
  const done = new Uint8Array(n);
  dist[from] = 0;
  // binary heap of (dist, node); stale entries are skipped
  const hd: number[] = [0], hn: number[] = [from];
  const push = (d: number, v: number) => {
    let i = hd.length;
    hd.push(d), hn.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hd[p] <= d) break;
      (hd[i] = hd[p]), (hn[i] = hn[p]), (i = p);
    }
    (hd[i] = d), (hn[i] = v);
  };
  const pop = (): number => {
    const top = hn[0], ld = hd.pop()!, ln = hn.pop()!;
    if (hd.length) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i, md = ld;
        if (l < hd.length && hd[l] < md) (m = l), (md = hd[l]);
        if (r < hd.length && hd[r] < md) m = r;
        if (m === i) break;
        (hd[i] = hd[m]), (hn[i] = hn[m]), (i = m);
      }
      (hd[i] = ld), (hn[i] = ln);
    }
    return top;
  };
  while (hd.length) {
    const u = pop();
    if (done[u]) continue;
    done[u] = 1;
    for (const ei of GRAPH.adj[u]) {
      const e = GRAPH.edges[ei];
      const v = e.a === u ? e.b : e.a;
      if (dist[u] + e.len < dist[v]) {
        dist[v] = dist[u] + e.len;
        prev[v] = ei;
        push(dist[v], v);
      }
    }
  }
  return { dist, prev };
}

const DIJ = new Map<number, ReturnType<typeof dijkstra>>();
const dij = (n: number) => {
  let r = DIJ.get(n);
  if (!r) DIJ.set(n, (r = dijkstra(n)));
  return r;
};

/** Node path from `from` to `to` as a polyline (edge shapes included). */
function pathPts(from: number, to: number): P2[] {
  const { prev } = dij(from);
  const out: P2[] = [GRAPH.nodes[to]];
  let v = to;
  while (v !== from && prev[v] >= 0) {
    const e = GRAPH.edges[prev[v]];
    const u = e.a === v ? e.b : e.a;
    const seg = e.a === v ? e.pts : [...e.pts].reverse(); // from v back to u
    out.push(...seg.slice(1));
    v = u;
  }
  return out.reverse();
}

const LOCS = new Map<string, ReturnType<typeof locate>>();
const locCached = (p: P2) => {
  const k = `${p.x.toFixed(1)},${p.z.toFixed(1)}`;
  let l = LOCS.get(k);
  if (!l) LOCS.set(k, (l = locate(p)));
  return l;
};

/** Just the length of `route(a, b)`, without building its points (cheap: for choosing rides among many places). */
export function routeDist(a: P2, b: P2): number {
  const hit = ROUTES.get(`${a.x.toFixed(1)},${a.z.toFixed(1)}>${b.x.toFixed(1)},${b.z.toFixed(1)}`);
  if (hit) return hit.dist;
  const la = locCached(a), lb = locCached(b);
  const ea = GRAPH.edges[la.e], eb = GRAPH.edges[lb.e];
  let best = Infinity;
  if (la.e === lb.e) best = Math.abs(la.s - lb.s);
  const lenA = polyLen(la.pts[0]), lenA2 = polyLen(la.pts[1]), lenB = polyLen(lb.pts[0]), lenB2 = polyLen(lb.pts[1]);
  for (const [na, pa] of [[ea.a, lenA], [ea.b, lenA2]] as const)
    for (const [nb, pb] of [[eb.a, lenB], [eb.b, lenB2]] as const) best = Math.min(best, pa + dij(na).dist[nb] + pb);
  return best;
}

const ROUTES = new Map<string, { dist: number; points: P2[] }>();

/** Shortest way along the roads between two points on them, as waypoints (ends included). `cache` false for a moving
 * start (the guide arrow). */
export function route(a: P2, b: P2, cache = true): { dist: number; points: P2[] } {
  const key = `${a.x.toFixed(1)},${a.z.toFixed(1)}>${b.x.toFixed(1)},${b.z.toFixed(1)}`;
  const hit = cache ? ROUTES.get(key) : undefined;
  if (hit) return hit;
  const la = locate(a), lb = locate(b);
  const ea = GRAPH.edges[la.e], eb = GRAPH.edges[lb.e];
  let best = { dist: Infinity, points: [a, b] as P2[] };
  if (la.e === lb.e) {
    // same stretch of road: follow its shape between the two
    const cum = [0];
    for (let k = 1; k < ea.pts.length; k++) cum.push(cum[k - 1] + Math.hypot(ea.pts[k].x - ea.pts[k - 1].x, ea.pts[k].z - ea.pts[k - 1].z));
    const lo = Math.min(la.s, lb.s), hi = Math.max(la.s, lb.s);
    const mid = ea.pts.filter((_, k) => cum[k] > lo && cum[k] < hi);
    best = { dist: hi - lo, points: [a, ...(la.s < lb.s ? mid : mid.reverse()), b] };
  }
  const endsA: [number, P2[]][] = [[ea.a, la.pts[0]], [ea.b, la.pts[1]]];
  const endsB: [number, P2[]][] = [[eb.a, lb.pts[0]], [eb.b, lb.pts[1]]];
  for (const [na, pa] of endsA)
    for (const [nb, pb] of endsB) {
      const d = polyLen(pa) + dij(na).dist[nb] + polyLen(pb);
      if (d < best.dist - 0.01) best = { dist: d, points: [a, ...pa, ...pathPts(na, nb), ...[...pb].reverse(), b] };
    }
  best.points = best.points.filter((p, i, arr) => i === 0 || Math.hypot(p.x - arr[i - 1].x, p.z - arr[i - 1].z) > 0.5);
  if (cache) ROUTES.set(key, best);
  return best;
}

export const PASSENGER_NAMES = ['Lupita', 'Don Chuy', 'Pepe', 'Doña Mari', 'El Güero', 'Rosita', 'Beto', 'Toño', 'Chabelita', 'Memo'];
