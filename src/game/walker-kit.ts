// Townsfolk figures (2026-12-21, user's list + docs/ref/peatones-10.png): chunky low-poly toys with big bevelled
// heads, dot eyes, a smile and blush, for the people who just live in the city (walkers.ts). Built for crowds:
//  - one geometry per figure kind (~250–450 tris), flat-shaded, every vertex tagged with its colour SLOT (skin, top,
//    bottom, hair, shoes, accent; 0 = a fixed colour) and its body SEGMENT (torso, head, arms, legs) + the joint it
//    turns about;
//  - one InstancedMesh per kind (+ its ink hull), one far geometry for all kinds: ~2 draw calls a kind in view;
//  - per instance: the matrix (place, heading, size), four limb angles, a pose (arm rolls, lean, head turn) and the six
//    palette colours (packed 0xRRGGBB in floats): the vertex shader swings the limbs and paints the slots, so a whole
//    crowd of looks costs no extra geometry or material;
//  - own toon material (the game's toon3d ramp) and own ink hull (the customers' thin warm-brown line, people-kit),
//    both doing the same limb transform; marked noLooks so the Looks layer leaves them alone. No cast shadows (a
//    contact blob under each, walkers.ts).
// Frame: origin at the feet, +Y up, +Z facing, +X the person's left (people-kit's convention).
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { RAMP_TOON3D } from './looks.ts';

// ───────────────────────────── kinds ─────────────────────────────

/** Colour slots of a look: skin, top, bottom, hair, shoes, accent (hat, bag, headphones…). */
export type Palette = [number, number, number, number, number, number];
const S_FIX = 0, S_SKIN = 1, S_TOP = 2, S_BOT = 3, S_HAIR = 4, S_SHOE = 5, S_ACC = 6;
const G_TORSO = 0, G_HEAD = 1, G_ARM_L = 2, G_ARM_R = 3, G_LEG_L = 4, G_LEG_R = 5;

/** How a kind moves (walkers.ts + the vitrina). Angles in radians, negative = forward. */
export interface Gait {
  /** walking speed m/s */
  speed: number;
  /** metres per stride cycle */
  stride: number;
  leg: number;
  arm: number;
  /** arms held this far forward on average (a jogger's bent arms, a basket) */
  armBias: number;
  bob: number;
  lean: number;
  /** the right arm keeps this pitch (holds something) instead of swinging; both: the left one too */
  hold?: number;
  both?: boolean;
  /** nods to the music */
  nod?: boolean;
}

type Hair = 'pony' | 'beanie' | 'afro' | 'short' | 'bun' | 'straw' | 'bob' | 'messy' | 'braid' | 'beard' | 'sombrero' | 'pigtails';
type Extra = 'watch' | 'tote' | 'headphones' | 'basket' | 'camera' | 'hawaii' | 'badge' | 'backpack' | 'apron' | 'pot' | 'moustache' | 'balloon' | 'greyBeard' | 'visor';
interface Build {
  /** overall size (a kid ~0.72) */
  s: number;
  /** head size relative to the body */
  head: number;
  torsoW: number;
  torsoD: number;
  top: 'tee' | 'tank' | 'coat' | 'dress' | 'long';
  bottom: 'shorts' | 'pants' | 'skirt' | 'dress' | 'capri';
  shoes: 'shoe' | 'boot' | 'sandal';
  hair: Hair;
  extras: Extra[];
}
export interface WalkerKind {
  id: string;
  /** shown in the vitrina */
  name: string;
  desc: string;
  build: Build;
  gait: Gait;
  looks: Palette[];
}

const SKIN = [0xf6cfa8, 0xe9b285, 0xcf9466, 0xa06a46, 0x7a4d32];
const CLOTH = { teal: 0x37b5a8, coral: 0xf2735e, lilac: 0xc79be8, butter: 0xf4cf4e, sky: 0x7fbce8, mint: 0x9fdcb8, rose: 0xf39bb9,
  leaf: 0x6dbb6a, cream: 0xf3ead8, orange: 0xf59a43, red: 0xe0564a, navy: 0x34406e, denim: 0x4a62a8, khaki: 0xd8c08e, white: 0xf7f4ee,
  green: 0x3f8f4e, pink: 0xe9508e, brown: 0x6a4a36, grey: 0x8a8f9a };
const HAIR = { dark: 0x3a2620, brown: 0x5a3424, black: 0x24202a, grey: 0xc4c4c8, blond: 0xd0a25a, ginger: 0xb8653a, chestnut: 0x7a4a2a };
const SHOE = { teal: 0x45c0b0, brown: 0x6a3e28, white: 0xf6f0e4, dark: 0x34323a, navy: 0x2e3a66, red: 0xc8574a, tan: 0xc8935a };

export const WALKER_KINDS: WalkerKind[] = [
  { id: 'mar', name: 'Mar', desc: 'sale a correr', gait: { speed: 3.1, stride: 1.9, leg: 0.85, arm: 0.75, armBias: -0.55, bob: 0.07, lean: 0.14 },
    build: { s: 1, head: 1, torsoW: 0.4, torsoD: 0.25, top: 'tee', bottom: 'shorts', shoes: 'shoe', hair: 'pony', extras: ['watch'] },
    looks: [[SKIN[1], CLOTH.teal, CLOTH.coral, HAIR.dark, SHOE.teal, 0x30343c], [SKIN[3], CLOTH.pink, CLOTH.navy, HAIR.black, SHOE.white, 0x30343c],
      [SKIN[0], CLOTH.butter, CLOTH.teal, HAIR.blond, SHOE.red, 0x30343c], [SKIN[2], CLOTH.sky, CLOTH.grey, HAIR.chestnut, SHOE.white, 0x30343c]] },
  { id: 'memo', name: 'Memo', desc: 'camina tranquilo (pescador)', gait: { speed: 0.85, stride: 1.05, leg: 0.32, arm: 0.28, armBias: 0, bob: 0.025, lean: 0.06 },
    build: { s: 1.02, head: 1, torsoW: 0.48, torsoD: 0.32, top: 'coat', bottom: 'pants', shoes: 'boot', hair: 'beanie', extras: ['greyBeard'] },
    looks: [[SKIN[1], 0xf2c230, CLOTH.navy, HAIR.grey, CLOTH.navy, 0x2f3e78], [SKIN[2], 0xe86a3a, 0x3a4458, HAIR.grey, 0x3a3a40, 0x9a2f2f],
      [SKIN[0], 0x3f9fd0, CLOTH.brown, HAIR.grey, 0x2e3a36, 0xf2c230], [SKIN[3], 0x5fae6a, CLOTH.navy, HAIR.grey, CLOTH.navy, 0xe0564a]] },
  { id: 'ines', name: 'Inés', desc: 'pasea de compras', gait: { speed: 1.05, stride: 1.15, leg: 0.4, arm: 0.35, armBias: 0, bob: 0.03, lean: 0.03 },
    build: { s: 1, head: 1, torsoW: 0.38, torsoD: 0.25, top: 'dress', bottom: 'dress', shoes: 'sandal', hair: 'afro', extras: ['tote'] },
    looks: [[SKIN[3], CLOTH.lilac, CLOTH.lilac, HAIR.dark, SHOE.tan, 0xf6df98], [SKIN[4], CLOTH.coral, CLOTH.coral, HAIR.black, SHOE.tan, 0xf3ead8],
      [SKIN[2], CLOTH.mint, CLOTH.mint, HAIR.dark, SHOE.brown, 0xf59a43], [SKIN[3], CLOTH.sky, CLOTH.sky, HAIR.chestnut, SHOE.white, 0xf39bb9]] },
  { id: 'rafa', name: 'Rafa', desc: 'escucha música', gait: { speed: 1.3, stride: 1.25, leg: 0.48, arm: 0.42, armBias: 0, bob: 0.04, lean: 0.03, nod: true },
    build: { s: 1, head: 1, torsoW: 0.4, torsoD: 0.25, top: 'tee', bottom: 'shorts', shoes: 'shoe', hair: 'short', extras: ['headphones'] },
    looks: [[SKIN[1], CLOTH.red, CLOTH.denim, HAIR.black, SHOE.dark, 0x2fb3a6], [SKIN[2], CLOTH.butter, CLOTH.khaki, HAIR.dark, SHOE.white, 0xe9508e],
      [SKIN[0], CLOTH.navy, CLOTH.grey, HAIR.ginger, SHOE.red, 0xf2c230], [SKIN[3], CLOTH.white, CLOTH.denim, HAIR.black, SHOE.teal, 0xf2735e]] },
  { id: 'cata', name: 'Cata', desc: 'lleva su canasta', gait: { speed: 0.8, stride: 0.95, leg: 0.3, arm: 0.25, armBias: 0, bob: 0.022, lean: 0.08, hold: -0.12 },
    build: { s: 0.95, head: 1, torsoW: 0.42, torsoD: 0.28, top: 'tee', bottom: 'skirt', shoes: 'shoe', hair: 'bun', extras: ['basket'] },
    looks: [[SKIN[0], CLOTH.leaf, 0xd9634a, HAIR.grey, SHOE.brown, 0], [SKIN[2], CLOTH.rose, CLOTH.navy, HAIR.grey, SHOE.dark, 0],
      [SKIN[1], CLOTH.sky, 0x8a5aa8, HAIR.grey, SHOE.brown, 0], [SKIN[3], CLOTH.butter, CLOTH.green, HAIR.grey, SHOE.dark, 0]] },
  { id: 'paco', name: 'Paco', desc: 'se detiene a tomar fotos', gait: { speed: 0.95, stride: 1.05, leg: 0.38, arm: 0.32, armBias: 0, bob: 0.03, lean: 0 },
    build: { s: 1, head: 1.02, torsoW: 0.52, torsoD: 0.36, top: 'tee', bottom: 'shorts', shoes: 'shoe', hair: 'straw', extras: ['hawaii', 'camera'] },
    looks: [[SKIN[0], CLOTH.coral, CLOTH.khaki, HAIR.blond, SHOE.brown, 0xf8ead0], [SKIN[1], CLOTH.sky, CLOTH.cream, HAIR.brown, SHOE.tan, 0xf4cf4e],
      [SKIN[0], CLOTH.leaf, CLOTH.khaki, HAIR.ginger, SHOE.brown, 0xfbe7a6], [SKIN[2], 0xf2c230, CLOTH.navy, HAIR.dark, SHOE.white, 0xf2735e]] },
  { id: 'vero', name: 'Vero', desc: 'camina apresurada (enfermera)', gait: { speed: 1.85, stride: 1.4, leg: 0.6, arm: 0.55, armBias: -0.05, bob: 0.04, lean: 0.1 },
    build: { s: 1, head: 1, torsoW: 0.38, torsoD: 0.24, top: 'tee', bottom: 'pants', shoes: 'shoe', hair: 'bob', extras: ['badge'] },
    looks: [[SKIN[1], CLOTH.teal, CLOTH.teal, HAIR.black, SHOE.white, 0], [SKIN[2], CLOTH.sky, CLOTH.sky, HAIR.dark, SHOE.white, 0],
      [SKIN[0], CLOTH.lilac, CLOTH.lilac, HAIR.chestnut, SHOE.white, 0], [SKIN[3], 0x5fb88a, 0x5fb88a, HAIR.black, SHOE.white, 0]] },
  { id: 'dani', name: 'Dani', desc: 'camina con su mochila', gait: { speed: 1.25, stride: 0.95, leg: 0.6, arm: 0.5, armBias: 0, bob: 0.05, lean: 0.04 },
    build: { s: 0.72, head: 1.18, torsoW: 0.42, torsoD: 0.27, top: 'tee', bottom: 'shorts', shoes: 'shoe', hair: 'messy', extras: ['backpack'] },
    looks: [[SKIN[1], CLOTH.butter, CLOTH.navy, HAIR.brown, SHOE.navy, 0x2f6fd0], [SKIN[3], CLOTH.coral, CLOTH.khaki, HAIR.black, SHOE.white, 0x45bdb4],
      [SKIN[0], CLOTH.mint, CLOTH.denim, HAIR.blond, SHOE.red, 0xe0564a], [SKIN[2], CLOTH.sky, CLOTH.grey, HAIR.dark, SHOE.dark, 0xf59a43]] },
  { id: 'sol', name: 'Sol', desc: 'pasea relajada (playa)', gait: { speed: 0.9, stride: 1.05, leg: 0.36, arm: 0.3, armBias: 0, bob: 0.03, lean: -0.02 },
    build: { s: 1, head: 1, torsoW: 0.37, torsoD: 0.24, top: 'tank', bottom: 'capri', shoes: 'sandal', hair: 'braid', extras: ['visor'] },
    looks: [[SKIN[2], CLOTH.pink, CLOTH.cream, HAIR.dark, SHOE.brown, 0xf4cf4e], [SKIN[1], CLOTH.teal, CLOTH.white, HAIR.chestnut, SHOE.tan, 0xf2735e],
      [SKIN[3], CLOTH.orange, CLOTH.cream, HAIR.black, SHOE.brown, 0x7fbce8], [SKIN[0], CLOTH.sky, CLOTH.khaki, HAIR.blond, SHOE.tan, 0xf39bb9]] },
  { id: 'luis', name: 'Luis', desc: 'transporta plantas (vivero)', gait: { speed: 0.9, stride: 1.0, leg: 0.36, arm: 0, armBias: 0, bob: 0.025, lean: 0.04, hold: -0.95, both: true },
    build: { s: 1.02, head: 1, torsoW: 0.44, torsoD: 0.28, top: 'tee', bottom: 'pants', shoes: 'shoe', hair: 'beard', extras: ['apron', 'pot'] },
    looks: [[SKIN[2], CLOTH.cream, CLOTH.denim, HAIR.dark, SHOE.brown, 0x3f8f4e], [SKIN[3], CLOTH.white, CLOTH.khaki, HAIR.black, SHOE.dark, 0x2f6f7a],
      [SKIN[1], CLOTH.butter, CLOTH.navy, HAIR.chestnut, SHOE.brown, 0x8a5a3a], [SKIN[4], CLOTH.mint, CLOTH.denim, HAIR.black, SHOE.tan, 0x3f8f4e]] },
  // (two more, for variety: user "si generas más sin problema")
  { id: 'chema', name: 'Don Chema', desc: 'el abuelo de la guayabera', gait: { speed: 0.7, stride: 0.85, leg: 0.26, arm: 0.2, armBias: 0, bob: 0.02, lean: 0.1 },
    build: { s: 0.98, head: 1, torsoW: 0.44, torsoD: 0.3, top: 'long', bottom: 'pants', shoes: 'shoe', hair: 'sombrero', extras: ['moustache'] },
    looks: [[SKIN[2], CLOTH.cream, CLOTH.khaki, HAIR.grey, SHOE.brown, 0], [SKIN[1], CLOTH.mint, CLOTH.brown, HAIR.grey, SHOE.dark, 0],
      [SKIN[3], CLOTH.sky, CLOTH.cream, HAIR.grey, SHOE.brown, 0], [SKIN[0], CLOTH.white, CLOTH.navy, HAIR.grey, SHOE.dark, 0]] },
  { id: 'lili', name: 'Lili', desc: 'la niña del globo', gait: { speed: 1.05, stride: 0.85, leg: 0.55, arm: 0.45, armBias: 0, bob: 0.05, lean: 0, hold: -0.55 },
    build: { s: 0.68, head: 1.2, torsoW: 0.4, torsoD: 0.26, top: 'dress', bottom: 'dress', shoes: 'shoe', hair: 'pigtails', extras: ['balloon'] },
    looks: [[SKIN[1], CLOTH.rose, CLOTH.rose, HAIR.brown, SHOE.red, 0xe0564a], [SKIN[3], CLOTH.butter, CLOTH.butter, HAIR.black, SHOE.white, 0x37b5a8],
      [SKIN[0], CLOTH.mint, CLOTH.mint, HAIR.ginger, SHOE.navy, 0xf59a43], [SKIN[2], CLOTH.lilac, CLOTH.lilac, HAIR.dark, SHOE.red, 0xf4cf4e]] },
];
export const WALKER_LOOKS = WALKER_KINDS.reduce((n, k) => n + k.looks.length, 0);

// ───────────────────────────── geometry ─────────────────────────────

/** Body proportions (unscaled, feet at 0): hip joints, shoulders, neck. */
const HIP = 0.62, SHOULDER = HIP + 0.42, NECK = HIP + 0.5, LEG_X = 0.1, SHOE_H = 0.1;
/** Hip joints over the soles, unscaled (a sitter's hips go on the seat). */
export const HIP_Y = HIP;

class Parts {
  pos: number[] = [];
  nrm: number[] = [];
  col: number[] = [];
  part: number[] = [];
  piv: number[] = [];
  ink: number[] = [];
  private c = new THREE.Color();
  private hip: number;
  constructor(hip: number) {
    this.hip = hip;
  }
  /** Adds a non-indexed geometry (with normals) moved by m; ink pushes its line out from the piece's middle. */
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, slot: number, seg: number, pivot: [number, number, number], colour = 0xffffff, ink = true): void {
    if (g.index) g = g.toNonIndexed();
    g = g.clone().applyMatrix4(m);
    g.computeVertexNormals(); // (non-indexed: flat facets, the toys' look)
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    g.computeBoundingBox();
    const ctr = g.boundingBox!.getCenter(new THREE.Vector3());
    // (vertex colours in sRGB 0–1: the shader turns them and the palette linear)
    this.c.setHex(colour, THREE.SRGBColorSpace);
    const cs = this.c.getRGB(new THREE.Color(), THREE.SRGBColorSpace);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      this.pos.push(x, y, z);
      this.nrm.push(n.getX(i), n.getY(i), n.getZ(i));
      this.col.push(cs.r, cs.g, cs.b);
      this.part.push(slot, seg);
      this.piv.push(pivot[0], pivot[1], pivot[2], this.hip);
      if (ink) {
        const dx = x - ctr.x, dy = y - ctr.y, dz = z - ctr.z, l = Math.hypot(dx, dy, dz) || 1;
        this.ink.push(dx / l, dy / l, dz / l);
      } else this.ink.push(0, 0, 0);
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 2));
    g.setAttribute('aPivot', new THREE.Float32BufferAttribute(this.piv, 4));
    g.setAttribute('aInk', new THREE.Float32BufferAttribute(this.ink, 3));
    return g;
  }
}

const M = new THREE.Matrix4();
const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  M.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const cache = new Map<string, THREE.BufferGeometry>();
const once = (key: string, mk: () => THREE.BufferGeometry) => {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = mk()));
  return g;
};
/** A box with bevelled edges (18 faces + 8 corner triangles = 44 tris): the heads, torsos, hair. */
function bevel(w: number, h: number, d: number, b: number): THREE.BufferGeometry {
  return once(`b${w},${h},${d},${b}`, () => {
    const X = w / 2, Y = h / 2, Z = d / 2, pts: THREE.Vector3[] = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      pts.push(new THREE.Vector3(sx * (X - b), sy * (Y - b), sz * Z));
      pts.push(new THREE.Vector3(sx * (X - b), sy * Y, sz * (Z - b)));
      pts.push(new THREE.Vector3(sx * X, sy * (Y - b), sz * (Z - b)));
    }
    return new ConvexGeometry(pts);
  });
}
/** A plain box (12 tris), optionally narrower at the bottom (limbs). */
function box(w: number, h: number, d: number, taper = 1): THREE.BufferGeometry {
  return once(`x${w},${h},${d},${taper}`, () => {
    const pts: THREE.Vector3[] = [];
    for (const sy of [-1, 1]) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const k = sy < 0 ? taper : 1;
      pts.push(new THREE.Vector3((sx * w * k) / 2, (sy * h) / 2, (sz * d * k) / 2));
    }
    return new ConvexGeometry(pts);
  });
}
const ball = (r: number, detail = 0) => once(`i${r},${detail}`, () => new THREE.IcosahedronGeometry(r, detail));
const cyl = (rt: number, rb: number, h: number, n: number) => once(`c${rt},${rb},${h},${n}`, () => new THREE.CylinderGeometry(rt, rb, h, n).toNonIndexed());
/** A flat hexagon facing +Z (4 tris): eyes, blush, prints. */
const hex = (r: number) => once(`h${r}`, () => new THREE.CircleGeometry(r, 6).toNonIndexed());
const quad = (w: number, h: number) => once(`q${w},${h}`, () => new THREE.PlaneGeometry(w, h).toNonIndexed());

/** Builds a kind's near geometry. */
function buildNear(b: Build): THREE.BufferGeometry {
  const P = new Parts(HIP);
  const tw = b.torsoW, td = b.torsoD, hs = b.head;
  const shX = tw / 2 + 0.045;
  const torsoP: [number, number, number] = [0, HIP, 0];
  const legP = (s: number): [number, number, number] => [s * LEG_X, HIP, 0];
  const armP = (s: number): [number, number, number] => [s * shX, SHOULDER, 0];
  // head: a bevelled block over the neck
  const hw = 0.5 * hs, hh = 0.47 * hs, hd = 0.44 * hs, hy = NECK + hh / 2 - 0.02, headTop = hy + hh / 2;
  const headP: [number, number, number] = [0, NECK, 0];
  P.add(bevel(hw, hh, hd, 0.085 * hs), at(0, hy, 0), S_SKIN, G_HEAD, headP);
  // the face: dot eyes, blush, a little smile (flat decals just off the front, fixed colours, no ink)
  const fz = hd / 2 + 0.004;
  const beardy = b.extras.includes('greyBeard') || b.hair === 'beard';
  for (const s of [-1, 1]) {
    P.add(hex(0.032 * hs), at(s * 0.09 * hs, hy + 0.02 * hs, fz, 0, 0, Math.PI / 6, 1, 1.3, 1), S_FIX, G_HEAD, headP, 0x2a1a16, false);
    if (!b.extras.includes('greyBeard')) P.add(hex(0.04 * hs), at(s * 0.13 * hs, hy - 0.06 * hs, fz - 0.001, 0, 0, 0, 1.25, 0.8, 1), S_FIX, G_HEAD, headP, 0xf49a8e, false);
  }
  if (!beardy) {
    // (a U: two short slants and a bottom)
    const my = hy - 0.075 * hs;
    P.add(quad(0.05 * hs, 0.014 * hs), at(0, my - 0.012 * hs, fz), S_FIX, G_HEAD, headP, 0x2a1a16, false);
    for (const s of [-1, 1]) P.add(quad(0.03 * hs, 0.014 * hs), at(s * 0.034 * hs, my - 0.002 * hs, fz, 0, 0, s * 0.7), S_FIX, G_HEAD, headP, 0x2a1a16, false);
  }
  hairOf(P, b, hw, hh, hd, hy, headTop, headP);

  // torso + hips
  const topSlot = S_TOP;
  if (b.top === 'coat') P.add(bevel(tw + 0.04, 0.52, td + 0.04, 0.05), at(0, HIP + 0.22, 0), topSlot, G_TORSO, torsoP);
  else P.add(bevel(tw, 0.46, td, 0.05), at(0, HIP + 0.26, 0), topSlot, G_TORSO, torsoP);
  if (b.top === 'coat') P.add(box(0.14, 0.3, 0.02), at(0, HIP + 0.3, td / 2 + 0.025), S_FIX, G_TORSO, torsoP, 0xf3ead8); // (the jumper under the open coat)
  if (b.bottom === 'skirt' || b.bottom === 'dress') {
    // (a skirt: a flared 8-sided frustum from the waist)
    P.add(cyl(tw / 2 + 0.02, tw / 2 + 0.13, 0.4, 8), at(0, HIP - 0.13, 0, 0, Math.PI / 8, 0, 1, 1, 0.8), b.bottom === 'dress' ? S_TOP : S_BOT, G_TORSO, torsoP);
  } else P.add(box(tw - 0.02, 0.18, td - 0.02), at(0, HIP + 0.02, 0), S_BOT, G_TORSO, torsoP);

  // legs + shoes
  for (const s of [-1, 1]) {
    const seg = s > 0 ? G_LEG_L : G_LEG_R, piv = legP(s), x = s * LEG_X;
    const legH = HIP + 0.04 - SHOE_H;
    if (b.bottom === 'pants' || b.bottom === 'capri') {
      const cut = b.bottom === 'capri' ? 0.16 : 0;
      P.add(box(0.16, legH - cut, 0.17, 0.9), at(x, SHOE_H + cut + (legH - cut) / 2, 0), S_BOT, seg, piv);
      if (cut) P.add(box(0.12, cut, 0.13), at(x, SHOE_H + cut / 2, 0), S_SKIN, seg, piv);
    } else if (b.bottom === 'shorts') {
      P.add(box(0.17, 0.2, 0.18), at(x, HIP - 0.06, 0), S_BOT, seg, piv);
      P.add(box(0.13, legH - 0.18, 0.14, 0.9), at(x, SHOE_H + (legH - 0.18) / 2, 0), S_SKIN, seg, piv);
    } else P.add(box(0.12, legH - 0.1, 0.13, 0.9), at(x, SHOE_H + (legH - 0.1) / 2, 0), S_SKIN, seg, piv);
    if (b.shoes === 'boot') P.add(box(0.19, 0.28, 0.27), at(x, 0.14, 0.03), S_SHOE, seg, piv);
    else if (b.shoes === 'sandal') P.add(box(0.15, 0.06, 0.25), at(x, 0.03, 0.04), S_SHOE, seg, piv);
    else P.add(box(0.17, SHOE_H, 0.27), at(x, SHOE_H / 2, 0.04), S_SHOE, seg, piv);
  }

  // arms: a sleeve (or a long one), the arm, a mitten hand
  for (const s of [-1, 1]) {
    const seg = s > 0 ? G_ARM_L : G_ARM_R, piv = armP(s), x = s * shX;
    const long = b.top === 'coat' || b.top === 'long';
    if (long) P.add(box(0.13, 0.36, 0.14, 0.9), at(x, SHOULDER - 0.15, 0), S_TOP, seg, piv);
    else {
      if (b.top !== 'tank') P.add(box(0.14, 0.15, 0.15), at(x, SHOULDER - 0.03, 0), b.top === 'dress' ? S_TOP : S_TOP, seg, piv);
      P.add(box(0.1, 0.34, 0.11, 0.9), at(x, SHOULDER - 0.18, 0), S_SKIN, seg, piv);
    }
    P.add(box(0.12, 0.12, 0.12), at(x, SHOULDER - 0.38, 0.01), S_SKIN, seg, piv);
  }
  extrasOf(P, b, { tw, td, shX, hw, hh, hd, hy, headTop, headP, armP, torsoP });
  return P.geometry();
}

function hairOf(P: Parts, b: Build, hw: number, hh: number, hd: number, hy: number, top: number, headP: [number, number, number]): void {
  const hs = b.head, H = G_HEAD;
  /** the usual short hair: a cap over the top and the back */
  const cap = (lift = 0) => {
    P.add(bevel(hw + 0.04, 0.17 * hs, hd + 0.04, 0.06 * hs), at(0, top - 0.05 * hs + lift, 0), S_HAIR, H, headP);
    P.add(box(hw + 0.02, hh * 0.62, 0.08), at(0, hy + hh * 0.12, -hd / 2 - 0.02), S_HAIR, H, headP);
  };
  switch (b.hair) {
    case 'pony':
      cap();
      P.add(box(0.07, 0.07, 0.07), at(0, top - 0.06, -hd / 2 - 0.06), S_ACC, H, headP, 0xf2735e);
      P.add(box(0.13, 0.3, 0.12, 0.5), at(0, top - 0.2, -hd / 2 - 0.16, -0.7), S_HAIR, H, headP);
      break;
    case 'beanie':
      // (grey hair round the sides and back, the beanie over it)
      P.add(box(hw + 0.03, hh * 0.45, hd * 0.75), at(0, hy - 0.01, -0.06), S_HAIR, H, headP);
      P.add(bevel(hw + 0.06, 0.24, hd + 0.06, 0.07), at(0, top - 0.02, 0), S_ACC, H, headP);
      P.add(box(hw + 0.08, 0.07, hd + 0.08), at(0, top - 0.12, 0), S_ACC, H, headP);
      break;
    case 'afro':
      P.add(ball(0.37 * hs, 1), at(0, top - 0.04, -0.07, 0, 0, 0, 1.05, 0.9, 0.95), S_HAIR, H, headP);
      break;
    case 'short':
      cap();
      P.add(box(0.12, 0.06, 0.08), at(0.06, top - 0.02, hd / 2 - 0.05, 0, 0.3, 0.2), S_HAIR, H, headP);
      break;
    case 'messy':
      cap();
      P.add(cyl(0, 0.07, 0.12, 4), at(-0.04, top + 0.05, 0.02, 0.3, 0, 0.3), S_HAIR, H, headP);
      P.add(cyl(0, 0.06, 0.1, 4), at(0.08, top + 0.03, -0.06, -0.3, 0, -0.4), S_HAIR, H, headP);
      break;
    case 'bun':
      P.add(bevel(hw + 0.05, hh * 0.5, hd + 0.04, 0.07), at(0, top - hh * 0.18, -0.02), S_HAIR, H, headP);
      P.add(ball(0.1 * hs), at(0, top + 0.02, -hd / 2 + 0.02), S_HAIR, H, headP);
      break;
    case 'straw':
    case 'sombrero': {
      const big = b.hair === 'sombrero';
      cap(-0.03);
      const r = big ? 0.42 : 0.33, straw = 0xe8cf8e;
      P.add(cyl(r, r, 0.03, 8), at(0, top + 0.0, -0.01, 0.08, Math.PI / 8, 0), S_FIX, H, headP, straw);
      P.add(cyl(hw * 0.52, hw * 0.6, big ? 0.2 : 0.16, 8), at(0, top + (big ? 0.11 : 0.09), -0.01, 0.08, Math.PI / 8, 0), S_FIX, H, headP, straw);
      P.add(cyl(hw * 0.6 + 0.005, hw * 0.61 + 0.005, 0.04, 8), at(0, top + 0.035, -0.01, 0.08, Math.PI / 8, 0), S_FIX, H, headP, big ? 0x7a3a2a : 0x3a3448);
      break;
    }
    case 'bob':
      P.add(bevel(hw + 0.08, hh * 0.9, hd + 0.05, 0.08), at(0, hy + hh * 0.08, -0.05), S_HAIR, H, headP);
      P.add(box(hw * 0.86, 0.09, 0.06), at(0, top - 0.06, hd / 2 - 0.01), S_HAIR, H, headP);
      break;
    case 'braid':
      cap();
      for (let i = 0; i < 3; i++) P.add(ball(0.07 - i * 0.008), at(-0.12, hy - 0.1 - i * 0.12, -hd / 2 - 0.03), S_HAIR, H, headP);
      break;
    case 'beard':
      cap();
      // (a short beard round the jaw, from ear to ear)
      P.add(box(hw + 0.01, 0.16, hd * 0.6), at(0, hy - hh / 2 + 0.06, hd * 0.22), S_HAIR, H, headP);
      break;
    case 'pigtails':
      cap();
      for (const s of [-1, 1]) {
        P.add(ball(0.08), at(s * (hw / 2 + 0.06), hy + 0.02, -0.06), S_HAIR, H, headP);
        P.add(box(0.05, 0.05, 0.05), at(s * (hw / 2 + 0.01), hy + 0.06, -0.06), S_ACC, H, headP);
      }
      break;
  }
}

interface Frame { tw: number; td: number; shX: number; hw: number; hh: number; hd: number; hy: number; headTop: number; headP: [number, number, number]; armP: (s: number) => [number, number, number]; torsoP: [number, number, number] }
function extrasOf(P: Parts, b: Build, f: Frame): void {
  const { tw, td, shX, hw, hh, hd, hy, headTop, headP, armP, torsoP } = f;
  const handY = SHOULDER - 0.38;
  for (const e of b.extras) switch (e) {
    case 'watch':
      P.add(box(0.12, 0.05, 0.13), at(shX, handY + 0.08, 0), S_ACC, G_ARM_L, armP(1));
      break;
    case 'greyBeard':
      P.add(bevel(hw * 0.86, 0.22, 0.14, 0.05), at(0, hy - hh / 2 + 0.06, hd / 2 - 0.02), S_HAIR, G_HEAD, headP);
      break;
    case 'moustache':
      P.add(box(0.16, 0.04, 0.04), at(0, hy - 0.055, hd / 2 + 0.01), S_HAIR, G_HEAD, headP);
      break;
    case 'tote':
      // (on the left shoulder: strap down the front and back, the bag at the hip)
      P.add(box(0.04, 0.42, td + 0.06), at(tw / 2 - 0.02, HIP + 0.3, 0), S_ACC, G_TORSO, torsoP);
      P.add(box(0.08, 0.28, 0.3), at(tw / 2 + 0.06, HIP + 0.02, 0), S_ACC, G_TORSO, torsoP);
      break;
    case 'headphones':
      P.add(box(hw + 0.08, 0.04, 0.07), at(0, headTop + 0.01, 0), S_ACC, G_HEAD, headP);
      for (const s of [-1, 1]) P.add(box(0.07, 0.15, 0.15), at(s * (hw / 2 + 0.03), hy + 0.01, 0), S_ACC, G_HEAD, headP);
      break;
    case 'basket': {
      const x = -shX, y = handY - 0.14, wick = 0xc8924a;
      P.add(box(0.22, 0.16, 0.3, 0.85), at(x, y, 0.02), S_FIX, G_ARM_R, armP(-1), wick);
      P.add(box(0.03, 0.18, 0.03), at(x, y + 0.14, -0.12), S_FIX, G_ARM_R, armP(-1), 0xa87436);
      P.add(box(0.03, 0.18, 0.03), at(x, y + 0.14, 0.16), S_FIX, G_ARM_R, armP(-1), 0xa87436);
      P.add(box(0.03, 0.03, 0.3), at(x, y + 0.22, 0.02), S_FIX, G_ARM_R, armP(-1), 0xa87436);
      break;
    }
    case 'camera':
      P.add(box(0.16, 0.11, 0.08), at(-shX + 0.04, handY + 0.02, 0.1), S_FIX, G_ARM_R, armP(-1), 0x34343c);
      P.add(box(0.07, 0.07, 0.06), at(-shX + 0.04, handY + 0.02, 0.16), S_FIX, G_ARM_R, armP(-1), 0x60606a);
      break;
    case 'hawaii':
      // (leaf prints on the shirt, front and back)
      for (const [x, y] of [[-0.12, 0.34], [0.1, 0.2], [0.13, 0.4], [-0.08, 0.12]] as const) {
        P.add(hex(0.06), at(x, HIP + y, td / 2 + 0.002), S_ACC, G_TORSO, torsoP, 0xffffff, false);
        P.add(hex(0.06), at(-x, HIP + y, -td / 2 - 0.002, 0, Math.PI, 0), S_ACC, G_TORSO, torsoP, 0xffffff, false);
      }
      break;
    case 'badge':
      P.add(quad(0.07, 0.09), at(0.1, HIP + 0.36, td / 2 + 0.003), S_FIX, G_TORSO, torsoP, 0xfbfbf6, false);
      break;
    case 'backpack':
      P.add(bevel(tw * 0.85, 0.38, 0.18, 0.05), at(0, HIP + 0.24, -td / 2 - 0.08), S_ACC, G_TORSO, torsoP);
      for (const s of [-1, 1]) P.add(box(0.05, 0.38, 0.02), at(s * tw * 0.3, HIP + 0.27, td / 2 + 0.01), S_ACC, G_TORSO, torsoP);
      break;
    case 'apron':
      P.add(box(tw * 0.8, 0.36, 0.02), at(0, HIP + 0.24, td / 2 + 0.012), S_ACC, G_TORSO, torsoP);
      P.add(box(tw * 0.85, 0.3, 0.02, 1.05), at(0, HIP - 0.08, td / 2 + 0.03), S_ACC, G_TORSO, torsoP);
      break;
    case 'pot': {
      // (held out with both hands: hangs off the right arm, centred, the left arm keeps the same pose)
      const y = handY + 0.02, z = 0.12;
      P.add(cyl(0.13, 0.1, 0.18, 6), at(0, y, z), S_FIX, G_ARM_R, armP(-1), 0xd0703e);
      P.add(ball(0.15), at(0, y + 0.17, z, 0, 0, 0, 1, 0.8, 1), S_FIX, G_ARM_R, armP(-1), 0x5fae4a);
      break;
    }
    case 'balloon': {
      const x = -shX, y = handY;
      P.add(box(0.012, 0.95, 0.012), at(x, y + 0.5, 0.02), S_FIX, G_ARM_R, armP(-1), 0xf3ead8, false);
      P.add(ball(0.2), at(x, y + 1.1, 0.02, 0, 0, 0, 1, 1.15, 1), S_ACC, G_ARM_R, armP(-1));
      break;
    }
    case 'visor':
      P.add(box(hw + 0.06, 0.05, hd + 0.04), at(0, headTop - 0.07, 0), S_ACC, G_HEAD, headP);
      P.add(box(hw * 0.8, 0.025, 0.18), at(0, headTop - 0.08, hd / 2 + 0.08, -0.15), S_ACC, G_HEAD, headP);
      break;
  }
}

/** One figure for every kind far off (~100 tris): no face, no extras; the palette still tells them apart. */
function buildFar(): THREE.BufferGeometry {
  const P = new Parts(HIP);
  const headP: [number, number, number] = [0, NECK, 0], torsoP: [number, number, number] = [0, HIP, 0];
  P.add(box(0.5, 0.47, 0.44), at(0, NECK + 0.215, 0), S_SKIN, G_HEAD, headP);
  P.add(box(0.54, 0.16, 0.47), at(0, NECK + 0.42, -0.02), S_HAIR, G_HEAD, headP);
  P.add(box(0.42, 0.46, 0.27), at(0, HIP + 0.26, 0), S_TOP, G_TORSO, torsoP);
  P.add(box(0.4, 0.18, 0.25), at(0, HIP + 0.02, 0), S_BOT, G_TORSO, torsoP);
  for (const s of [-1, 1]) {
    const lp: [number, number, number] = [s * LEG_X, HIP, 0], ap: [number, number, number] = [s * 0.255, SHOULDER, 0];
    P.add(box(0.15, HIP - SHOE_H, 0.16), at(s * LEG_X, SHOE_H + (HIP - SHOE_H) / 2, 0), S_BOT, s > 0 ? G_LEG_L : G_LEG_R, lp);
    P.add(box(0.17, SHOE_H, 0.26), at(s * LEG_X, SHOE_H / 2, 0.04), S_SHOE, s > 0 ? G_LEG_L : G_LEG_R, lp);
    P.add(box(0.12, 0.44, 0.12), at(s * 0.255, SHOULDER - 0.2, 0), S_TOP, s > 0 ? G_ARM_L : G_ARM_R, ap);
  }
  return P.geometry();
}

// ───────────────────────────── materials ─────────────────────────────

/** The limb transform and the palette, shared by the toon material and the ink hull. */
const GLSL = /* glsl */ `
attribute vec2 aPart; attribute vec4 aPivot; attribute vec3 aInk;
attribute vec4 aLimbs; attribute vec4 aPose; attribute vec3 aPal0; attribute vec3 aPal1;
mat3 wRx(float a){ float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 wRy(float a){ float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 wRz(float a){ float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
void walkXf(out mat3 W, out vec3 T){
  float seg = aPart.y; vec3 P = aPivot.xyz;
  mat3 R = mat3(1.);
  if (seg > 3.5) R = wRx(seg < 4.5 ? aLimbs.x : aLimbs.y);
  else if (seg > 2.5) R = wRz(-aPose.y) * wRx(aLimbs.w);
  else if (seg > 1.5) R = wRz(aPose.x) * wRx(aLimbs.z);
  else if (seg > 0.5) R = wRy(aPose.w);
  W = R; T = P - R * P;
  if (seg < 3.5) { vec3 H = vec3(0., aPivot.w, 0.); mat3 L = wRx(aPose.z); T = H + L * (T - H); W = L * W; }
}
vec3 wUnpack(float f){ float r = floor(f / 65536.); float g = floor((f - r * 65536.) / 256.); return pow(vec3(r, g, f - r * 65536. - g * 256.) / 255., vec3(2.2)); }
vec3 wPal(){
  float s = aPart.x;
  if (s < 0.5) return vec3(1.);
  if (s < 1.5) return wUnpack(aPal0.x);
  if (s < 2.5) return wUnpack(aPal0.y);
  if (s < 3.5) return wUnpack(aPal0.z);
  if (s < 4.5) return wUnpack(aPal1.x);
  if (s < 5.5) return wUnpack(aPal1.y);
  return wUnpack(aPal1.z);
}
`;

let toonMat: THREE.MeshToonMaterial | null = null;
function bodyMaterial(): THREE.MeshToonMaterial {
  if (toonMat) return toonMat;
  toonMat = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: RAMP_TOON3D });
  toonMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + GLSL)
      // (the vertex colours are sRGB like the palette)
      .replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = pow(vColor.rgb, vec3(2.2)) * wPal();')
      .replace('#include <beginnormal_vertex>', 'mat3 wW; vec3 wT; walkXf(wW, wT);\n vec3 objectNormal = wW * vec3(normal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = wW * vec3(position) + wT;');
  };
  toonMat.customProgramCacheKey = () => 'walker';
  return toonMat;
}
let inkMat: THREE.ShaderMaterial | null = null;
/** The customers' line colour (looks.ts PEOPLE_INK, warm dark brown), a little wider (0.012 at 7 m, grows to 21 m): the townsfolk are seen from further off. */
function hullMaterial(): THREE.ShaderMaterial {
  if (inkMat) return inkMat;
  inkMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { c: { value: new THREE.Color(0x4a2c20) }, w: { value: 0.012 }, g: { value: 3 } }]),
    vertexShader: `uniform float w; uniform float g;
      #include <fog_pars_vertex>
      ${GLSL}
      void main(){
        mat3 W; vec3 T; walkXf(W, T);
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(W * position + T, 1.);
        vec3 n = dot(aInk, aInk) > 0. ? normalize(normalMatrix * mat3(instanceMatrix) * (W * aInk)) : vec3(0.);
        mv.xyz += n * w * clamp(-mv.z / 7., 1., g);
        gl_Position = projectionMatrix * mv;
        vec4 mvPosition = mv;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 c;
      #include <fog_pars_fragment>
      void main(){ gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    side: THREE.BackSide,
    fog: true,
  });
  return inkMat;
}

// ───────────────────────────── poses ─────────────────────────────

/** Where and how one figure stands this frame. */
export interface WalkerPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** size (the kind's build × a little per person) */
  s: number;
  /** a tumble: the whole figure turned (else upright, yaw) */
  q: THREE.Quaternion | null;
  legL: number;
  legR: number;
  armL: number;
  armR: number;
  /** arms out to the side (+ = away from the body) */
  rollL: number;
  rollR: number;
  lean: number;
  head: number;
}
export const newPose = (): WalkerPose => ({ x: 0, y: 0, z: 0, yaw: 0, s: 1, q: null, legL: 0, legR: 0, armL: 0, armR: 0, rollL: 0, rollR: 0, lean: 0, head: 0 });

export type Act = 'walk' | 'idle' | 'wave' | 'photo' | 'sit' | 'dodge' | 'tumble' | 'chat' | 'window';
export const ACTS: Act[] = ['walk', 'idle', 'wave', 'photo', 'chat', 'window', 'sit', 'dodge', 'tumble'];
/** Sets the limbs for what the figure is doing: `phase` = its stride cycle (rad), `t` = its own clock (s). */
export function poseLimbs(p: WalkerPose, k: WalkerKind, act: Act, phase: number, t: number): void {
  const g = k.gait, sw = Math.sin(phase);
  p.rollL = p.rollR = 0.06;
  p.head = 0;
  p.q = null;
  const holdR = (fallback: number) => (g.hold !== undefined ? g.hold : fallback);
  const holdL = (fallback: number) => (g.both && g.hold !== undefined ? g.hold : fallback);
  switch (act) {
    case 'walk':
      p.legL = -sw * g.leg;
      p.legR = sw * g.leg;
      p.armL = holdL(g.armBias + sw * g.arm);
      p.armR = holdR(g.armBias - sw * g.arm);
      p.lean = g.lean;
      if (g.nod) p.head = Math.sin(t * 2.2) * 0.12;
      break;
    case 'idle':
    case 'window':
      p.legL = p.legR = 0;
      p.armL = holdL(act === 'window' ? 0.25 : 0.02 * Math.sin(t * 1.6));
      p.armR = holdR(act === 'window' ? 0.25 : 0.02 * Math.sin(t * 1.6 + 1));
      p.lean = act === 'window' ? 0.08 : 0;
      p.head = Math.sin(t * 0.7) * (act === 'window' ? 0.35 : 0.25);
      if (g.nod) p.head += Math.sin(t * 8) * 0.06;
      break;
    case 'wave':
    case 'chat':
      p.legL = p.legR = 0;
      p.armL = holdL(0);
      if (act === 'wave' && g.hold === undefined) {
        p.armR = -2.75;
        p.rollR = 0.25 + Math.sin(t * 11) * 0.35;
      } else p.armR = holdR(-0.55 + Math.sin(t * 3.1) * 0.35);
      p.lean = -0.03;
      p.head = Math.sin(t * 1.9) * 0.12;
      break;
    case 'photo':
      p.legL = p.legR = 0;
      p.armL = p.armR = -1.5;
      p.rollL = p.rollR = -0.32;
      p.lean = -0.08;
      p.head = 0;
      break;
    case 'sit':
      p.legL = p.legR = -1.45;
      p.armL = holdL(-0.35);
      p.armR = holdR(-0.35);
      p.lean = -0.05;
      p.head = Math.sin(t * 0.5) * 0.3;
      break;
    case 'dodge':
      p.legL = -0.5;
      p.legR = 0.35;
      p.armL = p.armR = -2.5;
      p.rollL = p.rollR = 0.6;
      p.lean = -0.15;
      break;
    case 'tumble':
      p.legL = Math.sin(t * 17) * 0.8;
      p.legR = -Math.sin(t * 17) * 0.8;
      p.armL = -2.4 + Math.sin(t * 14) * 0.6;
      p.armR = -2.4 - Math.sin(t * 14) * 0.6;
      p.rollL = p.rollR = 0.7;
      p.lean = 0;
      break;
  }
}

// ───────────────────────────── drawing ─────────────────────────────

/** Packs a colour as 0xRRGGBB in a float (exact up to 2^24). */
const pack = (hex: number) => hex & 0xffffff;
interface Batch {
  mesh: THREE.InstancedMesh;
  hull: THREE.InstancedMesh | null;
  limbs: THREE.InstancedBufferAttribute;
  pose: THREE.InstancedBufferAttribute;
  pal0: THREE.InstancedBufferAttribute;
  pal1: THREE.InstancedBufferAttribute;
  n: number;
}
/** Draws a crowd: one batch per kind near (with ink) and one for everyone far. Call begin(), add() each, end(). */
export class WalkerDraw {
  readonly near: Batch[];
  readonly far: Batch;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private sc = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  constructor(parent: THREE.Object3D, max: number) {
    this.near = WALKER_KINDS.map((k) => this.batch(parent, buildNear(k.build), max, true));
    this.far = this.batch(parent, buildFar(), max, false);
  }
  private batch(parent: THREE.Object3D, geo: THREE.BufferGeometry, max: number, ink: boolean): Batch {
    const attr = (name: string, size: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    };
    const b: Batch = { mesh: new THREE.InstancedMesh(geo, bodyMaterial(), max), hull: null, limbs: attr('aLimbs', 4), pose: attr('aPose', 4), pal0: attr('aPal0', 3), pal1: attr('aPal1', 3), n: 0 };
    const prep = (m: THREE.InstancedMesh) => {
      m.count = 0;
      m.visible = false;
      m.frustumCulled = false;
      m.userData.noLooks = true;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      parent.add(m);
    };
    prep(b.mesh);
    b.mesh.receiveShadow = true;
    if (ink) {
      const h = new THREE.InstancedMesh(geo, hullMaterial(), max);
      h.instanceMatrix = b.mesh.instanceMatrix;
      prep(h);
      b.hull = h;
    }
    return b;
  }
  begin(): void {
    for (const b of this.near) b.n = 0;
    this.far.n = 0;
  }
  add(kind: number, far: boolean, p: WalkerPose, pal: Palette): void {
    const b = far ? this.far : this.near[kind];
    if (b.n >= b.mesh.instanceMatrix.count) return;
    const i = b.n++;
    if (p.q) this.q.copy(p.q);
    else this.q.setFromAxisAngle(this.up, p.yaw);
    this.m.compose(this.v.set(p.x, p.y, p.z), this.q, this.sc.setScalar(p.s));
    b.mesh.setMatrixAt(i, this.m);
    b.limbs.setXYZW(i, p.legL, p.legR, p.armL, p.armR);
    b.pose.setXYZW(i, p.rollL, p.rollR, p.lean, p.head);
    b.pal0.setXYZ(i, pack(pal[0]), pack(pal[1]), pack(pal[2]));
    b.pal1.setXYZ(i, pack(pal[3]), pack(pal[4]), pack(pal[5]));
  }
  end(): void {
    for (const b of [...this.near, this.far]) {
      b.mesh.count = b.n;
      b.mesh.visible = b.n > 0;
      if (b.hull) (b.hull.count = b.n), (b.hull.visible = b.n > 0);
      if (!b.n) continue;
      for (const a of [b.mesh.instanceMatrix, b.limbs, b.pose, b.pal0, b.pal1]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, b.n * a.itemSize);
        a.needsUpdate = true;
      }
    }
  }
  /** Triangles of each kind's near figure and of the far one (vitrina/report). */
  tris(): { near: number[]; far: number } {
    const t = (g: THREE.BufferGeometry) => g.getAttribute('position').count / 3;
    return { near: this.near.map((b) => t(b.mesh.geometry)), far: t(this.far.mesh.geometry) };
  }
}
