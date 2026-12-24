// Business identity, second pass (user 2026-12-20, "termina la identidad"): what stands in front of each shop by its
// family (a café's little tables, a fruit shop's crates, a tyre shop's stack of tyres, a boutique's mannequin…) and the
// civic places' own buildings (a church with its bell tower, a town hall with an arcade and a clock, a market with
// striped canopies…). Everything is baked into the tile's one mesh through a Kit (0 new draw calls), no colliders:
// the pieces stay within ~2 m of the facade, under the awning, off where the van stops.
import * as THREE from 'three';
import type { Biz } from '../sim/business.ts';
import { Kit } from './landmarks.ts';

const WOOD = 0xb07a4a, WOOD_D = 0x7d5233, METAL = 0x5a5f6e, LEAF = 0x5fb55a, LEAF_D = 0x3f8a3c, POT = 0xd9805a, CREAM = 0xfff6e4;
const FRUIT = [0xff6a3d, 0xffc93d, 0x8fd14f, 0xe8334a, 0xffa53d];
const FLOWERS = [0xff7aa8, 0xffd34d, 0xff9a5a, 0xf2f2ff, 0xc792ea, 0xff5d6c];

/** A seeded stream per shop. */
/** A triangular prism (a gable): base 1.732 wide at y −0.5, apex at y 1, `depth` along z. */
const prism = (depth: number) => new THREE.CylinderGeometry(1, 1, depth, 3).rotateX(-Math.PI / 2);
const rr = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---- small pieces (local frame: the facade's foot at z = 0, +z out to the street) ------------------------------

function planter(k: Kit, x: number, z: number, s = 1, flowers?: number[]) {
  k.cyl(POT, 0.38 * s, 0.3 * s, 0.6 * s, x, 0, z, 8);
  k.ball(LEAF, 0.42 * s, x, 0.85 * s, z, 1, 0.9, 1);
  if (flowers) for (let i = 0; i < 3; i++) k.ball(flowers[i % flowers.length], 0.14 * s, x + Math.cos(i * 2.1) * 0.25 * s, 1.1 * s, z + Math.sin(i * 2.1) * 0.25 * s);
}
function table(k: Kit, x: number, z: number, top: number, chair: number, parasol?: number) {
  k.cyl(METAL, 0.05, 0.05, 0.72, x, 0, z, 6);
  k.cyl(top, 0.42, 0.42, 0.06, x, 0.72, z, 10);
  for (const sx of [-1, 1]) {
    k.box(chair, 0.42, 0.06, 0.42, x + sx * 0.72, 0.45, z);
    k.box(chair, 0.06, 0.45, 0.42, x + sx * 0.93, 0.7, z);
    for (const lz of [-0.17, 0.17]) k.box(METAL, 0.04, 0.45, 0.04, x + sx * 0.72, 0.22, z + lz);
  }
  if (parasol !== undefined) {
    k.cyl(CREAM, 0.03, 0.03, 2.2, x, 0.78, z, 5);
    k.geo(new THREE.ConeGeometry(1.25, 0.5, 8).translate(0, 0.25, 0), parasol, x, 2.6, z);
  }
}
/** A chalk menu board on its A-frame. */
function aBoard(k: Kit, x: number, z: number, frame: number) {
  for (const s of [-1, 1]) {
    k.box(frame, 0.62, 0.95, 0.05, x, 0.5, z + s * 0.18, 0, s * 0.2);
    k.box(0x2f3a3a, 0.5, 0.75, 0.06, x, 0.52, z + s * 0.2, 0, s * 0.2);
  }
}
function crate(k: Kit, x: number, y: number, z: number, fill: number[] | null, rnd: () => number) {
  k.box(WOOD, 0.8, 0.4, 0.55, x, y + 0.2, z);
  k.box(WOOD_D, 0.82, 0.06, 0.57, x, y + 0.3, z);
  if (fill) for (let i = 0; i < 5; i++) k.ball(fill[Math.floor(rnd() * fill.length)], 0.13, x - 0.28 + (i % 3) * 0.28, y + 0.44, z + (i < 3 ? -0.1 : 0.12));
}
function cooler(k: Kit, x: number, z: number, c: number) {
  k.box(c, 0.85, 1.75, 0.7, x, 0.88, z);
  k.box(0xbfe3f2, 0.65, 1.2, 0.04, x, 1.0, z + 0.36);
  for (let i = 0; i < 3; i++) k.box(0xfff6e4, 0.6, 0.04, 0.02, x, 0.6 + i * 0.35, z + 0.38);
  k.box(0xfff6e4, 0.7, 0.22, 0.04, x, 1.6, z + 0.36);
}
function tires(k: Kit, x: number, z: number, n: number) {
  for (let i = 0; i < n; i++) k.torus(0x2a2a33, 0.36, 0.16, x, 0.16 + i * 0.3, z, Math.PI / 2, 0, 0, Math.PI * 2, 10);
}
function drum(k: Kit, x: number, z: number, c: number) {
  k.cyl(c, 0.32, 0.32, 0.95, x, 0, z, 10);
  k.torus(0x00000, 0.32, 0.03, x, 0.3, z, Math.PI / 2, 0, 0, Math.PI * 2, 10);
  k.torus(0x000000, 0.32, 0.03, x, 0.65, z, Math.PI / 2, 0, 0, Math.PI * 2, 10);
}
function mannequin(k: Kit, x: number, z: number, dress: number) {
  k.cyl(METAL, 0.22, 0.26, 0.05, x, 0, z, 8);
  k.cyl(METAL, 0.03, 0.03, 0.8, x, 0.05, z, 5);
  k.geo(new THREE.ConeGeometry(0.34, 0.9, 8).translate(0, 0.45, 0), dress, x, 0.55, z);
  k.cyl(0xf3e2cc, 0.16, 0.2, 0.5, x, 1.3, z, 8);
  k.ball(0xf3e2cc, 0.13, x, 1.95, z);
}
function bench(k: Kit, x: number, z: number, c: number, ry = 0) {
  k.box(c, 1.6, 0.08, 0.45, x, 0.46, z, ry);
  k.box(c, 1.6, 0.4, 0.06, x - Math.sin(ry) * 0.22, 0.75, z - Math.cos(ry) * 0.22, ry);
  for (const s of [-0.65, 0.65]) k.box(METAL, 0.06, 0.46, 0.4, x + Math.cos(ry) * s, 0.23, z - Math.sin(ry) * s, ry);
}
function banner(k: Kit, x: number, y: number, c: number, c2: number) {
  k.box(METAL, 0.06, 0.06, 0.9, x, y, 0.45);
  k.box(c, 0.9, 2.2, 0.05, x, y - 1.15, 0.85);
  k.box(c2, 0.9, 0.3, 0.06, x, y - 0.5, 0.86);
}

// ---- shops by family -------------------------------------------------------------------------------------------

const FAMILY: Record<string, string> = {
  cup: 'cafe', cake: 'cafe', bread: 'cafe', cone: 'icecream', taco: 'eat', pizza: 'eat', burger: 'eat', pot: 'eat', chicken: 'eat',
  fish: 'fish', box: 'grocer', bottle: 'cooler', cross: 'health', tooth: 'health', glasses: 'health', tire: 'garage',
  wrench: 'garage', key: 'garage', tank: 'garage', bucket: 'hardware', drop: 'water', shoe: 'fashion', shirt: 'fashion',
  diamond: 'fashion', clock: 'fashion', spool: 'fashion', scissors: 'beauty', pole: 'beauty', screen: 'tech', gamepad: 'tech',
  camera: 'tech', bulb: 'tech', film: 'tech', guitar: 'tech', book: 'paper', pencil: 'paper', paw: 'pets', flower: 'garden',
  tree: 'garden', sofa: 'home', bed: 'home', ball: 'sport', star: 'sport', anchor: 'fish',
};

/** What stands in front of a shop (w wide): along the window (x from -0.38 w to 0.18 w) and in the corners. */
export function shopDress(k: Kit, biz: Biz, w: number, seed: number) {
  const rnd = rr(Math.abs(seed) % 2147483646 + 1), a = biz.accent, m = biz.main;
  const L = -w / 2 + 1, R = w / 2 - 0.9, W0 = -0.36 * w, W1 = 0.16 * w;
  switch (FAMILY[biz.icon] ?? '') {
    case 'cafe':
      // (out past the awning: their parasols went through it)
      for (let x = W0 + 1; x < W1 - 0.6; x += 2.6) table(k, x, 2.1, CREAM, a, rnd() < 0.6 ? a : undefined);
      aBoard(k, R - 0.3, 1.4, WOOD);
      planter(k, L, 0.6, 1, FLOWERS);
      break;
    case 'icecream': {
      // a little cart with a striped umbrella, a bench
      const x = W0 + 1.5, cz = 2.1;
      k.box(CREAM, 1.5, 0.85, 0.8, x, 0.65, cz);
      k.box(a, 1.52, 0.2, 0.82, x, 0.4, cz);
      for (const s of [-0.55, 0.55]) k.torus(0x2a2a33, 0.2, 0.06, x + s, 0.22, cz + 0.42, 0, 0, 0, Math.PI * 2, 8);
      k.cyl(CREAM, 0.03, 0.03, 1.5, x, 1.05, cz, 5);
      for (let i = 0; i < 8; i++) k.geo(new THREE.ConeGeometry(1.0, 0.45, 8, 1, false, (i / 8) * Math.PI * 2, Math.PI / 4).translate(0, 0.22, 0), i % 2 ? CREAM : a, x, 2.45, cz);
      bench(k, W1 - 1, 1.2, a);
      planter(k, R, 0.6, 1, FLOWERS);
      break;
    }
    case 'eat': {
      // the red plastic tables of every taquería, a menu board
      const red = biz.icon === 'pizza' ? 0x2f8a4a : 0xd9452b;
      for (let x = W0 + 1; x < W1 - 0.6; x += 2.7) table(k, x, 1.3, red, red);
      aBoard(k, R - 0.3, 1.4, a);
      planter(k, L, 0.6);
      break;
    }
    case 'fish':
      for (let i = 0; i < 3; i++) {
        const x = W0 + 0.6 + i * 1.0;
        k.box(0xf4f8fb, 0.85, 0.45, 0.6, x, 0.23, 1.2);
        k.box(0xd8eef7, 0.8, 0.06, 0.55, x, 0.47, 1.2);
        for (let f = 0; f < 2; f++) k.ball(0x6f9ab8, 0.14, x - 0.15 + f * 0.3, 0.55, 1.2, 2.2, 0.6, 0.8);
      }
      drum(k, W1 - 0.6, 1.1, 0x2f7fb8);
      k.cyl(0xc8a070, 0.04, 0.04, 2.2, R, 0, 0.8, 5);
      k.torus(0xe8665c, 0.35, 0.08, R, 2.0, 0.8, 0, 0, 0, Math.PI * 2, 10); // a life ring on a post
      break;
    case 'grocer':
      // stacked fruit crates on a low stand, a soda cooler at the door
      k.box(WOOD_D, 3.4, 0.5, 1.0, W0 + 1.9, 0.25, 1.0);
      for (let i = 0; i < 4; i++) crate(k, W0 + 0.6 + i * 0.86, 0.5, 1.0, FRUIT, rnd);
      for (let i = 0; i < 2; i++) crate(k, W0 + 1.0 + i * 0.86, 0.9, 0.85, FRUIT, rnd);
      cooler(k, W1 - 0.6, 0.6, 0xd9302a);
      break;
    case 'cooler':
      cooler(k, W0 + 0.6, 0.6, a);
      for (let i = 0; i < 3; i++) crate(k, W0 + 1.7 + (i % 2) * 0.86, Math.floor(i / 2) * 0.4, 1.0, [0x4f9a3c, 0x8a5a2a, 0xf2f2ff], rnd);
      planter(k, R, 0.6);
      break;
    case 'health':
      planter(k, W0 + 0.3, 0.7, 1.1);
      planter(k, W1 - 0.3, 0.7, 1.1);
      // a lit cross on an arm by the door
      k.box(METAL, 0.08, 0.08, 1.0, R - 1.5, 3.6, 0.5);
      k.box(a, 0.3, 1.2, 0.3, R - 1.5, 3.6, 1.05);
      k.box(a, 1.2, 0.3, 0.3, R - 1.5, 3.6, 1.05);
      bench(k, (W0 + W1) / 2, 1.3, 0x8a9ab0);
      break;
    case 'garage':
      tires(k, W0 + 0.6, 1.1, 5);
      tires(k, W0 + 1.5, 1.2, 3);
      drum(k, W0 + 2.5, 1.0, a);
      drum(k, W0 + 3.2, 1.2, 0x3a5a8a);
      k.box(0xd9302a, 0.8, 0.45, 0.4, W1 - 0.5, 0.23, 1.0); // a toolbox
      k.box(0xaa2420, 0.82, 0.08, 0.42, W1 - 0.5, 0.48, 1.0);
      break;
    case 'hardware':
      for (let i = 0; i < 4; i++) k.cyl([0xffc93d, 0x2f7fb8, 0xe8665c, 0x8fd14f][i], 0.24, 0.2, 0.42, W0 + 0.5 + i * 0.6, 0, 1.1, 8);
      k.box(WOOD, 0.1, 1.9, 0.1, W1 - 1.2, 0.95, 1.2); // ladder
      k.box(WOOD, 0.1, 1.9, 0.1, W1 - 0.6, 0.95, 1.2);
      for (let i = 0; i < 5; i++) k.box(WOOD, 0.6, 0.06, 0.06, W1 - 0.9, 0.3 + i * 0.36, 1.2);
      planter(k, R, 0.6);
      break;
    case 'water':
      // blue jugs stacked on a dolly
      for (let i = 0; i < 6; i++) k.cyl(0x6fbde0, 0.22, 0.22, 0.48, W0 + 0.5 + (i % 3) * 0.5, Math.floor(i / 3) * 0.5, 1.1, 8);
      for (let i = 0; i < 3; i++) k.cyl(0x6fbde0, 0.08, 0.1, 0.12, W0 + 0.5 + i * 0.5, 0.98, 1.1, 6);
      drum(k, W1 - 0.6, 1.0, a);
      break;
    case 'fashion':
      mannequin(k, W0 + 0.6, 0.8, a);
      mannequin(k, W0 + 1.7, 0.9, m === 0xffffff ? a : new THREE.Color(m).multiplyScalar(0.75).getHex());
      // a rail of clothes
      k.box(METAL, 1.6, 0.05, 0.05, W1 - 1.2, 1.6, 1.1);
      for (const s of [-0.8, 0.8]) k.box(METAL, 0.05, 1.6, 0.05, W1 - 1.2 + s, 0.8, 1.1);
      for (let i = 0; i < 6; i++) k.box(FLOWERS[i % FLOWERS.length], 0.06, 0.8, 0.5, W1 - 1.85 + i * 0.26, 1.15, 1.1);
      planter(k, R, 0.6, 1, FLOWERS);
      break;
    case 'beauty':
      if (biz.icon === 'pole') {
        // the barber's pole: a white tube, a red stripe winding round it, a cap
        k.cyl(0xfbfbf6, 0.16, 0.16, 1.4, R - 1.2, 1.2, 0.35, 10);
        for (let i = 0; i < 6; i++) k.box(0xd9302a, 0.34, 0.1, 0.34, R - 1.2, 1.32 + i * 0.22, 0.35, i * 0.5, 0.35);
        k.ball(METAL, 0.2, R - 1.2, 2.65, 0.35);
      }
      bench(k, (W0 + W1) / 2, 1.3, a);
      planter(k, W0 + 0.3, 0.6, 1, FLOWERS);
      break;
    case 'tech':
      // a big poster stand and a bench
      k.box(METAL, 0.08, 2.0, 0.08, W0 + 0.4, 1.0, 1.0);
      k.box(METAL, 0.08, 2.0, 0.08, W0 + 1.8, 1.0, 1.0);
      k.box(0x2a2f44, 1.6, 1.1, 0.08, W0 + 1.1, 1.45, 1.0);
      k.box(a, 1.4, 0.9, 0.1, W0 + 1.1, 1.45, 1.03);
      bench(k, W1 - 1.2, 1.2, 0x8a9ab0);
      break;
    case 'paper':
      // a newspaper rack and a bench
      k.box(METAL, 1.4, 1.2, 0.5, W0 + 1, 0.6, 1.0);
      for (let i = 0; i < 3; i++) k.box([0xf2f2ee, 0xffe7a8, 0xdbe9f4][i], 1.2, 0.04, 0.35, W0 + 1, 0.4 + i * 0.35, 1.08, 0, -0.5);
      bench(k, W1 - 1.2, 1.2, a);
      break;
    case 'pets':
      // a dog house and a water bowl
      k.box(a, 1.1, 0.8, 1.0, W0 + 0.9, 0.4, 1.0);
      k.geo(prism(1.15), WOOD_D, W0 + 0.9, 0.8 + 0.2, 1.0, 0, 0, 0, 0.7, 0.4, 1);
      k.box(0x3a3040, 0.45, 0.5, 0.05, W0 + 0.9, 0.3, 1.52);
      k.cyl(0x2f7fb8, 0.22, 0.17, 0.12, W0 + 2.0, 0, 1.3, 10);
      planter(k, R, 0.6);
      break;
    case 'garden':
      // buckets of flowers on a stepped stand, potted trees
      for (let i = 0; i < 6; i++) {
        const x = W0 + 0.4 + (i % 3) * 0.7, y = i < 3 ? 0 : 0.4, z = i < 3 ? 1.3 : 0.8;
        if (i >= 3) k.box(WOOD, 0.7, 0.4, 0.5, x, 0.2, z);
        k.cyl(0x6a7f9a, 0.2, 0.16, 0.36, x, y, z, 8);
        for (let f = 0; f < 4; f++) k.ball(FLOWERS[(i + f) % FLOWERS.length], 0.12, x + Math.cos(f * 1.6) * 0.14, y + 0.48 + (f % 2) * 0.1, z + Math.sin(f * 1.6) * 0.14);
      }
      planter(k, W1 - 0.5, 0.8, 1.4);
      planter(k, R, 0.8, 1.4);
      break;
    case 'home': {
      // a sofa out on show, a floor lamp
      const x = W0 + 1.4;
      k.box(a, 2.0, 0.42, 0.85, x, 0.35, 1.1);
      k.box(a, 2.0, 0.55, 0.2, x, 0.8, 0.75);
      for (const s of [-1, 1]) k.box(new THREE.Color(a).multiplyScalar(0.85).getHex(), 0.22, 0.6, 0.85, x + s * 1.0, 0.45, 1.1);
      for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(WOOD_D, 0.08, 0.14, 0.08, x + s * 0.9, 0.07, 1.1 + t * 0.33);
      k.cyl(METAL, 0.04, 0.04, 1.6, W1 - 0.4, 0, 1.0, 5);
      k.geo(new THREE.CylinderGeometry(0.2, 0.32, 0.36, 10).translate(0, 0.18, 0), 0xfff0c4, W1 - 0.4, 1.55, 1.0);
      break;
    }
    case 'sport':
      banner(k, W0 + 0.6, 3.2, a, CREAM);
      banner(k, W1 - 0.6, 3.2, a, CREAM);
      bench(k, (W0 + W1) / 2, 1.2, a);
      break;
    default:
      planter(k, W0 + 0.3, 0.6, 1, FLOWERS);
      planter(k, W1 - 0.3, 0.6, 1, FLOWERS);
  }
}

// ---- civic buildings -------------------------------------------------------------------------------------------

/** A civic place's dress over its block (w × h × d, the facade at z = 0, the block behind it to z = -d; `top` = its
 *  roof's height over the facade's foot). */
export function civicDress(k: Kit, biz: Biz, w: number, top: number, d: number, seed: number) {
  const rnd = rr(Math.abs(seed) % 2147483646 + 1), a = biz.accent, m = biz.main;
  const trim = new THREE.Color(m).lerp(new THREE.Color(0xffffff), 0.5).getHex();
  switch (biz.civic) {
    case 'church': {
      // a gable over the middle of the front, a bell tower with a dome and a cross, an arched wooden door, a round
      // window, steps; a little atrium wall with two cypresses
      const gw = Math.min(10, w * 0.5);
      const gs = (gw * 0.38) / 1.5;
      k.geo(prism(0.8), m, 0, top + 0.5 * gs, -0.4, 0, 0, 0, gw / 1.732, gs, 1);
      k.box(trim, gw + 0.4, 0.3, 1.0, 0, top + 0.1, -0.3);
      const tx = w / 2 - 2.2, th = top + 7;
      k.box(m, 3.6, th, 3.6, tx, th / 2, -1.6);
      k.box(trim, 3.9, 0.35, 3.9, tx, th - 3.4, -1.6);
      k.box(trim, 3.9, 0.35, 3.9, tx, th, -1.6);
      for (const s of [-1, 1]) {
        k.box(0x3a3040, 1.1, 1.8, 0.1, tx, th - 1.7, -1.6 + s * 1.82); // the belfry's openings
        k.box(0x3a3040, 0.1, 1.8, 1.1, tx + s * 1.82, th - 1.7, -1.6);
      }
      k.ball(0xc8a040, 0.45, tx, th - 2.1, -1.6); // a bell
      k.geo(new THREE.SphereGeometry(1.7, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), a, tx, th + 0.15, -1.6);
      k.box(0xe8c860, 0.16, 1.4, 0.16, tx, th + 2.4, -1.6);
      k.box(0xe8c860, 0.8, 0.16, 0.16, tx, th + 2.6, -1.6);
      k.box(0xe8c860, 0.16, 1.4, 0.16, 0, top + 1.5 * gs + 0.6, -0.4);
      k.box(0xe8c860, 0.8, 0.16, 0.16, 0, top + 1.5 * gs + 0.8, -0.4);
      // the door: a dark arch in a stone frame
      k.box(trim, 3.4, 4.3, 0.3, 0, 2.15, 0.1);
      k.box(WOOD_D, 2.4, 3.0, 0.2, 0, 1.5, 0.22);
      k.geo(new THREE.CylinderGeometry(1.2, 1.2, 0.2, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), WOOD_D, 0, 3.0, 0.22);
      // the round window up in the gable (the sign hangs where it used to be)
      k.geo(new THREE.CylinderGeometry(gs * 0.42, gs * 0.42, 0.2, 14).rotateX(Math.PI / 2), trim, 0, top + gs * 0.45, 0.0);
      k.geo(new THREE.CylinderGeometry(gs * 0.3, gs * 0.3, 0.24, 14).rotateX(Math.PI / 2), a, 0, top + gs * 0.45, 0.02);
      for (let i = 0; i < 3; i++) k.box(0xd6cbbb, 4.4 - i * 0.6, 0.16, 0.5, 0, 0.08 + i * 0.16, 0.9 - i * 0.4);
      for (const s of [-1, 1]) {
        k.cyl(WOOD_D, 0.12, 0.12, 0.6, s * -(w / 2 - 1.4) + (s > 0 ? 0 : 0), 0, 1.2, 5);
        k.geo(new THREE.ConeGeometry(0.55, 3.4, 8).translate(0, 1.7, 0), LEAF_D, s * -(w / 2 - 1.4), 0.5, 1.2);
      }
      break;
    }
    case 'hall': {
      // an arcade along the front on round columns, a pediment with the clock, a flag
      const n = Math.max(4, Math.round(w / 3.6)), span = w - 1.2;
      for (let i = 0; i <= n; i++) {
        const x = -span / 2 + (span * i) / n;
        k.cyl(trim, 0.32, 0.36, 3.9, x, 0, 2.2, 10);
        k.box(trim, 0.85, 0.25, 0.85, x, 4.0, 2.2);
      }
      k.box(m, w, 1.0, 2.8, 0, 4.6, 1.4);
      k.box(a, w + 0.2, 0.25, 2.9, 0, 4.0, 1.4);
      k.box(0xe2d4bb, w - 0.4, 0.05, 2.6, 0, 0.03, 1.4);
      // the pediment with the clock on the roof's front
      k.box(trim, 7, 0.3, 0.9, 0, top + 0.15, -0.3);
      k.geo(prism(0.6), m, 0, top + 0.3 + 0.75, -0.3, 0, 0, 0, 3.8, 1.5, 1);
      k.geo(new THREE.CylinderGeometry(0.75, 0.75, 0.2, 16).rotateX(Math.PI / 2), CREAM, 0, top + 1.25, 0.05);
      k.torus(a, 0.75, 0.09, 0, top + 1.25, 0.1, 0, 0, 0, Math.PI * 2, 16);
      k.box(0x2a2a33, 0.07, 0.5, 0.05, 0, top + 1.42, 0.17);
      k.box(0x2a2a33, 0.38, 0.07, 0.05, 0.15, top + 1.25, 0.17);
      // a flag on the roof: green, white, red bands
      k.cyl(0xe9e9ef, 0.05, 0.06, 4, w / 2 - 1.5, top, -1, 6);
      for (const [j, c] of [[0, 0x2f8a4a], [1, 0xfbfbf6], [2, 0xd9302a]] as const) k.box(c, 0.65, 1.2, 0.04, w / 2 - 1.5 + 0.38 + j * 0.65, top + 3.3, -1);
      break;
    }
    case 'market': {
      // striped canopies over the front (one per bay, sloped to the street), papel picado strung across, crates
      const n = Math.max(3, Math.round(w / 5)), bw = (w - 1) / n, cols = [a, 0xffc93d, 0x2bb3b1, 0x8fd14f];
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 0.5 + bw * (i + 0.5);
        for (let j = 0; j < 4; j++) k.geo(new THREE.BoxGeometry(bw / 4 + 0.02, 0.1, 2.6).translate(0, 0, 1.3), j % 2 ? CREAM : cols[i % cols.length], x - bw / 2 + bw / 8 + (j * bw) / 4, 3.6, 0.1, 0.38, 0, 0);
        k.cyl(METAL, 0.05, 0.05, 2.7, x - bw / 2 + 0.2, 0, 2.4, 5);
      }
      for (let i = 0; i < Math.round(w / 0.7); i++) {
        const x = -w / 2 + 0.4 + i * 0.7, sag = Math.sin((i / Math.round(w / 0.7)) * Math.PI * 3) * 0.2;
        k.box(FLOWERS[i % FLOWERS.length], 0.5, 0.55, 0.02, x, 4.6 - Math.abs(sag), 2.6);
      }
      for (let i = 0; i < 5; i++) crate(k, -w / 2 + 1.5 + i * 1.9, 0, 1.6, FRUIT, rnd);
      for (let i = 0; i < 3; i++) crate(k, -w / 2 + 1.9 + i * 3.4, 0.4, 1.5, FRUIT, rnd);
      break;
    }
    case 'sports': {
      // two floodlight masts on the roof, banners down the front, team bands
      for (const s of [-1, 1]) {
        k.cyl(0xc8ccd6, 0.14, 0.2, 9, s * (w / 2 - 1.2), top, -1.2, 6);
        k.box(0x3a3f52, 2.6, 1.3, 0.3, s * (w / 2 - 1.2), top + 9.3, -1.0);
        for (let i = 0; i < 6; i++) k.box(0xfff6c8, 0.32, 0.32, 0.1, s * (w / 2 - 1.2) - 1.0 + (i % 3) * 1.0, top + 9.0 + Math.floor(i / 3) * 0.6, -0.82);
      }
      k.box(a, w + 0.2, 0.7, 0.2, 0, top - 1.4, 0.12);
      k.box(CREAM, w + 0.2, 0.25, 0.22, 0, top - 2.0, 0.12);
      for (let i = 0; i < 4; i++) {
        const x = -w / 2 + 2.2 + (i * (w - 4.4)) / 3;
        if (Math.abs(x) < 3) continue;
        k.box(i % 2 ? a : 0x2a2f44, 1.4, 3.4, 0.08, x, top - 4.2, 0.12);
        k.box(CREAM, 1.0, 1.0, 0.1, x, top - 3.8, 0.14);
      }
      // a ticket booth by the door
      k.box(CREAM, 1.6, 2.4, 1.2, -w / 2 + 2, 1.2, 1.2);
      k.box(a, 1.8, 0.3, 1.4, -w / 2 + 2, 2.55, 1.2);
      k.box(0x3a3040, 1.0, 0.7, 0.05, -w / 2 + 2, 1.5, 1.82);
      break;
    }
    case 'transport': {
      // a long canopy on posts with a blue fascia, a bench and a big sign blade (P / BUS)
      k.box(0xeef2f6, w - 1, 0.3, 3.2, 0, 3.6, 1.5);
      k.box(a, w - 0.9, 0.45, 0.15, 0, 3.6, 3.1);
      for (let i = 0; i <= 4; i++) k.box(METAL, 0.15, 3.5, 0.15, -w / 2 + 1 + (i * (w - 2)) / 4, 1.75, 2.9);
      bench(k, -w / 4, 1.6, 0x8a9ab0, 0);
      bench(k, w / 4, 1.6, 0x8a9ab0, 0);
      k.box(METAL, 0.2, top + 3, 0.2, w / 2 - 0.6, (top + 3) / 2, 2.8);
      k.box(a, 2.4, 2.4, 0.3, w / 2 - 0.6, top + 1.6, 2.8);
      k.box(CREAM, 1.8, 1.8, 0.32, w / 2 - 0.6, top + 1.6, 2.8);
      k.box(a, 0.4, 1.4, 0.34, w / 2 - 0.85, top + 1.6, 2.8); // a 'P'
      k.box(a, 0.9, 0.35, 0.34, w / 2 - 0.5, top + 2.15, 2.8);
      k.box(a, 0.9, 0.35, 0.34, w / 2 - 0.5, top + 1.55, 2.8);
      k.box(a, 0.3, 0.9, 0.34, w / 2 - 0.1, top + 1.85, 2.8);
      break;
    }
    case 'party': {
      // strings of light bulbs zigzagging over the front, bunches of balloons by the door
      for (let r = 0; r < 2; r++)
        for (let i = 0; i < Math.round(w / 0.8); i++) {
          const x = -w / 2 + 0.5 + i * 0.8, y = top - 1.2 - r * 1.6 - Math.abs(Math.sin((i / 6) * Math.PI)) * 0.5;
          k.ball(r ? 0xfff0a0 : 0xffd8f0, 0.12, x, y, 0.2);
        }
      for (const s of [-1, 1])
        for (let i = 0; i < 5; i++) {
          const x = s * 3 + (rnd() - 0.5) * 0.9, y = 3.4 + rnd() * 1.1;
          k.box(0xfbfbf6, 0.02, y - 0.9, 0.02, x, (y - 0.9) / 2 + 0.4, 0.6);
          k.ball(FLOWERS[i % FLOWERS.length], 0.32, x, y, 0.6, 1, 1.15, 1);
        }
      k.box(a, 4.2, 0.35, 0.4, 0, 3.4, 0.25);
      for (const s of [-1, 1]) k.box(a, 0.35, 3.4, 0.4, s * 1.9, 1.7, 0.25);
      planter(k, -w / 2 + 1.2, 0.8, 1.2, FLOWERS);
      planter(k, w / 2 - 1.2, 0.8, 1.2, FLOWERS);
      break;
    }
    case 'quiet':
    default: {
      // a little front garden: a low hedge, two cypresses, a bench, flowers
      k.box(LEAF_D, w - 6, 0.6, 0.6, -1.5, 0.3, 1.9);
      for (const s of [-1, 1]) {
        k.cyl(WOOD_D, 0.12, 0.12, 0.6, s * (w / 2 - 1.3), 0, 1.3, 5);
        k.geo(new THREE.ConeGeometry(0.55, 3.8, 8).translate(0, 1.9, 0), LEAF_D, s * (w / 2 - 1.3), 0.5, 1.3);
      }
      bench(k, -w / 4, 1.0, a);
      for (let i = 0; i < 6; i++) k.ball(FLOWERS[i % FLOWERS.length], 0.18, -w / 2 + 3 + i * 1.6, 0.7, 1.9);
      k.box(a, w + 0.2, 0.4, 0.15, 0, top - 0.6, 0.1);
    }
  }
}

// ---- the rooftop icon's mount, by town -------------------------------------------------------------------------

/** What holds a shop's giant icon up, in its town's manner (el Pueblo a wooden frame, el Mirador a white drum, el
 *  Malecón a teal wave, el Centro a marquee frame with bulbs, los Residenciales a low cream base, el Barrio del Lago a
 *  lilac pole), at (0, y, z) of k; returns how much higher the icon stands and its scale. */
export function iconMount(k: Kit, biz: Biz, y: number, z: number): { dy: number; s: number } {
  const a = biz.accent;
  switch (biz.town) {
    case 0:
      for (const sx of [-2.4, 2.4]) k.box(WOOD_D, 0.25, 5.2, 0.25, sx, y + 2.6, z);
      k.box(WOOD, 5.2, 0.3, 0.35, 0, y + 5.0, z);
      k.box(WOOD, 5.0, 0.22, 0.3, 0, y + 0.6, z);
      return { dy: 0.8, s: 0.95 };
    case 1:
      k.cyl(0xfbfbf6, 1.5, 1.6, 0.9, 0, y, z, 14);
      k.torus(0x3f7fc8, 1.52, 0.12, 0, y + 0.75, z, Math.PI / 2, 0, 0, Math.PI * 2, 14);
      return { dy: 0.9, s: 1 };
    case 2: {
      for (let i = 0; i < 7; i++) {
        const t = i / 6, x = -2.2 + t * 4.4, h = 0.5 + Math.sin(t * Math.PI * 1.5) * 0.45 + 0.45;
        k.box(i % 2 ? 0x2bb3b1 : 0x5fd0cb, 0.68, h, 1.2, x, y + h / 2, z);
      }
      return { dy: 1.0, s: 1 };
    }
    case 3: {
      // a frame round the icon with bulbs along it
      for (const sx of [-2.5, 2.5]) k.box(METAL, 0.2, 5.4, 0.2, sx, y + 2.7, z);
      k.box(METAL, 5.2, 0.2, 0.2, 0, y + 5.4, z);
      k.box(a, 5.4, 0.5, 0.6, 0, y + 0.25, z);
      for (let i = 0; i < 9; i++) k.ball(0xfff3b0, 0.13, -2.4 + i * 0.6, y + 5.55, z + 0.05);
      for (let i = 0; i < 7; i++) for (const sx of [-2.5, 2.5]) k.ball(0xfff3b0, 0.12, sx, y + 0.9 + i * 0.7, z + 0.12);
      return { dy: 0.5, s: 1.05 };
    }
    case 4:
      k.box(0xf3e6cc, 2.6, 0.5, 1.6, 0, y + 0.25, z);
      return { dy: 0.5, s: 0.8 };
    case 5:
      k.cyl(0xb48be0, 0.14, 0.18, 1.8, 0, y, z, 8);
      k.cyl(0xb48be0, 1.0, 1.0, 0.2, 0, y + 1.8, z, 12);
      return { dy: 2.0, s: 0.85 };
    default:
      return { dy: 0, s: 1 };
  }
}
