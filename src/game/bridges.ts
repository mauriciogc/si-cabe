// The bridges' dress (2026-12-20, user's three reference pictures + "Rediseño y pulido de los puentes"): two families.
// el Puente Coral (the suspension bridge between el Pueblo and el Centro) is monumental: thick coral towers with
// bevelled corners, reliefs, ivory mouldings and stepped crowns, the sun-and-waves emblem on the top beam, a PUENTE
// CORAL sign on the lower one, ivory cables with even hangers tied to brackets on the deck's side, a girder under the
// deck with a turquoise band and a cream cornice, its own curved lamps, a clear span between the towers. The other
// bridges are colonial: cream arches between square piers (one arch for a short one), a turquoise band, small square
// pillars with caps at their ends and over the piers, traditional lanterns, a metal railing; three variants (costera,
// tradicional, mediterránea) by the towns they join. Both get plants and low walls on firm ground at their accesses.
// Layout, widths, grades and colliders are untouched (sim/level.ts): this only draws. Budget: everything solid is baked
// into the facade kit's Builder (colour per vertex, merged into its tile's one mesh); the glowing bits (lamps,
// lanterns, reflectors, beacons) share three emissive materials; the signs one small canvas. No lights.
import * as THREE from 'three';
import { Builder, WHITE_UV } from './facade-kit.ts';
import { Kit, bakeGeo } from './landmarks.ts';
import { palm, roundTree } from './flora.ts';
import {
  groundY, landDist, nearRoad, nearestMass, deckOnRoad, deckSpan, deckRails, inZone, inPlaya, WATER_Y, FENCES, SPOTS, ROADS,
  type RoadDef, type Rail, type P2,
  roundRailRun,
} from '../sim/level.ts';

// ---- palette (the user's list) -------------------------------------------------------------------------------------

const C = (h: number) => new THREE.Color(h);
const TOWER = C(0xe9574e), RELIEF = C(0xc94440), TOWER_LIT = C(0xff7968);
const CONCRETE = C(0xf5e3cb), CONCRETE_D = C(0xe4cfb2), CONCRETE_S = C(0xd9c2a2), WET = C(0xa8977c), FOAM = C(0xeef8f5);
const IVORY = C(0xfff3da), TEAL = C(0x239e9d), PETROL = C(0x17636b), TERRA = C(0xe8795d), BLUE = C(0x8dbbe6);
const SUN = C(0xffc93d), SUN_D = C(0xf4a53a), KERB = C(0xf1ebe2), POLE = C(0x1d7a7c), STEEL = C(0x3d4a55);
const LEAF = C(0x5fb55a), LEAF_D = C(0x3f8a3c), BUGAMBILIA = [C(0xff5fa2), C(0xe8418a), C(0xff86b8)];
const FLOWERS = [C(0xffd34d), C(0xff9a5a), C(0xf2f2ff), C(0xc792ea), C(0xff7aa8)];

const glowMat = (c: number, e: number, k: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, emissive: e, emissiveIntensity: k });
// (lamps and reflectors share one glow: town.ts merges solids by emissive, their own colour goes in the vertices)
const LAMP_GLOW = glowMat(0xffe6a0, 0xffc45a, 1.5);
const REFLECTOR = glowMat(0xffb43d, 0xffc45a, 1.5);
const BEACON = glowMat(0xff5a4a, 0xff3b2b, 2.0);

// ---- styles -------------------------------------------------------------------------------------------------------

type Plants = 'palm' | 'bugambilia' | 'flores';
interface Style { main: boolean; rail: THREE.Color; hand: THREE.Color; cap: THREE.Color; plants: Plants[] }
const CORAL_STYLE: Style = { main: true, rail: TEAL, hand: IVORY, cap: TOWER, plants: ['palm', 'bugambilia'] };
const COSTERA: Style = { main: false, rail: TEAL, hand: TEAL, cap: TOWER, plants: ['palm'] };
const TRADICIONAL: Style = { main: false, rail: PETROL, hand: PETROL, cap: TERRA, plants: ['bugambilia'] };
const MEDITERRANEA: Style = { main: false, rail: BLUE, hand: BLUE, cap: IVORY, plants: ['flores'] };
/** By the towns each one joins (el Mirador's whites and blues; el Centro ↔ los Residenciales; the sea front). */
const STYLES: Record<string, Style> = {
  'el Puente Coral': CORAL_STYLE,
  'el Puente del Mirador': MEDITERRANEA,
  'el Puente Chico': TRADICIONAL,
  'el Puente del Sur': COSTERA,
  'el paso del Malecón': COSTERA,
  'la Bajada del Mirador': MEDITERRANEA,
};
const styleOf = (r: RoadDef) => STYLES[r.name] ?? (r.deck?.towers ? CORAL_STYLE : COSTERA);

// ---- frames along a line ------------------------------------------------------------------------------------------

const UV4 = () => [WHITE_UV, WHITE_UV, WHITE_UV, WHITE_UV];
/** A rail post: four sides, no caps (its ends sit in the kerb and under the hand rail). */
const POST = new THREE.CylinderGeometry(0.057, 0.057, 0.8, 4, 1, true).rotateY(Math.PI / 4);
type N2 = { nx: number; nz: number };
/** Mitred side normals ((tz, -tx) on a straight, lengthened round bends so offsets keep their width). */
function normalsOf(pts: P2[]): N2[] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
    const l1 = Math.hypot(p.x - a.x, p.z - a.z), l2 = Math.hypot(c.x - p.x, c.z - p.z);
    const t1 = l1 > 1e-6 ? { x: (p.x - a.x) / l1, z: (p.z - a.z) / l1 } : null, t2 = l2 > 1e-6 ? { x: (c.x - p.x) / l2, z: (c.z - p.z) / l2 } : null;
    let tx = (t1?.x ?? 0) + (t2?.x ?? 0), tz = (t1?.z ?? 0) + (t2?.z ?? 0);
    const tl = Math.hypot(tx, tz) || 1;
    (tx /= tl), (tz /= tl);
    const cos = t1 && t2 ? Math.max(0.5, tx * t1.x + tz * t1.z) : 1;
    return { nx: tz / cos, nz: -tx / cos };
  });
}
/** The road's frame at dense point k: position, height, unit tangent t and unit side normal n = (tz, -tx). */
function frameAt(r: RoadDef, k: number) {
  const p = r.dense, n = p.length - 1, a = p[Math.max(0, k - 1)], b = p[Math.min(n, k + 1)];
  const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
  return { x: p[k].x, z: p[k].z, y: r.prof[k], tx, tz, nx: tz, nz: -tx, yaw: Math.atan2(tx, tz) };
}
const cumLen = (pts: P2[]) => {
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  return acc;
};
const ACC = new WeakMap<RoadDef, number[]>();
const accOf = (r: RoadDef) => ACC.get(r) ?? (ACC.set(r, cumLen(r.dense)), ACC.get(r)!);
/** Point, height and frame at arclength s along the road. */
function atLen(r: RoadDef, s: number) {
  const acc = accOf(r);
  let lo = 0, hi = acc.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (acc[m] <= s) lo = m;
    else hi = m;
  }
  const u = Math.max(0, Math.min(1, (s - acc[lo]) / ((acc[hi] - acc[lo]) || 1)));
  const a = r.dense[lo], b = r.dense[hi], f = frameAt(r, u < 0.5 ? lo : hi);
  return { ...f, x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: r.prof[lo] + (r.prof[hi] - r.prof[lo]) * u };
}

/** Sweeps a cross-section along a line: sec is a polyline in (a: along the line's normal, y: up), counter-clockwise
 *  (outward of each edge = (dy, -da)); closed joins its last point to its first. */
function sweep(b: Builder, line: P2[], ys: number[], ns: N2[], sec: [number, number][], c: THREE.Color | (THREE.Color | null)[], closed = false) {
  const m = sec.length - (closed ? 0 : 1);
  for (let i = 0; i + 1 < line.length; i++) {
    const P = (k: number, s: [number, number]) => [line[k].x + ns[k].nx * s[0], ys[k] + s[1], line[k].z + ns[k].nz * s[0]];
    const nl = Math.hypot(ns[i].nx, ns[i].nz) || 1, ux = ns[i].nx / nl, uz = ns[i].nz / nl;
    for (let j = 0; j < m; j++) {
      const cj = Array.isArray(c) ? c[j] : c;
      if (!cj) continue; // (a hidden edge)
      const s0 = sec[j], s1 = sec[(j + 1) % sec.length], da = s1[0] - s0[0], dy = s1[1] - s0[1], l = Math.hypot(da, dy) || 1;
      const oa = dy / l, oy = -da / l;
      b.quad([P(i, s0), P(i, s1), P(i + 1, s1), P(i + 1, s0)], UV4(), [ux * oa, oy, uz * oa], cj);
    }
  }
}
/** The same section on the other side (a → -a, still counter-clockwise). */
const mirror = (sec: [number, number][]): [number, number][] => sec.map(([a, y]) => [-a, y] as [number, number]).reverse();
/** Per-edge colours of a mirrored section (its edges run the other way). */
const mirrorC = <T,>(c: T[]): T[] => c.slice().reverse();

/** A quad whose normal is its own (oriented toward `hint`). */
function quadN(b: Builder, A: number[][], c: THREE.Color, hint: number[]) {
  const ux = A[1][0] - A[0][0], uy = A[1][1] - A[0][1], uz = A[1][2] - A[0][2], vx = A[3][0] - A[0][0], vy = A[3][1] - A[0][1], vz = A[3][2] - A[0][2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  if (nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) (nx = -nx), (ny = -ny), (nz = -nz);
  const nl = Math.hypot(nx, ny, nz);
  if (nl < 1e-9) return;
  b.quad(A, UV4(), [nx / nl, ny / nl, nz / nl], c);
}

/** A prism with chamfered vertical edges, w (local x) × d (local z), standing from y0 to y1. */
function prism(k: Kit, c: THREE.Color, w: number, d: number, ch: number, y0: number, y1: number, x = 0, z = 0) {
  if (y1 - y0 < 0.05) return;
  const hw = w / 2, hd = d / 2, s = new THREE.Shape();
  s.moveTo(-hw + ch, -hd);
  s.lineTo(hw - ch, -hd);
  s.lineTo(hw, -hd + ch);
  s.lineTo(hw, hd - ch);
  s.lineTo(hw - ch, hd);
  s.lineTo(-hw + ch, hd);
  s.lineTo(-hw, hd - ch);
  s.lineTo(-hw, -hd + ch);
  s.closePath();
  k.geo(new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 1 }).rotateX(-Math.PI / 2), c, x, y0, z);
}

/** A glowing box (its own emissive material, merged per tile with the others like it). */
function glow(g: THREE.Object3D, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, yaw: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.rotation.y = yaw;
  g.add(mesh);
}
/** A point of a kit's local frame in the world. */
const world = (k: Kit, x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(k.base);

// ---- the plan of each bridge: towers, piers, arches ---------------------------------------------------------------

const TOWER_H = 44;
/** The suspension towers' dense indices (el Puente Coral). */
export function towerKs(r: RoadDef): [number, number] {
  const n = r.dense.length - 1;
  return [Math.round(n * 0.3), Math.round(n * 0.7)];
}
/** el Puente Coral's two towers in the world (for the place title, game.ts). */
export function coralTowers(): P2[] {
  const r = ROADS.find((x) => x.deck?.towers);
  if (!r) return [];
  return towerKs(r).map((k) => r.dense[k]);
}

interface Plan { piers: number[]; arches: { s0: number; s1: number }[]; towers: [number, number] | null; span: [number, number] }
const PLANS = new WeakMap<RoadDef, Plan>();
const clearAt = (r: RoadDef, k: number) => r.prof[k] - Math.max(groundY(r.dense[k].x, r.dense[k].z), WATER_Y);
/** Is anything but the sea and the ground under the deck's width here (another road)? */
const roadUnder = (r: RoadDef, k: number) => {
  const f = frameAt(r, k);
  for (const a of [-1, 0, 1]) if (nearRoad(f.x + f.nx * a * (r.w / 2), f.z + f.nz * a * (r.w / 2), 0.5, r)) return true;
  return false;
};
function planOf(r: RoadDef): Plan {
  let p = PLANS.get(r);
  if (p) return p;
  const n = r.dense.length, acc = accOf(r);
  const spanK = (k: number) => !deckOnRoad(r, k) && deckSpan(r, k);
  let a = 0;
  while (a < n - 1 && !spanK(a)) a++;
  let b = n - 1;
  while (b > a && !spanK(b)) b--;
  const towers = r.deck?.towers ? towerKs(r) : null;
  const piers: number[] = [];
  for (let k = 30; k < n - 1; k += 30) {
    if (!spanK(k) || groundY(r.dense[k].x, r.dense[k].z) > r.prof[k] - 2 || roadUnder(r, k)) continue;
    if (towers && k > towers[0] - 12 && k < towers[1] + 12) continue; // (the main span stays clear)
    if (towers && towers.some((t) => Math.abs(k - t) < 12)) continue;
    piers.push(k);
  }
  const arches: Plan['arches'] = [];
  if (!towers) {
    // the abutments: where the deck first / last stands 4 m clear
    let s = a;
    while (s < b && clearAt(r, s) < 4) s++;
    let e = b;
    while (e > s && clearAt(r, e) < 4) e--;
    const HALF = 1.9; // (half a pier, along the road)
    if (acc[e] - acc[s] < 80) {
      piers.length = 0; // a short one: one arch across
      arches.push({ s0: acc[s], s1: acc[e] });
    } else {
      const sup = [acc[s] + HALF, ...piers.map((k) => acc[k]), acc[e] - HALF];
      for (let i = 0; i + 1 < sup.length; i++) if (sup[i + 1] - sup[i] > 8) arches.push({ s0: sup[i] + HALF, s1: sup[i + 1] - HALF });
    }
    // (never an arch over another road)
    for (let i = arches.length - 1; i >= 0; i--) {
      const A = arches[i];
      for (let k = 0; k < n; k++) if (acc[k] > A.s0 && acc[k] < A.s1 && clearAt(r, k) > 2.5 && roadUnder(r, k)) {
        arches.splice(i, 1);
        break;
      }
    }
  }
  p = { piers, arches, towers, span: [a, b] };
  PLANS.set(r, p);
  return p;
}

// ---- the deck's sides: cornice, turquoise band, the main bridge's girder --------------------------------------------

function deckDress(b: Builder, r: RoadDef, k0: number, k1: number) {
  const st = styleOf(r), hw = r.w / 2;
  const end = Math.min(r.dense.length - 1, k1);
  const all = normalsOf(r.dense);
  let run: number[] = [];
  const flush = () => {
    // (every second point, ~3 m: the curves are gentle; one outer profile per side, its hidden faces left out)
    if (run.length > 2 && (run[run.length - 1] - run[0]) % 2) run.push(run[run.length - 1]);
    run = run.filter((k, i) => i % 2 === 0 || i === run.length - 1);
    if (run.length > 1) {
      const line = run.map((k) => r.dense[k]), ys = run.map((k) => r.prof[k]), ns = run.map((k) => all[k]);
      // the slab's own edge sits at hw + 0.2 (town.ts deckPiece: w + 0.4 wide, top 2 cm under the road, 1.4 thick):
      // a drip lip under it, a cream fascia, a turquoise stripe, an ivory cornice on top
      const e = hw + 0.2;
      const prof: [number, number][] = [[e, -1.62], [e + 0.2, -1.62], [e + 0.2, -1.44], [e + 0.1, -1.44], [e + 0.1, -0.98], [e + 0.14, -0.98], [e + 0.14, -0.52], [e + 0.26, -0.48], [e + 0.26, -0.12], [e, -0.04]];
      const cols: (THREE.Color | null)[] = [CONCRETE, CONCRETE, CONCRETE, CONCRETE, TEAL, TEAL, IVORY, IVORY, IVORY];
      for (const s of [1, -1]) sweep(b, line, ys, ns, s > 0 ? prof : mirror(prof), s > 0 ? cols : mirrorC(cols));
      if (st.main) {
        // a box girder under the slab, its bottom corners chamfered, and a shadow line where it meets the slab
        const g: [number, number][] = [[-hw + 1.6, -1.42], [-hw + 1.6, -3.0], [-hw + 2.3, -3.6], [hw - 2.3, -3.6], [hw - 1.6, -3.0], [hw - 1.6, -1.42]];
        sweep(b, line, ys, ns, g, CONCRETE_D);
      }
    }
    run = [];
  };
  for (let k = k0; k <= end; k++) {
    if (!deckOnRoad(r, k) && deckSpan(r, k)) run.push(k);
    else flush();
  }
  flush();
}

// ---- piers and arches -----------------------------------------------------------------------------------------------

/** A pier at dense point k: footing (with a wet band and a ring of foam at the waterline), a chamfered body, stepped
 *  caps. Arch bridges: the deck's full width, up to the deck (the arches spring from its impost). */
function pier(b: Builder, r: RoadDef, k: number) {
  const st = styleOf(r), f = frameAt(r, k), hw = r.w / 2;
  const kit = new Kit(b, f.x, 0, f.z, f.yaw);
  const ground = groundY(f.x, f.z) - 1.2, top = f.y - (st.main ? 3.6 : 1.42);
  const W = st.main ? r.w * 0.72 : r.w + 0.4, D = st.main ? 3.2 : 3.8;
  const wet = ground < WATER_Y;
  const foot = wet ? WATER_Y + 0.9 : ground + 1.6;
  kit.box(CONCRETE_D, W + 1.8, foot - ground, D + 1.8, 0, (ground + foot) / 2, 0);
  kit.box(CONCRETE, W + 1.2, 0.35, D + 1.2, 0, foot + 0.17, 0);
  if (wet) {
    kit.box(WET, W + 1.9, 0.7, D + 1.9, 0, WATER_Y + 0.15, 0);
    kit.box(FOAM, W + 3.0, 0.04, D + 3.0, 0, WATER_Y + 0.03, 0);
  }
  if (st.main) {
    prism(kit, CONCRETE, W, D, 0.5, foot + 0.35, top - 1.1);
    // stepped cap under the girder
    kit.box(CONCRETE_D, W + 0.6, 0.5, D + 0.6, 0, top - 0.85, 0);
    kit.box(IVORY, W + 1.1, 0.6, D + 1.1, 0, top - 0.3, 0);
    // a slim relief down both faces along the road
    for (const z of [-1, 1]) kit.box(CONCRETE_D, W * 0.5, top - 2 - foot, 0.08, 0, (top - 1.1 + foot) / 2, z * (D / 2 + 0.03));
    return;
  }
  // the arches' springing (impost): where they leave the pier
  const sp = springY(r, k);
  prism(kit, CONCRETE, W, D, 0.45, foot + 0.35, top);
  kit.box(IVORY, W + 0.5, 0.45, D + 0.6, 0, sp - 0.22, 0);
  kit.box(st.cap, W + 0.62, 0.16, D + 0.72, 0, sp + 0.08, 0);
  // a buttress face on each side of the bridge (a pilaster from the footing up to the cornice)
  for (const s of [-1, 1]) {
    prism(kit, CONCRETE_D, 0.5, D * 0.55, 0.12, foot + 0.35, top - 0.1, s * (hw + 0.45), 0);
    kit.box(IVORY, 0.7, 0.3, D * 0.55 + 0.2, s * (hw + 0.45), sp - 0.2, 0);
  }
}

/** Where the arches touching pier k spring from (the lower of both). */
function springY(r: RoadDef, k: number): number {
  const acc = accOf(r)[k];
  let y = Infinity;
  for (const a of planOf(r).arches) if (Math.abs(a.s0 - acc) < 3 || Math.abs(a.s1 - acc) < 3) y = Math.min(y, archShape(r, a).ys);
  return Number.isFinite(y) ? y : r.prof[k] - 6;
}

/** An arch's ellipse: springing height ys, rise R, deck bottom over it. */
function archShape(r: RoadDef, a: { s0: number; s1: number }) {
  const mid = (a.s0 + a.s1) / 2, h = (a.s1 - a.s0) / 2;
  const pts = [a.s0, mid, a.s1].map((s) => atLen(r, s));
  const top = Math.min(...pts.map((p) => p.y)) - 1.42;
  const m = pts[1], under = Math.max(groundY(m.x, m.z), WATER_Y);
  const R = Math.max(0, Math.min(h * 0.92, top - 1.5 - (under + 1.8)));
  return { ys: top - 1.5 - R, R, h, mid };
}

/** An arch between two piers (or abutments): the intrados (soffit), the spandrel walls up to the deck, an ivory
 *  archivolt and a turquoise line over it on both faces. */
function arch(b: Builder, r: RoadDef, a: { s0: number; s1: number }) {
  const { ys, R, h, mid } = archShape(r, a);
  if (R < 2) return;
  const N = Math.max(10, Math.min(24, Math.round((h * 2) / 3)));
  const E = r.w / 2 + 0.2;
  const rows: { p: ReturnType<typeof atLen>; yi: number; yd: number }[] = [];
  for (let i = 0; i <= N; i++) {
    const u = Math.sin(-Math.PI / 2 + (Math.PI * i) / N); // (denser where it curves most, at the springing)
    const p = atLen(r, mid + u * h);
    rows.push({ p, yi: ys + R * Math.sqrt(Math.max(0, 1 - u * u)), yd: p.y - 1.42 });
  }
  const P = (q: (typeof rows)[number], a2: number, y: number) => [q.p.x + q.p.nx * a2, y, q.p.z + q.p.nz * a2];
  for (let i = 0; i < N; i++) {
    const q0 = rows[i], q1 = rows[i + 1];
    for (const s of [-1, 1]) {
      const n = [q0.p.nx * s, 0, q0.p.nz * s];
      // spandrel
      b.quad([P(q0, s * E, q0.yi), P(q1, s * E, q1.yi), P(q1, s * E, q1.yd), P(q0, s * E, q0.yd)], UV4(), n, CONCRETE);
      // archivolt (stands 12 cm proud), its underside, and the turquoise line on top
      const o = s * (E + 0.12), RING = 0.95;
      b.quad([P(q0, o, q0.yi), P(q1, o, q1.yi), P(q1, o, q1.yi + RING), P(q0, o, q0.yi + RING)], UV4(), n, IVORY);
      const mx = (q0.p.x + q1.p.x) / 2, mz = (q0.p.z + q1.p.z) / 2, cy = ys; // (toward the arch's own centre line, below)
      const toC = (A: number[][]) => [mx - (A[0][0] + A[2][0]) / 2, cy - (A[0][1] + A[2][1]) / 2, mz - (A[0][2] + A[2][2]) / 2];
      const lo = [P(q0, s * E, q0.yi), P(q1, s * E, q1.yi), P(q1, o, q1.yi), P(q0, o, q0.yi)];
      quadN(b, lo, IVORY, toC(lo));
      const hi = [P(q0, s * E, q0.yi + RING), P(q1, s * E, q1.yi + RING), P(q1, o, q1.yi + RING), P(q0, o, q0.yi + RING)];
      const away = toC(hi).map((v) => -v);
      quadN(b, hi, IVORY, away);
      b.quad([P(q0, o + s * 0.02, q0.yi + RING), P(q1, o + s * 0.02, q1.yi + RING), P(q1, o + s * 0.02, q1.yi + RING + 0.2), P(q0, o + s * 0.02, q0.yi + RING + 0.2)], UV4(), n, TEAL);
    }
    // the soffit, facing down and in
    const A = [P(q0, -E, q0.yi), P(q0, E, q0.yi), P(q1, E, q1.yi), P(q1, -E, q1.yi)];
    const m = { x: (q0.p.x + q1.p.x) / 2, z: (q0.p.z + q1.p.z) / 2 };
    quadN(b, A, CONCRETE_S, [m.x - (A[0][0] + A[2][0]) / 2, ys - (A[0][1] + A[2][1]) / 2, m.z - (A[0][2] + A[2][2]) / 2]);
  }
}

// ---- rails ---------------------------------------------------------------------------------------------------------

/** A deck's rail (non-wood decks): light concrete kerb, posts, a mid rail and the hand rail (el Puente Coral: cream
 *  hand rail on turquoise; the others: one colour per variant, rounded), an amber reflector every ~12 m. */
function bridgeRail(b: Builder, g: THREE.Object3D, r: RoadDef, rl: Rail, i0: number, i1: number) {
  if (rl.side === 0) return;
  const st = styleOf(r);
  const end = Math.min(rl.pts.length - 1, i1);
  if (end - i0 < 1) return;
  const line = rl.pts.slice(i0, end + 1), ys = rl.ys.slice(i0, end + 1);
  // inward (toward the road) = -side × the line's normal
  const ns = normalsOf(rl.pts).slice(i0, end + 1).map((n) => ({ nx: -rl.side * n.nx, nz: -rl.side * n.nz }));
  sweep(b, line, ys, ns, [[0.5, 0], [0.5, 0.22], [0.08, 0.22], [0.08, 0.4], [-0.12, 0.4], [-0.12, 0]] as [number, number][], KERB);
  if (st.main) {
    sweep(b, line, ys, ns, [[-0.13, 1.0], [0.13, 1.0], [0.13, 1.17], [-0.13, 1.17]], IVORY, true);
    sweep(b, line, ys, ns, [[-0.05, 0.64], [0.05, 0.64], [0.05, 0.74], [-0.05, 0.74]], TEAL, true);
  } else {
    const oct: [number, number][] = [];
    for (let i = 0; i < 6; i++) oct.push([Math.cos((i / 6) * Math.PI * 2) * 0.08, 1.06 + Math.sin((i / 6) * Math.PI * 2) * 0.08]);
    sweep(b, line, ys, ns, oct, st.hand, true);
    sweep(b, line, ys, ns, [[-0.04, 0.5], [0.04, 0.5], [0.04, 0.57], [-0.04, 0.57]], st.rail, true);
  }
  // posts: by length along the run (from the run's start, so pieces line up), reflectors on every few
  const acc = cumLen(rl.pts);
  const step = st.main ? 2.4 : 1.6;
  const kit = new Kit(b, 0, 0, 0);
  for (let i = i0; i < end; i++) {
    const a = rl.pts[i], c = rl.pts[i + 1], len = acc[i + 1] - acc[i];
    if (len < 1e-3) continue;
    const yaw = Math.atan2(c.x - a.x, c.z - a.z);
    for (let m = Math.ceil(acc[i] / step) * step; m < acc[i + 1]; m += step) {
      const u = (m - acc[i]) / len, x = a.x + (c.x - a.x) * u, z = a.z + (c.z - a.z) * u, y = rl.ys[i] + (rl.ys[i + 1] - rl.ys[i]) * u;
      kit.geo(POST, st.rail, x, y + 0.6, z, 0, yaw, 0);
      if (Math.round(m / step) % Math.round(12 / step) === 0) {
        const n = ns[i - i0], nl = Math.hypot(n.nx, n.nz) || 1;
        glow(g, REFLECTOR, 0.14, 0.1, 0.05, x + (n.nx / nl) * 0.07, y + 0.86, z + (n.nz / nl) * 0.07, yaw + Math.PI / 2);
      }
    }
  }
}

/** A small square pillar on the rail line (cream, a stepped cap in the variant's colour); main bridge ends: red and
 *  white bands; with a lantern on top when `lantern`. */
function railPillar(b: Builder, g: THREE.Object3D, st: Style, x: number, y: number, z: number, yaw: number, lantern: boolean, endPost = false) {
  const k = new Kit(b, x, y, z, yaw);
  prism(k, CONCRETE, 0.66, 0.66, 0.1, -0.3, 1.3);
  k.box(CONCRETE_D, 0.78, 0.22, 0.78, 0, 0.02, 0);
  if (endPost) {
    k.box(IVORY, 0.7, 0.18, 0.7, 0, 1.0, 0);
    k.box(TOWER, 0.7, 0.2, 0.7, 0, 1.18, 0);
  }
  k.box(st.cap, 0.84, 0.14, 0.84, 0, 1.37, 0);
  k.box(st.cap, 0.6, 0.16, 0.6, 0, 1.52, 0);
  if (!lantern) return;
  // a traditional lantern: petrol post, glass box, pyramid roof, finial
  k.cyl(PETROL, 0.07, 0.09, 0.9, 0, 1.6, 0, 6);
  k.box(PETROL, 0.5, 0.06, 0.5, 0, 2.5, 0);
  for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box(PETROL, 0.05, 0.58, 0.05, cx * 0.2, 2.82, cz * 0.2);
  const w = world(k, 0, 2.82, 0);
  glow(g, LAMP_GLOW, 0.36, 0.54, 0.36, w.x, w.y, w.z, yaw);
  k.geo(new THREE.ConeGeometry(0.42, 0.42, 4).translate(0, 0.21, 0), PETROL, 0, 3.1, 0, 0, Math.PI / 4, 0);
  k.ball(PETROL, 0.07, 0, 3.58, 0);
}

// ---- el Puente Coral: towers, emblem, sign, cables, lamps ----------------------------------------------------------

/** The towers' columns stand this far off the centre line (their inner face on the slab's edge). */
const colOff = (r: RoadDef) => r.w / 2 + 0.2 + 2.1;

let signMat: THREE.MeshStandardMaterial | null = null;
const SIGN_CELLS = { coral: [0, 0, 1024, 256], a: [0, 256, 512, 128], b: [512, 256, 512, 128] } as const;
/** The bridge's own sign canvas: PUENTE CORAL (dark turquoise, cream letters, ivory frame) and two destinations. */
function signMaterial(dest: [string, string]): THREE.MeshStandardMaterial {
  if (signMat) return signMat;
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 384;
  const x = cv.getContext('2d')!;
  const FONT = (px: number) => `900 ${px}px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif`;
  const plate = (cx: number, cy: number, cw: number, ch: number, rad: number, frame: number) => {
    x.fillStyle = '#fff3da';
    x.beginPath();
    x.roundRect(cx + 4, cy + 4, cw - 8, ch - 8, rad);
    x.fill();
    x.fillStyle = '#17636b';
    x.beginPath();
    x.roundRect(cx + 4 + frame, cy + 4 + frame, cw - 8 - 2 * frame, ch - 8 - 2 * frame, rad * 0.7);
    x.fill();
  };
  const sun = (cx: number, cy: number, R: number) => {
    x.fillStyle = '#ffc93d';
    x.beginPath();
    x.arc(cx, cy, R, Math.PI, 0);
    x.fill();
    x.strokeStyle = '#ffc93d';
    x.lineWidth = R * 0.18;
    x.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (Math.PI * (i + 0.5)) / 5;
      x.beginPath();
      x.moveTo(cx + Math.cos(a) * R * 1.3, cy + Math.sin(a) * R * 1.3);
      x.lineTo(cx + Math.cos(a) * R * 1.65, cy + Math.sin(a) * R * 1.65);
      x.stroke();
    }
    x.strokeStyle = '#5fd0c8';
    x.lineWidth = R * 0.16;
    for (const dy of [R * 0.35, R * 0.75]) {
      x.beginPath();
      for (let t = 0; t <= 24; t++) {
        const px = cx - R * 1.4 + (t / 24) * R * 2.8, py = cy + dy + Math.sin((t / 24) * Math.PI * 4) * R * 0.12;
        if (t === 0) x.moveTo(px, py);
        else x.lineTo(px, py);
      }
      x.stroke();
    }
  };
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  plate(0, 0, 1024, 256, 46, 16);
  sun(130, 132, 40);
  x.fillStyle = '#fff3da';
  {
    let px = 124;
    do x.font = FONT(px);
    while (x.measureText('PUENTE CORAL').width > 760 && --px > 40);
    x.fillText('PUENTE CORAL', 612, 136);
  }
  for (const [k, t] of [['a', dest[0]], ['b', dest[1]]] as const) {
    const [cx, cy, cw, ch] = SIGN_CELLS[k];
    plate(cx, cy, cw, ch, 26, 9);
    sun(cx + 62, cy + 70, 22);
    x.fillStyle = '#fff3da';
    let px = 64;
    do x.font = FONT(px);
    while (x.measureText(t).width > cw - 150 && --px > 20);
    x.fillText(t, cx + cw / 2 + 40, cy + ch / 2 + 4);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  signMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, alphaTest: 0.5 });
  return signMat;
}
function signQuad(g: THREE.Object3D, m: THREE.Material, cell: keyof typeof SIGN_CELLS, w: number, h: number, p: THREE.Vector3, yaw: number) {
  const geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv;
  const [cx, cy, cw, ch] = SIGN_CELLS[cell];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + uv.getX(i) * cw) / 1024, 1 - (cy + ch) / 384 + (uv.getY(i) * ch) / 384);
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.copy(p);
  mesh.rotation.y = yaw;
  g.add(mesh);
}

/** The sun-and-waves emblem (the loading screen's), facing local +z, its centre at (0, y, z). */
function emblem(k: Kit, y: number, z: number) {
  k.box(IVORY, 6.6, 4.4, 0.24, 0, y, z);
  k.box(TEAL, 6.0, 3.8, 0.1, 0, y, z + 0.16);
  const R = 1.25, sy = y - 0.35, fz = z + 0.32;
  k.geo(new THREE.CylinderGeometry(R, R, 0.22, 16, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), SUN, 0, sy, fz);
  k.geo(new THREE.CylinderGeometry(R * 0.62, R * 0.62, 0.1, 12, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), SUN_D, 0, sy, fz + 0.12);
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.08 + (0.84 * i) / 6);
    k.box(SUN, 0.22, 0.6, 0.16, Math.cos(a) * (R + 0.5), sy + Math.sin(a) * (R + 0.5), fz, 0, 0, a - Math.PI / 2);
  }
  for (const [dy, c] of [[-0.55, C(0x5fd0c8)], [-1.05, IVORY]] as const) {
    const pts: THREE.Vector3[] = [];
    for (let t = 0; t <= 16; t++) pts.push(new THREE.Vector3(-2.2 + (t / 16) * 4.4, sy + dy + Math.sin((t / 16) * Math.PI * 4) * 0.16, fz));
    k.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.13, 5), c);
  }
}

function coralTower(b: Builder, g: THREE.Object3D, r: RoadDef, k: number, dest: [string, string]) {
  const f = frameAt(r, k), c = colOff(r), H = TOWER_H;
  const kit = new Kit(b, f.x, f.y, f.z, f.yaw);
  const yb = groundY(f.x, f.z) - 2 - f.y, yw = WATER_Y - f.y;
  const wet = yb < yw;
  // the caisson both columns stand on: cream concrete, a step, the wet band and foam at the waterline
  const cap = (wet ? yw : yb + 2) + 1.4;
  kit.box(CONCRETE_D, 2 * c + 7, cap - yb, 7.8, 0, (yb + cap) / 2, 0);
  kit.box(CONCRETE, 2 * c + 5.6, 0.45, 6.4, 0, cap + 0.22, 0);
  if (wet) {
    kit.box(WET, 2 * c + 7.1, 0.8, 7.9, 0, yw + 0.15, 0);
    kit.box(FOAM, 2 * c + 8.6, 0.04, 9.4, 0, yw + 0.03, 0);
  }
  const base = cap + 0.45;
  // the columns: three sections, each a little slimmer, an ivory band at each step
  const secs: [number, number, number, number][] = [
    [base, -1.0, 4.2, 4.6],
    [-1.0, 21, 3.8, 4.2],
    [21.45, H, 3.4, 3.8],
  ];
  for (const s of [-1, 1]) {
    const x = s * c;
    for (const [y0, y1, w, d] of secs) {
      prism(kit, TOWER, w, d, 0.42, y0, y1, x);
      // reliefs: a darker strip down the faces along the road and the outer face, lit edges beside it
      for (const z of [-1, 1]) {
        kit.box(RELIEF, w * 0.34, y1 - y0 - 1.2, 0.1, x, (y0 + y1) / 2, z * (d / 2 + 0.03));
        kit.box(TOWER_LIT, 0.16, y1 - y0 - 1.2, 0.08, x + s * w * 0.27, (y0 + y1) / 2, z * (d / 2 + 0.02));
      }
      kit.box(RELIEF, 0.1, y1 - y0 - 1.2, d * 0.34, x + s * (w / 2 + 0.03), (y0 + y1) / 2, 0);
    }
    kit.box(IVORY, 4.4, 0.45, 4.8, x, 21.2, 0);
    kit.box(IVORY, 4.7, 0.5, 5.1, x, -1.0, 0);
    for (const y of [6, 14, 29]) kit.box(IVORY, (y < 21 ? 3.8 : 3.4) + 0.16, 0.22, (y < 21 ? 4.2 : 3.8) + 0.16, x, y, 0);
    // the crown: three ivory steps, a coral point, a red beacon
    kit.box(IVORY, 4.0, 0.5, 4.4, x, H + 0.25, 0);
    kit.box(IVORY, 3.3, 0.7, 3.7, x, H + 0.85, 0);
    kit.box(IVORY, 2.5, 0.55, 2.9, x, H + 1.47, 0);
    kit.geo(new THREE.ConeGeometry(1.55, 1.9, 4).translate(0, 0.95, 0), TOWER_LIT, x, H + 1.75, 0, 0, Math.PI / 4, 0);
    const wb = world(kit, x, H + 3.85, 0);
    glow(g, BEACON, 0.34, 0.34, 0.34, wb.x, wb.y, wb.z, f.yaw);
    // the cable's saddle where it enters the column
    kit.box(IVORY, 1.1, 1.3, 4.6, x, H - 1.2, 0);
    // gussets under the beams, on the inner faces
    for (const yBeam of [H - 7.6, 12.2]) kit.box(RELIEF, 1.3, 1.3, 2.8, x - s * (yBeam > 20 ? 1.7 : 1.9), yBeam, 0, 0, 0, Math.PI / 4);
  }
  // the strut under the deck, the sign beam, the top beam
  kit.box(TOWER, 2 * c - 3, 2.6, 3.4, 0, -5.0, 0);
  const beam = (y0: number, y1: number, d: number) => {
    kit.box(TOWER, 2 * c, y1 - y0, d, 0, (y0 + y1) / 2, 0);
    kit.box(IVORY, 2 * c - 2.6, 0.3, d + 0.3, 0, y0 + 0.15, 0);
    kit.box(IVORY, 2 * c - 2.6, 0.3, d + 0.3, 0, y1 - 0.15, 0);
    kit.box(RELIEF, 2 * c - 4, (y1 - y0) * 0.5, d + 0.12, 0, (y0 + y1) / 2, 0);
  };
  beam(12.2, 15.8, 3.0);
  beam(H - 7.6, H - 2.2, 3.4);
  // the emblem on the top beam and the name on the sign beam, both faces (seen from both ways)
  const m = signMaterial(dest);
  for (const z of [-1, 1]) {
    const ek = new Kit(b, f.x, f.y, f.z, f.yaw + (z < 0 ? Math.PI : 0));
    emblem(ek, H - 4.9, 1.7);
    ek.box(IVORY, 13.8, 3.1, 0.16, 0, 14.0, 1.56);
    signQuad(g, m, 'coral', 13.2, 2.6, world(ek, 0, 14.0, 1.66), f.yaw + (z < 0 ? Math.PI : 0));
  }
}

/** Where the cables are anchored: where the deck itself begins and ends, 4 points in (from the road's very ends they
 *  came down across the coast road at each side, user 2026-12-19). */
function anchorsOf(r: RoadDef): [number, number] {
  const [t0, t1] = towerKs(r), n = r.dense.length - 1;
  let e0 = 0, e1 = n;
  while (e0 < t0 - 6 && (deckOnRoad(r, e0) || !deckSpan(r, e0))) e0++;
  while (e1 > t1 + 6 && (deckOnRoad(r, e1) || !deckSpan(r, e1))) e1--;
  return [e0 + 4, e1 - 4];
}
const HANGER = 9;

/** el Puente Coral: both towers, the cables with their anchors and hangers. */
function coralBridge(b: Builder, g: THREE.Object3D, r: RoadDef) {
  const [t0, t1] = towerKs(r), acc = accOf(r), c = colOff(r), H = TOWER_H;
  const dest: [string, string] = ['EL CENTRO', 'EL PUEBLO'];
  coralTower(b, g, r, t0, dest);
  coralTower(b, g, r, t1, dest);
  const [e0, e1] = anchorsOf(r);
  const top0 = r.prof[t0] + H - 1.2, top1 = r.prof[t1] + H - 1.2;
  const low = (acc[t0] + acc[t1]) / 2, lowY = atLen(r, low).y + 3.2;
  const sag = (top0 + top1) / 2 - lowY;
  const cableY = (s: number) => {
    const deck = atLen(r, s).y;
    let y: number;
    if (s <= acc[t0]) {
      const u = (s - acc[e0]) / (acc[t0] - acc[e0]), ya = r.prof[e0] + 1.4;
      y = ya + (top0 - ya) * u - 0.05 * (acc[t0] - acc[e0]) * 4 * u * (1 - u);
    } else if (s >= acc[t1]) {
      const u = (acc[e1] - s) / (acc[e1] - acc[t1]), ya = r.prof[e1] + 1.4;
      y = ya + (top1 - ya) * u - 0.05 * (acc[e1] - acc[t1]) * 4 * u * (1 - u);
    } else {
      const u = (s - acc[t0]) / (acc[t1] - acc[t0]);
      y = top0 + (top1 - top0) * u - sag * 4 * u * (1 - u);
    }
    return Math.max(y, deck + 1.3);
  };
  const w0 = new Kit(b, 0, 0, 0);
  for (const s of [-1, 1]) {
    // the main cable: one smooth tube through points every ~4 m (closer round the towers)
    const pts: THREE.Vector3[] = [];
    for (let d = acc[e0]; d <= acc[e1] + 0.01; ) {
      const p = atLen(r, d);
      pts.push(new THREE.Vector3(p.x + p.nx * s * c, cableY(d), p.z + p.nz * s * c));
      const nearT = Math.min(Math.abs(d - acc[t0]), Math.abs(d - acc[t1]));
      d = Math.min(acc[e1], d + (nearT < 20 ? 2.5 : 5));
      if (d >= acc[e1] - 0.01 && pts.length > 1 && pts[pts.length - 1].distanceTo(pts[pts.length - 2]) < 0.5) break;
      if (d >= acc[e1]) {
        const q = atLen(r, acc[e1]);
        pts.push(new THREE.Vector3(q.x + q.nx * s * c, cableY(acc[e1]), q.z + q.nz * s * c));
        break;
      }
    }
    bakeGeo(b, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), pts.length * 2, 0.42, 6), IVORY, new THREE.Matrix4());
    // the anchors where it meets the deck
    for (const k of [e0, e1]) {
      const f = frameAt(r, k), ak = new Kit(b, f.x + f.nx * s * c, f.y, f.z + f.nz * s * c, f.yaw);
      ak.box(CONCRETE, 2.6, 3.6, 4.4, 0, -0.2, 0);
      ak.box(TOWER, 2.8, 0.5, 4.6, 0, 1.8, 0);
      ak.box(IVORY, 2.9, 0.3, 4.7, 0, -1.9, 0);
    }
    // hangers every 9 m, straight down to a bracket on the deck's side
    for (let d = acc[e0] + HANGER; d < acc[e1] - 6; d += HANGER) {
      if (Math.min(Math.abs(d - acc[t0]), Math.abs(d - acc[t1])) < 3.5) continue;
      const p = atLen(r, d), y1 = cableY(d), y0 = p.y - 0.35;
      if (y1 - y0 < 1.9) continue;
      const x = p.x + p.nx * s * c, z = p.z + p.nz * s * c;
      w0.cyl(IVORY, 0.075, 0.075, y1 - y0, x, y0, z, 5);
      const bk = new Kit(b, p.x, p.y, p.z, p.yaw);
      bk.box(CONCRETE_D, c - r.w / 2 + 0.2, 0.45, 0.55, s * (r.w / 2 + 0.2 + (c - r.w / 2 + 0.2) / 2 - 0.2), -0.6, 0);
      bk.box(STEEL, 0.32, 0.36, 0.32, s * c, -0.25, 0);
      bk.box(STEEL, 0.2, 0.3, 0.2, s * c, y1 - p.y - 0.05, 0);
    }
  }
}

/** el Puente Coral's lamps: a slim dark-turquoise pole outside the rail on a little concrete corbel, an arm curving
 *  over the road, an oval head glowing warm underneath. Between the hangers, never on one. */
function coralLamp(b: Builder, g: THREE.Object3D, r: RoadDef, d: number, s: number) {
  const p = atLen(r, d), a = r.w / 2 + 0.75;
  // local frame at the pole's foot, +x toward the road
  const k = new Kit(b, p.x + p.nx * s * a, p.y, p.z + p.nz * s * a, p.yaw + (s > 0 ? Math.PI : 0));
  k.box(CONCRETE_D, 1.2, 0.85, 1.0, 0.2, -0.3, 0);
  k.box(CONCRETE, 0.6, 0.3, 0.6, 0, 0.27, 0);
  const h = 8.2, R = 1.4;
  k.cyl(POLE, 0.1, 0.14, h, 0, 0.4, 0, 8);
  k.torus(POLE, R, 0.09, R, 0.4 + h, 0, 0, 0, Math.PI / 2, Math.PI / 2, 8);
  k.cyl(POLE, 0.085, 0.085, 1.3, R, 0.4 + h + R, 0, 6, 0, -Math.PI / 2);
  // the head: an oval shell, warm glass under it
  k.ball(POLE, 0.55, R + 1.45, 0.4 + h + R - 0.02, 0, 1.25, 0.42, 0.8, 1);
  const w = world(k, R + 1.45, 0.4 + h + R - 0.22, 0);
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), LAMP_GLOW);
  glass.scale.set(1.2, 0.35, 0.75);
  glass.position.copy(w);
  glass.rotation.y = p.yaw + (s > 0 ? Math.PI : 0);
  g.add(glass);
}

// ---- the accesses: plants and low walls on firm ground, a destination sign --------------------------------------------

function accessDress(b: Builder, g: THREE.Object3D, r: RoadDef, atStart: boolean) {
  const st = styleOf(r), plan = planOf(r), hw = r.w / 2;
  const kS = atStart ? plan.span[0] : plan.span[1], dir = atStart ? -1 : 1;
  let seed = Math.round(Math.abs(r.dense[kS].x * 31 + r.dense[kS].z * 17)) % 99991 + 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const fenceNear = (x: number, z: number, m: number) =>
    FENCES.some((f) => {
      const dx = f.b.x - f.a.x, dz = f.b.z - f.a.z, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - f.a.x) * dx + (z - f.a.z) * dz) / l2));
      return Math.hypot(f.a.x + dx * t - x, f.a.z + dz * t - z) < m;
    });
  const ok = (x: number, z: number, y: number, room: number) =>
    landDist(x, z) > 2.5 && !nearRoad(x, z, room) && Math.abs(groundY(x, z) - y) < 2.5 && groundY(x, z) > WATER_Y + 0.6 &&
    !fenceNear(x, z, room) && (nearestMass(x, z)?.d ?? 99) > room + 1 && !SPOTS.some((sp) => inZone(sp, x, z, room + 1));
  const used: P2[] = [];
  const free = (x: number, z: number, m: number) => used.every((u) => Math.hypot(u.x - x, u.z - z) > m);
  // (back from the span onto the land, both sides)
  for (const s of [-1, 1]) {
    let placed = 0;
    for (let j = 0; j < 36 && placed < (st.main ? 3 : 2); j += 3) {
      const k = kS + dir * j;
      if (k < 0 || k >= r.dense.length) break;
      const f = frameAt(r, k);
      for (const d of [hw + 3.5, hw + 6.5, hw + 10]) {
        const x = f.x + f.nx * s * d, z = f.z + f.nz * s * d;
        if (!ok(x, z, f.y, 2.2) || !free(x, z, 6)) continue;
        const y = groundY(x, z);
        const kind = st.plants[(placed + (s > 0 ? 1 : 0)) % st.plants.length];
        const kit = new Kit(b, x, y, z, f.yaw);
        if (kind === 'palm') {
          kit.cyl(TERRA, 0.9, 0.7, 0.7, 0, -0.1, 0, 10);
          kit.cyl(C(0x8a6a4a), 0.82, 0.82, 0.06, 0, 0.58, 0, 10);
          palm(b, x, y + 0.55, z, 6 + rnd() * 2, rnd);
        } else {
          // a low cream wall planter with a terracotta coping, full of bougainvillea or flowers and shrubs
          kit.box(CONCRETE, 3.4, 0.75, 1.3, 0, 0.27, 0);
          kit.box(TERRA, 3.6, 0.12, 1.5, 0, 0.7, 0);
          const pal = kind === 'bugambilia' ? BUGAMBILIA : FLOWERS;
          for (let i = 0; i < 6; i++) {
            const lx = -1.3 + (i / 5) * 2.6;
            kit.ball(i % 2 ? LEAF : LEAF_D, 0.42 + rnd() * 0.12, lx, 0.95, (rnd() - 0.5) * 0.4, 1, 0.8, 1);
            kit.ball(pal[i % pal.length], 0.3 + rnd() * 0.1, lx + (rnd() - 0.5) * 0.3, 1.2 + rnd() * 0.15, (rnd() - 0.5) * 0.4, 1, 0.75, 1);
          }
          if (kind === 'flores') {
            // (its tree checked on its own: by la Bajada's foot it stood on Playa La Siesta's boardwalk, user 2026-12-22)
            const tx = x + f.tx * 2.6 * dir, tz = z + f.tz * 2.6 * dir;
            if (ok(tx, tz, f.y, 1.2) && !inPlaya(tx, tz)) roundTree(b, tx, groundY(tx, tz), tz, 0.6, rnd);
          } else {
            kit.cyl(TERRA, 0.38, 0.28, 0.6, 2.4, 0, 0.3, 8);
            kit.ball(BUGAMBILIA[1], 0.45, 2.4, 0.95, 0.3, 1, 0.8, 1);
          }
        }
        used.push({ x, z });
        placed++;
        break;
      }
    }
  }
  // the main bridge: the destination on a sign at the right of the way onto it, facing whoever comes to it
  if (st.main) {
    for (let j = 6; j < 40; j += 2) {
      const k = kS + dir * j;
      if (k < 0 || k >= r.dense.length) break;
      const f = frameAt(r, k);
      // (driving onto the bridge from this end is along -dir·t; the right hand side of that way is +dir·n... = -(-dir)·n)
      const s = dir, x = f.x + f.nx * s * (hw + 2.8), z = f.z + f.nz * s * (hw + 2.8);
      if (!ok(x, z, f.y, 1.2) || !free(x, z, 3)) continue;
      const y = groundY(x, z), yaw = f.yaw + (dir > 0 ? 0 : Math.PI);
      const kit = new Kit(b, x, y, z, yaw);
      for (const px of [-1.6, 1.6]) kit.cyl(PETROL, 0.08, 0.08, 3.4, px, 0, -0.08, 6), kit.box(CONCRETE, 0.4, 0.2, 0.4, px, 0.05, -0.08);
      kit.box(IVORY, 4.3, 1.25, 0.12, 0, 2.75, -0.02);
      signQuad(g, signMaterial(['EL CENTRO', 'EL PUEBLO']), atStart ? 'a' : 'b', 4.1, 1.05, world(kit, 0, 2.75, 0.05), yaw);
      break;
    }
  }
}

// ---- the jobs, one per piece, for town.ts's tiles ------------------------------------------------------------------

export interface BridgeJob { x: number; z: number; fn: (b: Builder, g: THREE.Object3D) => void }
/** Every piece of a bridge's dress (not the piers'), at the place it belongs (town.ts puts each in its tile). */
export function bridgeJobs(r: RoadDef): BridgeJob[] {
  if (!r.deck || r.deck.wood) return [];
  const st = styleOf(r), plan = planOf(r), out: BridgeJob[] = [], acc = accOf(r), hw = r.w / 2;
  const P = (k: number) => r.dense[Math.max(0, Math.min(r.dense.length - 1, k))];
  for (let k = 0; k < r.dense.length - 1; k += 20) out.push({ ...P(k + 10), fn: (b) => deckDress(b, r, k, k + 20) });
  for (const rl of deckRails(r))
    for (let i = 0; i < rl.pts.length - 1; i += 20) {
      const p = rl.pts[Math.min(rl.pts.length - 1, i + 10)];
      out.push({ x: p.x, z: p.z, fn: (b, g) => bridgeRail(b, g, r, rl, i, i + 20) });
    }
  for (const k of plan.piers) out.push({ ...P(k), fn: (b) => pier(b, r, k) });
  for (const a of plan.arches) {
    const m = atLen(r, (a.s0 + a.s1) / 2);
    out.push({ x: m.x, z: m.z, fn: (b) => arch(b, r, a) });
  }
  // small square pillars: at the rails' ends (with lanterns; red and white on the main bridge), and over the piers
  for (const rl of deckRails(r)) {
    if (rl.side === 0 || rl.pts.length < 3) continue;
    const L = cumLen(rl.pts);
    if (L[L.length - 1] < 6) continue;
    for (const atEnd of [false, true]) {
      const i = atEnd ? rl.pts.length - 1 : 0, j = atEnd ? i - 1 : 1, p = rl.pts[i], q = rl.pts[j];
      const yaw = Math.atan2(p.x - q.x, p.z - q.z);
      // (out by 0.15 m: its inner face stays off the asphalt)
      const l = Math.hypot(p.x - q.x, p.z - q.z) || 1, tx = (p.x - q.x) / l, tz = (p.z - q.z) / l;
      const ox = (atEnd ? 1 : -1) * rl.side * tz * 0.15, oz = (atEnd ? 1 : -1) * rl.side * -tx * 0.15;
      out.push({ x: p.x, z: p.z, fn: (b, g) => railPillar(b, g, st, p.x + ox, rl.ys[i], p.z + oz, yaw, !st.main, st.main) });
    }
  }
  if (!st.main)
    plan.piers.forEach((k, i) => {
      const f = frameAt(r, k);
      for (const s of [-1, 1]) {
        const x = f.x + f.nx * s * (hw + 0.38), z = f.z + f.nz * s * (hw + 0.38);
        // (a lantern on every other pier, alternating sides: fewer on the long ones)
        out.push({ x, z, fn: (b, g) => railPillar(b, g, st, x, r.prof[k], z, f.yaw, (i + (s > 0 ? 1 : 0)) % 2 === 0) });
      }
    });
  if (st.main && plan.towers) {
    const [t0, t1] = plan.towers;
    const mid = P((t0 + t1) >> 1);
    out.push({ x: mid.x, z: mid.z, fn: (b, g) => coralBridge(b, g, r) });
    // lamps every ~36 m, half-way between two hangers, clear of the towers and the anchors
    const [e0, e1] = anchorsOf(r);
    for (let d = acc[e0] + HANGER * 1.5; d < acc[e1] - 8; d += HANGER * 4) {
      if (Math.min(Math.abs(d - acc[t0]), Math.abs(d - acc[t1])) < 9) continue;
      const p = atLen(r, d);
      for (const s of [-1, 1]) out.push({ x: p.x, z: p.z, fn: (b, g) => coralLamp(b, g, r, d, s) });
    }
  }
  for (const atStart of [true, false]) {
    const p = P(atStart ? plan.span[0] : plan.span[1]);
    out.push({ x: p.x, z: p.z, fn: (b, g) => accessDress(b, g, r, atStart) });
  }
  return out;
}

// ---- the climbs to el Faro and el Mirador (2026-12-20, user: "que la subida sea como los puentes secundarios") ------

const LOOKOUT_ROADS: Record<string, Style> = {
  'la calle del Faro': COSTERA, 'la glorieta del Faro': COSTERA, 'la Subida': MEDITERRANEA, 'la glorieta del Mirador': MEDITERRANEA,
};
/** The fence runs along the two climbs and their roundabouts, drawn as a bridge's parapet and balustrade instead of the
 *  guard rail (costera to el Faro, mediterránea to el Mirador): a cream parapet with a stripe of the variant's colour
 *  outside and an ivory coping, round balusters, a mid rail and the hand rail, small square pillars every ~26 m with a
 *  lantern on every other one and at the ends. Colliders unchanged (the same fence walls). `skip`: their FENCES
 *  indices (town.ts draws no guard rail there); `ends`: their free ends (no barrier end piece). */
export function lookoutRails(): { jobs: BridgeJob[]; skip: Set<number>; ends: P2[] } {
  const roads = ROADS.filter((r) => LOOKOUT_ROADS[r.name]);
  const near = (x: number, z: number) => {
    for (const r of roads) {
      const m = r.w / 2 + 2.5;
      for (const p of r.dense) if (Math.abs(p.x - x) < m && Math.abs(p.z - z) < m && Math.hypot(p.x - x, p.z - z) < m) return r;
    }
    return null;
  };
  // a run is the climb's when most of its pieces lie along those roads
  const runs = new Map<number, { idx: number[]; hit: number; st: Style | null }>();
  // (the rounded wedges by el Barrio del Lago's way in, user 2026-12-22: the same balustrade, costera)
  const byRun = new Map<number, typeof FENCES>();
  for (const f of FENCES) (byRun.get(f.run) ?? byRun.set(f.run, []).get(f.run)!).push(f);
  for (const [id, l] of byRun) if (roundRailRun(l)) runs.set(id, { idx: [], hit: Infinity, st: COSTERA });
  FENCES.forEach((f, i) => {
    const e = runs.get(f.run) ?? { idx: [], hit: 0, st: null };
    const r = near((f.a.x + f.b.x) / 2, (f.a.z + f.b.z) / 2);
    if (r) (e.hit++, (e.st ??= LOOKOUT_ROADS[r.name]));
    e.idx.push(i);
    runs.set(f.run, e);
  });
  const skip = new Set<number>(), ends: P2[] = [], jobs: BridgeJob[] = [];
  for (const e of runs.values()) {
    if (!e.st || e.hit < e.idx.length * 0.6) continue;
    const st = e.st;
    // chain the run's pieces into polylines
    const lines: { pts: P2[]; ys: number[] }[] = [];
    for (const i of e.idx) {
      const f = FENCES[i], L = lines.at(-1), last = L?.pts.at(-1);
      skip.add(i);
      if (L && last && Math.hypot(last.x - f.a.x, last.z - f.a.z) < 0.05) (L.pts.push(f.b), L.ys.push(f.yb));
      else lines.push({ pts: [f.a, f.b], ys: [f.ya, f.yb] });
    }
    for (const L of lines) {
      ends.push(L.pts[0], L.pts.at(-1)!);
      const N = normalsOf(L.pts);
      // inward = the side the road is on (by majority)
      let vote = 0;
      for (let i = 0; i < L.pts.length; i++) {
        const n = N[i], nl = Math.hypot(n.nx, n.nz) || 1, p = L.pts[i];
        vote += nearRoad(p.x + (n.nx / nl) * 2, p.z + (n.nz / nl) * 2, 0) ? 1 : 0;
        vote -= nearRoad(p.x - (n.nx / nl) * 2, p.z - (n.nz / nl) * 2, 0) ? 1 : 0;
      }
      const s = vote >= 0 ? 1 : -1, ns = N.map((n) => ({ nx: n.nx * s, nz: n.nz * s }));
      for (let i = 0; i < L.pts.length - 1; i += 16) {
        const p = L.pts[Math.min(L.pts.length - 1, i + 8)];
        jobs.push({ x: p.x, z: p.z, fn: (b, g) => lookoutRail(b, g, st, L.pts, L.ys, ns, i, Math.min(L.pts.length - 1, i + 16)) });
      }
      // pillars: at both ends with lanterns, then every ~26 m (a lantern on every other one)
      const acc = cumLen(L.pts), total = acc.at(-1)!;
      if (total < 4) continue;
      const at = (d: number) => {
        let k = 0;
        while (k < acc.length - 2 && acc[k + 1] < d) k++;
        const u = Math.max(0, Math.min(1, (d - acc[k]) / ((acc[k + 1] - acc[k]) || 1))), a = L.pts[k], c = L.pts[k + 1];
        return { x: a.x + (c.x - a.x) * u, z: a.z + (c.z - a.z) * u, y: L.ys[k] + (L.ys[k + 1] - L.ys[k]) * u, yaw: Math.atan2(c.x - a.x, c.z - a.z) };
      };
      const n = Math.max(1, Math.round(total / 26));
      for (let j = 0; j <= n; j++) {
        const q = at(Math.min(total - 0.3, Math.max(0.3, (total * j) / n)));
        const lantern = j === 0 || j === n || j % 2 === 0;
        jobs.push({ x: q.x, z: q.z, fn: (b, g) => railPillar(b, g, st, q.x, q.y + 0.1, q.z, q.yaw, lantern) });
      }
    }
  }
  return { jobs, skip, ends };
}

/** One stretch (points i0..i1) of a climb's balustrade; ns point toward the road. */
function lookoutRail(b: Builder, _g: THREE.Object3D, st: Style, pts: P2[], ys: number[], ns: N2[], i0: number, i1: number) {
  const line = pts.slice(i0, i1 + 1), y = ys.slice(i0, i1 + 1), n = ns.slice(i0, i1 + 1);
  if (line.length < 2) return;
  // the parapet: inner face, (hidden top), outer face with the variant's stripe; the ivory coping over it
  sweep(b, line, y, n, [[0.2, -0.5], [0.2, 0.3], [-0.2, 0.3], [-0.2, 0.2], [-0.2, 0.06], [-0.2, -1.2]], [CONCRETE, null, CONCRETE, st.rail, CONCRETE]);
  sweep(b, line, y, n, [[-0.27, 0.3], [0.27, 0.3], [0.27, 0.42], [-0.27, 0.42]], [null, IVORY, IVORY, IVORY], true);
  // the hand rail and a mid rail
  const hex: [number, number][] = [];
  for (let i = 0; i < 6; i++) hex.push([Math.cos((i / 6) * Math.PI * 2) * 0.08, 1.06 + Math.sin((i / 6) * Math.PI * 2) * 0.07]);
  sweep(b, line, y, n, hex, st.hand, true);
  sweep(b, line, y, n, [[-0.035, 0.68], [0.035, 0.68], [0.035, 0.74], [-0.035, 0.74]], st.rail, true);
  // round balusters every 0.9 m (by length from the line's start, so stretches line up)
  const acc = cumLen(pts), kit = new Kit(b, 0, 0, 0), step = 0.9;
  for (let i = i0; i < i1; i++) {
    const a = pts[i], c = pts[i + 1], len = acc[i + 1] - acc[i];
    if (len < 1e-3) continue;
    const yaw = Math.atan2(c.x - a.x, c.z - a.z);
    for (let m = Math.ceil(acc[i] / step) * step; m < acc[i + 1]; m += step) {
      const u = (m - acc[i]) / len, x = a.x + (c.x - a.x) * u, z = a.z + (c.z - a.z) * u, yy = ys[i] + (ys[i + 1] - ys[i]) * u;
      kit.geo(BALUSTER, CONCRETE, x, yy + 0.42, z, 0, yaw, 0);
    }
  }
}
/** A baluster: a lathe profile (foot, belly, neck), 4 sides, no caps (the coping under it, the hand rail over it): 24 tris. */
const BALUSTER = new THREE.LatheGeometry([[0.09, 0], [0.1, 0.24], [0.05, 0.45], [0.08, 0.6]].map(([r, y]) => new THREE.Vector2(r, y)), 4).rotateY(Math.PI / 4).toNonIndexed();
