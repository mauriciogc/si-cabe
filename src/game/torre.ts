// la Torre de la Bahía (2026-12-21, the user's picture + spec): a ~61 m lookout tower on its own wooden plaza off el
// Malecón de la Bahía (level.ts `torreAt`, its feet a hidden octagon of colliders). Four ivory columns that lean in and
// narrow as they rise (a gentle curve), a teal lattice shaft between them with coral zigzag stairs up its two faces,
// two coral rings holding it all, and on top a 360° terrace (coral underside, glass rail) under a turquoise pagoda roof
// with a golden finial; the terrace and roof turn very slowly (a panoramic ride). An octagonal wooden plinth with a
// coral trim at its foot. Budget: everything that stands still goes into the tile's kit Builder (no new draw call);
// the turning top is one mesh (+1 call). Far away the stairs and the lattice are thin enough to drop out by themselves
// in the fog; the silhouette (columns, rings, terrace) is what reads.
import * as THREE from 'three';
import { Builder } from './facade-kit.ts';
import { Kit } from './landmarks.ts';

const IVORY = 0xfbf1dc, IVORY_D = 0xeadcc0, CORAL = 0xe8665c, CORAL_D = 0xc9564d, TEAL = 0x2bb3b1, TEAL_D = 0x1f8f8e;
const GOLD = 0xf2c14e, WOOD = 0xc89a6a, WOOD_D = 0x9c6f45, GLASS = 0xbfe9ef;

/** Height of the terrace's floor over the plaza, and of the tip of the finial. */
export const TORRE_DECK = 50, TORRE_TOP = 61;
/** How far a column stands from the axis at height h (0 at the plaza, TORRE_DECK at the terrace). */
const colR = (h: number) => 2.6 + 5.4 * Math.pow(1 - Math.min(1, h / TORRE_DECK), 1.5);

const _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
/** A box of section w × w from p0 to p1 (local), baked into k. */
function strut(k: Kit, c: number, p0: THREE.Vector3, p1: THREE.Vector3, w: number, w1 = w) {
  _d.subVectors(p1, p0);
  const len = _d.length();
  const g = new THREE.CylinderGeometry(w1 / Math.SQRT2, w / Math.SQRT2, len, 4).rotateY(Math.PI / 4).translate(0, len / 2, 0);
  g.applyQuaternion(_q.setFromUnitVectors(_up, _d.normalize())).translate(p0.x, p0.y, p0.z);
  k.geo(g, c);
}

/** Everything that stands still: plinth, columns, rings, shaft, stairs. (x, y, z) = the plaza's floor at the axis. */
export function torreStatic(b: Builder, x: number, y: number, z: number, yaw: number) {
  const k = new Kit(b, x, y, z, yaw);
  // the octagonal wooden plinth (its flats 8.5 m from the axis: the colliders), a coral trim, two steps
  const R8 = 8.5 / Math.cos(Math.PI / 8);
  k.geo(new THREE.CylinderGeometry(R8, R8 + 0.2, 0.45, 8).rotateY(Math.PI / 8).translate(0, 0.22, 0), WOOD);
  k.geo(new THREE.CylinderGeometry(R8 + 0.25, R8 + 0.25, 0.14, 8, 1, true).rotateY(Math.PI / 8).translate(0, 0.38, 0), CORAL);
  k.geo(new THREE.CylinderGeometry(R8 - 1.2, R8 - 1.2, 0.3, 8).rotateY(Math.PI / 8).translate(0, 0.6, 0), WOOD_D);
  // the four columns (on the diagonals), in 10 pieces each along the curve, narrowing from 1.7 to 0.9 m
  const N = 10;
  for (let c = 0; c < 4; c++) {
    const a = Math.PI / 4 + (c * Math.PI) / 2, ca = Math.cos(a), sa = Math.sin(a);
    for (let i = 0; i < N; i++) {
      const h0 = (i / N) * TORRE_DECK, h1 = ((i + 1) / N) * TORRE_DECK;
      const p0 = new THREE.Vector3(ca * colR(h0), 0.6 + h0, sa * colR(h0)), p1 = new THREE.Vector3(ca * colR(h1), 0.6 + h1, sa * colR(h1));
      strut(k, IVORY, p0, p1, 1.7 - 0.8 * (i / N), 1.7 - 0.8 * ((i + 1) / N));
    }
    // its foot: a stepped ivory block
    k.box(IVORY_D, 2.6, 1.2, 2.6, ca * colR(0), 1.2, sa * colR(0), -a);
  }
  // the two coral rings round the columns (and a thin one where they meet the terrace)
  for (const h of [17, 33]) {
    const r = colR(h) + 0.55;
    k.geo(new THREE.TorusGeometry(r, 0.42, 6, 28).rotateX(Math.PI / 2), CORAL, 0, 0.6 + h, 0);
    k.geo(new THREE.TorusGeometry(r, 0.2, 4, 28).rotateX(Math.PI / 2), CORAL_D, 0, 0.6 + h - 0.5, 0);
  }
  // the lattice shaft between the columns: teal corner posts, a teal bar round it every 2.5 m, pale glass panes inside
  const S = 1.9;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box(TEAL_D, 0.28, TORRE_DECK, 0.28, sx * S, 0.6 + TORRE_DECK / 2, sz * S);
  for (let h = 2.5; h < TORRE_DECK; h += 2.5)
    for (const [w, d, ox, oz] of [[2 * S, 0.16, 0, S], [2 * S, 0.16, 0, -S], [0.16, 2 * S, S, 0], [0.16, 2 * S, -S, 0]] as const)
      k.box(TEAL, w, 0.16, d, ox, 0.6 + h, oz);
  k.box(GLASS, 2 * S - 0.4, TORRE_DECK, 2 * S - 0.4, 0, 0.6 + TORRE_DECK / 2, 0);
  // the coral zigzag stairs up its front and back faces: a flight per 2.5 m, alternating, with a landing and a rail
  const rise = 2.5, run = 2 * S + 0.6;
  for (const face of [1, -1]) {
    const zf = face * (S + 0.75);
    for (let i = 0, h = 0.6; h < TORRE_DECK - 1; i++, h += rise) {
      const dir = i % 2 ? -1 : 1, x0 = -dir * run / 2, x1 = dir * run / 2;
      const p0 = new THREE.Vector3(x0, h, zf), p1 = new THREE.Vector3(x1, h + rise, zf);
      // the flight: a slab along the slope, its rail on the outer side
      const len = p0.distanceTo(p1), ang = Math.atan2(rise, x1 - x0);
      k.geo(new THREE.BoxGeometry(len, 0.22, 1.2), CORAL, (x0 + x1) / 2, h + rise / 2, zf, 0, 0, ang);
      k.geo(new THREE.BoxGeometry(len, 0.1, 0.1), CORAL_D, (x0 + x1) / 2, h + rise / 2 + 1.0, zf + face * 0.6, 0, 0, ang);
      // the landing at its top
      k.box(CORAL, 1.3, 0.22, 1.3, x1 + dir * 0.6, h + rise, zf);
    }
  }
  // the terrace's underside: a coral bowl where the columns end (the turning top sits on it)
  k.geo(new THREE.CylinderGeometry(7.6, 3.2, 2.2, 24).translate(0, 0.6 + TORRE_DECK - 1.1, 0), CORAL);
  k.geo(new THREE.CylinderGeometry(3.4, 3.4, 0.4, 16).translate(0, 0.6 + TORRE_DECK - 2.4, 0), CORAL_D);
}

/** The turning top: the terrace (cream floor, glass rail on teal posts, benches, telescopes), eight ivory pillars and
 *  the turquoise pagoda roof with its golden finial. Turns at ~1 turn in 3 minutes. */
export function torreTop(x: number, y: number, z: number, yaw: number, kitMat: THREE.Material) {
  const b = new Builder(), k = new Kit(b, 0, 0, 0, 0);
  const R = 7.4, H0 = 0;
  k.geo(new THREE.CylinderGeometry(R, R, 0.3, 32).translate(0, H0 + 0.15, 0), 0xfff4e2);
  k.geo(new THREE.CylinderGeometry(R + 0.15, R + 0.15, 0.35, 32, 1, true).translate(0, H0 + 0.1, 0), CORAL_D);
  k.geo(new THREE.CylinderGeometry(R - 0.15, R - 0.15, 1.0, 32, 1, true).translate(0, H0 + 0.3, 0), GLASS);
  k.geo(new THREE.TorusGeometry(R - 0.15, 0.07, 4, 40).rotateX(Math.PI / 2), TEAL, 0, H0 + 1.32, 0);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    k.box(TEAL, 0.1, 1.05, 0.1, Math.cos(a) * (R - 0.15), H0 + 0.82, Math.sin(a) * (R - 0.15));
  }
  // the pillars and the roof: a flared lower skirt, a second tier, the finial
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    k.cyl(IVORY, 0.22, 0.26, 4.2, Math.cos(a) * (R - 1.2), H0 + 0.3, Math.sin(a) * (R - 1.2), 8);
  }
  k.geo(new THREE.CylinderGeometry(R - 0.6, R + 1.0, 0.7, 8).rotateY(Math.PI / 8).translate(0, H0 + 4.85, 0), TEAL);
  k.geo(new THREE.CylinderGeometry(R + 1.05, R + 1.05, 0.25, 8, 1, true).rotateY(Math.PI / 8).translate(0, H0 + 4.55, 0), GOLD);
  k.geo(new THREE.CylinderGeometry(3.0, R - 0.6, 2.2, 8).rotateY(Math.PI / 8).translate(0, H0 + 6.3, 0), TEAL_D);
  k.geo(new THREE.CylinderGeometry(1.0, 4.2, 0.6, 8).rotateY(Math.PI / 8).translate(0, H0 + 7.6, 0), TEAL);
  k.geo(new THREE.ConeGeometry(1.5, 2.4, 8).rotateY(Math.PI / 8).translate(0, H0 + 9.1, 0), TEAL);
  k.ball(GOLD, 0.55, 0, H0 + 10.6, 0, 1, 1, 1, 1);
  k.cyl(GOLD, 0.05, 0.14, 1.2, 0, H0 + 11, 0, 6);
  // a cabin in the middle (the stairs' top) and things on the terrace: benches facing out, two telescopes
  k.box(IVORY, 3.6, 3.2, 3.6, 0, H0 + 1.9, 0);
  k.box(TEAL, 3.8, 0.3, 3.8, 0, H0 + 3.6, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4, cx = Math.cos(a) * 4.6, cz = Math.sin(a) * 4.6;
    k.box(WOOD, 1.8, 0.12, 0.55, cx, H0 + 0.75, cz, -a + Math.PI / 2);
    k.box(WOOD_D, 1.8, 0.5, 0.1, cx - Math.cos(a) * 0.3, H0 + 1.05, cz - Math.sin(a) * 0.3, -a + Math.PI / 2);
  }
  for (const a of [0, Math.PI]) {
    const cx = Math.cos(a) * 6.2, cz = Math.sin(a) * 6.2;
    k.cyl(0x6b7385, 0.08, 0.1, 1.1, cx, H0 + 0.3, cz, 6);
    k.geo(new THREE.CylinderGeometry(0.16, 0.22, 0.8, 8).rotateZ(Math.PI / 2 - 0.3), GOLD, cx, H0 + 1.5, cz, 0, -a, 0);
  }
  const top = new THREE.Mesh(b.geo()!, kitMat);
  const root = new THREE.Group();
  root.position.set(x, y + 0.6 + TORRE_DECK, z);
  root.rotation.y = yaw;
  root.add(top);
  const update = (t: number) => {
    top.rotation.y = t * 0.035; // (~3 min a turn: you see it turn if you look)
  };
  update(0);
  return { root, update };
}

let lightGlow: THREE.MeshStandardMaterial | null = null;
/** el Mirador's big lamp (2026-12-21, user: "una luz en el centro"): ~14 m, in the middle of the hilltop's paving. An
 *  octagonal stone base with a coral trim and four steps, a fluted teal column, an ivory capital, four curved arms with
 *  glass lanterns and a big lantern on top with a teal cap and a gold finial. Stone and metal go into the kit Builder;
 *  the lanterns' glass is one emissive mesh (merged per tile). Collider: a hidden block (level.ts). */
export function miradorLight(g: THREE.Object3D, b: Builder, x: number, y: number, z: number) {
  const k = new Kit(b, x, y, z, 0);
  k.geo(new THREE.CylinderGeometry(2.9, 3.1, 0.3, 8).translate(0, 0.15, 0), 0xeadcc0);
  k.geo(new THREE.CylinderGeometry(2.4, 2.6, 0.3, 8).translate(0, 0.45, 0), 0xfbf1dc);
  k.geo(new THREE.CylinderGeometry(1.5, 1.7, 1.6, 8).translate(0, 1.4, 0), IVORY);
  k.geo(new THREE.CylinderGeometry(1.75, 1.75, 0.22, 8).translate(0, 2.25, 0), CORAL);
  k.geo(new THREE.CylinderGeometry(0.55, 0.7, 9, 12).translate(0, 6.8, 0), TEAL_D);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    k.geo(new THREE.CylinderGeometry(0.09, 0.12, 8.6, 4).translate(Math.cos(a) * 0.6, 6.8, Math.sin(a) * 0.6), TEAL);
  }
  k.geo(new THREE.TorusGeometry(0.66, 0.12, 4, 16).rotateX(Math.PI / 2), GOLD, 0, 4.2, 0);
  k.geo(new THREE.CylinderGeometry(0.95, 0.6, 0.7, 12).translate(0, 11.5, 0), IVORY);
  k.geo(new THREE.CylinderGeometry(1.05, 1.05, 0.16, 12).translate(0, 11.92, 0), CORAL);
  const glass: THREE.BufferGeometry[] = [];
  // the four arms: out and down, a lantern hanging at each end
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a);
    const p0 = new THREE.Vector3(ca * 0.6, 10.6, sa * 0.6), p1 = new THREE.Vector3(ca * 2.2, 11.3, sa * 2.2), p2 = new THREE.Vector3(ca * 3.1, 10.9, sa * 3.1);
    strut(k, TEAL_D, p0, p1, 0.2);
    strut(k, TEAL_D, p1, p2, 0.2);
    k.geo(new THREE.ConeGeometry(0.55, 0.45, 8).translate(0, 0.22, 0), TEAL, p2.x, p2.y - 0.4, p2.z);
    k.geo(new THREE.CylinderGeometry(0.3, 0.2, 0.2, 8), GOLD, p2.x, p2.y - 1.75, p2.z);
    glass.push(new THREE.SphereGeometry(0.48, 10, 8).translate(x + p2.x, y + p2.y - 1.15, z + p2.z));
  }
  // the top lantern
  k.geo(new THREE.CylinderGeometry(0.75, 0.55, 0.3, 8).translate(0, 12.15, 0), TEAL_D);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    k.box(TEAL_D, 0.12, 1.7, 0.12, Math.cos(a) * 0.62, 13.15, Math.sin(a) * 0.62);
  }
  glass.push(new THREE.CylinderGeometry(0.58, 0.5, 1.6, 8).translate(x, y + 13.1, z));
  k.geo(new THREE.ConeGeometry(1.15, 1.1, 8).translate(0, 14.55, 0), TEAL);
  k.geo(new THREE.SphereGeometry(0.28, 8, 6).translate(0, 15.25, 0), GOLD);
  k.geo(new THREE.ConeGeometry(0.1, 0.8, 6).translate(0, 15.8, 0), GOLD);
  lightGlow ??= new THREE.MeshStandardMaterial({ color: 0xfff6dc, roughness: 0.4, emissive: 0xffd27a, emissiveIntensity: 0.6 });
  const m = new THREE.Mesh(mergeGlass(glass), lightGlow);
  g.add(m);
}
function mergeGlass(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [];
  for (const g0 of gs) {
    const gg = g0.index ? g0.toNonIndexed() : g0;
    pos.push(...(gg.getAttribute('position').array as Float32Array));
    nrm.push(...(gg.getAttribute('normal').array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  return out;
}
