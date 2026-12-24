// la Plaza Comercial's front (2026-12-21, the user's picture: a plaza with stalls, a fountain, planters and on the grass
// side plants and lamps): the pieces level.ts lays out in PLAZA_DRESS. All baked into the tile's kit Builder (no new
// draw call); the knockable things (carts, tables, benches, lanterns) are street props, palms are STREET_TREES.
import * as THREE from 'three';
import { Builder, WHITE_UV } from './facade-kit.ts';
import { Kit, agave } from './landmarks.ts';
import type { PlazaPiece } from '../sim/level.ts';

const C = (h: number) => new THREE.Color(h);
const IVORY = C(0xfbf1dc), IVORY_D = C(0xeadcc0), CORAL = C(0xe8665c), TEAL = C(0x2bb3b1), WATER = C(0x7fd6e3), WATER_D = C(0x46b8cf);
const WOOD = C(0xb98352), WOOD_D = C(0x8f5f37), SOIL = C(0x7a5a3e), LEAF = C(0x5fb55a), LEAF_D = C(0x3f8a3c), SAND = C(0xf0dcae);
const FLOWERS = [C(0xff6fa5), C(0xe8418a), C(0xffc93d), C(0xffffff), C(0xff8a5c)];
const DOLPHIN = C(0x6fa3d6), DOLPHIN_D = C(0x4f7fb5);

function seeded(x: number, z: number) {
  let s = (Math.floor(x * 73.1) ^ Math.floor(z * 19.7)) >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function plazaPiece(b: Builder, p: PlazaPiece, groundY: (x: number, z: number) => number) {
  if (p.kind === 'path') return path(b, p.pts ?? [], groundY);
  const k = new Kit(b, p.x, p.y, p.z, p.yaw), rnd = seeded(p.x, p.z);
  if (p.kind === 'fountain') fountain(k);
  else if (p.kind === 'pergola') pergola(k, rnd);
  else if (p.kind === 'island') island(k, rnd);
  else if (p.kind === 'agaves') for (let i = 0; i < 3; i++) agave(k, (i - 1) * 1.3 + (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 1.2, 0.75 + rnd() * 0.35, rnd);
}

/** A round basin (ivory rim, two water tones), a fluted pedestal with a shell bowl, three dolphins leaping round it
 *  with arcs of water from their mouths. ~9.6 m across (its collider: a low hidden block). */
function fountain(k: Kit) {
  k.cyl(IVORY_D, 4.8, 4.9, 0.25, 0, 0, 0, 32);
  k.geo(new THREE.TorusGeometry(4.55, 0.32, 6, 40).rotateX(Math.PI / 2), IVORY, 0, 0.72, 0);
  k.cyl(IVORY, 4.75, 4.75, 0.7, 0, 0.05, 0, 32);
  k.cyl(WATER, 4.3, 4.3, 0.06, 0, 0.62, 0, 32);
  k.geo(new THREE.RingGeometry(1.4, 2.6, 24).rotateX(-Math.PI / 2), WATER_D, 0, 0.66, 0);
  k.geo(new THREE.TorusGeometry(4.25, 0.06, 4, 40).rotateX(Math.PI / 2), TEAL, 0, 0.66, 0);
  // the pedestal and its bowl
  k.cyl(IVORY, 0.75, 1.0, 1.6, 0, 0.6, 0, 12);
  k.geo(new THREE.SphereGeometry(1.5, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), IVORY, 0, 2.6, 0);
  k.cyl(WATER, 1.35, 1.35, 0.05, 0, 2.55, 0, 16);
  k.cyl(CORAL, 0.25, 0.3, 0.7, 0, 2.6, 0, 8);
  k.ball(WATER, 0.35, 0, 3.4, 0, 1, 1.4, 1);
  // the dolphins: a long body along the arc of its leap (nose up, out of the water), a snout, a flat tail, a dorsal fin;
  // an arc of water out of its mouth into the basin
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3, ca = Math.cos(a), sa = Math.sin(a), r = 2.7, ry = -a;
    // (local frame: x out from the middle, the dolphin leaping outwards and up at 40°)
    const at = (lx: number, ly: number) => ({ x: ca * (r + lx), y: ly, z: sa * (r + lx) });
    const tilt = 0.45;
    const body = at(0, 1.55), nose = at(Math.cos(tilt) * 1.25, 1.55 + Math.sin(tilt) * 1.25), tail = at(-Math.cos(tilt) * 1.2, 1.55 - Math.sin(tilt) * 1.2);
    k.geo(new THREE.SphereGeometry(0.5, 16, 10), DOLPHIN, body.x, body.y, body.z, 0, ry, tilt, 2.4, 1, 0.95);
    k.geo(new THREE.SphereGeometry(0.42, 10, 6), C(0xf6d2b8), body.x, body.y - 0.12, body.z, 0, ry, tilt, 2.0, 0.7, 0.8);
    k.geo(new THREE.ConeGeometry(0.16, 0.6, 8).rotateZ(-Math.PI / 2), DOLPHIN_D, nose.x, nose.y, nose.z, 0, ry, tilt);
    for (const s of [-1, 1]) k.geo(new THREE.ConeGeometry(0.28, 0.9, 3).rotateX(s * Math.PI / 2), DOLPHIN_D, tail.x + sa * s * 0.35, tail.y - 0.1, tail.z - ca * s * 0.35, 0, ry, tilt + 0.3, 1, 1, 0.3);
    const fin = at(-0.1, 2.15);
    k.geo(new THREE.ConeGeometry(0.22, 0.6, 4), DOLPHIN_D, fin.x, fin.y, fin.z, 0, ry, -0.5, 1, 1, 0.35);
    for (const s of [-1, 1]) { const f = at(0.2, 1.3); k.geo(new THREE.BoxGeometry(0.5, 0.08, 0.3), DOLPHIN_D, f.x + sa * s * 0.45, f.y, f.z - ca * s * 0.45, 0, ry, tilt - 0.4); }
    // its eye
    for (const s of [-1, 1]) { const e = at(0.85, 2.3); k.ball(C(0x2e2a30), 0.06, e.x + sa * s * 0.33, e.y, e.z - ca * s * 0.33); }
    const m0 = at(Math.cos(tilt) * 1.5, 1.55 + Math.sin(tilt) * 1.5);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(m0.x, m0.y, m0.z), new THREE.Vector3(ca * (r + 2.6), m0.y + 0.9, sa * (r + 2.6)), new THREE.Vector3(ca * 4.0, 0.65, sa * 4.0));
    k.geo(new THREE.TubeGeometry(curve, 10, 0.07, 5), WATER, 0, 0, 0);
  }
}

/** A wooden pergola 10 × 4 m: six posts, two beams, slats across, bougainvillea over one end; two benches under it
 *  are street props. Its posts are hidden blocks. */
function pergola(k: Kit, rnd: () => number) {
  for (const x of [-4.6, 0, 4.6])
    for (const z of [-1.8, 1.8]) {
      k.box(IVORY_D, 0.5, 0.3, 0.5, x, 0.15, z);
      k.box(WOOD, 0.3, 2.9, 0.3, x, 1.75, z);
    }
  for (const z of [-1.8, 1.8]) k.box(WOOD_D, 10.6, 0.3, 0.22, 0, 3.3, z);
  for (let x = -5; x <= 5.01; x += 0.7) k.box(WOOD, 0.14, 0.14, 4.6, x, 3.52, 0);
  for (let i = 0; i < 14; i++) {
    const x = 2 + rnd() * 3.2, z = (rnd() - 0.5) * 4;
    k.ball(i % 3 ? LEAF : LEAF_D, 0.45, x, 3.7, z, 1, 0.6, 1);
    if (i % 2) k.ball(FLOWERS[i % 2], 0.28, x + 0.2, 3.9, z, 1, 0.7, 1);
  }
  for (const z of [-1.8, 1.8]) for (let y = 0.5; y < 3; y += 0.5) k.ball(LEAF_D, 0.28, 4.6 + (rnd() - 0.5) * 0.3, y, z + (rnd() - 0.5) * 0.3);
}

/** A raised flower bed 7 × 3.4 m with rounded ends: an ivory kerb with a coral band, soil, shrubs and flowers (the
 *  palm in it is a STREET_TREE, the bench in front a street prop). */
function island(k: Kit, rnd: () => number) {
  const shape = (o: number) => {
    const s = new THREE.Shape(), hw = 3.5 - 1.7 + o, r = 1.7 + o;
    s.absarc(hw, 0, r, -Math.PI / 2, Math.PI / 2, false);
    s.absarc(-hw, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
    return s;
  };
  const ext = (o: number, h: number) => new THREE.ExtrudeGeometry(shape(o), { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2);
  k.geo(ext(0, 0.55), IVORY, 0, 0, 0);
  k.geo(ext(0.03, 0.12), CORAL, 0, 0.42, 0);
  k.geo(ext(-0.22, 0.04), SOIL, 0, 0.55, 0);
  for (let i = 0; i < 18; i++) {
    const x = (rnd() - 0.5) * 5.6, z = (rnd() - 0.5) * 2.2;
    if (Math.abs(x - 1.6) < 0.6 && Math.abs(z) < 0.6) continue;
    k.ball(i % 3 ? LEAF : LEAF_D, 0.32 + rnd() * 0.15, x, 0.8, z, 1, 0.8, 1);
    k.ball(FLOWERS[i % FLOWERS.length], 0.15, x + 0.1, 1.08, z, 1, 0.8, 1);
  }
}

/** A winding sand path, 2.4 m wide, draped on the ground. */
function path(b: Builder, pts: { x: number; z: number }[], groundY: (x: number, z: number) => number) {
  const hw = 1.2;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], c = pts[i + 1];
    if (Math.hypot(c.x - a.x, c.z - a.z) > 3) continue; // (a gap where a way in crosses it)
    const n = (p: { x: number; z: number }, q: { x: number; z: number }) => { const l = Math.hypot(q.x - p.x, q.z - p.z) || 1; return { x: -(q.z - p.z) / l, z: (q.x - p.x) / l }; };
    const na = n(pts[Math.max(0, i - 1)], c), nc = n(a, pts[Math.min(pts.length - 1, i + 2)]);
    const q = [[a.x + na.x * hw, a.z + na.z * hw], [a.x - na.x * hw, a.z - na.z * hw], [c.x - nc.x * hw, c.z - nc.z * hw], [c.x + nc.x * hw, c.z + nc.z * hw]];
    b.quad(q.map(([x, z]) => [x, groundY(x, z) + 0.06, z]), [WHITE_UV, WHITE_UV, WHITE_UV, WHITE_UV], [0, 1, 0], SAND);
  }
}
