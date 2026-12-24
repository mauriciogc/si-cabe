// el Parque de las Jacarandas' look (2026-12-22, user's brief + pictures; layout in sim/park.ts): el paseo del Parque's
// warm sand with darker edges and a cream kerb line, la Plaza del Kiosco's terracotta tiles with a cream border, el
// Lago de los Patos (three water tones, a ring of pale stones, reeds, lilies), its wooden footbridge and landing, los
// Juegos (slide tower, swings, sandbox, seesaw, ball on peach sand), el Picnic (tables, checked cloths, a basket, a dog,
// a frisbee), the ice-cream cart and its vendor, shrubs, flower beds, rocks and fallen petals; el Parque de la Loma
// (2026-12-22) gets the same pieces, small, with no lake (its elote cart is the ice-cream cart in other colours).
// Everything is baked into the tiles: flat pieces into a few shared decal materials, solid ones into the kit Builder
// (no new draw call per piece).
import * as THREE from 'three';
import { Builder } from './facade-kit.ts';
import { Kit } from './landmarks.ts';
import { buildPerson, randomPerson } from './people-kit.ts';
import { PARK, PARKS, parkBridgeY, type P2 } from '../sim/level.ts';
import type { Park, ParkPiece } from '../sim/park.ts';

export interface ParkCtx {
  at: (x: number, z: number, fn: (g: THREE.Object3D) => void) => void;
  withKit: (g: THREE.Object3D, fn: (b: Builder) => void) => void;
  /** a flat decal material (no ink, no shadow), polygon-offset by k */
  decal: (m: THREE.MeshStandardMaterial, k: number) => THREE.MeshStandardMaterial;
  groundY: (x: number, z: number) => number;
}

const C = (h: number) => new THREE.Color(h);
const SAND = C(0xe6c896), SAND_EDGE = C(0xd2ad78), KERB = C(0xfbefd6);
const WATER_SHORE = C(0x91e3ce), WATER = C(0x53d5c5), WATER_DEEP = C(0x27b9ae);
const STONES = [0xd8c7ab, 0xe3d4ba, 0xcbb89a, 0xd2c2a6];
const WOOD = 0xd9a35f, WOOD_D = 0xb07a3e, WOOD_L = 0xe8bb7a;
const LEAF = 0x76a746, LEAF_D = 0x5b8c36, LEAF_L = 0x8fc25a;
const FLOWER = [0xff8fb8, 0xf86d9a, 0xff9e7a, 0xfff1f4, 0xffc1d6];
const CORAL = 0xe8665c, YELLOW = 0xffc93d, TEAL = 0x2bb3b1, BLUE = 0x4f9ee8, CREAM = 0xfff3da, PINK = 0xff9ec2;

function seeded(x: number, z: number) {
  let s = (Math.floor(x * 73.1) ^ Math.floor(z * 19.7)) >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** A flat geometry (y up) from triangles of [x, y, z] with one colour per triangle. */
function flatGeo(pos: number[], col: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
/** Wound to face up: (a, b, c) in x/z counter-clockwise seen from above is clockwise in three's frame. */
function tri(pos: number[], col: number[], c: THREE.Color, a: number[], b: number[], d: number[]) {
  const cross = (b[0] - a[0]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[0] - a[0]);
  if (cross > 0) pos.push(...a, ...d, ...b);
  else pos.push(...a, ...b, ...d);
  for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b);
}
/** A closed outline filled flat, `lift` m over the ground. */
function fill(pts: P2[], c: THREE.Color, lift: number, gy: ParkCtx['groundY'], pos: number[], col: number[]) {
  const ring = pts[0].x === pts[pts.length - 1].x && pts[0].z === pts[pts.length - 1].z ? pts.slice(0, -1) : pts;
  const v2 = ring.map((p) => new THREE.Vector2(p.x, p.z));
  for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(v2, [])) {
    const P = (k: number) => [ring[k].x, gy(ring[k].x, ring[k].z) + lift, ring[k].z];
    tri(pos, col, c, P(a), P(b), P(d));
  }
}

let vcM: THREE.MeshStandardMaterial[] | null = null;
let plazaM: THREE.MeshStandardMaterial | null = null;
/** la Plaza del Kiosco's tiles: terracotta with cream grout and a cream star-and-diamond motif on every other tile
 *  (Mexican pasta tiles), world UVs, 4 m a texture. */
function plazaMat(ctx: ParkCtx): THREE.MeshStandardMaterial {
  if (plazaM) return plazaM;
  const N = 256, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const x = cv.getContext('2d')!;
  x.fillStyle = '#d9825b';
  x.fillRect(0, 0, N, N);
  const T = N / 4;
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const cx = i * T + T / 2, cy = j * T + T / 2;
      x.fillStyle = (i + j) % 2 ? '#d47a52' : '#de8a62';
      x.fillRect(i * T + 2, j * T + 2, T - 4, T - 4);
      x.fillStyle = '#f6e3c4';
      if ((i + j) % 2 === 0) {
        // a four-pointed star
        x.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2, r = k % 2 ? T * 0.13 : T * 0.36;
          x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        x.fill();
      } else {
        // corner quarter-diamonds: together they make diamonds across the grout
        for (const [dx, dy] of [[0, 0], [T, 0], [0, T], [T, T]]) {
          x.beginPath();
          x.moveTo(i * T + dx - T * 0.18, j * T + dy);
          x.lineTo(i * T + dx, j * T + dy - T * 0.18);
          x.lineTo(i * T + dx + T * 0.18, j * T + dy);
          x.lineTo(i * T + dx, j * T + dy + T * 0.18);
          x.fill();
        }
      }
    }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  plazaM = ctx.decal(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, map: t }), 6);
  plazaM.userData.worldUV = 4;
  return plazaM;
}

export function parkDress(ctx: ParkCtx) {
  const { at, withKit, groundY: gy } = ctx;
  // flat vertex-coloured decals at two depths: the way and the grass-level patches (play sand, petals, cloths: kept
  // apart from it by height), and the water (one draw call each per tile)
  vcM ??= [5, 7].map((k) => ctx.decal(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, vertexColors: true }), k));
  const [wayM, waterM] = vcM, patchM = wayM;
  const meshOf = (g: THREE.Object3D, pos: number[], col: number[], m: THREE.Material) => pos.length && g.add(new THREE.Mesh(flatGeo(pos, col), m));
  for (const pk of PARKS) parkOne(ctx, pk, wayM, patchM, meshOf);
  // ---- el Lago de los Patos (el Parque de las Jacarandas only) ----
  {
    const L = PARK.lake;
    const mid = L.shore.reduce((s, q) => ({ x: s.x + q.x / L.shore.length, z: s.z + q.z / L.shore.length }), { x: 0, z: 0 });
    at(mid.x, mid.z, (g) => {
      const pos: number[] = [], col: number[] = [];
      fill(L.shore, WATER_SHORE, 0.1, gy, pos, col);
      for (const l of L.mid) fill(l, WATER, 0.11, gy, pos, col);
      for (const l of L.deep) fill(l, WATER_DEEP, 0.12, gy, pos, col);
      // ripples: thin pale arcs here and there; floating leaves
      const r = seeded(mid.x, mid.z);
      for (let i = 0; i < 16; i++) {
        const x = mid.x + (r() - 0.5) * 70, z = mid.z + (r() - 0.5) * 30;
        if (L.sd(x, z) > -2.5) continue;
        const R = 0.8 + r() * 1.4, a0 = r() * 6.28, y = gy(x, z) + 0.13;
        for (let k = 0; k < 5; k++) {
          const a = a0 + k * 0.32, b = a + 0.32;
          const P = (rr: number, aa: number) => [x + Math.cos(aa) * rr, y, z + Math.sin(aa) * rr];
          tri(pos, col, C(0xc8f3ea), P(R, a), P(R + 0.12, a), P(R + 0.12, b)), tri(pos, col, C(0xc8f3ea), P(R, a), P(R + 0.12, b), P(R, b));
        }
      }
      for (let i = 0; i < 10; i++) {
        const x = mid.x + (r() - 0.5) * 70, z = mid.z + (r() - 0.5) * 30;
        if (L.sd(x, z) > -1) continue;
        const a = r() * 6.28, y = gy(x, z) + 0.135, cl = C(r() < 0.5 ? 0xb9d36a : 0xe0c25a);
        const P = (lx: number, lz: number) => [x + Math.cos(a) * lx - Math.sin(a) * lz, y, z + Math.sin(a) * lx + Math.cos(a) * lz];
        tri(pos, col, cl, P(-0.25, 0), P(0, 0.12), P(0.25, 0)), tri(pos, col, cl, P(-0.25, 0), P(0.25, 0), P(0, -0.12));
      }
      meshOf(g, pos, col, waterM);
    });
    // the stones round it, in pieces along the shore
    const st = L.stones;
    for (let s = 0; s < st.length - 1; s += 24) {
      const piece = st.slice(s, s + 25);
      at(piece[0].x, piece[0].z, (g) => withKit(g, (b) => {
        const r = seeded(piece[0].x, piece[0].z);
        let acc = 1;
        for (let i = 1; i < piece.length; i++) {
          acc += Math.hypot(piece[i].x - piece[i - 1].x, piece[i].z - piece[i - 1].z);
          if (acc < 1.15) continue;
          acc = 0;
          const q = piece[i], D = PARK.lake.deck;
          if (Math.abs(q.x - D.a.x) < D.hw + 0.6 && q.z > D.a.z && q.z < D.b.z) continue;
          const sz = 0.42 + r() * 0.36, k = new Kit(b, q.x, gy(q.x, q.z), q.z, r() * 6.28);
          k.geo(new THREE.IcosahedronGeometry(sz, 0), STONES[Math.floor(r() * STONES.length)], 0, sz * 0.25, 0, r(), 0, r(), 1.25, 0.6, 1);
        }
      }));
    }
  }

  {
    const D = PARK.lake.deck;
    at(D.a.x, (D.a.z + D.b.z) / 2, (g) => withKit(g, (b) => bridge(b)));
  }
}

/** One park's way, plaza, pieces and play sand. */
function parkOne(ctx: ParkCtx, pk: Park, wayM: THREE.Material, patchM: THREE.Material, meshOf: (g: THREE.Object3D, pos: number[], col: number[], m: THREE.Material) => unknown) {
  const { at, withKit, groundY: gy } = ctx;

  // ---- el paseo del Parque: from the ring's asphalt edge to the other, in ~36 m pieces; rows every 2 m, every 0.4 m
  // through the mouths' kerb returns; every vertex kept off the ring's asphalt (user 2026-12-22: the mouths' corners
  // sat on the road, the returns looked chamfered) ----
  {
    const [s0, s1] = pk.wayIn, ss: number[] = [];
    for (let s = s0; s < s1; s += s - s0 < 6 || s1 - s < 6 ? 0.4 : 1) ss.push(s);
    ss.push(s1);
    const keepIn = (x: number, z: number, cx: number, cz: number) => {
      // (past the asphalt edge: slide back toward the way's centre point of its row until inside)
      if (pk.inside(x, z, pk.ringW / 2)) return { x, z };
      let lo = 0, hi = 1;
      for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (pk.inside(x + (cx - x) * m, z + (cz - z) * m, pk.ringW / 2)) hi = m; else lo = m; }
      return { x: x + (cx - x) * hi, z: z + (cz - z) * hi };
    };
    const rowOf = (s: number) => {
      const { p, t } = pk.wayAt(s), nx = -t.z, nz = t.x, L = pk.wayWidth(s, 1), R = pk.wayWidth(s, -1), dir = s - s0 < s1 - s ? 1 : -1;
      // across: kerb out, edge, sand, sand, edge, kerb out (left +n, right -n)
      return [L + 0.3, L, L - 0.9, -(R - 0.9), -R, -(R + 0.3)].map((o) => {
        const q = keepIn(p.x + nx * o, p.z + nz * o, p.x + t.x * 3 * dir, p.z + t.z * 3 * dir);
        return [q.x, gy(q.x, q.z) + 0.13, q.z];
      });
    };
    const cols = [KERB, SAND_EDGE, SAND, SAND_EDGE, KERB];
    for (let k0 = 0; k0 < ss.length - 1; ) {
      let k1 = k0 + 1;
      while (k1 < ss.length - 1 && ss[k1] - ss[k0] < 36) k1++;
      const part = ss.slice(k0, k1 + 1), m = pk.wayAt((part[0] + part[part.length - 1]) / 2).p;
      at(m.x, m.z, (g) => {
        const pos: number[] = [], col: number[] = [], rows = part.map(rowOf);
        for (let k = 0; k + 1 < rows.length; k++) {
          const r0 = rows[k], r1 = rows[k + 1];
          for (let c = 0; c < 5; c++) (tri(pos, col, cols[c], r0[c], r0[c + 1], r1[c + 1]), tri(pos, col, cols[c], r0[c], r1[c + 1], r1[c]));
        }
        meshOf(g, pos, col, wayM);
      });
      k0 = k1;
    }
  }

  // ---- la Plaza del Kiosco: the tiled floor, a cream border band with a terracotta line inside ----
  {
    const P = pk.plaza;
    at(P.c.x, P.c.z, (g) => {
      const o = P.outline, pos: number[] = [];
      const ring = o.map((q) => new THREE.Vector2(q.x, q.z));
      for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(ring, [])) {
        const V = (k: number) => [o[k].x, gy(o[k].x, o[k].z) + 0.14, o[k].z];
        const A = V(a), B = V(b), D = V(d), cross = (B[0] - A[0]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[0] - A[0]);
        pos.push(...A, ...(cross > 0 ? [...D, ...B] : [...B, ...D]));
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
      g.add(new THREE.Mesh(geo, plazaMat(ctx)));
      // the border: a cream band 1.1 m wide, a thin terracotta line just inside it
      const bp: number[] = [], bc: number[] = [];
      const inset = (k: number, d: number) => {
        const q = o[k], dx = q.x - P.c.x, dz = q.z - P.c.z;
        // (pull toward the middle along the octagon's own shape: scale by distance)
        const l = Math.hypot(dx, dz);
        return { x: P.c.x + dx * (1 - d / l), z: P.c.z + dz * (1 - d / l) };
      };
      for (let k = 0; k < o.length; k++) {
        const k2 = (k + 1) % o.length;
        for (const [d0, d1, c] of [[0, 1.1, C(0xf6e3c4)], [1.4, 1.7, C(0xb8613f)]] as const) {
          const a0 = inset(k, d0), b0 = inset(k2, d0), a1 = inset(k, d1), b1 = inset(k2, d1);
          const V = (q: P2) => [q.x, gy(q.x, q.z) + 0.15, q.z];
          tri(bp, bc, c, V(a0), V(b0), V(b1)), tri(bp, bc, c, V(a0), V(b1), V(a1));
        }
      }
      meshOf(g, bp, bc, wayM);
    });
  }

  // ---- everything else: one Kit piece each ----
  for (const p of pk.dress) {
    if (p.kind === 'cloth' || p.kind === 'petals') {
      at(p.x, p.z, (g) => {
        const pos: number[] = [], col: number[] = [];
        if (p.kind === 'cloth') cloth(p, gy, pos, col);
        else petals(p, gy, pos, col);
        meshOf(g, pos, col, patchM);
      });
      if (p.kind === 'cloth' && p.v === 0) at(p.x, p.z, (g) => withKit(g, (b) => basket(new Kit(b, p.x, gy(p.x, p.z), p.z, p.yaw), p.s ?? 1)));
      continue;
    }
    at(p.x, p.z, (g) => withKit(g, (b) => piece(b, p, gy)));
  }
  // the play sand (peach, its rim a shade darker)
  {
    const o = pk.play.outline, P = pk.play.c;
    at(P.x, P.z, (g) => {
      const pos: number[] = [], col: number[] = [];
      fill(o, C(0xe9b98a), 0.09, gy, pos, col);
      fill(o.map((q) => ({ x: P.x + (q.x - P.x) * 0.93, z: P.z + (q.z - P.z) * 0.9 })), C(0xf3c897), 0.1, gy, pos, col);
      meshOf(g, pos, col, patchM);
    });
  }
}

function piece(b: Builder, p: ParkPiece, gy: ParkCtx['groundY']) {
  const r = seeded(p.x, p.z), y = gy(p.x, p.z), k = new Kit(b, p.x, y, p.z, p.yaw);
  switch (p.kind) {
    case 'shrub': {
      const s = p.s ?? 1;
      for (let i = 0; i < 3; i++) k.geo(new THREE.IcosahedronGeometry(0.55 * s, 0), [LEAF, LEAF_D, LEAF_L][i], (i - 1) * 0.55 * s, 0.4 * s, (r() - 0.5) * 0.5 * s, r(), r(), 0, 1, 0.8, 1);
      break;
    }
    case 'flowers': {
      k.geo(new THREE.CylinderGeometry(0.9, 1.0, 0.18, 8), C(0x6e9a3e), 0, 0.09, 0);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + r(), rr = 0.25 + r() * 0.55;
        k.geo(new THREE.IcosahedronGeometry(0.17, 0), FLOWER[(i + (p.v ?? 0)) % FLOWER.length], Math.cos(a) * rr, 0.3 + r() * 0.12, Math.sin(a) * rr);
      }
      k.geo(new THREE.IcosahedronGeometry(0.32, 0), LEAF_D, 0, 0.3, 0, 0, 0, 0, 1.6, 0.6, 1.6);
      break;
    }
    case 'rock': {
      const s = p.s ?? 1;
      k.geo(new THREE.IcosahedronGeometry(0.7 * s, 0), STONES[Math.floor(r() * 4)], 0, 0.25 * s, 0, r(), 0, r(), 1.3, 0.75, 1);
      break;
    }
    case 'planter': {
      k.box(0xf0dcc0, 2.6, 0.7, 2.6, 0, 0.35, 0);
      k.box(0xe6cbb0, 2.8, 0.12, 2.8, 0, 0.72, 0);
      k.box(0x7a5a3e, 2.3, 0.05, 2.3, 0, 0.76, 0);
      for (let i = 0; i < 7; i++) k.geo(new THREE.IcosahedronGeometry(0.45, 0), [LEAF, LEAF_D][i % 2], (r() - 0.5) * 1.5, 1.05, (r() - 0.5) * 1.5);
      for (let i = 0; i < 12; i++) k.geo(new THREE.IcosahedronGeometry(0.16, 0), FLOWER[i % FLOWER.length], (r() - 0.5) * 1.9, 1.35 + r() * 0.2, (r() - 0.5) * 1.9);
      break;
    }
    case 'reeds': {
      for (let i = 0; i < 7; i++) {
        const x = (r() - 0.5) * 1.4, z = (r() - 0.5) * 1.4, h = 0.9 + r() * 0.8;
        k.geo(new THREE.ConeGeometry(0.07, h, 4).translate(0, h / 2, 0), [LEAF, LEAF_L][i % 2], x, 0.05, z, (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3);
        if (i % 3 === 0) k.geo(new THREE.CylinderGeometry(0.06, 0.06, 0.28, 5), 0x8a5a36, x, h * 0.85, z);
      }
      break;
    }
    case 'lily': {
      const s = p.s ?? 1;
      k.geo(new THREE.CircleGeometry(0.55 * s, 9, 0.4, Math.PI * 2 - 0.6).rotateX(-Math.PI / 2), LEAF_L, 0, 0.17, 0);
      if (r() < 0.45) k.ball(0xffd1e3, 0.14 * s, 0.1, 0.24, 0.05, 1, 0.7, 1);
      break;
    }
    case 'landing': landing(k); break;
    case 'slide': slideTower(k); break;
    case 'swings': swings(k); break;
    case 'sandbox': sandbox(k); break;
    case 'seesaw': {
      k.box(0x8a6a4a, 0.3, 0.55, 0.4, 0, 0, 0);
      k.box(YELLOW, 3.6, 0.1, 0.35, 0, 0.55, 0, 0, 0, 0.12);
      for (const e of [-1, 1]) k.box(e < 0 ? CORAL : TEAL, 0.5, 0.12, 0.42, e * 1.55, 0.55 - e * 0.19, 0, 0, 0, 0.12), k.box(0x3d4a55, 0.06, 0.4, 0.3, e * 1.3, 0.78 - e * 0.16, 0);
      break;
    }
    case 'ball': {
      const cols = [CORAL, YELLOW, BLUE, CREAM];
      for (let i = 0; i < 4; i++) k.geo(new THREE.SphereGeometry(0.32, 8, 6, (i / 4) * Math.PI * 2, Math.PI / 2), cols[i], 0, 0.32, 0);
      break;
    }
    case 'picnicTable': picnicTable(k); break;
    case 'frisbee': k.cyl(CORAL, 0.15, 0.15, 0.03, 0, 0.02, 0, 12); break;
    case 'dog': dog(k); break;
    case 'icecream': iceCart(k, b, p); break;
  }
}

/** The lake bridge (drivable since 2026-12-22): an arched honey-wood deck along the physics' strip (level.ts
 *  `parkBridgeY`), planks across, an edge beam each side, railings on posts with round caps, pale stone footings
 *  either side of each end. World coordinates. */
function bridge(b: Builder) {
  const D = PARK.lake.deck, k = new Kit(b, 0, 0, 0, 0), n = 16, hw = D.hw, L = D.b.z - D.a.z;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, z0 = D.a.z + L * t0, z1 = D.a.z + L * t1, y0 = parkBridgeY(t0), y1 = parkBridgeY(t1);
    const l = Math.hypot(z1 - z0, y1 - y0), a = Math.atan2(y1 - y0, z1 - z0), ym = (y0 + y1) / 2, zm = (z0 + z1) / 2;
    k.geo(new THREE.BoxGeometry(hw * 2, 0.14, l + 0.03), i % 2 ? WOOD : WOOD_L, D.a.x, ym - 0.06, zm, -a, 0, 0);
    if (t0 > 0.1 && t1 < 0.9) {
      for (const e of [-1, 1]) {
        k.geo(new THREE.BoxGeometry(0.2, 0.45, l + 0.03), WOOD_D, D.a.x + e * (hw + 0.05), ym - 0.3, zm, -a, 0, 0);
        k.geo(new THREE.BoxGeometry(0.14, 0.12, l + 0.03), WOOD_D, D.a.x + e * (hw + 0.1), ym + 0.95, zm, -a, 0, 0);
        k.geo(new THREE.BoxGeometry(0.08, 0.08, l + 0.03), WOOD_L, D.a.x + e * (hw + 0.1), ym + 0.5, zm, -a, 0, 0);
      }
    }
  }
  for (let i = 2; i <= n - 2; i += 2) {
    const t = i / n, z = D.a.z + L * t, y = parkBridgeY(t);
    for (const e of [-1, 1]) {
      k.box(WOOD_D, 0.16, 1.05, 0.16, D.a.x + e * (hw + 0.1), y + 0.45, z);
      k.ball(WOOD_L, 0.13, D.a.x + e * (hw + 0.1), y + 1.06, z);
    }
  }
  for (const end of PARK.lake.bridge) for (const e of [-1, 1]) {
    const x = D.a.x + e * (hw + 0.8), t = (end.z - D.a.z) / L, y0 = parkBridgeY(t) - D.rise - 0.4, y1 = parkBridgeY(t) + 0.25;
    k.box(0xe6d6bb, 1.3, y1 - y0, 1.6, x, (y0 + y1) / 2, end.z);
  }
}

/** The landing: six short posts, a plank deck out over the water (local +z), a bench at its end facing the water. */
function landing(k: Kit) {
  const w = 3, L = 5.5, y = 0.45;
  k.box(WOOD, w, 0.14, L, 0, y, L / 2 - 1);
  for (let i = 0; i < 6; i++) k.box(i % 2 ? WOOD_L : WOOD_D, w + 0.02, 0.02, 0.06, 0, y + 0.08, -0.6 + i * 0.95);
  for (const zz of [-0.8, L / 2 - 1, L - 1.2]) for (const e of [-1, 1]) k.cyl(WOOD_D, 0.12, 0.12, 0.9, e * (w / 2 - 0.15), -0.3, zz, 6);
  // the bench, its back to the shore
  const bz = L - 2.4;
  k.box(WOOD_L, 1.7, 0.08, 0.45, 0, y + 0.5, bz);
  k.box(WOOD_L, 1.7, 0.4, 0.06, 0, y + 0.8, bz - 0.25);
  for (const e of [-1, 1]) k.box(0x3d4a55, 0.06, 0.5, 0.45, e * 0.75, y + 0.27, bz);
}

/** The slide tower: four yellow posts, a platform at 1.6 m with simple rails, a coral pyramid roof, a ladder on one
 *  side (local -x), a blue slide down the other (+x). */
function slideTower(k: Kit) {
  const h = 1.6, s = 1.0;
  for (const [x, z] of [[-s, -s], [s, -s], [-s, s], [s, s]]) k.box(YELLOW, 0.16, 3.2, 0.16, x, 1.6, z);
  k.box(0xc98a52, 2.2, 0.12, 2.2, 0, h, 0);
  for (const z of [-s, s]) k.box(TEAL, 2.0, 0.08, 0.08, 0, h + 0.75, z);
  k.geo(new THREE.ConeGeometry(1.75, 1.0, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), CORAL, 0, 3.2, 0);
  // ladder
  for (const z of [-0.4, 0.4]) k.box(0xc98a52, 0.08, 2.0, 0.08, -s - 0.55, 0.8, z, 0, 0, -0.35);
  for (let i = 0; i < 4; i++) k.box(0xc98a52, 0.08, 0.06, 0.8, -s - 0.85 + i * 0.13, 0.3 + i * 0.38, 0, 0, 0, 0);
  // the slide: a long trough down to the ground and a short run out
  const L = 3.2, a = Math.atan2(h - 0.25, L);
  k.geo(new THREE.BoxGeometry(L + 0.2, 0.08, 0.8), BLUE, s + L / 2, (h + 0.25) / 2, 0, 0, 0, -a);
  for (const e of [-1, 1]) k.geo(new THREE.BoxGeometry(L + 0.2, 0.22, 0.06), BLUE, s + L / 2, (h + 0.25) / 2 + 0.12, e * 0.4, 0, 0, -a);
  k.box(BLUE, 0.7, 0.08, 0.8, s + L + 0.3, 0.25, 0);
}

/** Swings: a teal frame (two A legs, a top bar), two seats on thin chains (still: no physics, brief). */
function swings(k: Kit) {
  const half = 2.6, H = 2.5;
  for (const e of [-1, 1]) for (const f of [-1, 1]) k.geo(new THREE.CylinderGeometry(0.07, 0.07, H + 0.2, 6), TEAL, e * half, H / 2, f * 0.55, -f * 0.25, 0, 0);
  k.geo(new THREE.CylinderGeometry(0.08, 0.08, half * 2 + 0.3, 6).rotateZ(Math.PI / 2), TEAL, 0, H, 0);
  for (const x of [-1.1, 1.1]) {
    for (const z of [-0.22, 0.22]) k.box(0x6b7385, 0.03, 1.9, 0.03, x, H - 0.95, z);
    k.box(x < 0 ? CORAL : YELLOW, 0.5, 0.06, 0.5, x, H - 1.92, 0);
  }
}

/** The sandbox: a square wood frame, lighter sand, a bucket, a spade and a small castle. */
function sandbox(k: Kit) {
  const s = 1.6;
  for (const e of [-1, 1]) (k.box(0xc98a52, s * 2 + 0.24, 0.3, 0.2, 0, 0.15, e * s), k.box(0xc98a52, 0.2, 0.3, s * 2, e * s, 0.15, 0));
  k.box(0xfbe2b8, s * 2, 0.16, s * 2, 0, 0.08, 0);
  k.cyl(BLUE, 0.2, 0.15, 0.3, 0.7, 0.16, 0.6, 8);
  k.box(CORAL, 0.1, 0.04, 0.6, -0.6, 0.2, 0.7, 0.5);
  k.box(0xf0cf97, 0.7, 0.35, 0.7, -0.4, 0.33, -0.5);
  for (const [x, z] of [[-0.75, -0.85], [-0.05, -0.85], [-0.75, -0.15], [-0.05, -0.15]]) k.cyl(0xf0cf97, 0.14, 0.16, 0.32, x, 0.5, z, 6);
  k.cone(0xf0cf97, 0.22, 0.4, -0.4, 0.68, -0.5, 6);
}

/** A picnic table with its two benches, A legs, wide planks, warm wood. */
function picnicTable(k: Kit) {
  k.box(WOOD, 2.0, 0.08, 0.9, 0, 0.78, 0);
  for (const e of [-1, 1]) k.box(WOOD_L, 2.0, 0.07, 0.32, 0, 0.45, e * 0.72);
  for (const x of [-0.75, 0.75]) {
    for (const e of [-1, 1]) k.box(WOOD_D, 0.08, 0.95, 0.09, x, 0.42, e * 0.35, 0, e * 0.55, 0);
    k.box(WOOD_D, 0.08, 0.08, 1.7, x, 0.4, 0);
  }
}

/** A sleeping dog curled on the grass: a round body, its head on its paws, floppy ears, a tail. */
function dog(k: Kit) {
  const B = 0xc58a4f, D = 0x8f5a2e;
  k.ball(B, 0.35, 0, 0.25, 0, 1.5, 0.75, 1);
  k.ball(B, 0.2, 0.55, 0.2, 0.08, 1.1, 0.9, 1);
  k.ball(0x3a2a24, 0.05, 0.75, 0.22, 0.08);
  for (const e of [-1, 1]) k.ball(D, 0.09, 0.5, 0.3, 0.08 + e * 0.15, 1, 0.5, 1.4);
  k.geo(new THREE.CylinderGeometry(0.05, 0.03, 0.4, 5).rotateZ(1.2), D, -0.6, 0.15, -0.1);
}

/** A checked cloth on the grass (6 × 6 squares: red and white, or blue and white). */
function cloth(p: ParkPiece, gy: ParkCtx['groundY'], pos: number[], col: number[]) {
  const s = (p.s ?? 1) * 2.4, n = 6, c = Math.cos(p.yaw), sn = Math.sin(p.yaw);
  const A = C(p.v ? 0x5b8fd6 : 0xe5534b), B = C(0xfff8ee);
  const P = (lx: number, lz: number) => { const x = p.x + lx * c + lz * sn, z = p.z - lx * sn + lz * c; return [x, gy(x, z) + 0.11, z]; };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x0 = (i / n - 0.5) * s, x1 = ((i + 1) / n - 0.5) * s, z0 = (j / n - 0.5) * s, z1 = ((j + 1) / n - 0.5) * s, cc = (i + j) % 2 ? A : B;
      tri(pos, col, cc, P(x0, z0), P(x1, z0), P(x1, z1)), tri(pos, col, cc, P(x0, z0), P(x1, z1), P(x0, z1));
    }
}
/** A wicker basket, a bottle and some fruit on a cloth. */
function basket(k: Kit, s: number) {
  k.cyl(0xc8955a, 0.32, 0.26, 0.32, 0.3 * s, 0.02, 0.2 * s, 8);
  k.torus(0xa8763e, 0.22, 0.03, 0.3 * s, 0.38, 0.2 * s, 0, 0, 0, Math.PI, 8);
  k.cyl(0x5aa36a, 0.07, 0.08, 0.38, -0.4 * s, 0.02, 0.1 * s, 6);
  k.cyl(0xfff3da, 0.03, 0.03, 0.08, -0.4 * s, 0.4, 0.1 * s, 5);
  k.ball(0xe9574e, 0.09, -0.1 * s, 0.1, -0.35 * s);
  k.ball(0xffc93d, 0.08, 0.1 * s, 0.09, -0.45 * s);
  k.ball(0x8bd450, 0.08, -0.25 * s, 0.09, -0.5 * s);
}
/** Fallen jacaranda petals: a few soft lilac flecks under the tree. */
function petals(p: ParkPiece, gy: ParkCtx['groundY'], pos: number[], col: number[]) {
  const r = seeded(p.x, p.z), s = p.s ?? 1, cl = C(p.v ?? 0xcfa0eb).lerp(C(0xffffff), 0.15);
  for (let i = 0; i < 14; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 3.2 * s, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, y = gy(x, z) + 0.1, R = 0.18 + r() * 0.25, b = r() * 6.28;
    const P = (k: number) => [x + Math.cos(b + (k / 5) * Math.PI * 2) * R, y, z + Math.sin(b + (k / 5) * Math.PI * 2) * R];
    for (let k = 1; k < 4; k++) tri(pos, col, cl, P(0), P(k), P(k + 1));
  }
}

/** The ice-cream cart (Los Helados): a cream body on two big wheels, a pink-and-white striped awning on poles, a small
 *  counter, an ice-cream emblem on its side, a cooler beside it, the vendor in an apron behind it (local -z). v = 1:
 *  el Parque de la Loma's elote cart, the same cart with a yellow-and-green awning, an elote on its side and a
 *  steaming pot instead of the cooler. */
function iceCart(k: Kit, b: Builder, p: ParkPiece) {
  const elote = p.v === 1, STRIPE = elote ? 0x5aa84a : 0xff8fb8, WHITE = elote ? 0xffd75a : 0xfff8f4;
  k.box(CREAM, 2.2, 0.95, 1.0, 0, 0.75, 0);
  k.box(0xf6e2c4, 2.3, 0.1, 1.1, 0, 1.25, 0);
  for (const e of [-1, 1]) {
    k.torus(0x3d4a55, 0.42, 0.08, e * 0.7, 0.45, 0.58, 0, Math.PI / 2, 0, Math.PI * 2, 12);
    k.cyl(0xb0b8c0, 0.06, 0.06, 0.12, e * 0.7, 0.4, 0.55, 6, Math.PI / 2);
  }
  if (elote) {
    // the emblem: an elote in its husk, on the front
    k.geo(new THREE.CapsuleGeometry(0.11, 0.42, 2, 6).rotateZ(0.6), YELLOW, 0, 0.8, 0.51, 0, 0, 0, 1, 1, 0.45);
    for (const e of [-1, 1]) k.geo(new THREE.ConeGeometry(0.1, 0.36, 4).rotateZ(0.6 + e * 0.5), LEAF, 0.18 + e * 0.04, 0.58, 0.52, 0, 0, 0, 1, 1, 0.3);
  } else {
    // the emblem: a cone with a pink scoop, on the front
    k.geo(new THREE.ConeGeometry(0.16, 0.42, 6).rotateX(Math.PI), 0xe0b070, 0, 0.75, 0.51, 0, 0, 0, 1, 1, 0.3);
    k.ball(PINK, 0.17, 0, 1.0, 0.51, 1, 1, 0.45);
  }
  // the awning: poles, five stripes, a scalloped edge
  for (const [x, z] of [[-1.05, -0.45], [1.05, -0.45], [-1.05, 0.45], [1.05, 0.45]]) k.box(0xf3f0ea, 0.06, 1.3, 0.06, x, 1.95, z);
  for (let i = 0; i < 5; i++) k.box(i % 2 ? WHITE : STRIPE, 0.5, 0.08, 1.4, -1.0 + i * 0.5, 2.62, 0, 0, 0, 0);
  for (let i = 0; i < 6; i++) k.ball(i % 2 ? WHITE : STRIPE, 0.13, -1.1 + i * 0.44, 2.52, 0.72, 1, 0.6, 0.5);
  if (elote) {
    // the pot on the counter (steamed elotes), its lid and a puff of steam
    k.cyl(0xb8c0c8, 0.32, 0.3, 0.5, -0.5, 1.3, 0, 10);
    k.cyl(0x8a949e, 0.34, 0.34, 0.05, -0.5, 1.8, 0, 10);
    k.ball(0xfffaf2, 0.16, -0.5, 2.0, 0, 1.3, 0.7, 1);
    k.ball(0xfffaf2, 0.11, -0.38, 2.15, 0.05, 1.2, 0.7, 1);
  } else {
    // the cooler (light blue) by its side
    k.box(0x8dd3f0, 0.7, 0.5, 0.5, 1.6, 0.25, 0.2);
    k.box(0xfbf7ee, 0.72, 0.08, 0.52, 1.6, 0.52, 0.2);
  }
  // the vendor, in an apron, behind the counter
  const rc = randomPerson(Math.floor(p.x * 13 + p.z * 7));
  rc.top = 'apron';
  rc.topColor = 0xfff8f4;
  rc.top2 = STRIPE;
  const person = buildPerson(rc, 1);
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), lz = -1.0;
  new Kit(b, 0, 0, 0, 0).object(person.root, p.x + s * lz, k.base.elements[13], p.z + c * lz, p.yaw, 1.15);
}

