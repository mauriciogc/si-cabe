// Traffic car models (phase 7, 2026-12-21, user's brief docs/carros-refinamiento.md + docs/ref/carros-refinados.png):
// ten toy-collectible kinds (5 more 2026-12-21: familiar, burbuja, deportivo, convertible, patrulla; sizes per kind
// via `SCALE`) with slightly bevelled corners (chamfered lofts, flat-shaded), blue-grey opaque glass with
// one flat diagonal light streak, individual cream headlights, separate red tail lights, dark grey bumpers, plain
// plates, 8–10-sided tyres with light hubcaps, dark wheel arches on the body sides. No interiors in closed cars.
// Each kind (near and far LOD) = three geometries, each one InstancedMesh in traffic.ts:
//   paint: body panels, no colour attribute -> material white, per-car colour with setColorAt (instanceColor);
//   trim:  everything with a fixed colour (glass, roof, tyres, hubs, bumpers, plates, headlights…) -> vertex colours;
//   tail:  the tail lights alone, no colour attribute -> setColorAt(TAIL_DIM | TAIL_BRAKE) per car (brake lights).
// Frame: forward +Z, right -X, y up; origin = the kinematic body's position, which traffic.ts keeps 0.8 m over the
// road (HALF.y + 0.05), so the wheels touch y = GROUND_Y. Built with the ground at y = 0, then moved down.
import * as THREE from 'three';

export const TRAFFIC_CAR_KINDS = ['compacto', 'taxi', 'furgoneta', 'combi', 'todoterreno', 'familiar', 'burbuja', 'deportivo', 'convertible', 'patrulla'] as const;
export type TrafficCarKind = (typeof TRAFFIC_CAR_KINDS)[number];

/** Spawn weights (sum 1). On the coast (`coastal`) the burbuja and the convertible are likelier (user: the city's
 *  coastal personality). The patrol car is rare and traffic.ts keeps at most `PATROL_MAX` of them alive. */
export const TRAFFIC_CAR_WEIGHTS: Record<TrafficCarKind, number> = {
  compacto: 0.18, taxi: 0.11, furgoneta: 0.09, combi: 0.1, todoterreno: 0.09, familiar: 0.11, burbuja: 0.12, deportivo: 0.07, convertible: 0.09, patrulla: 0.04,
};
const COAST_BOOST: Partial<Record<TrafficCarKind, number>> = { burbuja: 2.2, convertible: 2.6 };
export const PATROL_MAX = 2;
export function pickTrafficCarKind(coastal = false, noPatrol = false, r = Math.random()): TrafficCarKind {
  const w = (k: TrafficCarKind) => (noPatrol && k === 'patrulla' ? 0 : TRAFFIC_CAR_WEIGHTS[k] * (coastal ? COAST_BOOST[k] ?? 1 : 1));
  r *= TRAFFIC_CAR_KINDS.reduce((a, k) => a + w(k), 0);
  for (const k of TRAFFIC_CAR_KINDS) if ((r -= w(k)) < 0) return k;
  return 'compacto';
}

/** Per-instance body colours, pastel: four per kind (the patrol car has its fixed livery) -> 37 cars that read apart.
 *  Coral/red with a white roof is the player's van (La Chiquita): kept off every kind. Cream roofs / tops are trim. */
export const TRAFFIC_CAR_PALETTE: Record<TrafficCarKind, number[]> = {
  compacto: [0x8fdcc0, 0xf5a9c4, 0xf6d872, 0x92c9f0], // mint, pink, butter, sky
  taxi: [0xf6c63e, 0xf49ac0, 0x7fcf8a, 0x7cc0ea], // yellow, CDMX pink, vocho green, blue
  furgoneta: [0xf2efe8, 0xc9b6ec, 0x9fd0ee, 0xf4c48a], // white, lavender, sky, apricot
  combi: [0x4fc9c0, 0x96d46e, 0xf6d55c, 0x7fb2ea], // turquoise, green, yellow, blue
  todoterreno: [0xf29a3c, 0x9fae62, 0x6c9fdc, 0xe2c792], // orange, olive, blue, sand
  familiar: [0x8fd3c4, 0xd9c49a, 0x9db8e0, 0xb7d98f], // sea green, beige, cornflower, lime
  burbuja: [0xcfa8e6, 0x86d6e6, 0xf7e07a, 0xa8e0a0], // lilac, aqua, lemon, mint
  deportivo: [0xf5c23a, 0x5fc4e8, 0xb07fe0, 0x7ed67e], // yellow, cyan, purple, green
  convertible: [0xf4a7b9, 0x9fe0c9, 0x9cc8f0, 0xf7dc8a], // pink, mint, baby blue, butter
  patrulla: [0x2d3f6e], // navy (the white doors / roof are trim)
};
/** Every kind's common size, on top of `SCALE`: La Chiquita is a chubby toy (3.8 m long, 2.1 m wide, 2.2 m tall to
 *  its roof), so cars drawn at real sizes read small and flat right next to it (user 2026-12-21): now the compacto is
 *  as wide as the van (4.0 × 2.1 × 1.8 m) and the furgoneta towers over it (6.0 × 2.4 × 2.9 m); lengths grow
 *  least (a long car beside the short van read like a limousine). */
const SIZE: V3 = [1.15, 1.12, 1.07];
/** Size per kind: the models below are drawn at a common size; this scales each so they read right next to each
 *  other: compacto small, furgoneta the biggest, combi clearly a van. */
const SCALE: Partial<Record<TrafficCarKind, V3>> = {
  compacto: [0.97, 0.96, 0.94],
  furgoneta: [1.1, 1.27, 1.27],
  combi: [1.07, 1.18, 1.11],
  todoterreno: [1.07, 1.05, 1.07],
  burbuja: [0.95, 0.95, 0.93],
  patrulla: [0.96, 0.97, 0.93],
};
/** Tail light instance colours: normal / braking (or waiting at a line). */
export const TAIL_DIM = 0xa83434, TAIL_BRAKE = 0xff6a55;

/** traffic.ts: body y = road + HALF.y (0.75) + 0.05 + ASPH_LIFT (the drawn asphalt is draped that far over the
 *  ground the cars run on: without it every car sank 12 cm into the road and the low ones hid their wheels). */
export const GROUND_Y = -0.8;
export const ASPH_LIFT = 0.12;

const CREAM = 0xf6ead0, GLASS = 0x5d7690, SHINE = 0x93abc0, TYRE = 0x2b2f36, HUB = 0xefe4cc, BUMPER = 0x4a525c;
const PLATE = 0xf4ecd8, HEAD = 0xfdf0c4, TEAL = 0x1f6f6a, DARK = 0x33383f, SIGN = 0xffe066;
// (soft tops, phase 8 2026-12-23: the open kinds looked odd driving round empty; a top costs ~20 tris, a seated person hundreds)
const CANVAS_CREAM = 0xe9dbbb, CANVAS_DARK = 0x4a4f56;
const WHITE = 0xf7f4ec, STAR = 0xf2c14e, LUGGAGE = 0x9a5a32, LUGGAGE2 = 0xc0803f, STRAP = 0x5a3a22, BEACON_RED = 0xe23b3b, BEACON_BLUE = 0x3b6be2;

// ---- polygons (ground at y = 0 while building) ----

type V3 = [number, number, number];
type Poly = V3[];
/** Where a part's polygons go: 'paint', 'tail' or a trim colour. */
type Dst = 'paint' | 'tail' | 'beacon' | number;

class Parts {
  paint: Poly[] = [];
  tail: Poly[] = [];
  /** The patrol car's light-bar lamp (one, drawn twice per car by traffic.ts). */
  beacon: Poly[] = [];
  trim = new Map<number, Poly[]>();
  /** The kind's scale (`SCALE`), applied to every polygon added while `raw` is off (wheels set theirs themselves). */
  s: V3 = [1, 1, 1];
  raw = false;
  /** Adds a convex polygon, wound so its face points along `hint` (any rough outward direction). */
  add(d: Dst, pts: Poly, hint: V3): void {
    if (!this.raw) {
      const s = this.s;
      pts = pts.map((v) => [v[0] * s[0], v[1] * s[1], v[2] * s[2]] as V3);
      hint = [hint[0] / s[0], hint[1] / s[1], hint[2] / s[2]]; // (normals scale by the inverse)
    }
    const n = normal(pts);
    if (n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) pts = pts.slice().reverse();
    const list = d === 'paint' ? this.paint : d === 'tail' ? this.tail : d === 'beacon' ? this.beacon : this.trim.get(d) ?? (this.trim.set(d, []), this.trim.get(d)!);
    list.push(pts);
  }
}
function normal(p: Poly): V3 {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    x += (a[1] - b[1]) * (a[2] + b[2]);
    y += (a[2] - b[2]) * (a[0] + b[0]);
    z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return [x, y, z];
}
const mid = (p: Poly): V3 => {
  const c: V3 = [0, 0, 0];
  for (const v of p) (c[0] += v[0] / p.length), (c[1] += v[1] / p.length), (c[2] += v[2] / p.length);
  return c;
};
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A loft ring: cross-section at z, half width hw, y0..y1, top / bottom chamfers ct / cb (used when the loft has them). */
type Ring = { z: number; hw: number; y0: number; y1: number; ct?: number; cb?: number };
/** Rings (increasing z) -> a closed chamfered shell. `t` / `b`: chamfer the top / bottom edges (else square);
 *  `floor`: draw the bottom face; `caps`: draw the back / front ends. Faces point away from the loft's axis. */
function loft(P: Parts, d: Dst, rings: Ring[], o: { t?: boolean; b?: boolean; floor?: boolean; caps?: [boolean, boolean] } = {}): void {
  const { t = true, b = true, floor = true, caps = [true, true] } = o;
  const sec = (r: Ring): V3[] => {
    const ct = t ? (r.ct ?? 0.12) : 0, cb = b ? (r.cb ?? 0.1) : 0, z = r.z;
    const pts: V3[] = [];
    if (b) pts.push([r.hw - cb, r.y0, z], [r.hw, r.y0 + cb, z]); else pts.push([r.hw, r.y0, z]);
    if (t) pts.push([r.hw, r.y1 - ct, z], [r.hw - ct, r.y1, z], [-r.hw + ct, r.y1, z], [-r.hw, r.y1 - ct, z]);
    else pts.push([r.hw, r.y1, z], [-r.hw, r.y1, z]);
    if (b) pts.push([-r.hw, r.y0 + cb, z], [-r.hw + cb, r.y0, z]); else pts.push([-r.hw, r.y0, z]);
    return pts;
  };
  const S = rings.map(sec), k = S[0].length;
  for (let i = 0; i + 1 < rings.length; i++) {
    const axis: V3 = [0, (rings[i].y0 + rings[i].y1 + rings[i + 1].y0 + rings[i + 1].y1) / 4, (rings[i].z + rings[i + 1].z) / 2];
    for (let j = 0; j < k; j++) {
      const j1 = (j + 1) % k;
      if (!floor && j1 === 0) continue; // (the closing edge is the bottom one)
      const q: Poly = [S[i][j], S[i][j1], S[i + 1][j1], S[i + 1][j]];
      P.add(d, q, sub(mid(q), axis));
    }
  }
  if (caps[0]) P.add(d, S[0], [0, 0, -1]);
  if (caps[1]) P.add(d, S[S.length - 1], [0, 0, 1]);
}
/** An axis-aligned box; `skip` lists faces left out ('-y' = bottom, '+z' = front…). */
function box(P: Parts, d: Dst, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, skip = ''): void {
  const c: V3 = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const f = (k: string, pts: Poly) => {
    if (!skip.includes(k)) P.add(d, pts, sub(mid(pts), c));
  };
  f('+x', [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]);
  f('-x', [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]]);
  f('+y', [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]);
  f('-y', [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
  f('+z', [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
  f('-z', [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]);
}
/** A cabin / greenhouse: bottom rectangle (belt) and a smaller top one; four sides, no bottom, top optional. */
type Cabin = { yb: number; yt: number; hwb: number; hwt: number; zb0: number; zb1: number; zt0: number; zt1: number };
const cabinCorners = (c: Cabin) => ({
  // (each face as c00, c10, c11, c01: u along the belt, v up)
  front: [[-c.hwb, c.yb, c.zb1], [c.hwb, c.yb, c.zb1], [c.hwt, c.yt, c.zt1], [-c.hwt, c.yt, c.zt1]] as V3[],
  back: [[c.hwb, c.yb, c.zb0], [-c.hwb, c.yb, c.zb0], [-c.hwt, c.yt, c.zt0], [c.hwt, c.yt, c.zt0]] as V3[],
  right: [[c.hwb, c.yb, c.zb0], [c.hwb, c.yb, c.zb1], [c.hwt, c.yt, c.zt1], [c.hwt, c.yt, c.zt0]] as V3[],
  left: [[-c.hwb, c.yb, c.zb1], [-c.hwb, c.yb, c.zb0], [-c.hwt, c.yt, c.zt0], [-c.hwt, c.yt, c.zt1]] as V3[],
});
function cabin(P: Parts, d: Dst, c: Cabin, top = false): void {
  const C = cabinCorners(c), centre: V3 = [0, (c.yb + c.yt) / 2, (c.zb0 + c.zb1) / 2];
  for (const q of [C.front, C.back, C.right, C.left]) P.add(d, q, sub(mid(q), centre));
  if (top) P.add(d, [[c.hwt, c.yt, c.zt0], [c.hwt, c.yt, c.zt1], [-c.hwt, c.yt, c.zt1], [-c.hwt, c.yt, c.zt0]], [0, 1, 0]);
}
/** The outward unit normal of a face quad (c00, c10, c11, c01), pointing away from `from`. */
function faceOut(q: V3[], from: V3): V3 {
  const a = sub(q[1], q[0]), b = sub(q[3], q[0]);
  let n: V3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const l = Math.hypot(...n) || 1;
  n = [n[0] / l, n[1] / l, n[2] / l];
  const m = sub(mid(q), from);
  return m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0 ? [-n[0], -n[1], -n[2]] : n;
}
/** A point on a face quad at (u, v), lifted `off` along its normal n. */
const onQuad = (q: V3[], u: number, v: number, n: V3, off: number): V3 => {
  const p = lerp(lerp(q[0], q[1], u), lerp(q[3], q[2], u), v);
  return [p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off];
};
/** A flat colour patch on a face quad (u0..u1, v0..v1), lifted `off` off it. */
function skin(P: Parts, d: Dst, q: V3[], from: V3, u0: number, u1: number, v0: number, v1: number, off: number): void {
  const n = faceOut(q, from);
  P.add(d, [onQuad(q, u0, v0, n, off), onQuad(q, u1, v0, n, off), onQuad(q, u1, v1, n, off), onQuad(q, u0, v1, n, off)], n);
}
/** A pane of glass on a face quad (u0..u1, v0..v1), optionally with one flat diagonal light streak across it. */
function pane(P: Parts, q: V3[], from: V3, u0: number, u1: number, v0: number, v1: number, streak = false, far = false): void {
  skin(P, GLASS, q, from, u0, u1, v0, v1, 0.012);
  if (!streak || far) return;
  const U = (t: number) => u0 + (u1 - u0) * t, V = (t: number) => v0 + (v1 - v0) * t, n = faceOut(q, from);
  P.add(SHINE, [onQuad(q, U(0.2), V(0.06), n, 0.02), onQuad(q, U(0.42), V(0.06), n, 0.02), onQuad(q, U(0.62), V(0.94), n, 0.02), onQuad(q, U(0.4), V(0.94), n, 0.02)], n);
}
/** A flat panel on a plane facing `n` (axis-aligned): rectangle w × h centred at c, corners chamfered by `ch`. */
function plate(P: Parts, d: Dst, c: V3, n: V3, w: number, h: number, ch = 0): void {
  const pts: [number, number][] = ch > 0
    ? [[w / 2 - ch, -h / 2], [w / 2, -h / 2 + ch], [w / 2, h / 2 - ch], [w / 2 - ch, h / 2], [-w / 2 + ch, h / 2], [-w / 2, h / 2 - ch], [-w / 2, -h / 2 + ch], [-w / 2 + ch, -h / 2]]
    : [[w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2]];
  // (u runs along x on ±z faces, along z on ±x faces)
  P.add(d, pts.map(([u, v]) => (n[0] !== 0 ? [c[0], c[1] + v, c[2] + u] : [c[0] + u, c[1] + v, c[2]]) as V3), n);
}
/** A regular polygon facing ±x (axis 'x') or ±z (axis 'z'), flat side down. */
function ngon(P: Parts, d: Dst, c: V3, r: number, n: number, axis: 'x' | 'z', s: number): void {
  const pts: Poly = [];
  for (let k = 0; k < n; k++) {
    const a = -Math.PI / 2 + Math.PI / n + (k * 2 * Math.PI) / n;
    pts.push(axis === 'x' ? [c[0], c[1] + r * Math.sin(a), c[2] + r * Math.cos(a)] : [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), c[2]]);
  }
  P.add(d, pts, axis === 'x' ? [s, 0, 0] : [0, 0, s]);
}

/** A five-point star on a ±x face (centre c, outer radius r, s = which side): a pentagon and five points. */
function star(P: Parts, d: Dst, c: V3, r: number, s: number): void {
  const pt = (k: number, rr: number): V3 => {
    const a = Math.PI / 2 + (k * Math.PI) / 5;
    return [c[0], c[1] + rr * Math.sin(a), c[2] + s * rr * Math.cos(a)];
  };
  const ri = r * 0.4, inner: Poly = [];
  for (let k = 0; k < 5; k++) inner.push(pt(2 * k + 1, ri));
  P.add(d, inner, [s, 0, 0]);
  for (let k = 0; k < 5; k++) P.add(d, [pt(2 * k, r), pt(2 * k - 1, ri), pt(2 * k + 1, ri)], [s, 0, 0]);
}

// ---- shared parts ----

/** Four tyres (n-sided, a flat side on the ground), light hubcaps (near) and a dark arch on the body side over each
 *  (near; `side` = the body side's x there, `ra` the arch radius: keep its top under the side's top chamfer).
 *  Given in the kind's unscaled frame: centres follow its scale, radii the smaller of its y / z scale (stay round). */
function wheels(P: Parts, far: boolean, w: { r: number; zs: number[]; x: number; w: number; n: number; side: number; ra: number }): void {
  const [sx, sy, sz] = P.s, rs = Math.min(sy, sz);
  const o = { ...w, r: w.r * rs, ra: w.ra * rs, x: w.x * sx, w: w.w * sx, side: w.side * sx, zs: w.zs.map((z) => z * sz) };
  P.raw = true;
  const n = far ? 6 : o.n, cy = o.r * Math.cos(Math.PI / n);
  for (const z of o.zs)
    for (const s of [1, -1]) {
      const xi = s * (o.x - o.w / 2), xo = s * (o.x + o.w / 2);
      const ang = (k: number) => -Math.PI / 2 + Math.PI / n + (k * 2 * Math.PI) / n;
      for (let k = 0; k < n; k++) {
        const a = ang(k), b = ang(k + 1);
        const pa: [number, number] = [cy + o.r * Math.sin(a), z + o.r * Math.cos(a)], pb: [number, number] = [cy + o.r * Math.sin(b), z + o.r * Math.cos(b)];
        const m = (a + b) / 2;
        P.add(TYRE, [[xi, pa[0], pa[1]], [xi, pb[0], pb[1]], [xo, pb[0], pb[1]], [xo, pa[0], pa[1]]], [0, Math.sin(m), Math.cos(m)]);
      }
      ngon(P, TYRE, [xo, cy, z], o.r, n, 'x', s);
      if (far) continue;
      ngon(P, HUB, [xo + s * 0.012, cy, z], o.r * 0.52, n, 'x', s);
      // the arch: the top half of a polygon round the wheel, just off the body side
      const arc: Poly = [], m = Math.ceil(n / 2);
      for (let k = 0; k <= m; k++) {
        const a = (k / m) * Math.PI;
        arc.push([s * (o.side + 0.006), cy + o.ra * Math.sin(a), z + o.ra * Math.cos(a)]);
      }
      P.add(BUMPER, arc, [s, 0, 0]);
    }
  P.raw = false;
}
/** Dark grey bumpers (top edges chamfered) with plain plates; the far LOD keeps them as plain boxes, no plates. */
function bumpers(P: Parts, far: boolean, o: { zf: number; zb: number; hw: number; y0: number; y1: number; d?: number; plate?: number; c?: number }): void {
  const d = o.d ?? 0.22, c = o.c ?? BUMPER;
  for (const [z0, z1, s] of [[o.zf - d * 0.35, o.zf + d * 0.65, 1], [o.zb - d * 0.65, o.zb + d * 0.35, -1]] as const) {
    if (far) {
      box(P, c, -o.hw, o.hw, o.y0, o.y1, z0, z1, '-y');
      continue;
    }
    loft(P, c, [{ z: z0, hw: o.hw, y0: o.y0, y1: o.y1, ct: 0.05 }, { z: z1, hw: o.hw, y0: o.y0, y1: o.y1, ct: 0.05 }], { b: false, floor: false });
    const ph = Math.min(0.14, o.y1 - o.y0 - 0.1);
    plate(P, PLATE, [0, (o.y0 + o.y1) / 2 - 0.01, s > 0 ? z1 + 0.006 : z0 - 0.006], [0, 0, s], o.plate ?? 0.44, ph);
  }
}
/** Headlights (cream, flat on the front face at zf) and tail lights (little boxes out of the back face at zb). */
function lights(P: Parts, far: boolean, o: { zf: number; zb: number; yf: number; yb: number; xf: number; xb: number; hw?: number; hh?: number; round?: boolean; tw?: number; th?: number }): void {
  for (const s of [1, -1]) {
    if (far) P.add(HEAD, [[s * o.xf - 0.12, o.yf - 0.07, o.zf + 0.01], [s * o.xf + 0.12, o.yf - 0.07, o.zf + 0.01], [s * o.xf + 0.12, o.yf + 0.07, o.zf + 0.01], [s * o.xf - 0.12, o.yf + 0.07, o.zf + 0.01]], [0, 0, 1]);
    else if (o.round) ngon(P, HEAD, [s * o.xf, o.yf, o.zf + 0.008], o.hh ?? 0.11, 8, 'z', 1);
    else plate(P, HEAD, [s * o.xf, o.yf, o.zf + 0.008], [0, 0, 1], o.hw ?? 0.26, o.hh ?? 0.16, 0.045);
  }
  const tw = o.tw ?? 0.24, th = o.th ?? 0.16;
  // (far away the tail lights are plain trim: no brake lights past LOD range, one draw call less per kind)
  for (const s of [1, -1]) box(P, far ? TAIL_DIM : 'tail', s * o.xb - tw / 2, s * o.xb + tw / 2, o.yb - th / 2, o.yb + th / 2, o.zb - 0.045, o.zb, far ? '+z-y+y' : '+z');
}

// ---- kinds ----

function build(kind: TrafficCarKind, far: boolean): Parts {
  const P = new Parts();
  const s = SCALE[kind] ?? [1, 1, 1];
  P.s = [s[0] * SIZE[0], s[1] * SIZE[1], s[2] * SIZE[2]];
  const ch = { t: !far, b: !far };
  const near = !far;
  switch (kind) {
    case 'compacto': {
      // a short two-box hatch: tall glass cabin under a thick cream roof slab
      loft(P, 'paint', [
        { z: -1.85, hw: 0.8, y0: 0.36, y1: 0.86, ct: 0.12, cb: 0.1 },
        { z: -1.74, hw: 0.9, y0: 0.28, y1: 0.96, ct: 0.14, cb: 0.12 },
        { z: 1.5, hw: 0.9, y0: 0.28, y1: 0.94, ct: 0.14, cb: 0.12 },
        { z: 1.85, hw: 0.8, y0: 0.34, y1: 0.78, ct: 0.12, cb: 0.1 },
      ], ch);
      const cb: Cabin = { yb: 0.93, yt: 1.52, hwb: 0.84, hwt: 0.74, zb0: -1.66, zb1: 0.55, zt0: -1.5, zt1: -0.05 };
      cabin(P, 'paint', cb);
      const C = cabinCorners(cb), from: V3 = [0, 1.2, -0.6];
      pane(P, C.front, from, 0.07, 0.93, 0.08, 0.9, true, far);
      pane(P, C.back, from, 0.08, 0.92, 0.12, 0.9, true, far);
      for (const q of [C.right, C.left]) {
        if (far) pane(P, q, from, 0.06, 0.92, 0.12, 0.88);
        else pane(P, q, from, 0.05, 0.46, 0.12, 0.88), pane(P, q, from, 0.52, 0.9, 0.12, 0.88, q === C.right ? false : true);
      }
      if (far) box(P, CREAM, -0.8, 0.8, 1.5, 1.64, -1.58, 0.03, '-y');
      else loft(P, CREAM, [
        { z: -1.58, hw: 0.75, y0: 1.5, y1: 1.6, ct: 0.04 },
        { z: -1.53, hw: 0.8, y0: 1.5, y1: 1.65, ct: 0.06 },
        { z: -0.02, hw: 0.8, y0: 1.5, y1: 1.65, ct: 0.06 },
        { z: 0.03, hw: 0.75, y0: 1.5, y1: 1.6, ct: 0.04 },
      ], { b: false, floor: false });
      wheels(P, far, { r: 0.36, zs: [1.15, -1.15], x: 0.79, w: 0.26, n: 8, side: 0.9, ra: 0.44 });
      bumpers(P, far, { zf: 1.85, zb: -1.85, hw: 0.93, y0: 0.22, y1: 0.46 });
      lights(P, far, { zf: 1.85, zb: -1.85, yf: 0.6, yb: 0.66, xf: 0.54, xb: 0.56 });
      if (near) for (const s of [1, -1]) plate(P, BUMPER, [s * 0.906, 0.74, 0.2], [s, 0, 0], 0.16, 0.045);
      break;
    }
    case 'taxi': {
      // a three-box sedan: cream roof with the yellow sign, a dark teal stripe between the wheels
      loft(P, 'paint', [
        { z: -2.1, hw: 0.8, y0: 0.38, y1: 0.84, ct: 0.12, cb: 0.1 },
        { z: -1.98, hw: 0.9, y0: 0.28, y1: 0.94, ct: 0.14, cb: 0.12 },
        { z: 1.8, hw: 0.9, y0: 0.28, y1: 0.9, ct: 0.14, cb: 0.12 },
        { z: 2.1, hw: 0.8, y0: 0.34, y1: 0.76, ct: 0.12, cb: 0.1 },
      ], ch);
      const cb: Cabin = { yb: 0.91, yt: 1.46, hwb: 0.84, hwt: 0.74, zb0: -1.25, zb1: 0.95, zt0: -0.85, zt1: 0.45 };
      cabin(P, 'paint', cb);
      const C = cabinCorners(cb), from: V3 = [0, 1.2, -0.1];
      pane(P, C.front, from, 0.07, 0.93, 0.08, 0.9, true, far);
      pane(P, C.back, from, 0.08, 0.92, 0.1, 0.9, true, far);
      for (const q of [C.right, C.left]) {
        if (far) pane(P, q, from, 0.08, 0.92, 0.12, 0.88);
        else pane(P, q, from, 0.07, 0.48, 0.12, 0.88), pane(P, q, from, 0.53, 0.92, 0.12, 0.88, q === C.left);
      }
      if (far) box(P, CREAM, -0.8, 0.8, 1.44, 1.57, -0.92, 0.52, '-y');
      else loft(P, CREAM, [
        { z: -0.92, hw: 0.75, y0: 1.44, y1: 1.53, ct: 0.04 },
        { z: -0.87, hw: 0.8, y0: 1.44, y1: 1.58, ct: 0.06 },
        { z: 0.47, hw: 0.8, y0: 1.44, y1: 1.58, ct: 0.06 },
        { z: 0.52, hw: 0.75, y0: 1.44, y1: 1.53, ct: 0.04 },
      ], { b: false, floor: false });
      box(P, SIGN, -0.3, 0.3, 1.57, 1.76, -0.34, -0.06, '-y');
      for (const s of [1, -1]) P.add(TEAL, [[s * 0.906, 0.56, -0.92], [s * 0.906, 0.56, 0.92], [s * 0.906, 0.66, 0.92], [s * 0.906, 0.66, -0.92]], [s, 0, 0]);
      wheels(P, far, { r: 0.36, zs: [1.35, -1.35], x: 0.79, w: 0.26, n: 8, side: 0.9, ra: 0.44 });
      bumpers(P, far, { zf: 2.1, zb: -2.1, hw: 0.93, y0: 0.22, y1: 0.46 });
      lights(P, far, { zf: 2.1, zb: -2.1, yf: 0.6, yb: 0.64, xf: 0.54, xb: 0.56 });
      if (near) for (const s of [1, -1]) for (const z of [0.55, -0.45]) plate(P, BUMPER, [s * 0.906, 0.76, z], [s, 0, 0], 0.15, 0.045);
      break;
    }
    case 'furgoneta': {
      // a tall delivery van: sloped nose, cab windows up front, blind cargo sides with a sign panel, rear double
      // doors (seam + handles), tall tail lights
      loft(P, 'paint', [
        { z: -2.05, hw: 0.82, y0: 0.34, y1: 1.94, ct: 0.18, cb: 0.1 },
        { z: -1.95, hw: 0.92, y0: 0.28, y1: 2.04, ct: 0.22, cb: 0.12 },
        { z: 0.95, hw: 0.92, y0: 0.28, y1: 2.04, ct: 0.22, cb: 0.12 },
        { z: 1.65, hw: 0.92, y0: 0.28, y1: 1.16, ct: 0.16, cb: 0.12 },
        { z: 2.05, hw: 0.82, y0: 0.34, y1: 1.04, ct: 0.12, cb: 0.1 },
      ], ch);
      // windscreen on the slope's top face
      const ws: V3[] = far
        ? [[-0.92, 1.16, 1.65], [0.92, 1.16, 1.65], [0.92, 2.04, 0.95], [-0.92, 2.04, 0.95]]
        : [[-0.76, 1.16, 1.65], [0.76, 1.16, 1.65], [0.7, 2.04, 0.95], [-0.7, 2.04, 0.95]];
      pane(P, ws, [0, 1, 0], 0.04, 0.96, 0.08, 0.8, true, far);
      for (const s of [1, -1]) {
        const x = s * 0.926;
        P.add(GLASS, [[x, 1.22, 0.3], [x, 1.22, 1.25], [x, 1.72, 0.95], [x, 1.72, 0.3]], [s, 0, 0]);
        if (near) {
          P.add(SHINE, [[x + s * 0.006, 1.26, 0.45], [x + s * 0.006, 1.26, 0.62], [x + s * 0.006, 1.68, 0.8], [x + s * 0.006, 1.68, 0.63]], [s, 0, 0]);
          plate(P, 0xeadcc4, [x, 1.3, -0.85], [s, 0, 0], 1.3, 0.62, 0.06); // the sign panel
          plate(P, BUMPER, [x + s * 0.002, 1.03, 0.22], [s, 0, 0], 0.03, 1.2); // the sliding door's seam
        }
      }
      if (near) {
        plate(P, BUMPER, [0, 1.1, -2.056], [0, 0, -1], 0.035, 1.4);
        for (const s of [1, -1]) plate(P, BUMPER, [s * 0.11, 1.08, -2.058], [0, 0, -1], 0.05, 0.16);
      }
      wheels(P, far, { r: 0.37, zs: [1.32, -1.32], x: 0.81, w: 0.26, n: 8, side: 0.92, ra: 0.45 });
      bumpers(P, far, { zf: 2.05, zb: -2.05, hw: 0.95, y0: 0.22, y1: 0.48 });
      lights(P, far, { zf: 2.05, zb: -2.05, yf: 0.78, yb: 0.9, xf: 0.56, xb: 0.66, tw: 0.15, th: 0.34 });
      break;
    }
    case 'combi': {
      // a little beach bus: coloured lower half, cream upper half with a rounded roof, 4 windows a side, split screen
      loft(P, 'paint', [
        { z: -2.05, hw: 0.82, y0: 0.36, y1: 1.02, cb: 0.1 },
        { z: -1.95, hw: 0.92, y0: 0.28, y1: 1.02, cb: 0.12 },
        { z: 1.85, hw: 0.92, y0: 0.28, y1: 1.02, cb: 0.12 },
        { z: 2.05, hw: 0.82, y0: 0.34, y1: 1.02, cb: 0.1 },
      ], { t: false, b: !far });
      loft(P, CREAM, [
        { z: -2.03, hw: 0.8, y0: 1.0, y1: 1.88, ct: 0.24 },
        { z: -1.93, hw: 0.905, y0: 1.0, y1: 2.0, ct: 0.32 },
        { z: 1.83, hw: 0.905, y0: 1.0, y1: 2.0, ct: 0.32 },
        { z: 2.03, hw: 0.8, y0: 1.0, y1: 1.9, ct: 0.24 },
      ], { t: !far, b: false, floor: false });
      for (const s of [1, -1]) {
        const x = s * 0.917;
        if (far) P.add(GLASS, [[x, 1.18, -1.6], [x, 1.18, 1.5], [x, 1.6, 1.5], [x, 1.6, -1.6]], [s, 0, 0]);
        else for (let i = 0; i < 4; i++) {
          const z0 = -1.6 + i * 0.8;
          P.add(GLASS, [[x, 1.18, z0], [x, 1.18, z0 + 0.62], [x, 1.62, z0 + 0.62], [x, 1.62, z0]], [s, 0, 0]);
        }
      }
      const pz = (zz: number, x0: number, x1: number, y0: number, y1: number, s: number, shine: boolean) => {
        P.add(GLASS, [[x0, y0, zz], [x1, y0, zz], [x1, y1, zz], [x0, y1, zz]], [0, 0, s]);
        if (shine && near) {
          const w = x1 - x0, h = y1 - y0, X = (t: number) => x0 + w * t, z2 = zz + s * 0.008;
          P.add(SHINE, [[X(0.2), y0 + h * 0.06, z2], [X(0.42), y0 + h * 0.06, z2], [X(0.62), y1 - h * 0.06, z2], [X(0.4), y1 - h * 0.06, z2]], [0, 0, s]);
        }
      };
      pz(2.042, 0.06, 0.66, 1.18, 1.62, 1, true);
      pz(2.042, -0.66, -0.06, 1.18, 1.62, 1, true);
      pz(-2.042, -0.5, 0.5, 1.22, 1.6, -1, true);
      if (near) ngon(P, CREAM, [0, 0.74, 2.058], 0.15, 8, 'z', 1); // the round badge on the nose
      wheels(P, far, { r: 0.37, zs: [1.38, -1.38], x: 0.81, w: 0.26, n: 8, side: 0.92, ra: 0.45 });
      bumpers(P, far, { zf: 2.05, zb: -2.05, hw: 0.95, y0: 0.22, y1: 0.46 });
      lights(P, far, { zf: 2.05, zb: -2.05, yf: 0.66, yb: 0.72, xf: 0.58, xb: 0.62, round: true, hh: 0.11, tw: 0.14, th: 0.2 });
      break;
    }
    case 'todoterreno': {
      // a 4x4: tub body, dark floor, two cream seats, a dark roll bar, a framed windscreen, spare wheel, a dark soft top
      loft(P, 'paint', [
        { z: -1.9, hw: 0.8, y0: 0.52, y1: 1.0, ct: 0.1, cb: 0.1 },
        { z: -1.8, hw: 0.88, y0: 0.44, y1: 1.06, ct: 0.12, cb: 0.12 },
        { z: 1.52, hw: 0.88, y0: 0.44, y1: 1.02, ct: 0.12, cb: 0.12 },
        { z: 1.88, hw: 0.78, y0: 0.5, y1: 0.88, ct: 0.12, cb: 0.1 },
      ], ch);
      P.add(DARK, [[-0.72, 1.07, -1.7], [0.72, 1.07, -1.7], [0.72, 1.045, 0.5], [-0.72, 1.045, 0.5]], [0, 1, 0]);
      for (const x of [0.36, -0.36]) {
        if (far) box(P, CREAM, x - 0.25, x + 0.25, 1.06, 1.62, -0.86, -0.5, '-y-z');
        else box(P, CREAM, x - 0.25, x + 0.25, 1.06, 1.2, -0.72, -0.24, '-y'), box(P, CREAM, x - 0.25, x + 0.25, 1.06, 1.64, -0.86, -0.72, '-y');
      }
      // roll bar
      for (const s of [1, -1]) box(P, DARK, s * 0.76 - 0.05, s * 0.76 + 0.05, 1.0, 1.82, -1.25, -1.15, '-y+y');
      box(P, DARK, -0.81, 0.81, 1.82, 1.92, -1.25, -1.15);
      // windscreen: frame + glass (both faces: the chase camera sees its back)
      box(P, DARK, -0.78, 0.78, 1.5, 1.57, 0.55, 0.62, far ? '-y' : '');
      for (const s of [1, -1]) box(P, DARK, s * 0.75 - 0.035, s * 0.75 + 0.035, 1.0, 1.5, 0.6, 0.67, '-y+y');
      const ws: V3[] = [[-0.71, 1.04, 0.66], [0.71, 1.04, 0.66], [0.71, 1.5, 0.58], [-0.71, 1.5, 0.58]];
      pane(P, ws, [0, 1.2, 0], 0.0, 1.0, 0.0, 1.0, true, far);
      if (near) pane(P, ws, [0, 1.2, 2], 0.0, 1.0, 0.0, 1.0);
      // soft top: dark canvas over the roll bar from the windscreen's header to the tailgate, windows on the sides and back
      {
        const hw = 0.86, yb = 1.06, yt = 1.95, zf = 0.62, zr = -1.86;
        for (const s of [1, -1]) {
          P.add(CANVAS_DARK, [[s * hw, yb, zf], [s * hw, 1.57, zf], [s * hw, yt, 0.45], [s * hw, yt, zr], [s * hw, yb, zr]], [s, 0, 0]);
          P.add(GLASS, [[s * (hw + 0.012), 1.2, 0.35], [s * (hw + 0.012), 1.2, -1.6], [s * (hw + 0.012), 1.8, -1.6], [s * (hw + 0.012), 1.8, 0.3]], [s, 0, 0]);
        }
        P.add(CANVAS_DARK, [[-hw, yt, 0.45], [hw, yt, 0.45], [hw, yt, zr], [-hw, yt, zr]], [0, 1, 0]);
        P.add(CANVAS_DARK, [[-hw, 1.57, zf], [hw, 1.57, zf], [hw, yt, 0.45], [-hw, yt, 0.45]], [0, 1, 1]);
        P.add(CANVAS_DARK, [[-hw, yb, zr], [hw, yb, zr], [hw, yt, zr], [-hw, yt, zr]], [0, 0, -1]);
        if (near) P.add(GLASS, [[-0.55, 1.42, zr - 0.012], [0.55, 1.42, zr - 0.012], [0.55, 1.82, zr - 0.012], [-0.55, 1.82, zr - 0.012]], [0, 0, -1]);
      }
      // spare wheel on the tailgate (axis along z)
      const sr = 0.37, sn = far ? 6 : 10, sy = 0.98;
      for (let k = 0; k < sn; k++) {
        const a = (k / sn) * 2 * Math.PI, b = ((k + 1) / sn) * 2 * Math.PI, m = (a + b) / 2;
        P.add(TYRE, [[sr * Math.cos(a), sy + sr * Math.sin(a), -1.9], [sr * Math.cos(b), sy + sr * Math.sin(b), -1.9], [sr * Math.cos(b), sy + sr * Math.sin(b), -2.16], [sr * Math.cos(a), sy + sr * Math.sin(a), -2.16]], [Math.cos(m), Math.sin(m), 0]);
      }
      ngon(P, TYRE, [0, sy, -2.16], sr, sn, 'z', -1);
      if (near) ngon(P, HUB, [0, sy, -2.172], sr * 0.5, sn, 'z', -1);
      wheels(P, far, { r: 0.44, zs: [1.2, -1.2], x: 0.76, w: 0.32, n: 10, side: 0.88, ra: 0.5 });
      bumpers(P, far, { zf: 1.88, zb: -1.84, hw: 0.92, y0: 0.3, y1: 0.56, d: 0.26 });
      lights(P, far, { zf: 1.88, zb: -1.9, yf: 0.72, yb: 0.8, xf: 0.52, xb: 0.62, round: true, hh: 0.11, tw: 0.14, th: 0.2 });
      if (near) plate(P, DARK, [0, 0.72, 1.886], [0, 0, 1], 0.5, 0.2, 0.03); // grille
      break;
    }
    case 'familiar': {
      // a long station wagon (tourists): three windows a side, a cream roof rack with two strapped suitcases
      loft(P, 'paint', [
        { z: -2.35, hw: 0.82, y0: 0.38, y1: 0.9, ct: 0.12, cb: 0.1 },
        { z: -2.24, hw: 0.92, y0: 0.28, y1: 0.98, ct: 0.14, cb: 0.12 },
        { z: 1.95, hw: 0.92, y0: 0.28, y1: 0.92, ct: 0.14, cb: 0.12 },
        { z: 2.35, hw: 0.82, y0: 0.34, y1: 0.78, ct: 0.12, cb: 0.1 },
      ], ch);
      const cb: Cabin = { yb: 0.95, yt: 1.56, hwb: 0.86, hwt: 0.78, zb0: -2.2, zb1: 1.05, zt0: -2.08, zt1: 0.42 };
      cabin(P, 'paint', cb, true);
      const C = cabinCorners(cb), from: V3 = [0, 1.2, -0.6];
      pane(P, C.front, from, 0.07, 0.93, 0.08, 0.9, true, far);
      pane(P, C.back, from, 0.08, 0.92, 0.12, 0.88, true, far);
      for (const q of [C.right, C.left]) {
        if (far) pane(P, q, from, 0.04, 0.92, 0.12, 0.88);
        else pane(P, q, from, 0.04, 0.34, 0.12, 0.88), pane(P, q, from, 0.38, 0.64, 0.12, 0.88), pane(P, q, from, 0.68, 0.93, 0.12, 0.88, q === C.left);
      }
      // the roof rack: two rails on little feet, two cross bars; two suitcases with straps and a handle
      for (const s of [1, -1]) {
        box(P, CREAM, s * 0.66 - 0.035, s * 0.66 + 0.035, 1.64, 1.7, -1.9, 0.25, '-y');
        if (near) for (const z of [-1.8, 0.15]) box(P, CREAM, s * 0.66 - 0.03, s * 0.66 + 0.03, 1.56, 1.64, z - 0.03, z + 0.03, '-y+y');
      }
      for (const z of [-1.5, -0.1]) box(P, CREAM, -0.66, 0.66, 1.64, 1.69, z - 0.035, z + 0.035, '-y');
      box(P, LUGGAGE, -0.5, 0.42, 1.69, 1.98, -1.45, -0.6, '-y');
      box(P, LUGGAGE2, -0.34, 0.36, 1.69, 1.9, -0.55, 0.0, '-y');
      if (near) {
        for (const z of [-1.2, -0.85]) box(P, STRAP, -0.51, 0.43, 1.7, 1.99, z - 0.04, z + 0.04, '-y');
        box(P, STRAP, -0.1, 0.1, 1.98, 2.03, -1.06, -0.98, '-y');
        for (const s of [1, -1]) for (const z of [0.45, -0.6]) plate(P, CREAM, [s * 0.926, 0.84, z], [s, 0, 0], 0.16, 0.045);
      }
      wheels(P, far, { r: 0.37, zs: [1.5, -1.5], x: 0.79, w: 0.26, n: 8, side: 0.92, ra: 0.44 });
      bumpers(P, far, { zf: 2.35, zb: -2.35, hw: 0.94, y0: 0.22, y1: 0.46 });
      lights(P, far, { zf: 2.35, zb: -2.35, yf: 0.6, yb: 0.66, xf: 0.56, xb: 0.6 });
      break;
    }
    case 'burbuja': {
      // a round bubble car: low tub with a sloping nose and tail, a domed cabin with big glass, separate round fenders
      // (headlights / tail lights on their ends), cream bumpers, engine vents at the back
      const cr = { t: true, b: near };
      loft(P, 'paint', [
        { z: -1.92, hw: 0.6, y0: 0.4, y1: 0.76, ct: 0.18, cb: 0.12 },
        { z: -1.65, hw: 0.78, y0: 0.3, y1: 0.9, ct: 0.2, cb: 0.12 },
        { z: 1.2, hw: 0.78, y0: 0.3, y1: 0.88, ct: 0.2, cb: 0.12 },
        { z: 1.72, hw: 0.66, y0: 0.32, y1: 0.76, ct: 0.2, cb: 0.12 },
        { z: 1.95, hw: 0.5, y0: 0.38, y1: 0.62, ct: 0.14, cb: 0.1 },
      ], cr);
      const D: Ring[] = [
        { z: -1.48, hw: 0.6, y0: 0.86, y1: 1.12, ct: 0.2 },
        { z: -1.05, hw: 0.74, y0: 0.86, y1: 1.46, ct: 0.3 },
        { z: -0.2, hw: 0.76, y0: 0.86, y1: 1.6, ct: 0.32 },
        { z: 0.5, hw: 0.74, y0: 0.86, y1: 1.52, ct: 0.24 },
        { z: 1.0, hw: 0.62, y0: 0.86, y1: 1.08, ct: 0.14 },
      ];
      loft(P, 'paint', D, { b: false, floor: false });
      // glass: the dome's sides (side face + top chamfer strip) between rings 1–2 and 2–3, the windscreen and the
      // little rear window on its top
      const from: V3 = [0, 1.1, -0.2], ct = (r: Ring) => r.ct ?? 0.12;
      for (const s of [1, -1])
        for (const [a, b] of [[D[1], D[2]], [D[2], D[3]]]) {
          pane(P, [[s * a.hw, a.y0, a.z], [s * b.hw, b.y0, b.z], [s * b.hw, b.y1 - ct(b), b.z], [s * a.hw, a.y1 - ct(a), a.z]], from, 0.08, 0.92, 0.3, 1);
          if (near) pane(P, [[s * a.hw, a.y1 - ct(a), a.z], [s * b.hw, b.y1 - ct(b), b.z], [s * (b.hw - ct(b)), b.y1, b.z], [s * (a.hw - ct(a)), a.y1, a.z]], from, 0.08, 0.92, 0, 0.8);
        }
      const top = (a: Ring, b: Ring): V3[] => [[-(a.hw - ct(a)), a.y1, a.z], [a.hw - ct(a), a.y1, a.z], [b.hw - ct(b), b.y1, b.z], [-(b.hw - ct(b)), b.y1, b.z]];
      pane(P, top(D[4], D[3]), from, 0.04, 0.96, 0.08, 0.92, true, far);
      pane(P, top(D[0], D[1]), from, 0.15, 0.85, 0.25, 0.85, true, far);
      // the fenders: a round bulge over each axle, taller at the ends for the lamps
      for (const wz of [1.15, -1.2])
        loft(P, 'paint', [
          { z: wz - 0.6, hw: 0.82, y0: 0.4, y1: 0.8, ct: 0.14, cb: 0.06 },
          { z: wz - 0.42, hw: 0.9, y0: 0.3, y1: 0.9, ct: 0.2, cb: 0.08 },
          { z: wz + 0.42, hw: 0.9, y0: 0.3, y1: 0.9, ct: 0.2, cb: 0.08 },
          { z: wz + 0.6, hw: 0.82, y0: 0.4, y1: 0.8, ct: 0.14, cb: 0.06 },
        ], { t: near, b: near, floor: false });
      if (near) for (const y of [0.58, 0.65]) plate(P, DARK, [0, y, -1.926], [0, 0, -1], 0.3, 0.03);
      wheels(P, far, { r: 0.34, zs: [1.15, -1.2], x: 0.74, w: 0.24, n: 8, side: 0.9, ra: 0.38 });
      bumpers(P, far, { zf: 1.95, zb: -1.92, hw: 0.86, y0: 0.26, y1: 0.42, d: 0.16, plate: 0.36, c: CREAM });
      lights(P, far, { zf: 1.75, zb: -1.8, yf: 0.62, yb: 0.62, xf: 0.7, xb: 0.7, round: true, hh: 0.1, tw: 0.14, th: 0.18 });
      break;
    }
    case 'deportivo': {
      // a low wedge: long nose, short fastback cabin, a spoiler on struts, side intakes, twin round tail lights a side
      loft(P, 'paint', [
        { z: -2.15, hw: 0.86, y0: 0.3, y1: 0.8, ct: 0.12, cb: 0.08 },
        { z: -2.0, hw: 0.96, y0: 0.22, y1: 0.86, ct: 0.14, cb: 0.1 },
        { z: 0.5, hw: 0.98, y0: 0.22, y1: 0.8, ct: 0.14, cb: 0.1 },
        { z: 1.85, hw: 0.94, y0: 0.22, y1: 0.7, ct: 0.12, cb: 0.08 },
        { z: 2.15, hw: 0.84, y0: 0.26, y1: 0.52, ct: 0.1, cb: 0.08 },
      ], ch);
      const cb: Cabin = { yb: 0.8, yt: 1.18, hwb: 0.84, hwt: 0.64, zb0: -1.75, zb1: 0.75, zt0: -0.8, zt1: -0.05 };
      cabin(P, 'paint', cb, true);
      const C = cabinCorners(cb), from: V3 = [0, 1.0, -0.4];
      pane(P, C.front, from, 0.06, 0.94, 0.06, 0.92, true, far);
      pane(P, C.back, from, 0.1, 0.9, 0.12, 0.85, !far, far);
      for (const q of [C.right, C.left]) pane(P, q, from, q === C.right ? 0.36 : 0.08, q === C.right ? 0.92 : 0.64, 0.12, 0.86);
      box(P, 'paint', -0.9, 0.9, 1.0, 1.05, -2.15, -1.86);
      if (near) for (const s of [1, -1]) {
        box(P, DARK, s * 0.6 - 0.04, s * 0.6 + 0.04, 0.84, 1.0, -2.05, -1.95, '-y+y');
        plate(P, DARK, [s * 0.986, 0.55, -0.7], [s, 0, 0], 0.5, 0.14, 0.04);
      }
      wheels(P, far, { r: 0.34, zs: [1.35, -1.3], x: 0.8, w: 0.3, n: 8, side: 0.97, ra: 0.36 });
      bumpers(P, far, { zf: 2.15, zb: -2.15, hw: 0.96, y0: 0.18, y1: 0.38, plate: 0.4 });
      for (const s of [1, -1]) {
        plate(P, HEAD, [s * 0.56, 0.44, 2.158], [0, 0, 1], 0.34, 0.08, near ? 0.02 : 0);
        for (const x of [0.48, 0.72]) {
          if (far) box(P, TAIL_DIM, s * x - 0.07, s * x + 0.07, 0.55, 0.69, -2.19, -2.15, '+z-y+y');
          else ngon(P, 'tail', [s * x, 0.62, -2.158], 0.08, 8, 'z', -1);
        }
      }
      break;
    }
    case 'convertible': {
      // a long 50s convertible (el Malecón): tub with cream bench seats under a cream soft top, a framed windscreen, tail fins with the
      // tail lights on their ends, a cream side stripe, cream bumpers and grille
      loft(P, 'paint', [
        { z: -2.6, hw: 0.88, y0: 0.34, y1: 0.84, ct: 0.1, cb: 0.1 },
        { z: -2.45, hw: 0.98, y0: 0.26, y1: 0.9, ct: 0.12, cb: 0.12 },
        { z: 2.2, hw: 0.98, y0: 0.26, y1: 0.86, ct: 0.12, cb: 0.12 },
        { z: 2.6, hw: 0.88, y0: 0.3, y1: 0.74, ct: 0.12, cb: 0.1 },
      ], ch);
      P.add(DARK, [[-0.8, 0.905, -1.4], [0.8, 0.905, -1.4], [0.8, 0.9, 0.85], [-0.8, 0.9, 0.85]], [0, 1, 0]);
      for (const [z0, z1] of [[-0.24, 0.4], [-1.38, -0.8]]) {
        if (far) box(P, CREAM, -0.74, 0.74, 0.88, 1.24, z0, z1, '-y');
        else box(P, CREAM, -0.74, 0.74, 0.88, 1.08, z0 + 0.2, z1, '-y'), box(P, CREAM, -0.74, 0.74, 0.88, 1.3, z0, z0 + 0.2, '-y');
      }
      if (near) ngon(P, DARK, [0.4, 1.2, 0.62], 0.17, 8, 'z', -1); // steering wheel (the driver sits left, +x)
      // windscreen: cream frame + glass (both faces: the chase camera sees its back)
      box(P, CREAM, -0.81, 0.81, 1.37, 1.43, 0.6, 0.7, far ? '-y' : '');
      for (const s of [1, -1]) {
        const post: Poly = [[s * 0.73, 0.88, 0.94], [s * 0.81, 0.88, 0.94], [s * 0.81, 1.4, 0.64], [s * 0.73, 1.4, 0.64]];
        P.add(CREAM, post, [0, 0.5, 1]);
        if (near) P.add(CREAM, post, [0, -0.5, -1]);
      }
      const ws: V3[] = [[-0.73, 0.9, 0.92], [0.73, 0.9, 0.92], [0.73, 1.37, 0.66], [-0.73, 1.37, 0.66]];
      pane(P, ws, [0, 1.1, 0], 0, 1, 0, 1, true, far);
      if (near) pane(P, ws, [0, 1.1, 2], 0, 1, 0, 1);
      // soft top up: cream canvas from the windscreen's header over both benches, sloping down onto the rear deck
      {
        const hw = 0.8, yb = 0.9, yt = 1.44;
        for (const s of [1, -1]) {
          P.add(CANVAS_CREAM, [[s * hw, yt - 0.02, 0.62], [s * hw, yt, -1.45], [s * hw, yb, -1.95], [s * hw, yb, 0.9]], [s, 0, 0]);
          P.add(GLASS, [[s * (hw + 0.012), 1.02, 0.6], [s * (hw + 0.012), 1.02, -1.4], [s * (hw + 0.012), 1.34, -1.25], [s * (hw + 0.012), 1.34, 0.5]], [s, 0, 0]);
        }
        P.add(CANVAS_CREAM, [[-hw, yt - 0.02, 0.62], [hw, yt - 0.02, 0.62], [hw, yt, -1.45], [-hw, yt, -1.45]], [0, 1, 0]);
        P.add(CANVAS_CREAM, [[-hw, yt, -1.45], [hw, yt, -1.45], [hw, yb, -1.95], [-hw, yb, -1.95]], [0, 1, -1]);
        if (near) P.add(GLASS, [[-0.5, 1.16, -1.75], [0.5, 1.16, -1.75], [0.5, 1.4, -1.525], [-0.5, 1.4, -1.525]], [0, 1, -1]);
      }
      // tail fins (outer face just off the body side), tail lights on their ends
      for (const s of [1, -1]) {
        const xo = s * 0.985, xi = s * 0.84;
        P.add('paint', [[xo, 0.78, -0.9], [xo, 0.78, -2.62], [xo, 1.14, -2.62]], [s, 0, 0]);
        P.add('paint', [[xi, 0.78, -0.9], [xi, 0.78, -2.62], [xi, 1.14, -2.62]], [-s, 0, 0]);
        P.add('paint', [[xi, 0.78, -0.9], [xo, 0.78, -0.9], [xo, 1.14, -2.62], [xi, 1.14, -2.62]], [0, 1, -0.2]);
        P.add('paint', [[xi, 0.78, -2.62], [xo, 0.78, -2.62], [xo, 1.14, -2.62], [xi, 1.14, -2.62]], [0, 0, -1]);
        box(P, far ? TAIL_DIM : 'tail', Math.min(xi, xo) + 0.01, Math.max(xi, xo) - 0.01, 0.9, 1.08, -2.67, -2.62, far ? '+z-y+y' : '+z');
        if (near) {
          ngon(P, HEAD, [s * 0.62, 0.6, 2.608], 0.11, 8, 'z', 1);
          plate(P, CREAM, [s * 0.986, 0.66, -0.2], [s, 0, 0], 4.3, 0.035);
          plate(P, CREAM, [s * 0.986, 0.8, 0.55], [s, 0, 0], 0.16, 0.04);
        } else plate(P, HEAD, [s * 0.62, 0.6, 2.605], [0, 0, 1], 0.22, 0.14);
      }
      if (near) plate(P, CREAM, [0, 0.55, 2.606], [0, 0, 1], 0.7, 0.12, 0.03);
      wheels(P, far, { r: 0.36, zs: [1.6, -1.55], x: 0.8, w: 0.26, n: 8, side: 0.98, ra: 0.42 });
      bumpers(P, far, { zf: 2.6, zb: -2.6, hw: 1.0, y0: 0.24, y1: 0.44, d: 0.24, c: CREAM });
      break;
    }
    case 'patrulla': {
      // a police SUV, fixed livery: navy body (the paint), white front doors and roof, gold star, a light bar (its
      // lamp is the `beacon` part: traffic.ts draws it twice and blinks it red / blue), push bar, mirrors
      loft(P, 'paint', [
        { z: -2.4, hw: 0.92, y0: 0.46, y1: 1.12, ct: 0.12, cb: 0.1 },
        { z: -2.28, hw: 1.0, y0: 0.4, y1: 1.18, ct: 0.14, cb: 0.12 },
        { z: 1.8, hw: 1.0, y0: 0.4, y1: 1.14, ct: 0.14, cb: 0.12 },
        { z: 2.4, hw: 0.92, y0: 0.46, y1: 1.0, ct: 0.14, cb: 0.1 },
      ], ch);
      const cb: Cabin = { yb: 1.15, yt: 1.86, hwb: 0.94, hwt: 0.86, zb0: -2.25, zb1: 1.2, zt0: -2.15, zt1: 0.55 };
      cabin(P, 'paint', cb);
      const C = cabinCorners(cb), from: V3 = [0, 1.5, -0.5];
      pane(P, C.front, from, 0.07, 0.93, 0.08, 0.9, true, far);
      pane(P, C.back, from, 0.08, 0.92, 0.1, 0.88, true, far);
      for (const q of [C.right, C.left]) {
        // (u runs back -> front on the right side, front -> back on the left)
        const U = (a: number, b: number): [number, number] => (q === C.right ? [a, b] : [1 - b, 1 - a]);
        skin(P, WHITE, q, from, ...U(0.56, 1), 0, 1, 0.006);
        if (far) pane(P, q, from, ...U(0.06, 0.94), 0.12, 0.86);
        else pane(P, q, from, ...U(0.06, 0.5), 0.12, 0.86), pane(P, q, from, ...U(0.58, 0.94), 0.12, 0.86, q === C.left);
      }
      for (const s of [1, -1]) {
        plate(P, WHITE, [s * 1.006, 0.79, 0.45], [s, 0, 0], 1.5, 0.5);
        if (near) {
          star(P, STAR, [s * 1.012, 0.79, 0.45], 0.19, s);
          box(P, DARK, s > 0 ? 0.94 : -1.14, s > 0 ? 1.14 : -0.94, 1.22, 1.38, 1.05, 1.15);
          box(P, DARK, s * 0.42 - 0.05, s * 0.42 + 0.05, 0.3, 0.95, 2.42, 2.52, '-y');
        }
      }
      if (far) box(P, WHITE, -0.9, 0.9, 1.85, 1.95, -2.2, 0.6, '-y');
      else loft(P, WHITE, [
        { z: -2.2, hw: 0.84, y0: 1.85, y1: 1.93, ct: 0.04 },
        { z: -2.15, hw: 0.9, y0: 1.85, y1: 1.96, ct: 0.06 },
        { z: 0.56, hw: 0.9, y0: 1.85, y1: 1.96, ct: 0.06 },
        { z: 0.61, hw: 0.84, y0: 1.85, y1: 1.93, ct: 0.04 },
      ], { b: false, floor: false });
      box(P, DARK, -0.66, 0.66, 1.95, 2.0, -0.36, -0.04, '-y');
      if (far) box(P, BEACON_RED, 0.02, 0.52, 2.0, 2.14, -0.33, -0.07, '-y'), box(P, BEACON_BLUE, -0.52, -0.02, 2.0, 2.14, -0.33, -0.07, '-y');
      else {
        box(P, 'beacon', -0.25, 0.25, 2.0, 2.14, -0.33, -0.07, '-y');
        box(P, DARK, -0.5, 0.5, 0.78, 0.86, 2.42, 2.52);
        plate(P, DARK, [0, 0.82, 2.406], [0, 0, 1], 0.6, 0.24, 0.03);
      }
      wheels(P, far, { r: 0.42, zs: [1.5, -1.5], x: 0.86, w: 0.3, n: 8, side: 1.0, ra: 0.5 });
      bumpers(P, far, { zf: 2.4, zb: -2.4, hw: 1.02, y0: 0.3, y1: 0.6, d: 0.26 });
      lights(P, far, { zf: 2.4, zb: -2.4, yf: 0.84, yb: 0.92, xf: 0.62, xb: 0.7, tw: 0.2, th: 0.26 });
      break;
    }
  }
  return P;
}

// ---- output ----

const rgb = (hex: number) => new THREE.Color(hex).toArray() as number[];
/** Polygons -> a non-indexed flat-shaded geometry (fans), ground moved to GROUND_Y; optional per-polygon colours. */
function toGeo(polys: Poly[], colours?: number[][]): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  polys.forEach((p, i) => {
    for (let k = 1; k + 1 < p.length; k++)
      for (const v of [p[0], p[k], p[k + 1]]) {
        pos.push(v[0], v[1] + GROUND_Y, v[2]);
        if (colours) col.push(...colours[i]);
      }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (colours) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export interface TrafficCarParts {
  /** body panels: material color white, per-car colour via setColorAt. */
  paint: THREE.BufferGeometry;
  /** fixed-colour parts: material vertexColors: true, no instanceColor. */
  trim: THREE.BufferGeometry;
  /** tail lights: material color white, setColorAt(TAIL_DIM / TAIL_BRAKE); null on the far LOD (they are trim there). */
  tail: THREE.BufferGeometry | null;
  /** the patrol car's light-bar lamp, centred on x = 0: drawn at x ± `BEACON_X`, red / blue blinking via setColorAt;
   *  null elsewhere (and on the far LOD, where the bar's colours are trim). */
  beacon: THREE.BufferGeometry | null;
}
export const BEACON_X = 0.27 * SIZE[0] * SCALE.patrulla![0], BEACON_ON = [BEACON_RED, BEACON_BLUE] as const, BEACON_OFF = 0x3a2a3a;

const cache = new Map<string, TrafficCarParts>();
/** A kind's three parts (non-indexed, position + normal [+ color]); `far` = the cheap LOD (traffic.ts switches at
 *  ~70 m). Cached: share them across meshes, don't dispose. */
export function trafficCarParts(kind: TrafficCarKind, far = false): TrafficCarParts {
  const key = kind + (far ? ':far' : '');
  let out = cache.get(key);
  if (!out) {
    const p = build(kind, far);
    const trim: Poly[] = [], cols: number[][] = [];
    for (const [hex, list] of p.trim) for (const q of list) trim.push(q), cols.push(rgb(hex));
    out = { paint: toGeo(p.paint), trim: toGeo(trim, cols), tail: p.tail.length ? toGeo(p.tail) : null, beacon: p.beacon.length ? toGeo(p.beacon) : null };
    cache.set(key, out);
  }
  return out;
}

/** Collider box per kind, fitted to the near model: half extents and the box centre's y in the model frame (its
 *  bottom 5 cm over the ground, like the old shared box). */
export function trafficCarBox(kind: TrafficCarKind): { x: number; y: number; z: number; cy: number } {
  const p = trafficCarParts(kind), b = new THREE.Box3();
  for (const g of [p.paint, p.trim, p.tail, p.beacon]) if (g) b.union(g.boundingBox!);
  const bottom = GROUND_Y + 0.05, hy = (b.max.y - bottom) / 2;
  return { x: Math.max(-b.min.x, b.max.x) - 0.03, y: hy, z: Math.max(-b.min.z, b.max.z) - 0.04, cy: bottom + hy };
}
