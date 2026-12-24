// el Faro's and el Mirador's tops (2026-12-20, user: "arriba ponle más cositas… unas bancas, algún puesto"): what
// sim/level.ts placed in LOOKOUT_DRESS, drawn here: coin telescopes, three kinds of stall (cocos, elotes, aguas
// frescas) with their name on a little board, tables under parasols, planters, a flower bed round the lighthouse.
// Benches, bins and lamps are the street props (view.ts). Everything solid is baked into the tile's kit Builder; the
// stall boards share one small canvas; the jars and the elotes' steam are plain colours. Colliders: level.ts.
import * as THREE from 'three';
import { WHITE_UV, type Builder } from './facade-kit.ts';
import { Kit, agave } from './landmarks.ts';
import type { LookoutItem } from '../sim/level.ts';

const C = (h: number) => new THREE.Color(h);
const CREAM = C(0xfff3da), WOOD = C(0xb98a5a), WOOD_D = C(0x8a6440), TEAL = C(0x239e9d), CORAL = C(0xe9574e), YELLOW = C(0xffc93d);
const TERRA = C(0xe8795d), STEEL = C(0x3d4a55), LEAF = C(0x5fb55a), LEAF_D = C(0x3f8a3c), STONE = C(0xd6cbbb);
const FLOWERS = [0xff7aa8, 0xffd34d, 0xff9a5a, 0xf2f2ff, 0xc792ea, 0xff5d6c].map(C);
const PARASOL = [CORAL, TEAL, YELLOW, C(0xc792ea)];

const seeded = (x: number, z: number) => {
  let s = (Math.abs(Math.round(x * 13 + z * 7)) % 99991) + 11;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
};

// ---- the stalls' boards: one canvas, three cells -------------------------------------------------------------------

const BOARDS = ['COCOS', 'ELOTES', 'AGUAS FRESCAS', 'GLOBOS', 'RASPADOS', 'PALETAS', 'ALGODONES'];
const BOARD_BG = ['#e9574e', '#ffc93d', '#239e9d', '#e9574e', '#2f6fa8', '#e8418a', '#8e5bd0'], BOARD_FG = ['#fff3da', '#7a3b12', '#fff3da', '#fff3da', '#fff3da', '#fff3da', '#fff3da'];
let boardMat: THREE.MeshStandardMaterial | null = null;
function boards(): THREE.MeshStandardMaterial {
  if (boardMat) return boardMat;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128 * BOARDS.length;
  const x = cv.getContext('2d')!;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  BOARDS.forEach((t, i) => {
    const y = i * 128;
    x.fillStyle = '#fff3da';
    x.beginPath();
    x.roundRect(4, y + 4, 504, 120, 22);
    x.fill();
    x.fillStyle = BOARD_BG[i];
    x.beginPath();
    x.roundRect(14, y + 14, 484, 100, 16);
    x.fill();
    x.fillStyle = BOARD_FG[i];
    let px = 78;
    do x.font = `900 ${px}px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif`;
    while (x.measureText(t).width > 440 && --px > 20);
    x.fillText(t, 256, y + 68);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  boardMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
  return boardMat;
}
/** The board of stall kind v, w × h, at a kit's local point, facing its +z (and a back copy facing -z). */
function board(g: THREE.Object3D, k: Kit, v: number, w: number, h: number, x: number, y: number, z: number, both = true) {
  for (const back of both ? [false, true] : [false]) {
    const geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), 1 - (v + 1) / BOARDS.length + uv.getY(i) / BOARDS.length);
    geo.scale(LOOK_S, LOOK_S, 1);
    const m = new THREE.Mesh(geo, boards());
    const p = new THREE.Vector3(x, y, back ? z - 0.02 : z + 0.02).applyMatrix4(k.base);
    m.position.copy(p);
    m.rotation.y = Math.atan2(k.base.elements[8], k.base.elements[10]) + (back ? Math.PI : 0);
    g.add(m);
  }
}

// ---- the pieces ----------------------------------------------------------------------------------------------------

/** A coin telescope (binoculars on a post) looking out along +z. */
function telescope(k: Kit) {
  k.cyl(STONE, 0.4, 0.45, 0.18, 0, -0.05, 0, 8);
  k.cyl(TEAL, 0.09, 0.12, 1.05, 0, 0.1, 0, 8);
  k.box(TEAL, 0.5, 0.08, 0.14, 0, 1.12, 0);
  for (const x of [-0.22, 0.22]) k.box(TEAL, 0.06, 0.3, 0.1, x, 1.28, 0);
  // the head: two tubes tilted up a little, a coin box under, eyepieces at the back
  k.box(YELLOW, 0.4, 0.26, 0.34, 0, 1.36, -0.02, 0, -0.18);
  for (const x of [-0.11, 0.11]) {
    k.geo(new THREE.CylinderGeometry(0.1, 0.085, 0.62, 10).rotateX(Math.PI / 2), YELLOW, x, 1.42, 0.12, -0.18, 0, 0);
    k.geo(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 8).rotateX(Math.PI / 2), STEEL, x, 1.36, -0.24, -0.18, 0, 0);
    k.geo(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 10).rotateX(Math.PI / 2), C(0x2f3d5c), x, 1.48, 0.43, -0.18, 0, 0);
  }
  k.box(STEEL, 0.16, 0.2, 0.12, 0, 1.12, 0.12);
}

/** A table under a parasol, three stools round it. */
function table(k: Kit, col: THREE.Color) {
  k.cyl(STEEL, 0.05, 0.08, 0.72, 0, 0, 0, 6);
  k.cyl(CREAM, 0.55, 0.55, 0.06, 0, 0.72, 0, 12);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4, x = Math.cos(a) * 0.95, z = Math.sin(a) * 0.95;
    k.cyl(STEEL, 0.04, 0.05, 0.42, x, 0, z, 5);
    k.cyl(col, 0.2, 0.2, 0.07, x, 0.42, z, 8);
  }
  k.cyl(CREAM, 0.03, 0.03, 2.3, 0, 0.78, 0, 5);
  k.geo(new THREE.ConeGeometry(1.45, 0.55, 8).translate(0, 0.27, 0), col, 0, 2.5, 0);
  k.geo(new THREE.CylinderGeometry(1.46, 1.46, 0.14, 8, 1, true), CREAM, 0, 2.48, 0);
  k.ball(CREAM, 0.06, 0, 3.08, 0);
}

/** A striped canopy over a stall, sloping down to the front (+z), w wide, from z0 to z1. */
function canopy(k: Kit, a: THREE.Color, b: THREE.Color, w: number, y0: number, y1: number, z0: number, z1: number) {
  const n = 7, sw = w / n, L = Math.hypot(z1 - z0, y1 - y0), tilt = Math.atan2(y0 - y1, z1 - z0);
  for (let i = 0; i < n; i++) k.box(i % 2 ? b : a, sw + 0.01, 0.06, L, -w / 2 + sw * (i + 0.5), (y0 + y1) / 2, (z0 + z1) / 2, 0, tilt);
  // the scalloped valance on the front
  for (let i = 0; i < n; i++) k.geo(new THREE.ConeGeometry(sw * 0.5, 0.28, 4).rotateX(Math.PI).rotateY(Math.PI / 4), i % 2 ? b : a, -w / 2 + sw * (i + 0.5), y1 - 0.14, z1 + 0.02, 0, 0, 0, 1, 1, 0.25);
}

/** A stall facing +z: v 0 cocos (wood, coral canopy, a pile of coconuts), 1 elotes (a cart with a big parasol and a
 *  steaming pot), 2 aguas frescas (teal counter, three big jars: jamaica, horchata, limón). */
function stall(g: THREE.Object3D, k: Kit, v: number) {
  if (v !== 0 && v !== 2) return cart(g, k, v);
  const main = v === 0 ? WOOD : TEAL, cap = v === 0 ? CORAL : TEAL, bar = v === 0 ? WOOD_D : CREAM;
  // the counter in front, the back shelf, four posts, the striped canopy, the board on its front
  k.box(main, 3.0, 1.0, 0.8, 0, 0.5, 0.6);
  k.box(bar, 3.15, 0.08, 0.95, 0, 1.04, 0.62);
  k.box(main, 3.0, 1.4, 0.4, 0, 0.7, -0.85);
  for (const x of [-1.45, 1.45]) for (const z of [-1.0, 0.95]) k.box(WOOD_D, 0.1, z > 0 ? 2.25 : 2.6, 0.1, x, z > 0 ? 1.12 : 1.3, z);
  canopy(k, cap, CREAM, 3.3, 2.65, 2.3, -1.2, 1.25);
  board(g, k, v, 1.9, 0.48, 0, 0.55, 1.01, false);
  board(g, k, v, 1.4, 0.36, 0, 2.05, 1.0);
  if (v === 0) {
    // coconuts heaped on the counter and in a crate, one open with a straw
    const pile = [[-0.9, 0], [-0.6, 0.1], [-0.75, 0.25], [-0.3, 0], [-0.55, -0.1], [0.9, 0.05], [1.15, -0.05]];
    pile.forEach(([x, z], i) => k.ball(i % 3 ? C(0x6aa84f) : C(0x8fc46a), 0.17, x, 1.22 + (i === 2 ? 0.2 : 0), 0.6 + z, 1, 0.9, 1));
    k.ball(C(0x6aa84f), 0.17, 0.4, 1.22, 0.6);
    k.cyl(CREAM, 0.12, 0.12, 0.03, 0.4, 1.36, 0.6, 8);
    k.box(CORAL, 0.03, 0.4, 0.03, 0.43, 1.52, 0.6, 0, 0, -0.2);
    k.box(WOOD_D, 0.9, 0.5, 0.6, 1.9, 0.25, 0.4);
    for (let i = 0; i < 4; i++) k.ball(C(0x6aa84f), 0.17, 1.65 + (i % 2) * 0.45, 0.6, 0.27 + (i >> 1) * 0.28);
    k.box(YELLOW, 0.5, 0.06, 0.9, -1.0, 1.09, -0.85); // the machete board
  } else {
    // three big jars with their colours, ladles, glasses
    [C(0xc2185b), C(0xf5ecd8), C(0x8bd450)].forEach((c, i) => {
      const x = -0.9 + i * 0.9;
      k.cyl(c, 0.26, 0.24, 0.52, x, 1.08, 0.55, 12);
      k.cyl(C(0xdff3f5), 0.27, 0.27, 0.08, x, 1.6, 0.55, 12);
      k.cyl(TEAL, 0.12, 0.12, 0.06, x, 1.68, 0.55, 8);
    });
    for (let i = 0; i < 5; i++) k.cyl(C(0xdff3f5), 0.06, 0.05, 0.16, -1.2 + i * 0.6, 1.08, 1.0, 6);
    k.box(CORAL, 2.6, 0.12, 0.3, 0, 1.5, -0.85);
  }
}

/** A street cart facing +z (its long side along x): a box on two wheels, handles at the back, a parasol; what it sells
 *  on top. v 1 elotes (pot + steam, corn), 3 globos (a big bunch of balloons on a pole), 4 raspados (a block of ice,
 *  rows of syrup bottles), 5 paletas (a pink cooler, paletas on a board), 6 algodones (a rack of cotton candy). */
function cart(g: THREE.Object3D, k: Kit, v: number) {
  const body = [CREAM, CREAM, CREAM, C(0x8dd3f0), C(0xffb3c7), C(0xd8c4f2)][v - 1] ?? CREAM;
  const trim = [YELLOW, YELLOW, CORAL, C(0x2f6fa8), C(0xe8418a), C(0x8e5bd0)][v - 1] ?? YELLOW;
  k.box(body, 1.9, 0.75, 0.95, 0, 0.75, 0);
  k.box(trim, 1.92, 0.16, 0.97, 0, 0.72, 0);
  k.box(v === 1 ? STEEL : trim, 1.95, 0.06, 1.0, 0, 1.15, 0);
  for (const x of [-0.8, 0.8]) {
    k.torus(C(0x2f3d5c), 0.32, 0.07, x, 0.36, 0, 0, Math.PI / 2, 0, Math.PI * 2, 12);
    k.cyl(STEEL, 0.05, 0.05, 0.36, x, 0.18, 0, 6);
  }
  k.box(STEEL, 0.06, 0.06, 0.6, -0.7, 1.0, -0.62, 0, 0.4), k.box(STEEL, 0.06, 0.06, 0.6, 0.7, 1.0, -0.62, 0, 0.4);
  const parasol = (c: THREE.Color, rim: THREE.Color) => {
    k.cyl(CREAM, 0.035, 0.035, 2.2, 0.85, 1.15, -0.35, 6);
    k.geo(new THREE.ConeGeometry(1.4, 0.6, 8).translate(0, 0.3, 0), c, 0.85, 3.05, -0.35);
    k.geo(new THREE.CylinderGeometry(1.41, 1.41, 0.16, 8, 1, true), rim, 0.85, 3.02, -0.35);
  };
  if (v === 1) {
    k.cyl(C(0xc9ced6), 0.3, 0.26, 0.5, -0.45, 1.18, 0, 12);
    k.cyl(CREAM, 0.31, 0.31, 0.05, -0.45, 1.68, 0, 12);
    for (let i = 0; i < 2; i++) k.ball(C(0xf4f1ea), 0.09 + i * 0.03, -0.45 + i * 0.06, 1.8 + i * 0.18, 0, 1.3, 0.6, 1.3); // (steam)
    for (let i = 0; i < 5; i++) k.geo(new THREE.CapsuleGeometry(0.06, 0.22, 2, 6).rotateZ(Math.PI / 2), YELLOW, 0.35 + (i % 2) * 0.1, 1.24, -0.25 + i * 0.12, 0, 0.2 * (i - 2), 0);
    parasol(YELLOW, CORAL);
  } else if (v === 3) {
    // the balloons: a pole, strings fanning out, a bunch of 14 round balloons in turns of colour at 3–4.6 m
    k.cyl(WOOD_D, 0.04, 0.05, 2.4, 0.6, 1.15, 0, 6);
    const cols = [CORAL, YELLOW, TEAL, C(0xc792ea), C(0xff7aa8), C(0x5fb5ff), C(0x8bd450)];
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, r = 0.25 + (i % 3) * 0.22, y = 3.0 + (i % 4) * 0.4 + (i % 3) * 0.12, bx = 0.6 + Math.cos(a) * r, bz = Math.sin(a) * r;
      k.ball(cols[i % cols.length], 0.24, bx, y, bz, 1, 1.18, 1, 1);
      k.box(C(0xf4f1ea), 0.012, y - 3.5, 0.012, (bx + 0.6) / 2, (y + 3.5) / 2 - 0.15, bz / 2, 0, -bz * 0.2, (bx - 0.6) * 0.2);
    }
    // and a few on the cart's corners
    for (const [x, c] of [[-0.85, TEAL], [-0.6, CORAL]] as const) {
      k.box(C(0xf4f1ea), 0.012, 1.0, 0.012, x, 1.65, 0.3);
      k.ball(c, 0.2, x, 2.2, 0.3, 1, 1.18, 1, 1);
    }
  } else if (v === 4) {
    k.box(C(0xe4f6fb), 0.45, 0.32, 0.4, -0.5, 1.34, 0);
    const syr = [C(0xe8418a), C(0x8bd450), C(0xffc93d), C(0x5fb5ff), C(0xff9a5a), C(0xc792ea)];
    for (let i = 0; i < 6; i++) {
      k.cyl(syr[i], 0.06, 0.06, 0.34, 0.05 + (i % 3) * 0.2, 1.18, -0.2 + Math.floor(i / 3) * 0.3, 8);
      k.cyl(CREAM, 0.03, 0.03, 0.1, 0.05 + (i % 3) * 0.2, 1.52, -0.2 + Math.floor(i / 3) * 0.3, 6);
    }
    parasol(C(0x5fb5ff), CREAM);
  } else if (v === 5) {
    k.box(C(0xffd6e2), 1.2, 0.4, 0.8, -0.2, 1.38, 0);
    k.box(CREAM, 1.24, 0.08, 0.84, -0.2, 1.62, 0);
    const pal = [C(0xe8418a), C(0x8bd450), C(0xffc93d), C(0xff9a5a), C(0x7a4a2a)];
    for (let i = 0; i < 5; i++) {
      k.box(pal[i], 0.14, 0.28, 0.06, -0.6 + i * 0.2, 1.9, 0.3);
      k.box(C(0xd9c2a2), 0.03, 0.16, 0.03, -0.6 + i * 0.2, 1.7, 0.3);
    }
    k.box(CREAM, 1.1, 0.06, 0.1, -0.2, 1.66, 0.3);
    parasol(C(0xff86b8), CREAM);
  } else {
    // cotton candy: a pole with arms, a pink or blue cloud on each
    k.cyl(WOOD_D, 0.04, 0.05, 1.9, 0.5, 1.15, 0, 6);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, y = 2.0 + (i % 3) * 0.35, x = 0.5 + Math.cos(a) * 0.42, z = Math.sin(a) * 0.42;
      k.box(C(0xd9c2a2), 0.03, 0.03, 0.42, (x + 0.5) / 2, y - 0.1, z / 2, 0, -a + Math.PI / 2, 0);
      k.ball(i % 2 ? C(0xff9cc8) : C(0x9fd6ff), 0.24, x, y + 0.08, z, 1, 1.2, 1, 1);
    }
    k.cyl(C(0xc9ced6), 0.32, 0.28, 0.3, -0.45, 1.18, 0, 12);
  }
  board(g, k, v, 1.5, 0.38, 0, 0.95, 0.49, false);
}

/** A terracotta planter: an agave (v 0) or flowers and a small shrub (v 1). */
function planter(k: Kit, v: number, rnd: () => number) {
  k.cyl(TERRA, 0.72, 0.58, 0.68, 0, 0, 0, 10);
  k.cyl(C(0xd8664a), 0.78, 0.78, 0.1, 0, 0.62, 0, 10);
  k.cyl(C(0x7a5a3e), 0.66, 0.66, 0.04, 0, 0.66, 0, 10);
  if (v === 0) {
    const a = new Kit(k.b, 0, 0, 0);
    a.base.copy(k.base).multiply(new THREE.Matrix4().makeTranslation(0, 0.66, 0));
    agave(a, 0, 0, 0.75, rnd);
    return;
  }
  k.ball(LEAF_D, 0.5, 0, 1.05, 0, 1, 0.9, 1);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    k.ball(i % 2 ? LEAF : LEAF_D, 0.24, Math.cos(a) * 0.5, 0.82, Math.sin(a) * 0.5);
    k.ball(FLOWERS[(i + Math.floor(rnd() * 3)) % FLOWERS.length], 0.15, Math.cos(a) * 0.55, 1.0 + rnd() * 0.2, Math.sin(a) * 0.55);
  }
}

/** A ring of flowers round a tower's foot (radius r), a stone kerb outside. */
function bed(k: Kit, r: number, rnd: () => number) {
  k.torus(STONE, r + 0.55, 0.12, 0, 0.08, 0, Math.PI / 2, 0, 0, Math.PI * 2, 32);
  k.geo(new THREE.RingGeometry(r - 0.5, r + 0.5, 32, 1).rotateX(-Math.PI / 2), C(0x7fb24e), 0, 0.06, 0);
  const n = Math.round(r * 5);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.1, rr = r + (rnd() - 0.5) * 0.5;
    k.ball(i % 2 ? LEAF : LEAF_D, 0.28, Math.cos(a) * rr, 0.22, Math.sin(a) * rr, 1, 0.75, 1);
    k.ball(FLOWERS[i % FLOWERS.length], 0.16, Math.cos(a) * rr, 0.42, Math.sin(a) * rr, 1, 0.8, 1);
  }
}

/** Life size read as toys from the van (like the shops' things): the pieces are drawn this much bigger (colliders: level.ts). */
const LOOK_S = 1.35;

/** A sagging string from a to b: papel picado (v 0, little flags in turns of colour) or round bulbs (v 1). */
function string(b: Builder, a: { x: number; y: number; z: number }, c: { x: number; y: number; z: number }, v: number, seed: number) {
  const k = new Kit(b, 0, 0, 0);
  if (v === 2) {
    // (on two striped poles standing on the rails' line)
    for (const p of [a, c]) {
      k.cyl(CREAM, 0.07, 0.08, 5.4, p.x, p.y - 5.2, p.z, 6);
      for (let j = 0; j < 3; j++) k.cyl(TEAL, 0.085, 0.085, 0.35, p.x, p.y - 4.4 + j * 1.4, p.z, 6);
      k.ball(YELLOW, 0.14, p.x, p.y + 0.25, p.z);
    }
    v = 0;
  }
  const L = Math.hypot(c.x - a.x, c.z - a.z), sag = Math.min(1.4, 0.06 * L), yaw = Math.atan2(c.x - a.x, c.z - a.z);
  const P = (t: number) => new THREE.Vector3(a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t - 4 * sag * t * (1 - t), a.z + (c.z - a.z) * t);
  const n = Math.max(4, Math.round(L / 1.2));
  for (let i = 0; i < n; i++) {
    const p = P(i / n), q = P((i + 1) / n), d = q.clone().sub(p), l = d.length();
    k.geo(new THREE.BoxGeometry(0.025, 0.025, l), STEEL, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2, -Math.atan2(d.y, Math.hypot(d.x, d.z)), yaw, 0);
  }
  const m = Math.max(3, Math.round(L / (v ? 1.1 : 0.75)));
  for (let i = 1; i < m; i++) {
    const p = P(i / m), col = v ? (i % 2 ? CREAM : YELLOW) : FLOWERS[(i + seed) % FLOWERS.length];
    if (v) k.ball(col, 0.1, p.x, p.y - 0.12, p.z);
    else k.geo(new THREE.BoxGeometry(0.5, 0.42, 0.015).translate(0, -0.23, 0), col, p.x, p.y, p.z, 0, yaw + Math.PI / 2, 0);
  }
}

/** One item of LOOKOUT_DRESS into a tile (b: its kit Builder, g: its group for the boards). */
export function lookoutItem(b: Builder, g: THREE.Object3D, it: LookoutItem, i: number) {
  if (it.prop) return; // (a knockable prop now: view.ts draws it)
  if (it.kind === 'string') return it.to && string(b, it, it.to, it.v, i);
  if (it.kind === 'shrubs') return shrubs(b, it);
  const k = new Kit(b, it.x, it.y, it.z, it.yaw, it.kind === 'bed' ? 1 : LOOK_S), rnd = seeded(it.x, it.z);
  if (it.kind === 'telescope') telescope(k);
  else if (it.kind === 'table') table(k, PARASOL[i % PARASOL.length]);
  else if (it.kind === 'stall') stall(g, k, it.v);
  else if (it.kind === 'planter') planter(k, it.v, rnd);
  else if (it.kind === 'bed') bed(k, it.v, rnd);
  else if (it.kind === 'balloons') balloons(k, it.v);
}

/** A clump on a hillside (2026-12-21, user: "alrededor de su subida pon flores y árboles"): bushes in flower (one
 *  colour per clump, like bougainvillea) and now and then an agave, each piece on the slope: `to` = the ground's
 *  gradient (dy/dx, dy/dz), v = the clump's radius. */
function shrubs(b: Builder, it: LookoutItem) {
  const rnd = seeded(it.x, it.z), gx = it.to?.x ?? 0, gz = it.to?.z ?? 0, R = it.v, n = 3 + Math.floor(rnd() * 3);
  const fl = FLOWERS[Math.floor(rnd() * FLOWERS.length)], fl2 = FLOWERS[Math.floor(rnd() * FLOWERS.length)];
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = i === 0 ? 0 : R * (0.45 + rnd() * 0.55), x = Math.cos(a) * d, z = Math.sin(a) * d;
    const k = new Kit(b, it.x + x, it.y + gx * x + gz * z - 0.12, it.z + z, 0, 1);
    if (i === 1 && rnd() < 0.45) { agave(k, 0, 0, 0.8 + rnd() * 0.3, rnd); continue; }
    const s = 0.75 + rnd() * 0.6;
    k.ball(i % 2 ? LEAF : LEAF_D, 0.62 * s, 0, 0.32 * s, 0, 1, 0.72, 1);
    for (let j = 0; j < 4; j++) {
      const t = rnd() * Math.PI * 2, r = 0.38 * s;
      k.ball(j % 3 ? fl : fl2, 0.17 * s, Math.cos(t) * r, 0.55 * s, Math.sin(t) * r);
    }
  }
}

/** Three balloons tied to a rail post, swaying a little apart. */
function balloons(k: Kit, v: number) {
  const cols = [CORAL, YELLOW, TEAL, C(0xc792ea), C(0xff7aa8), C(0x5fb5ff), C(0x8bd450)];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.28, y = 1.7 + (i % 2) * 0.35, z = (i === 1 ? 0.12 : -0.05);
    k.box(C(0xf4f1ea), 0.012, y - 0.8, 0.012, x / 2, (y + 0.8) / 2 - 0.1, z / 2, 0, 0, -x * 0.3);
    k.ball(cols[(v * 2 + i) % cols.length], 0.2, x, y, z, 1, 1.18, 1, 1);
  }
}

// ---- el Mirador's boardwalk (2026-12-20, user: "en las orillas un mirador" like el mirador del Faro, all round) -----

/** A park bench (draw only: nobody drives up there), facing +z. */
function bench(k: Kit) {
  for (const x of [-0.75, 0.75]) {
    k.box(C(0x2f3d5c), 0.08, 0.45, 0.5, x, 0.22, 0);
    k.box(C(0x2f3d5c), 0.08, 0.5, 0.08, x, 0.7, -0.22);
  }
  for (const z of [-0.12, 0.08, 0.26]) k.box(WOOD, 1.8, 0.07, 0.16, 0, 0.47, z);
  for (const y of [0.68, 0.86]) k.box(WOOD, 1.8, 0.14, 0.05, 0, y, -0.26, 0, -0.12);
}
/** A lamp post (draw only): petrol pole, a cream lantern with a warm glass. */
function walkLamp(k: Kit) {
  k.cyl(PETROL_D, 0.12, 0.16, 0.4, 0, 0, 0, 8);
  k.cyl(PETROL_D, 0.06, 0.07, 3.4, 0, 0.4, 0, 6);
  k.box(PETROL_D, 0.42, 0.08, 0.42, 0, 3.8, 0);
  k.box(C(0xffe6a0), 0.32, 0.46, 0.32, 0, 4.07, 0);
  k.geo(new THREE.ConeGeometry(0.34, 0.3, 4).translate(0, 0.15, 0), PETROL_D, 0, 4.3, 0, 0, Math.PI / 4, 0);
}
const PETROL_D = C(0x17636b), POST_W = C(0xa86f45), RAIL_C = C(0xfff1dc);

type Walk = { pts: { x: number; z: number }[]; ys: number[]; out: { x: number; z: number }[]; ws: number[] };
export interface WalkJob { x: number; z: number; fn: (b: Builder, g: THREE.Object3D) => void }
/** The boardwalk's pieces for town.ts's tiles: the deck (planks: `wood`, world-length UVs), its edge, posts down to the
 *  hill, the outer wood rail; on it benches and telescopes looking out, planters, two carts, balloons on the rail, lamps
 *  with strings of bulbs between them. */
export function walkJobs(walks: Walk[], wood: THREE.Material, groundY: (x: number, z: number) => number): WalkJob[] {
  const jobs: WalkJob[] = [];
  walks.forEach((w, wi) => {
    const n = w.pts.length, inner = 0.45;
    const P = (i: number, t: number) => ({ x: w.pts[i].x + w.out[i].x * t, z: w.pts[i].z + w.out[i].z * t });
    const Y = (i: number) => w.ys[i] + 0.16;
    const acc = [0];
    for (let i = 1; i < n; i++) acc.push(acc[i - 1] + Math.hypot(w.pts[i].x - w.pts[i - 1].x, w.pts[i].z - w.pts[i - 1].z));
    for (let i0 = 0; i0 < n - 1; i0 += 6) {
      const i1 = Math.min(n - 1, i0 + 6), m = P((i0 + i1) >> 1, 4);
      jobs.push({
        x: m.x, z: m.z, fn: (b, g) => {
          // the planks
          const pos: number[] = [], uv: number[] = [];
          for (let i = i0; i < i1; i++) {
            const a0 = P(i, inner), a1 = P(i, w.ws[i]), b0 = P(i + 1, inner), b1 = P(i + 1, w.ws[i + 1]), ya = Y(i), yb = Y(i + 1);
            const q = [[a0.x, ya, a0.z, acc[i] / 4, 0], [b0.x, yb, b0.z, acc[i + 1] / 4, 0], [b1.x, yb, b1.z, acc[i + 1] / 4, w.ws[i + 1] / 4], [a1.x, ya, a1.z, acc[i] / 4, w.ws[i] / 4]];
            for (const t of [0, 2, 1, 0, 3, 2]) (pos.push(q[t][0], q[t][1], q[t][2]), uv.push(q[t][3], q[t][4]));
          }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
          geo.computeVertexNormals();
          // (wound so its face looks up)
          const nrm = geo.attributes.normal;
          if (nrm.count && nrm.getY(0) < 0) {
            for (let v = 0; v < pos.length; v += 9) for (let c = 0; c < 3; c++) [pos[v + 3 + c], pos[v + 6 + c]] = [pos[v + 6 + c], pos[v + 3 + c]];
            for (let v = 0; v < uv.length; v += 6) for (let c = 0; c < 2; c++) [uv[v + 2 + c], uv[v + 4 + c]] = [uv[v + 4 + c], uv[v + 2 + c]];
            geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
            geo.computeVertexNormals();
          }
          const mesh = new THREE.Mesh(geo, wood);
          mesh.receiveShadow = true;
          g.add(mesh);
          // the edge board, the underside, the outer rail, posts down to the ground
          const k = new Kit(b, 0, 0, 0);
          for (let i = i0; i < i1; i++) {
            const a = P(i, w.ws[i]), c = P(i + 1, w.ws[i + 1]), ya = Y(i), yb = Y(i + 1), o = w.out[i];
            b.quad([[a.x, ya - 0.45, a.z], [c.x, yb - 0.45, c.z], [c.x, yb + 0.02, c.z], [a.x, ya + 0.02, a.z]], [WU, WU, WU, WU], [o.x, 0, o.z], WOOD_D);
            const a0 = P(i, inner), c0 = P(i + 1, inner);
            b.quad([[a0.x, ya - 0.45, a0.z], [a.x, ya - 0.45, a.z], [c.x, yb - 0.45, c.z], [c0.x, yb - 0.45, c0.z]], [WU, WU, WU, WU], [0, -1, 0], WOOD_D);
            const len = Math.hypot(c.x - a.x, c.z - a.z), yaw = Math.atan2(c.x - a.x, c.z - a.z), mx = (a.x + c.x) / 2, mz = (a.z + c.z) / 2, my = (ya + yb) / 2;
            for (const h of [0.55, 1.05]) k.box(RAIL_C, 0.12, 0.12, len + 0.12, mx - o.x * 0.12, my + h, mz - o.z * 0.12, yaw);
            for (const t of [0, 0.5]) {
              const px = a.x + (c.x - a.x) * t - o.x * 0.12, pz = a.z + (c.z - a.z) * t - o.z * 0.12, py = ya + (yb - ya) * t;
              k.box(POST_W, 0.16, 1.2, 0.16, px, py + 0.55, pz, yaw);
            }
            if (i % 2 === 0)
              for (const t of [w.ws[i] - 0.4, w.ws[i] * 0.5]) {
                const p = P(i, t), gy = groundY(p.x, p.z), top = ya - 0.45;
                if (top - gy > 0.3) k.box(POST_W, 0.3, top - gy + 0.4, 0.3, p.x, (top + gy - 0.4) / 2, p.z);
              }
          }
        },
      });
    }
    // things on it: a station every 9 m, a lamp every 18 m (bulbs strung between them)
    const frame = (d: number) => {
      let i = 1;
      while (i < n - 1 && acc[i] < d) i++;
      const u = Math.max(0, Math.min(1, (d - acc[i - 1]) / ((acc[i] - acc[i - 1]) || 1)));
      const L = (t: number) => {
        const a = P(i - 1, t), c = P(i, t);
        return { x: a.x + (c.x - a.x) * u, z: a.z + (c.z - a.z) * u };
      };
      const o = w.out[i], ww = w.ws[i - 1] + (w.ws[i] - w.ws[i - 1]) * u, y = Y(i - 1) + (Y(i) - Y(i - 1)) * u;
      return { L, o, ww, y, yaw: Math.atan2(o.x, o.z) };
    };
    const total = acc[n - 1];
    let st = 0;
    const lamps: { x: number; y: number; z: number }[] = [];
    for (let d = 4; d < total - 3; d += 9, st++) {
      const f = frame(d), seq = st % 6;
      const at = (t: number) => f.L(Math.min(t, f.ww - 0.6));
      const add = (fn: (b: Builder, g: THREE.Object3D) => void, p: { x: number; z: number }) => jobs.push({ x: p.x, z: p.z, fn });
      if (seq === 0 || seq === 3) { const p = at(f.ww - 1.1); add((b) => bench(new Kit(b, p.x, f.y, p.z, f.yaw, LOOK_S)), p); }
      else if (seq === 1) { const p = at(f.ww - 0.9); add((b) => telescope(new Kit(b, p.x, f.y, p.z, f.yaw, LOOK_S)), p); }
      else if (seq === 2) { const p = at(1.8); add((b) => planter(new Kit(b, p.x, f.y, p.z, 0, LOOK_S), st % 4 ? 1 : 0, seeded(p.x, p.z)), p); }
      else if (seq === 4 && st % 12 === 4) { const p = at(2.2); add((b, g) => cart(g, new Kit(b, p.x, f.y, p.z, f.yaw, LOOK_S), wi % 2 ? 5 : 3), p); }
      else { const p = at(f.ww - 1.1); add((b) => bench(new Kit(b, p.x, f.y, p.z, f.yaw, LOOK_S)), p); }
      // balloons on the rail
      if (st % 2 === 0) { const p = f.L(f.ww - 0.15); add((b) => balloons(new Kit(b, p.x, f.y, p.z, f.yaw + Math.PI / 2, LOOK_S), st), p); }
      if (st % 2 === 1) {
        const p = f.L(1.0);
        lamps.push({ x: p.x, y: f.y + 4.1, z: p.z });
        add((b) => walkLamp(new Kit(b, p.x, f.y, p.z, 0, 1)), p);
      }
    }
    for (let i = 0; i + 1 < lamps.length; i++) {
      const a = lamps[i], c = lamps[i + 1];
      jobs.push({ x: (a.x + c.x) / 2, z: (a.z + c.z) / 2, fn: (b) => string(b, a, c, i % 3 === 0 ? 0 : 1, i) });
    }
  });
  return jobs;
}
const WU = WHITE_UV;
