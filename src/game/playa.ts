// Playa La Siesta's dress (2026-12-22, docs/playa.md, the user's list): what sim/level.ts placed in PLAYA_DRESS, baked
// into the tiles like the landmarks (the kit atlas material, colour per vertex: no new draw calls). The drinks palapa,
// the lifeguard's tower, the volleyball net, hammocks between palms, towels, sandcastles, surfboards, pangas on the
// sand, rocks, shells, starfish, crabs, and the people (low-poly, still: lying in the sun, standing, the lifeguard up in
// the tower, bathers in the shallows, volleyball players). The track is drawn by town.ts (draped), the loungers and
// parasols are knockable props (view.ts), the palms STREET_TREES.
import * as THREE from 'three';
import type { Builder } from './facade-kit.ts';
import { Kit } from './landmarks.ts';
import type { PlayaItem } from '../sim/level.ts';

const WOOD = 0xa86f45, WOOD_D = 0x7d5233, STRAW = 0xd9b26a, STRAW_D = 0xb98d48, SAND_D = 0xe3c88e, CREAM = 0xfff3da, TEAL = 0x2bb3b1, CORAL = 0xe8665c;
const SUIT = [0xe9574e, 0x239e9d, 0xffc93d, 0xc792ea, 0xff86b8, 0x2f6fa8, 0x8bd450, 0xff9a5a];
const TOWEL = [[0xe9574e, 0xfff3da], [0x2bb3b1, 0xffc93d], [0xff86b8, 0xfff3da], [0x2f6fa8, 0xfff3da], [0xffc93d, 0xe8665c], [0x8bd450, 0xfff3da]];
const BOATS = [0xe9574e, 0x2bb3b1, 0xffc93d, 0x2f6fa8, 0xff86b8];
const BOARDS = [0xffc93d, 0x2bb3b1, 0xff86b8, 0xe9574e, 0x8dd3f0, 0xfff3da];

const seeded = (x: number, z: number) => {
  let s = (Math.abs(Math.round(x * 13) * 7919 + Math.round(z * 7) * 104729) % 2147483646) + 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
};

/** One item of PLAYA_DRESS into a tile's builder (the track is town.ts's). */
export function playaItem(b: Builder, it: PlayaItem) {
  const k = new Kit(b, it.x, it.y, it.z, it.yaw), rnd = seeded(it.x, it.z);
  switch (it.kind) {
    case 'gate': return gate(k, it.w ?? 12);
    case 'arch': return arch(k, it.w ?? 15);
    case 'groyne': return it.pts && groyne(b, it.pts, rnd);
    case 'mirador': return mirador(k);
    case 'boardwalk': return it.pts && boardwalkEdges(b, it.pts, it.w ?? 4);
    case 'float': {
      const c = [[0xff86b8, 0xfff3da], [0xffc93d, 0xe9574e], [0x2bb3b1, 0xfff3da], [0x8bd450, 0xffc93d]][it.v % 4];
      k.torus(c[0], 0.42, 0.2, 0, 0.18, 0, Math.PI / 2, 0, 0, Math.PI * 2, 12);
      for (let i = 0; i < 4; i++) k.box(c[1], 0.2, 0.41, 0.12, Math.cos((i / 4) * 6.283 + 0.4) * 0.42, 0.18, Math.sin((i / 4) * 6.283 + 0.4) * 0.42, -(i / 4) * 6.283 - 0.4);
      return;
    }
    case 'kayak':
      k.geo(new THREE.CapsuleGeometry(0.38, 2.7, 2, 8).rotateX(Math.PI / 2), BOATS[it.v % BOATS.length], 0, 0.22, 0, 0, 0, 0, 1, 0.5, 1);
      k.box(0x2f3a4a, 0.4, 0.06, 0.7, 0, 0.42, 0);
      k.box(WOOD_D, 0.05, 0.05, 2.2, 0.5, 0.05, 0, 0, 0, 0);
      return;
    case 'chairs':
      for (const s of [-0.42, 0.42]) {
        const c = SUIT[(it.v * 2 + (s > 0 ? 1 : 0)) % SUIT.length];
        k.box(c, 0.55, 0.05, 0.5, s, 0.32, 0.05);
        k.box(c, 0.55, 0.6, 0.05, s, 0.6, -0.25, 0, -0.3);
        for (const x of [-0.25, 0.25]) k.box(0xd8d8d8, 0.03, 0.42, 0.03, s + x, 0.18, 0.05, 0, 0.5);
      }
      k.cyl(0xe9574e, 0.12, 0.12, 0.3, 0, 0, 0.5, 8);
      return;
    case 'bag':
      k.box(SUIT[(it.v * 3) % SUIT.length], 0.45, 0.35, 0.2, 0, 0.18, 0, 0.2);
      k.torus(0xfff3da, 0.14, 0.02, 0, 0.36, 0, 0, 0.2, 0, Math.PI, 8);
      k.ball([0xffc93d, 0xff86b8, 0x2bb3b1, 0xe9574e][it.v % 4], 0.2, 0.45, 0.2, 0.2, 1, 1, 1, 1);
      return;
    case 'hammock': return it.to && hammock(b, it, it.to, rnd);
    case 'net': return it.to && net(b, it, it.to);
    case 'towel': {
      const [a, c] = TOWEL[it.v % TOWEL.length];
      k.box(a, 0.95, 0.03, 1.9, 0, 0.03, 0);
      for (const z of [-0.6, 0, 0.6]) k.box(c, 0.96, 0.035, 0.16, 0, 0.035, z);
      return;
    }
    case 'castle': return castle(k, it.v, rnd);
    case 'palapa': return it.v === 0 ? palapa(k, rnd) : surfStall(k);
    case 'tower': return tower(k);
    case 'boards': return boards(k, it.v);
    case 'boat': return panga(k, BOATS[it.v % BOATS.length]);
    case 'stack': return seaStack(k, it, rnd);
    case 'lancha': return lancha(k, it.v);
    case 'rocks':
      for (let i = 0; i < 4 + it.v; i++) {
        const a = rnd() * 6.3, d = rnd() * 1.6, r = 0.5 + rnd() * 0.9;
        k.ball(i % 2 ? 0xb9b2a6 : 0xa59d90, r, Math.cos(a) * d, r * 0.35, Math.sin(a) * d, 1, 0.7, 1.1);
      }
      return;
    case 'shell':
      k.geo(new THREE.SphereGeometry(0.12, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), [0xffd9d0, 0xfff3da, 0xf6c9a0, 0xe8c4f0][it.v % 4], 0, 0, 0, 0, 0, 0, 1, 0.5, 1.3);
      return;
    case 'starfish':
      for (let i = 0; i < 5; i++) k.box(0xff8a4a, 0.07, 0.04, 0.2, Math.sin((i / 5) * 6.283) * 0.1, 0.03, Math.cos((i / 5) * 6.283) * 0.1, (i / 5) * 6.283);
      return;
    case 'crab':
      k.ball(0xe9574e, 0.16, 0, 0.1, 0, 1.2, 0.55, 1);
      for (const s of [-1, 1]) {
        k.ball(0xe9574e, 0.07, s * 0.2, 0.12, 0.14);
        for (const z of [-0.08, 0, 0.08]) k.box(0xc8402f, 0.16, 0.03, 0.03, s * 0.18, 0.06, z, 0, 0, s * 0.5);
        k.ball(0x1f1a18, 0.025, s * 0.06, 0.2, 0.12);
      }
      return;
  }
}

/** The way in: a wood post either side of the gap, roped posts down both sides of the track's first metres, and the
 *  name board (a turquoise wood frame; town.ts puts the lettering on it: `gateBoard`). Local +z = out to the sea. */
function gate(k: Kit, w: number) {
  for (const s of [-1, 1]) {
    const x = (s * w) / 2;
    k.cyl(WOOD, 0.16, 0.2, 2.2, x, 0, 0.6, 7);
    k.ball(WOOD_D, 0.2, x, 2.25, 0.6);
    // roped posts down the side, the rope sagging between them
    let py = 2.0;
    for (let i = 1; i <= 3; i++) {
      const z = 0.6 + i * 3.2;
      k.cyl(WOOD, 0.08, 0.1, 1.1, x + s * 0.3, -0.05, z, 6);
      const z0 = z - 3.2, y1 = 1.0, mid = (py + y1) / 2 - 0.25;
      k.box(0xe9d6a8, 0.05, 0.05, 1.7, x + s * 0.15, (py + mid) / 2, z0 + 0.8, 0, Math.atan2(py - mid, 1.6));
      k.box(0xe9d6a8, 0.05, 0.05, 1.7, x + s * 0.3, (mid + y1) / 2, z0 + 2.4, 0, -Math.atan2(y1 - mid, 1.6));
      py = y1;
    }
  }
  // the board on its two posts, on the beach side of the west post, facing the road (−z) and the beach (+z)
  const B = gateBoard(w);
  for (const s of [-1, 1]) k.cyl(WOOD, 0.08, 0.1, B.y + 0.6, B.x + s * 1.5, 0, B.z, 6);
  k.box(TEAL, B.w + 0.35, B.w / 4 + 0.35, 0.12, B.x, B.y, B.z);
  k.box(0xffc93d, B.w + 0.5, 0.12, 0.16, B.x, B.y + B.w / 8 + 0.2, B.z);
}
/** Where the gate's name board hangs (in the gate's own frame): its middle and its width (m). */
export function gateBoard(w: number) {
  return { x: -w / 2 - 3.4, y: 2.6, z: 1.6, w: 3.6 };
}

/** A striped hammock slung between two palms (from it to `to`, both at the tie height). */
function hammock(b: Builder, a: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }, rnd: () => number) {
  const dx = to.x - a.x, dz = to.z - a.z, l = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
  const k = new Kit(b, a.x, a.y, a.z, yaw), n = 8, sag = 1.0, cols = [SUIT[Math.floor(rnd() * SUIT.length)], CREAM];
  const yAt = (t: number) => (to.y - a.y) * t - sag * 4 * t * (1 - t) * (t > 0.15 && t < 0.85 ? 1 : 0.75);
  for (let i = 0; i < n; i++) {
    const t0 = 0.12 + (0.76 * i) / n, t1 = 0.12 + (0.76 * (i + 1)) / n, y0 = yAt(t0), y1 = yAt(t1), z0 = l * t0, z1 = l * t1;
    k.box(cols[i % 2], 1.0, 0.05, Math.hypot(z1 - z0, y1 - y0) + 0.02, 0, (y0 + y1) / 2, (z0 + z1) / 2, 0, -Math.atan2(y1 - y0, z1 - z0));
  }
  // the ropes to the trunks
  for (const [t0, t1] of [[0, 0.12], [0.88, 1]]) {
    const ya = t0 === 0 ? 0 : yAt(t0), yb = t1 === 1 ? to.y - a.y : yAt(t1), z0 = l * t0, z1 = l * t1;
    k.box(0xe9d6a8, 0.04, 0.04, Math.hypot(z1 - z0, yb - ya), 0, (ya + yb) / 2, (z0 + z1) / 2, 0, -Math.atan2(yb - ya, z1 - z0));
  }
}

/** The volleyball net between two poles (from it to `to`) and a ball by one pole. */
function net(b: Builder, a: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) {
  const dx = to.x - a.x, dz = to.z - a.z, l = Math.hypot(dx, dz);
  const k = new Kit(b, a.x, a.y, a.z, Math.atan2(dx, dz));
  for (const z of [0, l]) k.cyl(CREAM, 0.06, 0.07, 2.6, 0, -0.2, z, 6);
  k.box(0xffffff, 0.04, 0.08, l, 0, 2.38, l / 2);
  k.box(0x2f3a4a, 0.02, 0.85, l - 0.2, 0, 1.9, l / 2);
  for (let i = 1; i < 10; i++) k.box(0xffffff, 0.03, 0.85, 0.03, 0, 1.9, (l * i) / 10);
  k.box(0xffffff, 0.03, 0.03, l - 0.2, 0, 1.6, l / 2);
  k.ball(0xffd34d, 0.17, 0.9, 0.17, 1.2, 1, 1, 1, 1);
  // the court's lines in the sand (a rope pegged out)
  for (const s of [-1, 1]) k.box(0x2bb3b1, 0.06, 0.03, l + 0.4, s * 7, 0.02, l / 2);
}

function castle(k: Kit, v: number, rnd: () => number) {
  const S = 0xe8cf98;
  k.cyl(S, 0.75, 0.85, 0.35, 0, 0, 0, 10);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 6.283 + 0.4;
    k.cyl(S, 0.18, 0.22, 0.55, Math.cos(a) * 0.55, 0.3, Math.sin(a) * 0.55, 7);
    k.cone(S, 0.22, 0.25, Math.cos(a) * 0.55, 0.85, Math.sin(a) * 0.55, 7);
  }
  k.cyl(S, 0.3, 0.35, 0.75, 0, 0.3, 0, 8);
  k.cone(S, 0.32, 0.4, 0, 1.05, 0, 8);
  k.cyl(0xffffff, 0.012, 0.012, 0.35, 0, 1.4, 0, 3);
  k.box(SUIT[Math.floor(rnd() * SUIT.length)], 0.02, 0.1, 0.16, 0, 1.68, 0.08);
  // a bucket and spade
  k.cyl(v ? 0x2bb3b1 : 0xe9574e, 0.16, 0.12, 0.24, 1.1, 0, 0.3, 8);
  k.box(0xffc93d, 0.08, 0.02, 0.45, 1.0, 0.04, -0.4, 0.6);
}

/** El Coco Loco's drinks palapa: thatched roof on four posts, a bar counter facing +z, stools, coconuts, bottles. */
function palapa(k: Kit, rnd: () => number) {
  for (const [x, z] of [[-2.6, -1.8], [2.6, -1.8], [-2.6, 1.8], [2.6, 1.8]]) k.cyl(WOOD, 0.12, 0.14, 2.9, x, 0, z, 6);
  k.geo(new THREE.ConeGeometry(4.3, 1.9, 8).rotateY(Math.PI / 8), STRAW, 0, 3.75, 0, 0, 0, 0, 1, 1, 0.8);
  k.geo(new THREE.CylinderGeometry(4.3, 4.45, 0.3, 8, 1, true).rotateY(Math.PI / 8), STRAW_D, 0, 2.85, 0, 0, 0, 0, 1, 1, 0.8);
  k.ball(STRAW_D, 0.25, 0, 4.7, 0);
  // the bar: a counter along +z, painted, a wood top
  k.box(TEAL, 4.4, 1.05, 0.6, 0, 0.52, 1.3);
  for (let i = 0; i < 5; i++) k.box(i % 2 ? 0xffc93d : CORAL, 0.82, 0.18, 0.62, -1.76 + i * 0.88, 0.85, 1.3);
  k.box(WOOD_D, 4.7, 0.1, 0.85, 0, 1.1, 1.35);
  for (let i = 0; i < 4; i++) {
    const x = -1.65 + i * 1.1;
    k.cyl(WOOD_D, 0.04, 0.05, 0.75, x, 0, 2.15, 5);
    k.cyl(i % 2 ? CORAL : 0xffc93d, 0.24, 0.24, 0.08, x, 0.75, 2.15, 8);
  }
  // coconuts with straws, bottles on a shelf at the back
  for (let i = 0; i < 4; i++) {
    const x = -1.5 + i * 0.9 + rnd() * 0.2;
    k.ball(0x6a8a3a, 0.16, x, 1.3, 1.35);
    k.box(SUIT[i], 0.03, 0.3, 0.03, x + 0.05, 1.5, 1.35, 0, 0, 0.3);
  }
  k.box(WOOD_D, 3.6, 0.08, 0.4, 0, 1.6, -1.4);
  for (let i = 0; i < 9; i++) k.cyl([0x8dd3f0, 0xffc93d, 0x6a8a3a, 0xe9574e][i % 4], 0.06, 0.06, 0.32, -1.6 + i * 0.4, 1.64, -1.4, 5);
  // the menu board: a cream board on a post
  k.box(CREAM, 0.9, 0.6, 0.06, 2.95, 1.7, 1.9);
  k.box(CORAL, 0.92, 0.12, 0.07, 2.95, 1.95, 1.9);
}

/** La Escuelita de Surf's stall: a little wood shed with a striped awning, a board on the roof. Faces +z. */
function surfStall(k: Kit) {
  k.box(0x8dd3f0, 3.0, 2.0, 1.8, 0, 1.0, -0.2);
  k.box(CREAM, 3.1, 0.12, 1.9, 0, 2.06, -0.2);
  k.box(WOOD_D, 2.6, 0.1, 0.5, 0, 1.0, 0.95);
  for (let i = 0; i < 6; i++) k.box(i % 2 ? CREAM : 0x2bb3b1, 0.5, 0.06, 1.0, -1.25 + i * 0.5, 2.25, 1.0, 0, 0.35);
  k.geo(new THREE.CapsuleGeometry(0.28, 2.0, 2, 8).rotateZ(Math.PI / 2), 0xffc93d, 0, 2.35, -0.2, 0, 0, 0, 1, 0.25, 1);
  for (const x of [-1.4, 1.4]) k.cyl(WOOD, 0.06, 0.07, 2.5, x, 0, 1.35, 5);
}

/** The lifeguard's tower: four legs, a deck up at 2.4 m, a little cabin with a roof, a ramp down to the sand, flags.
 *  Faces +z (the sea). */
function tower(k: Kit) {
  for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) k.box(WOOD, 0.18, 2.6, 0.18, x, 1.3, z, 0, x * 0.06, -z * 0.06);
  k.box(WOOD, 2.2, 0.08, 0.1, 0, 1.0, -1.1, 0, 0, 0.7);
  k.box(WOOD, 2.2, 0.08, 0.1, 0, 1.0, 1.1, 0, 0, -0.7);
  k.box(WOOD_D, 2.8, 0.16, 2.8, 0, 2.48, 0);
  k.box(0xe9574e, 2.2, 1.6, 1.6, 0, 3.36, -0.5);
  k.box(0xffffff, 2.24, 0.3, 1.64, 0, 3.4, -0.5);
  k.box(0x9fd3e6, 1.4, 0.6, 0.05, 0, 3.5, 0.32);
  k.geo(new THREE.ConeGeometry(1.75, 0.7, 4).rotateY(Math.PI / 4), 0xfff3da, 0, 4.5, -0.5, 0, 0, 0, 1, 1, 0.75);
  // the rail round the open front
  for (const x of [-1.3, 1.3]) k.box(WOOD, 0.08, 0.8, 0.08, x, 2.95, 1.3);
  k.box(WOOD, 2.7, 0.08, 0.08, 0, 3.32, 1.3);
  // the ramp down the back
  k.box(WOOD_D, 0.9, 0.08, 3.6, 0.8, 1.28, -2.6, 0, -0.75);
  // the flag and the red cross
  k.cyl(0xffffff, 0.03, 0.03, 2.0, 1.2, 4.0, -1.2, 4);
  k.box(0xe9574e, 0.02, 0.5, 0.75, 1.2, 5.7, -0.8);
  k.box(0xffffff, 0.3, 0.08, 0.02, 0, 3.4, 0.34);
  k.box(0xffffff, 0.08, 0.3, 0.02, 0, 3.4, 0.34);
  // a rescue board leaning on a leg
  k.geo(new THREE.CapsuleGeometry(0.22, 1.6, 2, 8), 0xe9574e, 1.5, 1.0, 1.0, 0.3, 0, 0, 1, 1, 0.22);
}

/** A mini lookout by a turnaround (sketch 11): a 5 m deck on stilts 2.8 m up, a railing round the front and sides,
 *  steps down the back, a thatched roof on four posts (the coin telescope is lookouts.ts's). Faces +z (the sea). */
function mirador(k: Kit) {
  const H = 2.8, R = 2.5, run = 4.2, L = Math.hypot(H, run), slope = -Math.atan2(H, run);
  for (const x of [-R + 0.2, R - 0.2]) for (const z of [-R + 0.2, R - 0.2]) k.box(WOOD_D, 0.26, H + 2.7, 0.26, x, (H + 2.7) / 2, z);
  for (const s of [-1, 1]) {
    k.box(WOOD, 5.4, 0.1, 0.12, 0, 1.4, s * (R - 0.2), 0, 0, s * 0.5);
    k.box(WOOD, 0.12, 0.1, 5.4, s * (R - 0.2), 1.4, 0, 0, s * 0.5, 0);
  }
  k.box(WOOD_D, 2 * R, 0.18, 2 * R, 0, H, 0);
  for (let i = 0; i < 9; i++) k.box(i % 2 ? WOOD : 0xb98052, 2 * R - 0.1, 0.04, 0.5, 0, H + 0.11, -R + 0.3 + i * 0.55);
  // the railing: front and both sides, posts with a top rail and a mid rail, a teal cap
  const post = (x: number, z: number) => k.box(WOOD, 0.1, 1.0, 0.1, x, H + 0.6, z);
  for (let i = 0; i <= 4; i++) post(-R + 0.1 + i * (2 * R - 0.2) / 4, R - 0.1);
  for (const s of [-1, 1]) for (let i = 1; i <= 3; i++) post(s * (R - 0.1), R - 0.1 - i * (2 * R - 0.2) / 4);
  k.box(TEAL, 2 * R, 0.1, 0.14, 0, H + 1.12, R - 0.1);
  k.box(WOOD, 2 * R, 0.07, 0.07, 0, H + 0.6, R - 0.1);
  for (const s of [-1, 1]) {
    k.box(TEAL, 0.14, 0.1, 2 * R - 1.2, s * (R - 0.1), H + 1.12, 0.6);
    k.box(WOOD, 0.07, 0.07, 2 * R - 1.2, s * (R - 0.1), H + 0.6, 0.6);
  }
  // the steps down the back
  k.box(WOOD_D, 1.3, 0.1, L, 0, H / 2, -R - run / 2, 0, slope);
  for (let i = 0; i < 8; i++) k.box(WOOD, 1.3, 0.06, 0.32, 0, 0.2 + i * 0.35, -R - run + 0.2 + i * 0.55);
  for (const s of [-1, 1]) k.box(WOOD, 0.07, 0.07, L, s * 0.7, H / 2 + 0.85, -R - run / 2, 0, slope);
  // the thatched roof, a coral flag on top
  k.geo(new THREE.ConeGeometry(4.1, 1.5, 4).rotateY(Math.PI / 4), STRAW, 0, H + 3.2, 0);
  k.geo(new THREE.ConeGeometry(4.15, 0.35, 4).rotateY(Math.PI / 4), STRAW_D, 0, H + 2.55, 0);
  k.cyl(0xffffff, 0.03, 0.03, 1.0, 0, H + 3.9, 0, 4);
  k.box(CORAL, 0.02, 0.35, 0.6, 0, H + 4.2, 0.3);
}

/** Surfboards: v 0 a rack of four, v 1 three stuck in the sand. Faces +z. */
function boards(k: Kit, v: number) {
  const board = (c: number, x: number, z: number, lean: number) =>
    k.geo(new THREE.CapsuleGeometry(0.26, 1.7, 2, 8), c, x, 1.15, z, lean, 0, 0, 1, 1, 0.2);
  if (v === 0) {
    k.box(WOOD, 2.4, 0.1, 0.1, 0, 0.7, -0.3);
    for (const x of [-1.1, 1.1]) k.box(WOOD, 0.1, 1.2, 0.6, x, 0.6, -0.1);
    for (let i = 0; i < 4; i++) board(BOARDS[i], -0.75 + i * 0.5, 0.05, -0.25);
  } else for (let i = 0; i < 3; i++) board(BOARDS[(i + 3) % BOARDS.length], -0.8 + i * 0.8, 0, (i - 1) * 0.12);
}

/** A panga pulled up on the sand: a wooden hull painted in colour, a white band, oars across. */
/** A panga drawn up on the sand (2026-12-22: the old one, a hull with a cream lid, didn't read as a boat): an open hull
 *  in the boat's colour with a white gunwale, a pointed bow at +z, a square stern with the outboard tilted up, the
 *  wood floor inside, two thwarts, the oars across them; heeled a little on its keel. */
function panga(k: Kit, c: number) {
  const outline = (s: number, d: number) => {
    // top view, shape y = −z (rotateX below): stern at z −2.1, widest at 0.2, bow point at 2.5
    const sh = new THREE.Shape();
    sh.moveTo(-0.78 * s, 2.1 * s);
    sh.lineTo(-0.95 * s, -0.2 * s);
    sh.quadraticCurveTo(-0.85 * s, -1.6 * s, 0, -2.5 * s + d);
    sh.quadraticCurveTo(0.85 * s, -1.6 * s, 0.95 * s, -0.2 * s);
    sh.lineTo(0.78 * s, 2.1 * s);
    sh.closePath();
    return sh;
  };
  const ring = (s: number, d: number, inner: number, innerD: number) => {
    const sh = outline(s, d);
    sh.holes.push(new THREE.Path(outline(inner, innerD).getPoints(6).reverse()));
    return sh;
  };
  const ext = (sh: THREE.Shape, depth: number) => new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2);
  const heel = 0.1;
  k.geo(ext(outline(0.8, 0.1), 0.3), c, 0, 0, 0, 0, 0, heel); // the bottom, narrower: the hull's curve
  k.geo(ext(ring(1, 0, 0.86, 0.1), 0.62), c, 0, 0.25, 0, 0, 0, heel); // the sides
  k.geo(ext(ring(1.03, 0, 0.86, 0.1), 0.1), 0xfff3da, 0, 0.84, 0, 0, 0, heel); // the gunwale
  k.geo(ext(outline(0.86, 0.1), 0.05), WOOD, 0, 0.36, 0, 0, 0, heel); // the floor inside
  for (const [z, w] of [[-0.9, 1.6], [0.7, 1.4]]) k.box(WOOD_D, w, 0.07, 0.32, 0, 0.66, z, 0, 0, heel);
  k.box(WOOD, 0.07, 0.06, 2.9, 0.35, 0.74, -0.1, 0.12, 0, heel);
  k.box(WOOD, 0.07, 0.06, 2.9, -0.3, 0.74, 0.0, -0.1, 0, heel);
  // the outboard on the stern, its leg tilted up out of the sand
  k.box(0x2f3a4a, 0.4, 0.45, 0.5, 0, 1.0, -2.25, 0, 0, heel);
  k.box(0x2f3a4a, 0.12, 0.8, 0.18, 0, 0.75, -2.65, 0, -0.9, heel);
}

// ---- Los Arcos (2026-12-22, notes 3, 4, 7): sandstone stacks out at sea, like Cabo San Lucas', and lanchas ----------

const ROCK = [0xdcb487, 0xcda274, 0xe4c597], ROCK_D = 0xa97d57, ROCK_WET = 0x75593f, ROCK_TOP = 0xecd5aa, TUFT = 0x7fae5a, TUFT_D = 0x5f9446;
/** A weathered drum of rock standing on y = 0: a many-sided column whose sides bulge and pinch (seeded), h tall. */
function lump(rBot: number, rTop: number, h: number, rnd: () => number, rings = 2) {
  // (2026-12-22 perf: 8 sides, no bottom cap: it sits on the tier below or the sea floor; the top stays, each tier's
  // outline bulges its own way and an open top let the inside show)
  const g = new THREE.CylinderGeometry(rTop, rBot, h, 8, rings).translate(0, h / 2, 0);
  const bottom = g.groups[2];
  g.setIndex(Array.from(g.index!.array).slice(0, bottom.start));
  g.clearGroups();
  const p = g.attributes.position, ph = [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r < 1e-4) continue;
    const a = Math.atan2(z, x), f = 1 + 0.17 * Math.sin(3 * a + ph[0] + y * 0.35) + 0.1 * Math.sin(5 * a + ph[1] - y * 0.6) + 0.06 * Math.sin(2 * a + ph[2]);
    p.setXYZ(i, x * f, y, z * f);
  }
  return g;
}
/** A sea rock (ROCK_KIND in it.v), from the sea floor up to h over the water (it.y = the water), radius it.w, length
 *  it.l along local x: a stack (round, or a slab stretched to l), the arch (legs ±w along local x), a ridge (a row of
 *  columns of uneven height along l: a jagged wall, not a hill), a reef (a low flat-topped mesa, l long, boulders
 *  round it) or needles (three slender spires). Second pass 2026-12-22: "unas más largas que otras". */
function seaStack(k: Kit, it: PlayaItem, rnd: () => number) {
  const H = it.h ?? 12, R = it.w ?? 4, L = it.l ?? 0, floor = groundAt(it) - it.y - 0.5;
  /** a column from the floor to top, tapering, in tiers of alternating sand colours with a ledge now and then; sx
   *  stretches it along local x (a slab) */
  const column = (x: number, z: number, r: number, top: number, lean: number, sx = 1, crown = true) => { // crown: tufts + gull
    k.geo(lump(r * 1.15, r * 1.05, 2.2 - floor, rnd), ROCK_WET, x, floor, z, 0, 0, 0, sx, 1, 1);
    const n = Math.max(1, Math.round(top / 6));
    let y = 2.2, rr = r * 1.05, cx = x, cz = z;
    for (let i = 0; i < n; i++) {
      const h = Math.max(0.6, (top - 2.2) / n), r1 = rr * (0.78 + rnd() * 0.14);
      k.geo(lump(rr, r1, h + 0.3, rnd, 2), ROCK[i % ROCK.length], cx, y - 0.15, cz, 0, 0, 0, sx, 1, 1);
      if (i < n - 1 && rnd() < 0.5) k.geo(lump(rr * 1.08, rr * 1.05, 0.45, rnd, 1), ROCK_D, cx, y + h * (0.3 + rnd() * 0.4), cz, 0, 0, 0, sx, 1, 1);
      y += h;
      cx += Math.cos(lean) * h * 0.06;
      cz += Math.sin(lean) * h * 0.06;
      rr = r1;
    }
    // a rounded crown (it closes the open tiers), a tuft or two of green, a gull on the tall ones
    k.ball(ROCK_TOP, rr * 1.05, cx, y, cz, sx, 0.4, 1, 1);
    if (!crown) return y;
    for (let j = 0; j < 1 + Math.floor(rnd() * 2); j++) {
      const a = rnd() * 6.3, d = rr * 0.45 * rnd();
      k.ball(j % 2 ? TUFT : TUFT_D, rr * (0.28 + rnd() * 0.2), cx + Math.cos(a) * d * sx, y + rr * 0.32, cz + Math.sin(a) * d, 1, 0.6, 1);
    }
    if (top > 12 && rnd() < 0.5) {
      const a = rnd() * 6.3, gx = cx + Math.cos(a) * rr * 0.5, gz = cz + Math.sin(a) * rr * 0.5;
      k.ball(0xffffff, 0.28, gx, y + rr * 0.42 + 0.25, gz, 1, 0.8, 1.4);
      k.box(0xffc93d, 0.08, 0.06, 0.25, gx, y + rr * 0.42 + 0.3, gz + 0.38);
    }
    return y;
  };
  /** boulders round its foot (along its length when it has one) */
  const boulders = (n: number, spread: number) => {
    for (let j = 0; j < n; j++) {
      const a = rnd() * 6.3, d = spread * (1.05 + rnd() * 0.4), r = 0.7 + rnd() * 1.1;
      const bx = L ? (rnd() - 0.5) * L : Math.cos(a) * d, bz = L ? (j % 2 ? 1 : -1) * R * (1 + rnd() * 0.4) : Math.sin(a) * d;
      k.ball(j % 2 ? ROCK_WET : ROCK_D, r, bx, 0.1, bz, 1.3, 0.75, 1.1);
    }
  };
  switch (it.v) {
    case 1: break; // the arch, below
    case 2: {
      // the ridge: columns overlapping along x, heights rising to a peak somewhere along it and falling, jagged
      const n = Math.max(3, Math.round(L / (R * 1.3))), peak = 0.2 + rnd() * 0.6;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), x = -L / 2 + t * L, z = (rnd() - 0.5) * R * 0.5;
        const top = Math.max(3, H * (0.35 + 0.65 * Math.exp(-(((t - peak) / 0.32) ** 2))) * (0.75 + rnd() * 0.4));
        column(x, z, R * (0.75 + rnd() * 0.35), top, rnd() * 6.3, 1, top > H * 0.6);
      }
      boulders(3, R);
      return;
    }
    case 3: {
      // the reef: a low mesa stretched along x, its top flat with tufts, a little stack on it, boulders round it
      const sx = Math.max(1, L / (2 * R));
      k.geo(lump(R * 1.25, R * 1.15, 1.2 - floor, rnd, 2), ROCK_WET, 0, floor, 0, 0, 0, 0, sx, 1, 1);
      k.geo(lump(R * 1.15, R, H - 0.9, rnd, 1), ROCK[Math.floor(rnd() * 3)], 0, 1.0, 0, 0, 0, 0, sx, 1, 1);
      k.geo(lump(R * 1.0, R * 0.9, 0.4, rnd, 1), ROCK_TOP, 0, H - 0.05, 0, 0, 0, 0, sx, 1, 1);
      for (let j = 0; j < 3; j++) k.ball(j % 2 ? TUFT : TUFT_D, R * (0.2 + rnd() * 0.15), (rnd() - 0.5) * R * sx, H + 0.4, (rnd() - 0.5) * R * 0.8, 1, 0.5, 1);
      if (rnd() < 0.6) column((rnd() - 0.5) * R * sx, 0, R * 0.4, H + 4 + rnd() * 5, rnd() * 6.3);
      boulders(5, R * 1.1);
      return;
    }
    case 4: {
      // needles: three slender spires leaning apart
      for (let j = 0; j < 3; j++) {
        const a = (j / 3) * 6.283 + rnd(), d = R * (j ? 0.8 : 0.1);
        column(Math.cos(a) * d, Math.sin(a) * d, R * (0.38 + rnd() * 0.14), H * (j ? 0.55 + rnd() * 0.3 : 1), a, 1, j === 0);
      }
      boulders(3, R * 1.1);
      return;
    }
    default: {
      // a stack: round, or stretched into a slab l long; a smaller one leaning on it, boulders round its foot
      const sx = L ? Math.max(1, L / (2 * R)) : 1;
      column(0, 0, R, H, rnd() * 6.3, sx);
      if (!L || rnd() < 0.5) column(R * 0.9 * sx, R * 0.5, R * 0.45, H * (0.35 + rnd() * 0.2), rnd() * 6.3);
      boulders(4, R * sx);
      return;
    }
  }
  // the arch: two legs along local x, the span between them, a tall mass over the left one
  const legL = R * 0.6, legR = R * 0.48, span = H * 0.62;
  column(-R, 0, legL, span + 2.5, 0.2);
  column(R, 0, legR, span + 1.5, 3.3);
  const lin = new THREE.CylinderGeometry(2.6, 2.6, 2 * R + 2, 9, 4, false).rotateZ(Math.PI / 2);
  const p = lin.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.15 * Math.sin(x * 0.9 + Math.atan2(z, y) * 3);
    // (sagging down toward the legs: an arch, not a beam)
    p.setXYZ(i, x, y * f - (x / (R + 1)) ** 2 * 1.4, z * f * 1.25);
  }
  k.geo(lin, ROCK[1], 0, span + 1.6, 0);
  k.geo(lump(3.2, 2.6, 1.0, rnd, 1), ROCK_D, 0, span + 3.6, 0, Math.PI / 2, 0, 0, 1.6, 1, 0.9);
  column(-R * 1.1, -R * 0.4, legL * 0.85, H, 0.1);
}
/** A lancha at anchor (on the water: y 0 = the surface): white hull, a colour band, the console with its windshield, a
 *  striped canopy on four posts, the outboard at the stern, a rope down to the anchor. Faces +z. */
function lancha(k: Kit, v: number) {
  const c = BOATS[v % BOATS.length];
  k.geo(new THREE.CylinderGeometry(1.15, 0.7, 1.0, 6, 1).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), 0xfbf7ee, 0, 0.05, -0.4, 0, 0, 0, 1, 1, 2.1);
  k.geo(new THREE.ConeGeometry(1.15, 2.4, 6).rotateX(Math.PI / 2).rotateZ(Math.PI / 6), 0xfbf7ee, 0, 0.05, 2.9, 0, 0, 0, 1, 0.75, 1);
  k.box(c, 2.32, 0.22, 4.3, 0, 0.45, -0.4);
  k.box(0xe8dcc6, 1.95, 0.08, 4.0, 0, 0.56, -0.5);
  k.box(0xfbf7ee, 0.9, 0.85, 0.7, 0, 0.98, 0.5);
  k.box(0x9fd3e6, 1.0, 0.45, 0.06, 0, 1.55, 0.88, 0, -0.45);
  for (const s of [-1, 1]) k.box(c, 0.7, 0.3, 0.55, s * 0.55, 0.75, -1.3);
  for (const x of [-0.85, 0.85]) for (const z of [-0.2, -1.9]) k.cyl(0xd8d8d8, 0.03, 0.03, 1.7, x, 0.6, z, 4);
  k.box(c, 1.9, 0.08, 2.0, 0, 2.32, -1.05);
  k.box(0xfbf7ee, 1.92, 0.085, 0.4, 0, 2.33, -1.05);
  k.box(0x2f3a4a, 0.45, 0.85, 0.45, 0, 0.75, -2.75);
  k.box(0x2f3a4a, 0.14, 0.9, 0.2, 0, 0.0, -2.85);
}

/** The main way in (sketch 9: "grande y bonita"): an arch over the gap, two turquoise wood pillars on stone feet, a curved
 *  beam with coral and yellow bands, the name board hanging in the middle (lettering: town.ts, `archBoard`), a little
 *  palm-leaf crest on top. Local x along the fence, +z out to the sea; (0, 0, 0) = the gap's middle on the fence line. */
function arch(k: Kit, w: number) {
  const hw = w / 2 + 1.1, H = 6.2;
  for (const s of [-1, 1]) {
    const x = s * hw;
    k.box(0xd6cbbb, 1.3, 0.7, 1.3, x, 0.35, 0);
    k.box(TEAL, 0.85, H, 0.85, x, 0.7 + H / 2, 0);
    for (const y of [1.6, 3.2, 4.8]) k.box(0xffc93d, 0.95, 0.18, 0.95, x, y, 0);
    k.box(CREAM, 1.1, 0.3, 1.1, x, 0.7 + H + 0.15, 0);
    k.ball(CORAL, 0.35, x, 0.7 + H + 0.6, 0, 1, 1, 1, 1);
    // a potted agave at its foot, both sides
    for (const z of [-1.1, 1.1]) (k.cyl(0xe8795d, 0.35, 0.28, 0.5, x, 0, z, 8), k.cone(0x7fb8a8, 0.32, 0.6, x, 0.45, z, 6));
  }
  // the beam: an arc of boxes from pillar to pillar, rising 1.4 m in the middle
  const n = 14, top = 0.7 + H - 0.2;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, x0 = -hw + 2 * hw * t0, x1 = -hw + 2 * hw * t1;
    const y0 = top + 1.4 * Math.sin(Math.PI * t0), y1 = top + 1.4 * Math.sin(Math.PI * t1);
    const len = Math.hypot(x1 - x0, y1 - y0) + 0.05, rz = Math.atan2(y1 - y0, x1 - x0);
    k.box(WOOD, len, 0.55, 0.7, (x0 + x1) / 2, (y0 + y1) / 2, 0, 0, 0, rz);
    k.box(i % 2 ? CORAL : 0xffc93d, len, 0.16, 0.74, (x0 + x1) / 2, (y0 + y1) / 2 - 0.3, 0, 0, 0, rz);
  }
  const B = archBoard(w);
  k.box(TEAL, B.w + 0.4, B.w / 4 + 0.4, 0.14, 0, B.y, 0);
  k.box(0xffc93d, B.w + 0.6, 0.14, 0.18, 0, B.y + B.w / 8 + 0.24, 0);
  for (const s of [-1, 1]) k.box(0xe9d6a8, 0.05, top + 1.4 - B.y - B.w / 8, 0.05, s * (B.w / 2 - 0.3), (top + 1.4 + B.y + B.w / 8) / 2, 0);
  // the crest: a sun rising over the middle (la siesta), its rays fanning out
  k.geo(new THREE.CylinderGeometry(1.0, 1.0, 0.22, 16, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), 0xffc93d, 0, top + 1.65, 0);
  for (let i = 0; i < 7; i++) {
    const a = -1.2 + (i / 6) * 2.4;
    k.box(i % 2 ? CORAL : 0xffc93d, 0.18, 0.6, 0.16, Math.sin(a) * 1.45, top + 1.65 + Math.cos(a) * 1.45, 0, 0, 0, -a);
  }
}
/** The arch's name board (in its frame): the middle height and width (m). */
export function archBoard(w: number) {
  return { y: 0.7 + 6.2 - 1.3, w: Math.min(8, w * 0.55) };
}

/** A rock jetty: rocks heaped along pts (from the fence out into the sea), bigger toward the tip, a wood post now and then
 *  with a rope between them on the land part, a little light at the tip. */
function groyne(b: Builder, pts: { x: number; z: number }[], rnd: () => number) {
  const k = new Kit(b, 0, 0, 0);
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)], yaw = Math.atan2(q.x - o.x, q.z - o.z);
    const nx = Math.cos(yaw), nz = -Math.sin(yaw), y = Math.max(-1.6, groundAt(p));
    for (let j = 0; j < 3; j++) {
      const s = (j - 1) * (0.9 + rnd() * 0.4), r = 0.7 + rnd() * 0.6 + (i / n) * 0.3;
      k.ball(j === 1 ? 0xa59d90 : 0xb9b2a6, r, p.x + nx * s, y + r * 0.45 + (j === 1 ? 0.5 : 0), p.z + nz * s, 1.2, 0.75, 1.1);
    }
  }
  const tip = pts[n - 1];
  const ty = Math.max(-1.6, groundAt(tip)) + 1.4;
  k.cyl(0xfff3da, 0.22, 0.3, 2.2, tip.x, ty, tip.z, 8);
  k.box(CORAL, 0.5, 0.3, 0.5, tip.x, ty + 2.3, tip.z);
  k.cyl(0xffd34d, 0.18, 0.18, 0.3, tip.x, ty + 2.45, tip.z, 8);
}
let groundAt: (p: { x: number; z: number }) => number = () => 0;
/** town.ts hands the ground's height in (this file stays off the level's internals). */
export function setPlayaGround(fn: (x: number, z: number) => number) {
  groundAt = (p) => fn(p.x, p.z);
}

/** The boardwalk's two edge beams (the planks are town.ts's, draped) and short posts at its ends. */
function boardwalkEdges(b: Builder, pts: { x: number; z: number }[], w: number) {
  const k = new Kit(b, 0, 0, 0);
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], c = pts[i + 1], yaw = Math.atan2(c.x - a.x, c.z - a.z), nx = Math.cos(yaw), nz = -Math.sin(yaw), len = Math.hypot(c.x - a.x, c.z - a.z);
    for (const s of [-1, 1]) {
      const mx = (a.x + c.x) / 2 + nx * s * (w / 2), mz = (a.z + c.z) / 2 + nz * s * (w / 2);
      k.box(WOOD_D, 0.22, 0.3, len + 0.05, mx, groundAt({ x: mx, z: mz }) + 0.02, mz, yaw);
    }
  }
}
