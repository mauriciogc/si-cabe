// Modular character kit for Jalón's people (customers + townsfolk), from docs/habitantes.md, refined 2026-12-21 after
// docs/personajes-refinamiento.md + docs/ref/personajes-frente.png / personajes-espalda.png (collectible toy figures:
// head ~44 % of the height, rounded compact bodies, mitten hands, chunky round shoes, clean faces).
//
// One recipe (build, height, skin, hair, clothes, accessories) → a little skeleton of plain Object3D joints whose
// meshes are merged per joint with per-vertex colours, all sharing ONE MeshStandardMaterial (the Looks layer turns
// it toon + ink). Geometry is cached per recipe + LOD, so a crowd of the same recipe shares it.
//
// Head + hair are ONE closed surface (a sphere pushed out where the hair is, coloured per face): no seam, no ink line
// at the hairline, no hair shell floating over the skin. The face's normals are bent forward so it lights evenly (no
// toon bands across the cheeks). The face itself (eyes, brows, mouth, blush, nose, moustache, glasses) is a few small
// decals on the head surface drawn from one shared 512² canvas atlas (`faceAtlas`), unlit, polygon-offset, so nothing
// sinks or z-fights; expressions swap atlas cells (setFace / blinking) by rewriting that small geometry only when it
// changes. Animation is procedural: `animatePerson` only writes joint rotations (no allocations per frame).
//
// Units and origin follow passenger.ts: unscaled units, origin at the HIP, +Y up, +Z = facing, +X = the person's left.
// passenger.ts stands them on the ground with the hip `hipHeight` (× scale) above the soles.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ───────────────────────────── recipe types ─────────────────────────────

export type Build = 'slim' | 'average' | 'round';
export type Height = 'short' | 'mid' | 'tall';
export type HairStyle = 'short' | 'tuft' | 'buzz' | 'bun' | 'highBun' | 'curlyBun' | 'curly' | 'ponytail' | 'long' | 'bob' | 'sides';
export type TopStyle = 'tee' | 'polo' | 'hoodie' | 'stripes' | 'dress' | 'cardigan' | 'apron' | 'overalls' | 'guayabera';
export type BottomStyle = 'trousers' | 'shorts' | 'skirt';
export type AccKind =
  | 'cap'
  | 'bucketHat'
  | 'chefHat'
  | 'panama'
  | 'sunHat'
  | 'bandana'
  | 'glasses'
  | 'sunglasses'
  | 'earrings'
  | 'backpack'
  | 'bag';
export interface Acc {
  kind: AccKind;
  color: number;
  /** band / ribbon / strap colour */
  color2?: number;
}
/** How they stand while waiting (passenger.ts / animatePerson 'wait'). */
export type IdleStyle = 'calm' | 'hands' | 'fidget' | 'hips' | 'back' | 'relaxed';
export interface Recipe {
  build: Build;
  height: Height;
  /** index into SKINS (0 light … 3 dark) */
  skin: number;
  hair: HairStyle;
  hairColor: number;
  /** a bun's band, a hair tie */
  hairBand?: number;
  top: TopStyle;
  topColor: number;
  /** stripes / the dress under a cardigan / apron / overalls denim / guayabera pleats */
  top2?: number;
  bottom: BottomStyle;
  bottomColor: number;
  shoeColor: number;
  moustache?: boolean;
  acc: Acc[];
  idle?: IdleStyle;
  /** hail with both arms up */
  bothArms?: boolean;
}
/** 0 customer near (≤ ~900 tris), 1 pedestrian near (≤ ~450), 2 mid (≤ ~200), 3 far (≤ ~80). */
export type Lod = 0 | 1 | 2 | 3;

// ───────────────────────────── palettes ─────────────────────────────

export const SKINS = [0xf8d2ad, 0xecb88c, 0xd39a6c, 0xa8724c];
/** 10 pastel clothing colours (tops, dresses). */
export const CLOTHES = [
  0x45bdb4, // teal
  0xf2897a, // coral
  0xb79be0, // lilac
  0x9fdcb8, // mint
  0xf6d46b, // butter
  0x8fc3ea, // sky
  0xf5a04e, // orange
  0xf3a6bf, // rose
  0x7cc47e, // leaf
  0xf4ecdc, // cream
];
export const BOTTOMS = [0x4a56a8, 0x3c4a78, 0xd9c49a, 0x6a4a36, 0x5e6a7a, 0xf1e3c4];
export const HAIRS = [0x3a2620, 0x553323, 0x6e4228, 0xb4b4ba, 0xc98a4a, 0x2a2224];
export const SHOES = [0x6a3e28, 0xf6f0e4, 0x3a3436, 0xc8574a];

const GOLD = 0xf2c230;
const INK_FACE = 0x2a1a16;

// ───────────────────────────── named customers ─────────────────────────────

export interface Character {
  id: string;
  name: string;
  /** personality key (for lines / behaviour) */
  personality: string;
  /** short in-game descriptor (Spanish) */
  desc: string;
  /** what they usually move (Spanish, design note) */
  moves: string[];
  /** item ids from items.ts they prefer now */
  items: string[];
  recipe: Recipe;
}

export const CHARACTERS: Character[] = [
  {
    id: 'beto', name: 'Beto', personality: 'alegre', desc: 'Alegre y distraído',
    moves: ['televisión', 'consola'], items: ['lamp', 'bear', 'fridge', 'tv', 'jukebox', 'gumball', 'arcade', 'claw', 'popcorn'],
    recipe: { build: 'average', height: 'mid', skin: 1, hair: 'tuft', hairColor: 0x5a3424, top: 'tee', topColor: 0x2fb3a6,
      bottom: 'shorts', bottomColor: 0x3d3f8f, shoeColor: 0xf6f0e4, acc: [], idle: 'calm' },
  },
  {
    id: 'chayito', name: 'Doña Chayito', personality: 'platicadora', desc: 'Cariñosa y platicadora',
    moves: ['mecedora', 'ropero'], items: ['lamp', 'sofa', 'cake', 'piano', 'tub', 'dresser', 'xmas', 'pinata', 'rug', 'bed'],
    recipe: { build: 'round', height: 'short', skin: 1, hair: 'bun', hairColor: 0xc2c2c8, hairBand: 0xb592dc, top: 'cardigan', topColor: 0xf3877a, top2: 0xb796e0,
      bottom: 'skirt', bottomColor: 0xb796e0, shoeColor: 0x6a3e28, acc: [{ kind: 'glasses', color: 0x5a3426 }], idle: 'hands' },
  },
  {
    id: 'pancho', name: 'Don Pancho', personality: 'bromista', desc: 'Pescador bromista',
    moves: ['hielera', 'equipo de pesca'], items: ['bear', 'lamp', 'bowl', 'melons', 'cart'],
    recipe: { build: 'round', height: 'mid', skin: 2, hair: 'short', hairColor: 0x2e2220, top: 'stripes', topColor: 0xf7f4ee, top2: 0x2f4796,
      bottom: 'shorts', bottomColor: 0x3459b0, shoeColor: 0x6a3e28, moustache: true, acc: [{ kind: 'bucketHat', color: 0xf7cf38, color2: 0x2f4796 }],
      idle: 'hands', bothArms: true },
  },
  {
    id: 'lupita', name: 'Lupita', personality: 'entusiasta', desc: 'Florista entusiasta',
    moves: ['macetas', 'plantas'], items: ['lamp', 'bear', 'plant', 'unicorn', 'cactus'],
    recipe: { build: 'average', height: 'mid', skin: 1, hair: 'highBun', hairColor: 0x3e2620, hairBand: 0xf0705e, top: 'apron', topColor: 0xf3877a, top2: 0x4b9a52,
      bottom: 'trousers', bottomColor: 0x34498f, shoeColor: 0x6a3e28, acc: [{ kind: 'earrings', color: GOLD }], idle: 'relaxed' },
  },
  {
    id: 'nico', name: 'Nico', personality: 'apurado', desc: 'Siempre lleva prisa',
    moves: ['cajas', 'paquetes'], items: ['bear', 'lamp', 'boxes', 'washer', 'bed'],
    recipe: { build: 'slim', height: 'short', skin: 0, hair: 'short', hairColor: 0x5a3424, top: 'hoodie', topColor: 0xf9a13a,
      bottom: 'trousers', bottomColor: 0x2c3f86, shoeColor: 0xf6f0e4, acc: [{ kind: 'cap', color: 0xf57f2e }], idle: 'fidget' },
  },
  {
    id: 'chuy', name: 'Don Chuy', personality: 'bonachon', desc: 'Panadero bonachón',
    moves: ['horno', 'vitrina'], items: ['sofa', 'bear', 'cake', 'melons', 'cart', 'xmas', 'pinata', 'popcorn'],
    recipe: { build: 'round', height: 'mid', skin: 0, hair: 'short', hairColor: 0x4a2c20, top: 'apron', topColor: 0xf6f1e8, top2: 0xd5473f,
      bottom: 'trousers', bottomColor: 0x5a3a2c, shoeColor: 0x4a2e22, moustache: true, acc: [{ kind: 'chefHat', color: 0xf8f4ec }], idle: 'hands' },
  },
  {
    id: 'valentina', name: 'Valentina', personality: 'aventurera', desc: 'Turista aventurera',
    moves: ['maletas', 'sombrillas'], items: ['bear', 'lamp', 'bowl', 'unicorn', 'jukebox', 'cactus', 'claw'],
    recipe: { build: 'slim', height: 'tall', skin: 1, hair: 'bob', hairColor: 0x4a2c22, top: 'dress', topColor: 0x2fbcae,
      bottom: 'skirt', bottomColor: 0x2fbcae, shoeColor: 0xf6f0e4,
      acc: [
        { kind: 'sunHat', color: 0xf7d34a, color2: 0xf58a3a },
        { kind: 'sunglasses', color: 0x231d22 },
        { kind: 'bag', color: 0xf7cd3a, color2: 0xe8b52a },
        { kind: 'earrings', color: GOLD },
      ], idle: 'relaxed' },
  },
  {
    id: 'ramon', name: 'Don Ramón', personality: 'elegante', desc: 'Tranquilo y elegante',
    moves: ['escritorio', 'antigüedades'], items: ['lamp', 'sofa', 'piano', 'statue', 'rug'],
    recipe: { build: 'average', height: 'tall', skin: 2, hair: 'sides', hairColor: 0xb8b8be, top: 'guayabera', topColor: 0xa6e2c2, top2: 0xe6f7ec,
      bottom: 'trousers', bottomColor: 0xd9c49a, shoeColor: 0x6a3e28, moustache: true,
      acc: [{ kind: 'panama', color: 0xf5ead0, color2: 0x2e2624 }], idle: 'back' },
  },
  {
    id: 'lola', name: 'Lola', personality: 'independiente', desc: 'Mecánica independiente',
    moves: ['herramientas', 'llantas'], items: ['bear', 'sofa', 'fridge', 'washer', 'statue', 'gumball', 'arcade', 'moto'],
    recipe: { build: 'slim', height: 'short', skin: 1, hair: 'bob', hairColor: 0x4a2c22, top: 'overalls', topColor: 0xf8d23e, top2: 0x2f4fb4,
      bottom: 'trousers', bottomColor: 0x2f4fb4, shoeColor: 0x6a3e28, acc: [{ kind: 'bandana', color: 0xe23e36 }], idle: 'hips' },
  },
  {
    id: 'tono', name: 'Toño', personality: 'relajado', desc: 'Relajado y simpático',
    moves: ['su famoso sofá con el gato'], items: ['sofa'],
    recipe: { build: 'round', height: 'tall', skin: 3, hair: 'curly', hairColor: 0x2e2220, top: 'tee', topColor: 0xa06ad8,
      bottom: 'shorts', bottomColor: 0xf1e3c4, shoeColor: 0x6a3e28, acc: [], idle: 'relaxed' },
  },
];

// ───────────────────────────── random townsfolk ─────────────────────────────

function rng(seed: number): () => number {
  let a = seed >>> 0 || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A deterministic ambient townsperson. Accessories only now and then, and only sensible ones. */
export function randomPerson(seed: number): Recipe {
  const r = rng(seed * 2654435761);
  const pick = <T>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  const builds: Build[] = ['slim', 'average', 'average', 'round'];
  const heights: Height[] = ['short', 'mid', 'mid', 'tall'];
  const hairs: HairStyle[] = ['short', 'tuft', 'buzz', 'bun', 'highBun', 'curlyBun', 'curly', 'ponytail', 'long', 'bob', 'sides'];
  const tops: TopStyle[] = ['tee', 'tee', 'polo', 'hoodie', 'stripes', 'dress', 'cardigan', 'apron', 'overalls', 'guayabera'];
  const hair = pick(hairs);
  const top = pick(tops);
  let topColor = pick(CLOTHES);
  let top2 = pick(CLOTHES);
  if (top2 === topColor) top2 = CLOTHES[(CLOTHES.indexOf(topColor) + 3) % CLOTHES.length];
  let bottom: BottomStyle = r() < 0.3 ? 'shorts' : 'trousers';
  let bottomColor = pick(BOTTOMS);
  if (top === 'dress' || top === 'cardigan') {
    bottom = 'skirt';
    bottomColor = top === 'dress' ? topColor : top2;
  }
  if (top === 'overalls') top2 = pick([0x4a56a8, 0x3d55b0, 0x6a8a5a]);
  if (top === 'stripes') top2 = pick([0x3b4a8c, 0xc8574a, 0x45bdb4]);
  if (top === 'guayabera') {
    topColor = pick([0xf4ecdc, 0xa8e0c0, 0x8fc3ea, 0xf6d46b]);
    top2 = 0xffffff;
  }
  const hairColor = hair === 'sides' ? pick([0xb4b4ba, 0xd0d0d4]) : pick(HAIRS);
  const acc: Acc[] = [];
  const a = r();
  if (a < 0.12) acc.push({ kind: 'cap', color: pick(CLOTHES) });
  else if (a < 0.2) acc.push({ kind: hair === 'sides' ? 'panama' : 'sunHat', color: 0xf3e6c4, color2: pick(CLOTHES) });
  else if (a < 0.28) acc.push({ kind: 'glasses', color: 0x4a2e22 });
  else if (a < 0.33) acc.push({ kind: 'sunglasses', color: 0x231d22 });
  if (r() < 0.1) acc.push(r() < 0.5 ? { kind: 'bag', color: pick(CLOTHES), color2: 0x5a3524 } : { kind: 'backpack', color: pick(BOTTOMS), color2: 0x2e3866 });
  const idles: IdleStyle[] = ['calm', 'calm', 'hands', 'fidget', 'hips', 'back', 'relaxed'];
  return {
    build: pick(builds),
    height: pick(heights),
    skin: Math.floor(r() * SKINS.length),
    hair,
    hairColor,
    hairBand: pick(CLOTHES),
    top,
    topColor,
    top2,
    bottom,
    bottomColor,
    shoeColor: pick(SHOES),
    moustache: (hair === 'sides' || hair === 'short' || hair === 'buzz') && r() < 0.25,
    acc,
    idle: pick(idles),
    bothArms: r() < 0.25,
  };
}

// ───────────────────────────── dimensions ─────────────────────────────

const DIMS: Record<Build, { w: number; s: number; belly: number; leg: number; arm: number; legX: number }> = {
  slim: { w: 0.2, s: 0.2, belly: 1.0, leg: 0.078, arm: 0.064, legX: 0.088 },
  average: { w: 0.235, s: 0.225, belly: 1.04, leg: 0.088, arm: 0.07, legX: 0.1 },
  round: { w: 0.29, s: 0.25, belly: 1.13, leg: 0.098, arm: 0.078, legX: 0.125 },
};
const HEIGHTS: Record<Height, number> = { short: 0.84, mid: 1, tall: 1.13 };
const DEPTH = 0.84; // torso depth / width
/** Head radii (x across, y up, z front-back), centre HEAD_UP above the neck joint. */
const HX = 0.345, HY = 0.31, HZ = 0.33;
export const HEAD_R = HY;
const HEAD_UP = 0.26;
const LEG_Y = -0.02; // hip sockets under the origin
const SHOE_H = 0.085;
/** Hip height above the ground of an average ('mid') person, unscaled. */
export const HIP_HEIGHT = 0.02 + 0.32 + SHOE_H;

interface Q {
  head: [number, number];
  torso: number;
  limb: number;
  hand: [number, number] | null;
  shoe: number;
  bump: [number, number];
  brim: number;
  ears: boolean;
  face: 'live' | 'none';
  stripes: number;
  detail: number;
}
const LODQ: Q[] = [
  { head: [12, 8], torso: 8, limb: 6, hand: [5, 4], shoe: 6, bump: [5, 4], brim: 10, ears: true, face: 'live', stripes: 3, detail: 2 },
  { head: [10, 7], torso: 8, limb: 5, hand: [5, 3], shoe: 5, bump: [5, 4], brim: 8, ears: true, face: 'live', stripes: 3, detail: 1 },
  { head: [7, 5], torso: 6, limb: 4, hand: null, shoe: 4, bump: [4, 3], brim: 6, ears: false, face: 'none', stripes: 0, detail: 0 },
];

// ───────────────────────────── geometry helpers ─────────────────────────────

interface Ring {
  y: number;
  r: number;
  /** colour of the band from this ring to the next */
  c?: number;
  /** hard crease at this ring */
  h?: boolean;
}

const _col = new THREE.Color();

/** Surface of revolution, rings in profile order (a profile going up/out gets outward normals), front = +Z. */
function lathe(rings: Ring[], seg: number, t0 = 0, tl = Math.PI * 2, off = 0): THREE.BufferGeometry {
  const n = rings.length;
  const segN: [number, number][] = [];
  for (let i = 0; i < n - 1; i++) {
    const dr = rings[i + 1].r - rings[i].r;
    const dy = rings[i + 1].y - rings[i].y;
    const l = Math.hypot(dr, dy) || 1;
    segN.push([dy / l, -dr / l]);
  }
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let b = 0; b < n - 1; b++) {
    _col.setHex(rings[b].c ?? 0xffffff);
    const base = pos.length / 3;
    for (const k of [b, b + 1]) {
      let nr: number;
      let ny: number;
      const own = segN[b];
      const other = k === b ? segN[b - 1] : segN[b + 1];
      if (!other || rings[k].h) [nr, ny] = own;
      else {
        nr = own[0] + other[0];
        ny = own[1] + other[1];
        const l = Math.hypot(nr, ny) || 1;
        nr /= l;
        ny /= l;
      }
      const r = Math.max(0, rings[k].r + (rings[k].r > 0 ? off : 0));
      for (let j = 0; j <= seg; j++) {
        const th = t0 + (tl * j) / seg;
        const s = Math.sin(th);
        const c = Math.cos(th);
        pos.push(r * s, rings[k].y, r * c);
        nor.push(nr * s, ny, nr * c);
        col.push(_col.r, _col.g, _col.b);
      }
    }
    for (let j = 0; j < seg; j++) {
      const a0 = base + j;
      const a1 = base + j + 1;
      const b0 = base + seg + 1 + j;
      const b1 = base + seg + 2 + j;
      if (rings[b].r > 1e-5) idx.push(a0, a1, b0);
      if (rings[b + 1].r > 1e-5) idx.push(a1, b1, b0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** Radius of a monotonic (ascending y) profile at y. */
function rAt(rings: Ring[], y: number): number {
  if (y <= rings[0].y) return rings[0].r;
  for (let i = 1; i < rings.length; i++) {
    if (y <= rings[i].y) {
      const a = rings[i - 1];
      const b = rings[i];
      const k = (y - a.y) / (b.y - a.y || 1);
      return a.r + (b.r - a.r) * k;
    }
  }
  return rings[rings.length - 1].r;
}

/** Insert rings at `ys` (hard colour edges) and paint each band with `paint(midY)`. */
function cutAndPaint(rings: Ring[], ys: number[], paint: (y: number) => number): Ring[] {
  const all = rings.map((r) => ({ ...r }));
  for (const y of ys) {
    if (y <= all[0].y || y >= all[all.length - 1].y) continue;
    if (all.some((r) => Math.abs(r.y - y) < 1e-4)) continue;
    const i = all.findIndex((r) => r.y > y);
    all.splice(i, 0, { y, r: rAt(all, y) });
  }
  for (let i = 0; i < all.length - 1; i++) all[i].c = paint((all[i].y + all[i + 1].y) / 2);
  return all;
}

/** Slice of a profile between y0 and y1 (with interpolated ends). */
function slice(rings: Ring[], y0: number, y1: number, c: number): Ring[] {
  const out: Ring[] = [{ y: y0, r: rAt(rings, y0), c }];
  for (const r of rings) if (r.y > y0 + 1e-4 && r.y < y1 - 1e-4) out.push({ y: r.y, r: r.r, c });
  out.push({ y: y1, r: rAt(rings, y1), c });
  return out;
}

const baseCache = new Map<string, THREE.BufferGeometry>();
function base(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = baseCache.get(key);
  if (!g) {
    g = make();
    g.deleteAttribute('uv');
    baseCache.set(key, g);
  }
  return g;
}
const sphere = (w: number, h: number, t0 = 0, tl = Math.PI) =>
  base(`s${w},${h},${t0},${tl}`, () => new THREE.SphereGeometry(1, w, h, 0, Math.PI * 2, t0, tl));
const cyl = (seg: number, rt = 1, open = false, ts = 0, tl = Math.PI * 2) =>
  base(`c${seg},${rt},${open},${ts},${tl}`, () => new THREE.CylinderGeometry(rt, 1, 1, seg, 1, open, ts, tl));
const box = () => base('box', () => new THREE.BoxGeometry(1, 1, 1));

type JointKey = 'body' | 'torso' | 'head' | 'armL' | 'armR' | 'foreL' | 'foreR' | 'legL' | 'legR';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

class Parts {
  map = new Map<JointKey, THREE.BufferGeometry[]>();
  /** Adds a copy of `g` placed by pos / rot (Euler XYZ) / scale; colours it unless it has colours. */
  add(j: JointKey, g: THREE.BufferGeometry, color: number, pos: number[] = [0, 0, 0], rot: number[] = [0, 0, 0], scl: number[] | number = 1): void {
    let c = g.clone();
    if (c.index) c = c.toNonIndexed();
    if (!c.getAttribute('color')) {
      const n = c.getAttribute('position').count;
      const a = new Float32Array(n * 3);
      _col.setHex(color);
      for (let i = 0; i < n; i++) {
        a[i * 3] = _col.r;
        a[i * 3 + 1] = _col.g;
        a[i * 3 + 2] = _col.b;
      }
      c.setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
    _p.set(pos[0], pos[1], pos[2]);
    _q.setFromEuler(_e.set(rot[0], rot[1], rot[2]));
    if (typeof scl === 'number') _s.setScalar(scl);
    else _s.set(scl[0], scl[1], scl[2]);
    c.applyMatrix4(_m.compose(_p, _q, _s));
    let l = this.map.get(j);
    if (!l) this.map.set(j, (l = []));
    l.push(c);
  }
  merge(): Map<JointKey, THREE.BufferGeometry> {
    const out = new Map<JointKey, THREE.BufferGeometry>();
    for (const [k, l] of this.map) {
      const g = l.length === 1 ? l[0] : mergeGeometries(l, false);
      if (!g) throw new Error('people-kit: merge failed at ' + k);
      g.computeBoundingSphere();
      out.set(k, g);
      if (l.length > 1) for (const x of l) x.dispose();
    }
    return out;
  }
}

const shade = (hex: number, k: number) => _col.setHex(hex).multiplyScalar(k).getHex();
const lift = (hex: number, k: number) => _col.setHex(hex).lerp(new THREE.Color(0xffffff), k).getHex();

// ───────────────────────────── head + hair (one surface) ─────────────────────────────

/** Skin surface radius of the head along the unit direction (x, y, z): an ellipsoid a little wider at the cheeks,
 *  with a small soft chin. */
function headRadius(x: number, y: number, z: number): number {
  const r = 1 / Math.sqrt((x / HX) ** 2 + (y / HY) ** 2 + (z / HZ) ** 2);
  const cheeks = 1 + 0.05 * Math.exp(-(((y + 0.32) / 0.3) ** 2)) * (0.5 + 0.5 * Math.max(0, z));
  const chin = y < -0.55 ? 1 - 0.07 * ((-y - 0.55) / 0.45) : 1;
  return r * cheeks * chin;
}

interface HairSpec {
  /** hairline elevation (rad) at the front, the sides (ears) and the back (nape) */
  F: number;
  S: number;
  B: number;
  /** base thickness (m) */
  T: number;
  /** extra over the fringe/top */
  top?: number;
  /** fringe asymmetry: + lowers the fringe on the person's left (side part) */
  part?: number;
  /** round lumps: [azimuth, elevation, angular radius, height] */
  lobes?: [number, number, number, number][];
  /** front-centre parting dip */
  dip?: number;
  ears?: boolean;
}

function hairSpec(rc: Recipe, hat: boolean): HairSpec {
  const T = hat ? 0.028 : 0.04;
  switch (rc.hair) {
    case 'buzz':
      return { F: 0.62, S: 0.12, B: -0.42, T: 0.022 };
    case 'tuft':
      return { F: 0.44, S: 0.06, B: -0.5, T, top: 0.03, part: 0.16, lobes: [[0.5, 0.75, 0.55, 0.035], [-0.3, 0.55, 0.5, 0.02]] };
    case 'short':
      return { F: 0.48, S: 0.05, B: -0.5, T, top: hat ? 0 : 0.025, part: 0.1, lobes: hat ? [] : [[0.4, 0.7, 0.6, 0.025]] };
    case 'bun':
    case 'highBun':
      return { F: 0.52, S: 0.08, B: -0.52, T, dip: 0.012 };
    case 'curlyBun':
      return { F: 0.5, S: 0.05, B: -0.5, T: T + 0.01, lobes: [[1.2, 0.2, 0.5, 0.03], [-1.2, 0.2, 0.5, 0.03]] };
    case 'curly': {
      const lobes: [number, number, number, number][] = [];
      // a crown of round curls (big masses, a few facets), more over the top and the back
      const ring = (n: number, e: number, h: number, r: number, off = 0) => {
        for (let i = 0; i < n; i++) lobes.push([((i + off) / n) * Math.PI * 2 - Math.PI, e, r, h]);
      };
      ring(7, 0.25, 0.07, 0.48, 0.5);
      ring(5, 0.85, 0.07, 0.5);
      lobes.push([0, 1.45, 0.5, 0.06]);
      return { F: 0.5, S: 0.02, B: -0.55, T: hat ? T : 0.075, lobes: hat ? [] : lobes };
    }
    case 'ponytail':
      return { F: 0.5, S: 0.06, B: -0.45, T, dip: 0.01 };
    case 'long':
      return { F: 0.5, S: -0.55, B: -1.2, T: T + 0.005, dip: 0.01, ears: false };
    case 'bob':
      return { F: 0.47, S: -0.42, B: -0.72, T: T + 0.012, top: hat ? 0 : 0.012, part: 0.08, ears: false };
    case 'sides':
    default:
      return { F: 1.6, S: 0.02, B: -0.42, T: 0.03 };
  }
}

/** Hairline elevation at azimuth a (0 = front, ±π back). */
function hairline(h: HairSpec, a: number): number {
  const c = Math.cos(a);
  let b: number;
  if (c >= 0) {
    const k = c * c * (3 - 2 * c);
    b = h.S + (h.F - h.S) * k;
  } else b = h.S + (h.B - h.S) * -c;
  if (h.part) b -= h.part * Math.sin(a) * Math.max(0, c);
  return b;
}
function angDist(a1: number, e1: number, a2: number, e2: number): number {
  const c = Math.sin(e1) * Math.sin(e2) + Math.cos(e1) * Math.cos(e2) * Math.cos(a1 - a2);
  return Math.acos(Math.max(-1, Math.min(1, c)));
}
/** Hair thickness at (a, e), -1 = skin. */
function hairT(h: HairSpec, a: number, e: number): number {
  if (e <= hairline(h, a)) return -1;
  let t = h.T;
  if (h.top) t += h.top * Math.max(0, Math.sin(e)) * (0.6 + 0.4 * Math.max(0, Math.cos(a)));
  if (h.dip) t -= h.dip * Math.exp(-((a / 0.18) ** 2)) * Math.max(0, Math.cos(a)) * (e > 0.6 ? 1 : 0);
  let lob = 0;
  for (const [la, le, lr, lh] of h.lobes ?? []) {
    const d = angDist(a, e, la, le) / lr;
    if (d < 1) lob = Math.max(lob, lh * Math.sqrt(1 - d * d));
  }
  return t + lob;
}

/** The head: one closed surface, skin + hair coloured per face, face normals bent forward for even light. */
function headGeometry(rc: Recipe, q: Q, hat: boolean, skin: number): THREE.BufferGeometry {
  const hs = hairSpec(rc, hat);
  const sph = new THREE.SphereGeometry(1, q.head[0], q.head[1]);
  sph.deleteAttribute('uv');
  sph.deleteAttribute('normal');
  const g = mergeVertices(sph, 1e-5);
  sph.dispose();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const n = pos.count;
  const isHair = new Uint8Array(n);
  const dir = new THREE.Vector3();
  // the hairline as a fine polyline (a, e); grid vertices close to it snap onto it, so the hair's edge is a clean
  // curve instead of a saw-tooth across the sphere's rows
  const NL = 240;
  const line: [number, number][] = [];
  for (let k = 0; k < NL; k++) {
    const a = -Math.PI + ((k + 0.5) / NL) * Math.PI * 2;
    line.push([a, hairline(hs, a)]);
  }
  const step = Math.PI / q.head[1];
  const ea = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    dir.fromBufferAttribute(pos, i).normalize();
    let e = Math.asin(Math.max(-1, Math.min(1, dir.y)));
    let a = Math.atan2(dir.x, dir.z);
    if (Math.abs(e) < Math.PI / 2 - 1e-3) {
      let best = 0.42 * step, ba = 0, be = 0;
      for (const [la, le] of line) {
        const dd = angDist(a, e, la, le);
        if (dd < best) (best = dd), (ba = la), (be = le);
      }
      if (best < 0.42 * step) (a = ba), (e = be);
    }
    ea[i * 2] = a;
    ea[i * 2 + 1] = e;
    const onLine = e <= hairline(hs, a) + 1e-4;
    const t = onLine ? -1 : hairT(hs, a, e);
    isHair[i] = t >= 0 ? 1 : 0;
    dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    const r = headRadius(dir.x, dir.y, dir.z) + Math.max(0, t);
    pos.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);
  }
  g.computeVertexNormals();
  // even light on the face: bend the skin's normals toward the front (sides keep some roundness)
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const fn = new THREE.Vector3(0, 0.12, 1).normalize();
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    if (isHair[i]) continue;
    dir.fromBufferAttribute(pos, i).normalize();
    const k = 0.78 * THREE.MathUtils.smoothstep(dir.z, -0.15, 0.55);
    if (k <= 0) continue;
    v.fromBufferAttribute(nor, i).lerp(fn, k).normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
  }
  // per face colour (hair if most of its corners are hair) and a few soft facets on the hair
  const idx = g.index!;
  const flat = g.toNonIndexed();
  g.dispose();
  const fp = flat.getAttribute('position') as THREE.BufferAttribute;
  const fnr = flat.getAttribute('normal') as THREE.BufferAttribute;
  const col = new Float32Array(fp.count * 3);
  const r = rng(hashStr(rc.hair + rc.hairColor));
  const hairC = new THREE.Color(rc.hairColor);
  const skinC = new THREE.Color(skin);
  const c = new THREE.Color();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), fN = new THREE.Vector3();
  for (let f = 0; f < fp.count / 3; f++) {
    let hc = 0;
    for (let k = 0; k < 3; k++) hc += isHair[idx.getX(f * 3 + k)];
    const hair = hc >= 1;
    if (hair) {
      // ±5 % tone per facet, darker toward the nape
      a.fromBufferAttribute(fp, f * 3);
      const low = Math.max(0, -a.y / HY) * 0.1;
      c.copy(hairC).multiplyScalar(0.96 + r() * 0.1 - low);
      a.fromBufferAttribute(fp, f * 3);
      b.fromBufferAttribute(fp, f * 3 + 1);
      d.fromBufferAttribute(fp, f * 3 + 2);
      fN.subVectors(d, b).cross(v.subVectors(a, b)).normalize();
      for (let k = 0; k < 3; k++) {
        v.fromBufferAttribute(fnr, f * 3 + k).lerp(fN, 0.4).normalize();
        fnr.setXYZ(f * 3 + k, v.x, v.y, v.z);
      }
    } else c.copy(skinC);
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (f * 3 + k) * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return flat;
}

/** A point on the skin surface (head local) at azimuth a, elevation e, lifted `off` along the radius. */
function skinPoint(a: number, e: number, off: number, out: THREE.Vector3): THREE.Vector3 {
  out.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  return out.multiplyScalar(headRadius(out.x, out.y, out.z) + off);
}

// ───────────────────────────── the face atlas ─────────────────────────────

/** Atlas cells (4×4 of 128 px). Tinted cells are drawn white (the decal's vertex colour tints them). */
const CELL = {
  eye: 0, eyeHappy: 1, eyeBlink: 2, brow: 3,
  smile: 4, grin: 5, mouthO: 6, frown: 7,
  blush: 8, moustache: 9, nose: 10, flat: 11,
  glasses: 12, sunglasses: 14,
} as const;
const CELL_W: Record<number, number> = { 12: 2, 14: 2 };

let atlasTex: THREE.Texture | null = null;
function faceAtlas(): THREE.Texture {
  if (atlasTex) return atlasTex;
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S * 4;
  const g = cv.getContext('2d')!;
  const at = (i: number) => [(i % 4) * S, Math.floor(i / 4) * S] as const;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const W = '#ffffff';
  // eye: a vertical oval, black (tinted), with a tiny catch-light left uncoloured
  {
    const [x, y] = at(CELL.eye);
    g.fillStyle = W;
    g.beginPath();
    g.ellipse(x + 64, y + 64, 38, 56, 0, 0, Math.PI * 2);
    g.fill();
  }
  // happy closed eye ∩
  {
    const [x, y] = at(CELL.eyeHappy);
    g.strokeStyle = W;
    g.lineWidth = 20;
    g.beginPath();
    g.arc(x + 64, y + 86, 38, Math.PI * 1.12, Math.PI * 1.88);
    g.stroke();
  }
  // blink: a short soft line
  {
    const [x, y] = at(CELL.eyeBlink);
    g.strokeStyle = W;
    g.lineWidth = 18;
    g.beginPath();
    g.arc(x + 64, y + 30, 44, Math.PI * 0.3, Math.PI * 0.7);
    g.stroke();
  }
  // brow: a small soft arc
  {
    const [x, y] = at(CELL.brow);
    g.strokeStyle = W;
    g.lineWidth = 24;
    g.beginPath();
    g.arc(x + 64, y + 110, 52, Math.PI * 1.25, Math.PI * 1.75);
    g.stroke();
  }
  // smile U
  {
    const [x, y] = at(CELL.smile);
    g.strokeStyle = W;
    g.lineWidth = 17;
    g.beginPath();
    g.arc(x + 64, y + 40, 40, Math.PI * 0.18, Math.PI * 0.82);
    g.stroke();
  }
  // grin: open D, dark with a tongue (drawn in colour)
  {
    const [x, y] = at(CELL.grin);
    g.fillStyle = '#3a1a1c';
    g.beginPath();
    g.moveTo(x + 18, y + 36);
    g.quadraticCurveTo(x + 64, y + 30, x + 110, y + 36);
    g.quadraticCurveTo(x + 104, y + 112, x + 64, y + 112);
    g.quadraticCurveTo(x + 24, y + 112, x + 18, y + 36);
    g.fill();
    g.fillStyle = '#e86a6a';
    g.beginPath();
    g.ellipse(x + 64, y + 96, 28, 14, 0, 0, Math.PI * 2);
    g.fill();
  }
  // O mouth
  {
    const [x, y] = at(CELL.mouthO);
    g.fillStyle = '#3a1a1c';
    g.beginPath();
    g.ellipse(x + 64, y + 64, 34, 44, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e86a6a';
    g.beginPath();
    g.ellipse(x + 64, y + 90, 20, 12, 0, 0, Math.PI * 2);
    g.fill();
  }
  // frown ∩
  {
    const [x, y] = at(CELL.frown);
    g.strokeStyle = W;
    g.lineWidth = 17;
    g.beginPath();
    g.arc(x + 64, y + 100, 40, Math.PI * 1.2, Math.PI * 1.8);
    g.stroke();
  }
  // blush: a soft round patch
  {
    const [x, y] = at(CELL.blush);
    const gr = g.createRadialGradient(x + 64, y + 64, 10, x + 64, y + 64, 60);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.75)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(x, y, S, S);
  }
  // moustache: a round chunky one (two lobes meeting in the middle)
  {
    const [x, y] = at(CELL.moustache);
    g.fillStyle = W;
    g.beginPath();
    g.moveTo(x + 64, y + 48);
    g.bezierCurveTo(x + 86, y + 26, x + 120, y + 40, x + 122, y + 80);
    g.bezierCurveTo(x + 110, y + 70, x + 96, y + 92, x + 64, y + 82);
    g.bezierCurveTo(x + 32, y + 92, x + 18, y + 70, x + 6, y + 80);
    g.bezierCurveTo(x + 8, y + 40, x + 42, y + 26, x + 64, y + 48);
    g.fill();
  }
  // nose: a soft small oval (tinted a shade of the skin)
  {
    const [x, y] = at(CELL.nose);
    const gr = g.createRadialGradient(x + 64, y + 64, 6, x + 64, y + 64, 50);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.8)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(x + 64, y + 64, 56, 44, 0, 0, Math.PI * 2);
    g.fill();
  }
  // flat mouth —
  {
    const [x, y] = at(CELL.flat);
    g.strokeStyle = W;
    g.lineWidth = 16;
    g.beginPath();
    g.moveTo(x + 34, y + 64);
    g.lineTo(x + 94, y + 66);
    g.stroke();
  }
  // round glasses (2 cells wide): two rings + bridge
  {
    const [x, y] = at(CELL.glasses);
    g.strokeStyle = W;
    g.lineWidth = 13;
    for (const cx of [x + 66, x + 190]) {
      g.beginPath();
      g.arc(cx, y + 64, 46, 0, Math.PI * 2);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(x + 112, y + 58);
    g.quadraticCurveTo(x + 128, y + 48, x + 144, y + 58);
    g.stroke();
    g.beginPath();
    g.moveTo(x + 20, y + 58);
    g.lineTo(x + 4, y + 52);
    g.moveTo(x + 236, y + 58);
    g.lineTo(x + 252, y + 52);
    g.stroke();
  }
  // sunglasses (2 cells wide): two dark rounded lenses with a soft shine, frame + bridge (drawn in colour)
  {
    const [x, y] = at(CELL.sunglasses);
    for (const cx of [x + 68, x + 188]) {
      g.fillStyle = '#231d22';
      g.beginPath();
      g.ellipse(cx, y + 66, 54, 44, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.beginPath();
      g.ellipse(cx - 18, y + 50, 16, 9, -0.5, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = '#231d22';
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(x + 116, y + 52);
    g.lineTo(x + 140, y + 52);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  atlasTex = t;
  return t;
}

let faceMat: THREE.MeshBasicMaterial | null = null;
/** The one material every face shares (unlit: features stay crisp in any light; not a Standard material, so the
 *  Looks layer leaves it as it is and gives it no ink hull). */
export function faceMaterial(): THREE.MeshBasicMaterial {
  if (!faceMat)
    faceMat = new THREE.MeshBasicMaterial({
      map: faceAtlas(), vertexColors: true, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
    });
  return faceMat;
}

/** One face decal: atlas cell, place on the head (azimuth / elevation), size, roll, tint. */
interface Decal {
  cell: number;
  a: number;
  e: number;
  w: number;
  h: number;
  roll: number;
  tint: number;
  /** grid columns (curved along the head) */
  cols: number;
  mirror?: boolean;
  hidden?: boolean;
}
const DECAL_OFF = 0.006;

export interface FaceRig {
  mesh: THREE.Mesh;
  decals: Decal[];
  /** decal indices */
  eyeL: number;
  eyeR: number;
  browL: number;
  browR: number;
  mouth: number;
  /** current state code (rewrites only on change) */
  code: string;
  mood: Mood;
  open: number;
  squint: number;
  blink: boolean;
}

const _a = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _c = new THREE.Vector3(), _w = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
function writeDecals(rig: FaceRig): void {
  const g = rig.mesh.geometry;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const col = g.getAttribute('color') as THREE.BufferAttribute;
  let vi = 0;
  for (const d of rig.decals) {
    skinPoint(d.a, d.e, 0, _c);
    _a.copy(_c).normalize();
    _r.crossVectors(UP, _a).normalize();
    _u.crossVectors(_a, _r).normalize();
    const cr = Math.cos(d.roll), sr = Math.sin(d.roll);
    const cell = d.cell, cw = CELL_W[cell] ?? 1;
    const u0 = (cell % 4) / 4, v0 = 1 - Math.floor(cell / 4) / 4;
    _col.setHex(d.tint);
    for (let j = 0; j <= 1; j++)
      for (let i = 0; i <= d.cols; i++) {
        const su = i / d.cols - 0.5, sv = j - 0.5;
        const x = su * d.w, y = sv * d.h;
        const lx = x * cr - y * sr, ly = x * sr + y * cr;
        _w.copy(_c).addScaledVector(_r, lx).addScaledVector(_u, ly).normalize();
        _w.multiplyScalar(headRadius(_w.x, _w.y, _w.z) + DECAL_OFF);
        if (d.hidden) _w.set(0, 0, 0);
        pos.setXYZ(vi, _w.x, _w.y, _w.z);
        const uu = d.mirror ? 1 - (su + 0.5) : su + 0.5;
        uv.setXY(vi, u0 + (uu * cw) / 4, v0 - 0.25 + (j * 0.25));
        col.setXYZ(vi, _col.r, _col.g, _col.b);
        vi++;
      }
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  col.needsUpdate = true;
}

function buildFace(rc: Recipe, skin: number): FaceRig {
  const decals: Decal[] = [];
  const add = (d: Decal) => decals.push(d) - 1;
  const glasses = rc.acc.find((a) => a.kind === 'glasses');
  const sun = rc.acc.some((a) => a.kind === 'sunglasses');
  const browC = rc.hair === 'sides' ? shade(rc.hairColor, 0.7) : shade(rc.hairColor, rc.hairColor === 0xc2c2c8 ? 0.62 : 0.85);
  const eyeE = -0.03;
  const eyeL = add({ cell: CELL.eye, a: 0.35, e: eyeE, w: 0.062, h: 0.088, roll: 0, tint: INK_FACE, cols: 1 });
  const eyeR = add({ cell: CELL.eye, a: -0.35, e: eyeE, w: 0.062, h: 0.088, roll: 0, tint: INK_FACE, cols: 1 });
  const browL = add({ cell: CELL.brow, a: 0.36, e: 0.21, w: 0.085, h: 0.04, roll: 0, tint: browC, cols: 2, hidden: sun });
  const browR = add({ cell: CELL.brow, a: -0.36, e: 0.21, w: 0.085, h: 0.04, roll: 0, tint: browC, cols: 2, hidden: sun });
  const mouthE = rc.moustache ? -0.42 : -0.36;
  const mouth = add({ cell: CELL.smile, a: 0, e: mouthE, w: 0.11, h: 0.075, roll: 0, tint: INK_FACE, cols: 2 });
  add({ cell: CELL.blush, a: 0.62, e: -0.24, w: 0.085, h: 0.07, roll: 0, tint: 0xf59a8c, cols: 2 });
  add({ cell: CELL.blush, a: -0.62, e: -0.24, w: 0.085, h: 0.07, roll: 0, tint: 0xf59a8c, cols: 2 });
  add({ cell: CELL.nose, a: 0, e: -0.17, w: 0.05, h: 0.035, roll: 0, tint: shade(skin, 0.86), cols: 1 });
  if (rc.moustache) {
    const mc = rc.hair === 'sides' ? 0x9c9ca4 : INK_FACE;
    add({ cell: CELL.moustache, a: 0, e: -0.28, w: 0.2, h: 0.1, roll: 0, tint: mc, cols: 3 });
  }
  if (glasses) add({ cell: CELL.glasses, a: 0, e: eyeE, w: 0.37, h: 0.15, roll: 0, tint: glasses.color, cols: 6 });
  if (sun) add({ cell: CELL.sunglasses, a: 0, e: eyeE + 0.01, w: 0.4, h: 0.15, roll: 0, tint: 0xffffff, cols: 6 });
  let nv = 0;
  for (const d of decals) nv += (d.cols + 1) * 2;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nv * 2), 2));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
  const idx: number[] = [];
  let base0 = 0;
  for (const d of decals) {
    const row = d.cols + 1;
    for (let i = 0; i < d.cols; i++) {
      const a0 = base0 + i, a1 = a0 + 1, b0 = a0 + row, b1 = b0 + 1;
      idx.push(a0, a1, b0, a1, b1, b0);
    }
    base0 += row * 2;
  }
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, faceMaterial());
  mesh.name = 'person-face';
  mesh.castShadow = false;
  mesh.renderOrder = 2;
  const rig: FaceRig = { mesh, decals, eyeL, eyeR, browL, browR, mouth, code: '', mood: 'normal', open: 0, squint: 0, blink: false };
  refreshFace(rig, true);
  g.computeBoundingSphere();
  return rig;
}

/** Applies mood / open mouth / squint / blink to the decals (only when something changed). */
function refreshFace(f: FaceRig, force = false): void {
  const openK = f.open > 0.55 ? 2 : f.open > 0.25 ? 1 : 0;
  const shut = f.blink || f.squint > 0.3;
  const code = f.mood + openK + (shut ? 's' : 'o');
  if (!force && code === f.code) return;
  f.code = code;
  const D = f.decals;
  const angry = f.mood === 'angry', happy = f.mood === 'happy';
  for (const [i, s] of [[f.eyeL, 1], [f.eyeR, -1]] as const) {
    const d = D[i];
    d.cell = shut ? CELL.eyeBlink : happy && openK > 0 ? CELL.eyeHappy : CELL.eye;
    d.h = d.cell === CELL.eye ? 0.088 : 0.06;
    d.w = d.cell === CELL.eye ? 0.062 : 0.08;
    void s;
  }
  for (const [i, s] of [[f.browL, 1], [f.browR, -1]] as const) {
    const d = D[i];
    d.roll = angry ? -s * 0.45 : happy ? s * 0.12 : 0;
    d.e = angry ? 0.17 : happy ? 0.25 : 0.21;
    d.a = s * (angry ? 0.31 : 0.36);
  }
  const m = D[f.mouth];
  if (openK === 2) (m.cell = angry ? CELL.mouthO : happy ? CELL.grin : CELL.mouthO), (m.w = 0.12), (m.h = 0.1);
  else if (openK === 1) (m.cell = angry ? CELL.flat : CELL.grin), (m.w = 0.11), (m.h = angry ? 0.06 : 0.08);
  else if (angry) (m.cell = CELL.frown), (m.w = 0.11), (m.h = 0.07);
  else (m.cell = CELL.smile), (m.w = happy ? 0.13 : 0.11), (m.h = 0.075);
  writeDecals(f);
}

// ───────────────────────────── the builder ─────────────────────────────

interface Layout {
  h: number;
  tk: number;
  L: number;
  UA: number;
  FA: number;
  neckY: number;
  shY: number;
  shX: number;
  legX: number;
  hipHeight: number;
}

function layoutOf(rc: Recipe): Layout {
  const d = DIMS[rc.build];
  const h = HEIGHTS[rc.height];
  const tk = 1 + (h - 1) * 0.55;
  const L = 0.32 * h;
  return {
    h,
    tk,
    L,
    UA: 0.15 * tk,
    FA: 0.105 * tk,
    neckY: 0.46 * tk,
    shY: 0.37 * tk,
    shX: d.s * 0.93 + 0.02,
    legX: d.legX,
    hipHeight: -LEG_Y + L + SHOE_H,
  };
}

function torsoRings(rc: Recipe, tk: number): Ring[] {
  const d = DIMS[rc.build];
  const chest = Math.max(d.s, d.w * 0.95);
  return [
    { y: -0.085 * tk, r: 0.03 },
    { y: -0.06 * tk, r: d.w * 0.8 },
    { y: 0.02 * tk, r: d.w * 0.97 },
    { y: 0.15 * tk, r: d.w * d.belly },
    { y: 0.28 * tk, r: chest * 0.98 },
    { y: 0.36 * tk, r: d.s * 0.92 },
    { y: 0.42 * tk, r: d.s * 0.66 },
    { y: 0.47 * tk, r: 0.11 },
  ];
}

const sleeveOf = (rc: Recipe): 'short' | 'long' | 'none' =>
  rc.top === 'cardigan' || rc.top === 'hoodie' ? 'long' : rc.top === 'dress' ? 'none' : 'short';
const HATS: AccKind[] = ['cap', 'bucketHat', 'chefHat', 'panama', 'sunHat'];

function buildParts(rc: Recipe, lod: Lod): Map<JointKey, THREE.BufferGeometry> {
  if (lod === 3) return buildFar(rc);
  const q = LODQ[lod];
  const P = new Parts();
  const lay = layoutOf(rc);
  const { tk, L, UA, FA } = lay;
  const d = DIMS[rc.build];
  const skin = SKINS[rc.skin % SKINS.length];
  const top2 = rc.top2 ?? shade(rc.topColor, 0.8);
  const hasHat = rc.acc.some((a) => HATS.includes(a.kind));
  const skirt = rc.bottom === 'skirt' || rc.top === 'dress' || rc.top === 'cardigan';
  const skirtColor = rc.top === 'dress' ? rc.topColor : rc.top === 'cardigan' ? top2 : rc.bottomColor;
  const legColor = rc.top === 'overalls' ? top2 : rc.bottomColor;

  // ── torso
  const tr = torsoRings(rc, tk);
  const trDraw = lod >= 2 ? [tr[0], tr[1], tr[3], tr[5], tr[7]] : tr;
  const waist = 0.05 * tk;
  const cuts: number[] = [];
  if (rc.top === 'overalls') cuts.push(0.1 * tk);
  else if (rc.top !== 'dress' && rc.top !== 'cardigan' && rc.top !== 'guayabera') cuts.push(waist);
  const stripeLo = 0.08 * tk;
  const stripeHi = 0.41 * tk;
  const ns = rc.top === 'stripes' ? q.stripes : 0;
  for (let i = 0; i <= ns * 2; i++) cuts.push(stripeLo + ((stripeHi - stripeLo) * i) / (ns * 2 || 1));
  const paint = (y: number): number => {
    switch (rc.top) {
      case 'dress':
      case 'cardigan':
      case 'guayabera':
        return rc.topColor;
      case 'overalls':
        return y < 0.1 * tk ? top2 : rc.topColor;
      case 'stripes':
        if (y < waist) return rc.bottomColor;
        if (ns && y > stripeLo && y < stripeHi) return Math.floor(((y - stripeLo) / (stripeHi - stripeLo)) * ns * 2) % 2 ? top2 : rc.topColor;
        return rc.topColor;
      default:
        return y < waist ? (skirt ? skirtColor : rc.bottomColor) : rc.topColor;
    }
  };
  P.add('torso', lathe(cutAndPaint(trDraw, cuts, paint), q.torso), 0, [0, 0, 0], [0, 0, 0], [1, 1, DEPTH]);
  const over = (rings: Ring[], seg: number, half: number, off: number, at = 0) =>
    P.add('torso', lathe(rings, Math.max(1, seg), at - half, half * 2, off), 0, [0, 0, 0], [0, 0, 0], [1, 1, DEPTH]);
  const segFor = (half: number) => Math.max(2, Math.round((q.torso * half) / Math.PI) + 1);
  // a simple round collar
  if (q.detail >= 1 && rc.top !== 'dress' && rc.top !== 'overalls' && rc.top !== 'hoodie')
    P.add('torso', lathe([{ y: 0.405 * tk, r: d.s * 0.74, c: shade(rc.topColor, rc.top === 'stripes' ? 1 : 0.92), h: true }, { y: 0.45 * tk, r: 0.15 }], q.torso), 0, [0, 0, 0], [0, 0, 0], [1, 1, DEPTH]);

  if (skirt) {
    const long = rc.top === 'cardigan' || rc.top === 'dress';
    const yb = LEG_Y - L * (long ? 0.62 : 0.5);
    const r0 = d.w * 0.97 + 0.012;
    const rb = d.w * 1.3 + 0.03;
    P.add(
      'torso',
      lathe(
        [
          { y: yb, r: rb * 0.5, c: shade(skirtColor, 0.82), h: true },
          { y: yb, r: rb, c: skirtColor, h: true },
          { y: yb + 0.04, r: rb * 0.99, c: skirtColor },
          { y: 0.02 * tk, r: r0 },
        ],
        q.torso,
      ),
      0,
      [0, 0, 0],
      [0, 0, 0],
      [1, 1, DEPTH + 0.06],
    );
    if (q.detail >= 1 && rc.top === 'dress') // a slightly darker hem band
      P.add('torso', lathe([{ y: yb + 0.002, r: rb + 0.004, c: shade(skirtColor, 0.88), h: true }, { y: yb + 0.035, r: rb * 0.995 + 0.004 }], q.torso), 0, [0, 0, 0], [0, 0, 0], [1, 1, DEPTH + 0.06]);
  }
  if (rc.top === 'apron') {
    const yb = LEG_Y - L * 0.55;
    const rings: Ring[] = [{ y: yb, r: d.w * 1.08, c: top2, h: true }, ...slice(tr, 0.02 * tk, 0.33 * tk, top2)];
    over(rings, segFor(1.0), 1.0, 0.012);
    // neck strap at the front
    if (q.detail >= 1) for (const s of [-1, 1]) over(slice(tr, 0.32 * tk, 0.44 * tk, top2), 1, 0.07, 0.012, s * 0.5);
    // the straps cross on the back
    if (q.detail >= 1)
      for (const s of [-1, 1]) {
        const back = rAt(tr, 0.24 * tk) * DEPTH + 0.008;
        P.add('torso', box(), top2, [0, 0.24 * tk, -back], [0, 0, s * 0.72], [0.035, 0.34 * tk, 0.02]);
      }
  }
  if (rc.top === 'overalls') {
    over(slice(tr, 0.08 * tk, 0.3 * tk, top2), segFor(0.62), 0.62, 0.012);
    if (q.detail >= 1) for (const s of [-1, 1]) over(slice(tr, 0.28 * tk, 0.43 * tk, top2), 1, 0.08, 0.012, s * 0.42);
    if (q.detail >= 2) for (const s of [-1, 1]) P.add('torso', sphere(5, 3), GOLD, [s * 0.075, 0.28 * tk, rAt(tr, 0.28 * tk) * DEPTH + 0.008], [0, 0, 0], 0.018);
    if (q.detail >= 1)
      for (const s of [-1, 1]) {
        const back = rAt(tr, 0.25 * tk) * DEPTH + 0.008;
        P.add('torso', box(), top2, [0, 0.25 * tk, -back], [0, 0, s * 0.62], [0.04, 0.34 * tk, 0.02]);
      }
  }
  if (rc.top === 'cardigan') over(slice(tr, 0.04 * tk, 0.43 * tk, top2), segFor(0.32), 0.32, 0.008);
  if (rc.top === 'guayabera' && q.detail >= 1)
    for (const a of q.detail >= 2 ? [-0.55, -0.3, 0.3, 0.55] : [-0.4, 0.4]) over(slice(tr, -0.02 * tk, 0.36 * tk, top2), 1, 0.03, 0.006, a);
  if (rc.top === 'polo' && q.detail >= 1) over(slice(tr, 0.42 * tk, 0.47 * tk, shade(rc.topColor, 1.12)), segFor(1.3), 1.3, 0.018);
  if (rc.top === 'hoodie') {
    // the hood folded on the back + two drawstrings
    const back = rAt(tr, 0.38 * tk) * DEPTH;
    P.add('torso', sphere(q.bump[0], q.bump[1]), shade(rc.topColor, 0.94), [0, 0.39 * tk, -back + 0.02], [-0.3, 0, 0], [0.2, 0.13, 0.1]);
    if (q.detail >= 1) for (const s of [-1, 1]) P.add('torso', box(), shade(rc.topColor, 0.72), [s * 0.04, 0.33 * tk, rAt(tr, 0.33 * tk) * DEPTH + 0.004], [0, 0, 0], [0.014, 0.1, 0.01]);
    // pocket band
    if (q.detail >= 2) over(slice(tr, 0.07 * tk, 0.16 * tk, shade(rc.topColor, 0.93)), segFor(0.55), 0.55, 0.008);
  }

  // ── legs
  for (const key of ['legL', 'legR'] as const) {
    const lr = d.leg;
    const rings: Ring[] = [];
    const top = 0.03;
    const shorts = rc.bottom === 'shorts' && rc.top !== 'overalls';
    if (skirt) rings.push({ y: -L, r: lr * 0.84, c: skin, h: true }, { y: top, r: lr * 0.84 });
    else if (shorts) {
      const cut = -L * 0.5;
      rings.push({ y: -L, r: lr * 0.84, c: skin, h: true }, { y: cut, r: lr * 0.86, c: shade(legColor, 0.82), h: true });
      rings.push({ y: cut, r: lr * 1.22, c: legColor, h: true }, { y: cut + 0.03, r: lr * 1.2, c: legColor }, { y: top, r: lr * 1.12 });
    } else {
      rings.push({ y: -L, r: lr * 1.08, c: shade(legColor, 0.9), h: true }, { y: -L + 0.035, r: lr * 1.08, c: legColor, h: true }, { y: top, r: lr * 1.02 });
    }
    for (let i = 0; i < rings.length - 1; i++) if (rings[i].c === undefined) rings[i].c = rings[i - 1]?.c ?? legColor;
    P.add(key, lathe(rings, q.limb), 0);
    // shoe: a chunky rounded toy shoe, sole flat on the ground, longer to the front
    const sh: Ring[] = [
      { y: 0, r: 0, c: shade(rc.shoeColor, 0.88), h: true },
      { y: 0, r: 1, c: shade(rc.shoeColor, 0.88), h: true },
      { y: 0.28, r: 1, c: rc.shoeColor, h: true },
      { y: 0.75, r: 0.82, c: rc.shoeColor },
      { y: 1, r: 0 },
    ];
    P.add(key, lathe(sh, q.shoe), 0, [0, -L - SHOE_H, 0.03], [0, 0, 0], [lr * 1.2, SHOE_H + 0.012, lr * 1.62]);
  }

  // ── arms: thick short tubes, round sleeve, mitten hand
  const sleeve = sleeveOf(rc);
  const sleeveColor = rc.top === 'stripes' ? rc.topColor : rc.top === 'overalls' ? rc.topColor : rc.topColor;
  const ar = d.arm;
  for (const [ak, fk] of [['armL', 'foreL'], ['armR', 'foreR']] as const) {
    if (!q.hand) {
      const end = -(UA + FA + 0.1);
      const sc = sleeve === 'none' ? skin : sleeveColor;
      const rings: Ring[] = [
        { y: end, r: 0, c: skin, h: true },
        { y: end + 0.06, r: ar * 1.1, c: sleeve === 'long' ? sc : skin },
        { y: 0.0, r: ar * 1.05, c: sleeve === 'long' ? sc : skin },
        { y: 0.06, r: 0 },
      ];
      P.add(ak, lathe(rings, q.limb), 0);
      continue;
    }
    const rings: Ring[] = [];
    if (sleeve === 'short') {
      const sc = sleeveColor;
      rings.push({ y: -UA - 0.01, r: ar * 0.9, c: skin, h: true });
      rings.push({ y: -0.085 * tk, r: ar * 0.92, c: shade(sc, 0.86), h: true }, { y: -0.085 * tk, r: ar * 1.28, c: sc, h: true });
      if (rc.top === 'stripes' && q.detail >= 2) rings.push({ y: -0.04 * tk, r: ar * 1.24, h: true, c: top2 }, { y: -0.015 * tk, r: ar * 1.22, h: true, c: sc });
      rings.push({ y: 0.01, r: ar * 1.2, c: sc });
    } else {
      const c = sleeve === 'none' ? skin : sleeveColor;
      rings.push({ y: -UA - 0.01, r: ar * (sleeve === 'none' ? 0.9 : 1.08), c, h: true }, { y: 0, r: ar * (sleeve === 'none' ? 0.95 : 1.15) });
    }
    rings.push({ y: 0.045, r: ar * 0.85 }, { y: 0.08, r: 0 });
    for (let i = 0; i < rings.length - 1; i++) if (rings[i].c === undefined) rings[i].c = rings[i - 1].c;
    P.add(ak, lathe(rings, q.limb), 0);
    const fc = sleeve === 'long' ? sleeveColor : skin;
    P.add(fk, lathe([{ y: -FA, r: ar * 0.9, c: fc, h: true }, { y: 0.02, r: ar * (sleeve === 'long' ? 1.06 : 0.9) }], q.limb), 0);
    if (sleeve === 'long' && q.detail >= 1) P.add(fk, lathe([{ y: -FA, r: ar * 1.06, c: shade(sleeveColor, 0.86), h: true }, { y: -FA + 0.03, r: ar * 1.06 }], q.limb), 0);
    // mitten: round, a touch flat front-to-back
    P.add(fk, sphere(q.hand[0], q.hand[1]), skin, [0, -FA - 0.045, 0.004], [0, 0, 0], [ar * 1.22, ar * 1.32, ar * 1.08]);
  }

  // ── head (skin + hair in one surface)
  const H = (g: THREE.BufferGeometry, c: number, pos: number[], rot: number[] = [0, 0, 0], scl: number[] | number = 1) => P.add('head', g, c, pos, rot, scl);
  H(headGeometry(rc, q, hasHat, skin), 0, [0, 0, 0]);
  const hs = hairSpec(rc, hasHat);
  if (q.ears && hs.ears !== false) for (const s of [-1, 1]) H(sphere(5, 3), skin, [s * HX * 0.985, -0.045, 0.0], [0, 0, s * 0.15], [0.045, 0.068, 0.055]);
  const band = rc.hairBand ?? shade(rc.hairColor, 0.7);
  const hc = rc.hairColor;
  const ball = (x: number, y: number, z: number, r: number, c = hc, sy = 1) => H(sphere(q.bump[0], q.bump[1]), c, [x, y, z], [0, 0, 0], [r, r * sy, r]);
  switch (rc.hair) {
    case 'tuft':
      if (!hasHat) {
        // the raised lock at the crown (seen from behind in the van)
        H(cyl(5, 0.2), shade(hc, 1.04), [-0.03, HY + 0.07, -0.13], [-0.55, 0, 0.35], [0.055, 0.12, 0.04]);
      }
      break;
    case 'bun':
      if (!hasHat) {
        ball(0, HY + 0.07, -0.1, 0.13);
        if (q.detail >= 1) H(cyl(q.bump[0], 1, true), band, [0, HY + 0.0, -0.085], [-0.35, 0, 0], [0.1, 0.035, 0.1]);
      }
      break;
    case 'highBun':
      if (!hasHat) {
        ball(0, HY + 0.15, -0.02, 0.135);
        if (q.detail >= 1) H(cyl(q.bump[0], 1, true), band, [0, HY + 0.05, -0.02], [-0.1, 0, 0], [0.095, 0.04, 0.095]);
      }
      break;
    case 'curlyBun':
      if (!hasHat) ball(0, HY + 0.08, -0.1, 0.14);
      break;
    case 'ponytail':
      ball(0, 0.02, -HZ - 0.04, 0.06, band);
      H(sphere(q.bump[0], q.bump[1]), hc, [0, -0.14, -HZ - 0.08], [0.3, 0, 0], [0.09, 0.17, 0.08]);
      break;
    case 'curly':
      if (!hasHat && q.detail >= 1) {
        // big round curls over the crown and the back (the silhouette seen from behind in the van)
        const n = q.detail >= 2 ? 7 : 5;
        for (let i = 0; i < n; i++) {
          const an = Math.PI + ((i - (n - 1) / 2) / n) * Math.PI * 1.7;
          const el = i % 2 ? 0.55 : 0.2;
          const dx = Math.sin(an) * Math.cos(el), dy = Math.sin(el), dz = Math.cos(an) * Math.cos(el);
          const rr = headRadius(dx, dy, dz) + 0.06;
          H(sphere(5, 3), shade(hc, 0.95 + (i % 3) * 0.05), [dx * rr, dy * rr, dz * rr], [0, an, 0], 0.15);
        }
        for (const [an, el] of [[0.5, 1.0], [-0.6, 0.95]] as const) {
          const dx = Math.sin(an) * Math.cos(el), dy = Math.sin(el), dz = Math.cos(an) * Math.cos(el);
          const rr = headRadius(dx, dy, dz) + 0.06;
          H(sphere(5, 3), shade(hc, 1.05), [dx * rr, dy * rr, dz * rr], [0, an, 0], 0.16);
        }
      }
      break;
    case 'long':
      // hair down the back to the shoulders
      H(sphere(q.bump[0], q.bump[1]), hc, [0, -0.22, -0.14], [0.15, 0, 0], [0.27, 0.22, 0.2]);
      break;
  }

  // ── accessories
  const lathed = (rings: Ring[], seg: number, pos: number[], rot: number[] = [0, 0, 0], scl: number[] | number = 1) => H(lathe(rings, seg), 0, pos, rot, scl);
  for (const a of rc.acc) {
    const c2 = a.color2 ?? shade(a.color, 0.75);
    const dk = shade(a.color, 0.82);
    switch (a.kind) {
      case 'cap': {
        // round dome + a round visor + a button on top
        lathed(
          [
            { y: 0.06, r: 0.375, c: a.color, h: true },
            { y: 0.18, r: 0.37, c: a.color },
            { y: 0.3, r: 0.3, c: a.color },
            { y: 0.37, r: 0.16, c: a.color },
            { y: 0.39, r: 0 },
          ],
          q.brim,
          [0, 0.04, -0.012],
          [-0.2, 0, 0],
        );
        H(cyl(q.brim, 1, false, -Math.PI / 2, Math.PI), dk, [0, 0.1, 0.24], [0.16, 0, 0], [0.27, 0.025, 0.3]);
        if (q.detail >= 1) ball(0, 0.44, -0.07, 0.03, dk);
        break;
      }
      case 'bucketHat':
        lathed(
          [
            { y: 0.12, r: 0.36, c: dk, h: true },
            { y: 0.04, r: 0.53, c: dk, h: true },
            { y: 0.07, r: 0.545, c: a.color, h: true },
            { y: 0.16, r: 0.39, c: c2, h: true },
            { y: 0.22, r: 0.385, c: a.color, h: true },
            { y: 0.34, r: 0.33, c: a.color },
            { y: 0.41, r: 0.2, c: a.color },
            { y: 0.425, r: 0 },
          ],
          q.brim,
          [0, 0.03, -0.01],
          [-0.1, 0, 0],
        );
        break;
      case 'chefHat':
        lathed(
          [
            { y: 0.1, r: 0.375, c: a.color, h: true },
            { y: 0.26, r: 0.38, c: a.color, h: true },
            { y: 0.27, r: 0.4, c: a.color },
            { y: 0.38, r: 0.47, c: a.color },
            { y: 0.5, r: 0.46, c: a.color },
            { y: 0.6, r: 0.36, c: a.color },
            { y: 0.65, r: 0.16, c: a.color },
            { y: 0.66, r: 0 },
          ],
          q.brim,
          [0, 0.02, -0.03],
          [-0.12, 0, 0],
        );
        // puffs round the top
        if (q.detail >= 1) for (let i = 0; i < 4; i++) {
          const an = (i / 4) * Math.PI * 2 + 0.4;
          H(sphere(5, 3), a.color, [Math.sin(an) * 0.3, 0.55, Math.cos(an) * 0.3 - 0.06], [0, 0, 0], [0.17, 0.136, 0.17]);
        }
        break;
      case 'panama':
        lathed(
          [
            { y: 0.17, r: 0.36, c: dk, h: true },
            { y: 0.15, r: 0.53, c: dk, h: true },
            { y: 0.175, r: 0.54, c: a.color, h: true },
            { y: 0.2, r: 0.358, c: c2, h: true },
            { y: 0.27, r: 0.345, c: a.color, h: true },
            { y: 0.38, r: 0.31, c: a.color },
            { y: 0.41, r: 0.24, c: a.color, h: true },
            { y: 0.385, r: 0.1, c: shade(a.color, 0.95) },
            { y: 0.385, r: 0 },
          ],
          q.brim,
          [0, 0.03, -0.015],
          [-0.08, 0, 0],
        );
        break;
      case 'sunHat': {
        lathed(
          [
            { y: 0.16, r: 0.36, c: dk, h: true },
            { y: 0.12, r: 0.72, c: dk, h: true },
            { y: 0.145, r: 0.73, c: a.color, h: true },
            { y: 0.2, r: 0.378, c: c2, h: true },
            { y: 0.27, r: 0.365, c: a.color, h: true },
            { y: 0.38, r: 0.32, c: a.color },
            { y: 0.44, r: 0.2, c: a.color },
            { y: 0.455, r: 0 },
          ],
          q.brim + 1,
          [0, 0.03, -0.02],
          [-0.12, 0, 0],
        );
        // the ribbon's bow at the back
        if (q.detail >= 1) {
          for (const s of [-1, 1]) H(sphere(q.bump[0], q.bump[1]), c2, [s * 0.075, 0.27, -0.39], [0.15, 0, s * 0.4], [0.075, 0.045, 0.03]);
          ball(0, 0.27, -0.395, 0.03, shade(c2, 0.9));
          for (const s of [-1, 1]) H(box(), c2, [s * 0.05, 0.17, -0.41], [0.2, 0, s * 0.35], [0.035, 0.13, 0.012]);
        }
        break;
      }
      case 'bandana': {
        // a headband over the top from ear to ear + a big bow on one side of the top
        const hsB = hairSpec(rc, false);
        const rr = HX + hsB.T + 0.012;
        H(
          lathe([{ y: -0.035, r: 1, c: a.color, h: true }, { y: 0.035, r: 1 }], q.brim, Math.PI / 2 - 0.15, Math.PI + 0.3),
          0,
          [0, 0.0, -0.02],
          [Math.PI / 2 + 0.35, 0, 0],
          [rr, 1, (HY + hsB.T + 0.014) * 1.0],
        );
        if (q.detail >= 1) {
          for (const s of [-1, 1]) H(sphere(q.bump[0], q.bump[1]), a.color, [0.1 + s * 0.075, HY + 0.08, 0.06], [0.2, 0, -s * 0.55], [0.08, 0.05, 0.04]);
          ball(0.1, HY + 0.07, 0.065, 0.032, shade(a.color, 0.85));
        }
        break;
      }
      case 'earrings':
        if (q.detail >= 1) for (const s of [-1, 1]) H(sphere(5, 4), a.color, [s * (HX + 0.005), -0.15, 0.03], [0, 0, 0], 0.028);
        break;
      case 'backpack': {
        const back = rAt(tr, 0.25 * tk) * DEPTH;
        P.add('torso', box(), a.color, [0, 0.24 * tk, -back - 0.07], [0.06, 0, 0], [0.3, 0.32 * tk, 0.15]);
        if (q.detail >= 1) P.add('torso', box(), c2, [0, 0.17 * tk, -back - 0.15], [0.06, 0, 0], [0.22, 0.12, 0.04]);
        if (q.detail >= 1) for (const s of [-1, 1]) over(slice(tr, 0.15 * tk, 0.44 * tk, c2), 1, 0.05, 0.012, s * 0.42);
        break;
      }
      case 'bag': {
        // a crossbody bag: strap over the right shoulder to the left hip, front and back
        const side = d.w + 0.03;
        P.add('torso', sphere(q.bump[0], q.bump[1]), a.color, [side * 0.92, -0.02 * tk, 0.05], [0, 0.3, 0], [0.065, 0.075, 0.035]);
        P.add('torso', box(), a.color, [side * 0.92, -0.02 * tk, 0.05], [0, 0.3, 0], [0.12, 0.1, 0.06]);
        if (q.detail >= 1) {
          const zf = rAt(tr, 0.2 * tk) * DEPTH + 0.01;
          P.add('torso', box(), c2, [0.0, 0.2 * tk, zf], [0, 0, 0.72], [0.03, 0.52 * tk, 0.015]);
          P.add('torso', box(), c2, [0.0, 0.22 * tk, -zf], [0, 0, 0.72], [0.03, 0.5 * tk, 0.015]);
        }
        break;
      }
    }
  }
  return P.merge();
}

/** LOD 3: one lathe silhouette (feet → hair) in the body, a few dozen triangles. */
function buildFar(rc: Recipe): Map<JointKey, THREE.BufferGeometry> {
  const lay = layoutOf(rc);
  const d = DIMS[rc.build];
  const skin = SKINS[rc.skin % SKINS.length];
  const skirt = rc.bottom === 'skirt' || rc.top === 'dress' || rc.top === 'cardigan';
  const low = skirt ? (rc.top === 'cardigan' ? rc.top2 ?? rc.topColor : rc.topColor) : rc.top === 'overalls' ? rc.top2 ?? rc.bottomColor : rc.bottomColor;
  const hat = rc.acc.find((a) => [...HATS, 'bandana'].includes(a.kind));
  const hc = hat ? hat.color : rc.hairColor;
  const sole = -lay.hipHeight;
  const headC = lay.neckY + HEAD_UP;
  const R = HX;
  const rings: Ring[] = [
    { y: sole, r: 0, c: rc.shoeColor, h: true },
    { y: sole, r: d.legX + d.leg * 0.9, c: low, h: true },
    { y: 0.0, r: d.w * 0.95, c: rc.topColor },
    { y: 0.36 * lay.tk, r: Math.max(d.s, d.w) * 1.02, c: skin },
    { y: lay.neckY, r: 0.14, c: skin },
    { y: headC - HY * 0.6, r: R * 0.9, c: skin },
    { y: headC + HY * 0.3, r: R * 1.06, c: hc, h: true },
    { y: headC + HY + 0.05 + (hat ? 0.08 : 0), r: 0 },
  ];
  const P = new Parts();
  P.add('body', lathe(rings, 5), 0, [0, 0, 0], [0, 0, 0], [1, 1, 0.9]);
  return P.merge();
}

const partsCache = new Map<string, Map<JointKey, THREE.BufferGeometry>>();
const recipeKey = (rc: Recipe, lod: Lod) => JSON.stringify(rc) + '|' + lod;

/** The one material every person shares (matte: no toon glint). */
export const PEOPLE_MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });

// ───────────────────────────── the person ─────────────────────────────

export type PersonState = 'wait' | 'hail' | 'look' | 'walk' | 'ride' | 'celebrate' | 'upset' | 'bye';
export type Mood = 'happy' | 'normal' | 'angry';

export interface Person {
  /** origin at the hip; place / orient / scale this (as passenger.ts does its group) */
  root: THREE.Group;
  body: THREE.Object3D;
  torso: THREE.Object3D;
  neck: THREE.Object3D;
  /** head centre (rest: neckY + HEAD_UP above the hip) */
  head: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  foreL: THREE.Object3D;
  foreR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  /** live face decals (LOD 0–1) */
  face: FaceRig | null;
  recipe: Recipe;
  lod: Lod;
  /** hip above the soles, unscaled */
  hipHeight: number;
  /** top of the head (or hat) above the hip, unscaled */
  headTop: number;
  /** animation state */
  state: PersonState | '';
  blend: number;
  phase: number;
  pose: Float32Array;
  from: Float32Array;
  /** seconds to the next blink (negative while blinking) */
  blinkT: number;
  blinkSeed: number;
}

const NPOSE = 20;
// pose slots
const B_Y = 0, B_Z = 1, T_X = 2, T_Y = 3, T_Z = 4, N_X = 5, N_Y = 6, N_Z = 7;
const AL_X = 8, AL_Z = 9, EL_X = 10, EL_Z = 11, AR_X = 12, AR_Z = 13, ER_X = 14, ER_Z = 15;
const LL_X = 16, LR_X = 17, LL_Z = 18, LR_Z = 19;

/** Mark a person's meshes for the people ink (thin, dark brown: looks.ts `userData.personInk`). */
function markInk(o: THREE.Object3D): void {
  o.traverse((m) => {
    if ((m as THREE.Mesh).isMesh) m.userData.personInk = true;
  });
}

/** Build a person. Shared cached geometry (the face decals are per person: a few dozen vertices). */
export function buildPerson(rc: Recipe, lod: Lod = 0): Person {
  const key = recipeKey(rc, lod);
  let parts = partsCache.get(key);
  if (!parts) partsCache.set(key, (parts = buildParts(rc, lod)));
  const lay = layoutOf(rc);
  const o = (name: string) => {
    const x = new THREE.Object3D();
    x.name = name;
    return x;
  };
  const root = new THREE.Group();
  root.name = 'person';
  const body = o('body');
  const torso = o('torso');
  const neck = o('neck');
  const head = o('head');
  const armL = o('armL');
  const armR = o('armR');
  const foreL = o('foreL');
  const foreR = o('foreR');
  const legL = o('legL');
  const legR = o('legR');
  root.add(body);
  body.add(torso, legL, legR);
  torso.add(neck, armL, armR);
  neck.add(head);
  armL.add(foreL);
  armR.add(foreR);
  neck.position.y = lay.neckY;
  head.position.y = HEAD_UP;
  armL.position.set(lay.shX, lay.shY, 0);
  armR.position.set(-lay.shX, lay.shY, 0);
  foreL.position.y = -lay.UA;
  foreR.position.y = -lay.UA;
  legL.position.set(lay.legX, LEG_Y, 0);
  legR.position.set(-lay.legX, LEG_Y, 0);

  const joints: Record<string, THREE.Object3D> = { body, torso, head, armL, armR, foreL, foreR, legL, legR };
  for (const [k, g] of parts) {
    const m = new THREE.Mesh(g, PEOPLE_MATERIAL);
    m.name = 'person-' + k;
    m.castShadow = lod <= 1;
    const j = joints[k];
    if (j) j.add(m);
  }
  markInk(root);
  let face: FaceRig | null = null;
  if (LODQ[Math.min(lod, 2)].face === 'live' && lod < 3) {
    face = buildFace(rc, SKINS[rc.skin % SKINS.length]);
    head.add(face.mesh);
  }
  const hatTop = rc.acc.some((a) => a.kind === 'chefHat')
    ? 0.68
    : rc.acc.some((a) => ['bucketHat', 'panama', 'sunHat', 'cap'].includes(a.kind))
      ? 0.46
      : rc.hair === 'highBun'
        ? HY + 0.29
        : rc.hair === 'curly'
          ? HY + 0.15
          : HY + 0.06;
  const p: Person = {
    root, body, torso, neck, head, armL, armR, foreL, foreR, legL, legR, face,
    recipe: rc,
    lod,
    hipHeight: lay.hipHeight,
    headTop: lay.neckY + HEAD_UP + hatTop,
    state: '',
    blend: 1,
    phase: ((hashStr(key) % 1000) / 1000) * Math.PI * 2,
    pose: new Float32Array(NPOSE),
    from: new Float32Array(NPOSE),
    blinkT: 1 + (hashStr(key) % 300) / 100,
    blinkSeed: hashStr(key) | 1,
  };
  restPose(p.pose);
  applyPose(p);
  return p;
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Triangles a person draws now (visible meshes). */
export function personTris(p: Person): number {
  let n = 0;
  p.root.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !m.userData.isHull) n += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3;
  });
  return n;
}

/** World position of the top of the head (for speech bubbles; passenger.headWorld()). */
export function headWorld(p: Person, out: THREE.Vector3): THREE.Vector3 {
  return p.head.localToWorld(out.set(0, HY * 0.9, 0));
}

/** Drop every cached geometry (the people on screen must be gone). */
export function disposePeopleCache(): void {
  for (const m of partsCache.values()) for (const g of m.values()) g.dispose();
  partsCache.clear();
}

/** Free a person's own geometry (the face decals; the body geometry is shared and cached). */
export function disposePerson(p: Person): void {
  p.face?.mesh.geometry.dispose();
}

// ───────────────────────────── face ─────────────────────────────

/** Mood face. open 0..1 mouth, squint 0..1 (eyes shut). Cheap when nothing changes. */
export function setFace(p: Person, mood: Mood, open = 0, squint = 0): void {
  const f = p.face;
  if (!f) return;
  f.mood = mood;
  f.open = open;
  f.squint = squint;
  refreshFace(f);
}

// ───────────────────────────── animation ─────────────────────────────

export interface AnimParams {
  /** look target (world) for 'look', also turns the head in wait / hail / walk / bye */
  look?: THREE.Vector3;
  /** sideways lean −1..1 (+ = toward the person's left), e.g. drifting */
  lean?: number;
  /** forward/back lean −1..1 (+ = forward), e.g. braking */
  pitch?: number;
  /** airborne: arms up */
  air?: boolean;
  /** walk cadence (steps per second, default 2) */
  cadence?: number;
  /** seconds to blend into a new state (default 0.25) */
  blendTime?: number;
  /** hail / bye with both arms */
  both?: boolean;
  /** hail: seconds since the wave started (for the arm going up first) */
  since?: number;
}

function restPose(a: Float32Array): void {
  a.fill(0);
  a[AL_Z] = 0.1;
  a[AR_Z] = -0.1;
}

const T = new Float32Array(NPOSE);
const _inv = new THREE.Matrix4();
const _v = new THREE.Vector3();
const NO_PARAMS: AnimParams = {};

/** Idle variants (by the recipe's personality). */
function idlePose(p: Person, t: number): void {
  const ph = p.phase;
  const s1 = Math.sin(t * 1.3 + ph);
  const breathe = Math.sin(t * 2.1 + ph * 1.7);
  T[B_Y] = breathe * 0.006;
  T[T_X] = breathe * 0.015;
  T[T_Z] = s1 * 0.035;
  T[B_Z] = s1 * 0.018;
  // the head wanders a little (two slow sines, different per person)
  T[N_Z] = Math.sin(t * 0.9 + ph) * 0.05;
  T[N_X] = Math.sin(t * 0.7 + ph * 2) * 0.04;
  T[N_Y] = Math.sin(t * 0.37 + ph * 3) * 0.35 * Math.max(0, Math.sin(t * 0.21 + ph));
  T[AL_Z] = 0.1 + Math.sin(t * 1.3 + ph + 0.5) * 0.025;
  T[AR_Z] = -0.1 - Math.sin(t * 1.3 + ph + 0.5) * 0.025;
  T[EL_X] = T[ER_X] = -0.12;
  switch (p.recipe.idle ?? 'calm') {
    case 'hands': // hands together in front (on the belly)
      T[AL_X] = T[AR_X] = -0.3;
      T[AL_Z] = 0.22;
      T[AR_Z] = -0.22;
      T[EL_X] = T[ER_X] = -1.05;
      T[EL_Z] = -0.55;
      T[ER_Z] = 0.55;
      break;
    case 'back': // hands behind the back, chest out
      T[AL_X] = T[AR_X] = 0.35;
      T[AL_Z] = 0.18;
      T[AR_Z] = -0.18;
      T[EL_X] = T[ER_X] = 0.2;
      T[EL_Z] = -0.5;
      T[ER_Z] = 0.5;
      T[T_X] -= 0.04;
      break;
    case 'hips': // hands on the hips
      T[AL_Z] = 0.55;
      T[AR_Z] = -0.55;
      T[AL_X] = T[AR_X] = 0.1;
      T[EL_Z] = -1.35;
      T[ER_Z] = 1.35;
      T[EL_X] = T[ER_X] = 0.15;
      break;
    case 'fidget': { // in a hurry: bouncing on the toes, looking about
      const b = Math.sin(t * 7 + ph);
      T[B_Y] = Math.abs(b) * 0.025;
      T[N_Y] = Math.sin(t * 1.3 + ph) * 0.5;
      T[T_Z] = Math.sin(t * 2.2 + ph) * 0.05;
      T[AL_X] = Math.sin(t * 3.5 + ph) * 0.2;
      T[AR_X] = -Math.sin(t * 3.5 + ph) * 0.2;
      T[LL_X] = Math.max(0, b) * 0.1;
      T[LR_X] = Math.max(0, -b) * 0.1;
      break;
    }
    case 'relaxed': // weight on one leg, a slower sway
      T[B_Z] = 0.04 + s1 * 0.015;
      T[T_Z] = -0.06 + s1 * 0.02;
      T[N_Z] += 0.06;
      T[LL_Z] = 0.05;
      T[AL_Z] = 0.14;
      break;
  }
}

/** Pose a person for `state` at time t (s). Cheap: writes joint rotations, no allocations. */
export function animatePerson(p: Person, state: PersonState, t: number, dt: number, params: AnimParams = NO_PARAMS): void {
  if (state !== p.state) {
    p.from.set(p.pose);
    p.state = state;
    p.blend = 0;
  }
  const ph = p.phase;
  restPose(T);
  switch (state) {
    case 'wait':
    case 'look':
      idlePose(p, t);
      break;
    case 'hail':
    case 'bye': {
      // one arm (or both) up, the forearm waving side to side; a little bounce
      const k = Math.min(1, (params.since ?? 1) / 0.25);
      const w = Math.sin(t * 9 + ph);
      T[B_Y] = Math.abs(Math.sin(t * 4.5 + ph)) * (state === 'hail' ? 0.03 : 0.02);
      T[T_Z] = -0.06 * k;
      T[N_Z] = 0.06 * k;
      T[AR_Z] = -2.55 * k;
      T[AR_X] = 0.2 * k;
      T[ER_Z] = (-0.15 - w * 0.5) * k;
      if (params.both) {
        T[AL_Z] = 2.55 * k;
        T[AL_X] = 0.2 * k;
        T[EL_Z] = (0.15 - w * 0.5) * k;
        T[T_Z] = 0;
        T[N_Z] = 0;
      } else {
        T[AL_Z] = 0.16;
        T[EL_X] = -0.15;
      }
      break;
    }
    case 'walk': {
      const w = t * Math.PI * (params.cadence ?? 2) + ph;
      const s = Math.sin(w);
      T[LL_X] = s * 0.55;
      T[LR_X] = -s * 0.55;
      T[AL_X] = -s * 0.5;
      T[AR_X] = s * 0.5;
      T[AL_Z] = 0.14;
      T[AR_Z] = -0.14;
      T[EL_X] = T[ER_X] = -0.35;
      T[B_Y] = Math.abs(Math.cos(w)) * 0.035;
      T[T_Y] = s * 0.1;
      T[N_Y] = -s * 0.06;
      T[T_X] = 0.05;
      break;
    }
    case 'ride': {
      const lean = params.lean ?? 0;
      const pitch = params.pitch ?? 0;
      T[LL_X] = T[LR_X] = -1.45;
      T[LL_Z] = 0.08;
      T[LR_Z] = -0.08;
      T[T_Z] = lean * 0.45;
      T[T_X] = pitch * 0.35;
      T[N_Z] = -lean * 0.18 + Math.sin(t * 2.1 + ph) * 0.04;
      T[N_X] = Math.sin(t * 2.3 + ph) * 0.05 + Math.sin(t * 5.1) * 0.025;
      T[N_Y] = Math.sin(t * 0.6 + ph) * 0.3;
      if (params.air) {
        T[AL_Z] = 2.6 + Math.sin(t * 14) * 0.15;
        T[AR_Z] = -2.6 - Math.sin(t * 15 + 1) * 0.15;
        T[EL_Z] = 0.2;
        T[ER_Z] = -0.2;
        T[LL_X] = -1.2 + Math.sin(t * 16) * 0.25;
        T[LR_X] = -1.2 - Math.sin(t * 16) * 0.25;
        T[N_X] = -0.2;
      } else {
        T[AL_X] = T[AR_X] = -0.55;
        T[AL_Z] = 0.2 - lean * 0.25;
        T[AR_Z] = -0.2 - lean * 0.25;
        T[EL_X] = T[ER_X] = -0.5;
      }
      break;
    }
    case 'celebrate': {
      const k = Math.sin(t * 9);
      T[B_Y] = Math.abs(Math.sin(t * 7 + ph)) * 0.12;
      T[AL_Z] = 2.5 + k * 0.3;
      T[AR_Z] = -2.5 + k * 0.3;
      T[EL_Z] = 0.3 + k * 0.35;
      T[ER_Z] = -0.3 + k * 0.35;
      T[N_X] = -0.18;
      T[N_Z] = k * 0.1;
      T[LL_X] = -0.12;
      T[LR_X] = 0.12;
      break;
    }
    case 'upset': {
      // fists on the hips, head shaking
      T[T_X] = 0.1;
      T[N_X] = 0.1;
      T[N_Y] = Math.sin(t * 9 + ph) * 0.3;
      T[AL_Z] = 0.6;
      T[AR_Z] = -0.6;
      T[EL_Z] = -1.4;
      T[ER_Z] = 1.4;
      T[B_Y] = Math.abs(Math.sin(t * 6 + ph)) * 0.03;
      break;
    }
  }
  // head (and a bit of the chest) turn toward a point
  if (params.look && state !== 'ride' && state !== 'upset' && state !== 'celebrate') {
    p.root.updateWorldMatrix(true, false);
    _v.copy(params.look).applyMatrix4(_inv.copy(p.root.matrixWorld).invert());
    const yaw = Math.atan2(_v.x, _v.z);
    const body = Math.max(-0.45, Math.min(0.45, yaw * 0.35));
    T[T_Y] += body;
    T[N_Y] = Math.max(-1.0, Math.min(1.0, yaw - body));
  }
  // blinking (random-looking, per person)
  if (p.face) {
    p.blinkT -= dt;
    if (p.blinkT < -0.12) {
      // next blink in 1.8–5 s (now and then a double blink)
      p.blinkSeed = (Math.imul(p.blinkSeed, 1103515245) + 12345) >>> 0;
      const r = (p.blinkSeed >>> 8) / 16777216;
      p.blinkT = r < 0.15 ? 0.18 : 1.8 + r * 3.2;
    }
    const blink = p.blinkT < 0;
    if (blink !== p.face.blink) {
      p.face.blink = blink;
      refreshFace(p.face);
    }
  }
  // blend from the last state's pose, then follow the target exactly
  p.blend = Math.min(1, p.blend + dt / (params.blendTime ?? 0.25));
  const k = p.blend * p.blend * (3 - 2 * p.blend);
  const a = p.pose;
  if (k >= 1) a.set(T);
  else for (let i = 0; i < NPOSE; i++) a[i] = p.from[i] + (T[i] - p.from[i]) * k;
  applyPose(p);
}

function applyPose(p: Person): void {
  const a = p.pose;
  p.body.position.y = a[B_Y];
  p.body.rotation.z = a[B_Z];
  p.torso.rotation.set(a[T_X], a[T_Y], a[T_Z]);
  p.neck.rotation.set(a[N_X], a[N_Y], a[N_Z]);
  p.armL.rotation.set(a[AL_X], 0, a[AL_Z]);
  p.armR.rotation.set(a[AR_X], 0, a[AR_Z]);
  p.foreL.rotation.set(a[EL_X], 0, a[EL_Z]);
  p.foreR.rotation.set(a[ER_X], 0, a[ER_Z]);
  p.legL.rotation.set(a[LL_X], 0, a[LL_Z]);
  p.legR.rotation.set(a[LR_X], 0, a[LR_Z]);
}
