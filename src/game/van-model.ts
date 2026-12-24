// The player's vans as chubby toys: La Chiquita (docs/la-chiquita.md, docs/ref/la-chiquita-360.png), the four
// unlockable ones (docs/camionetas.md, docs/ref/camionetas-concepto.png: La Chispa, La Centella, La Trompo, La Roca) and
// las trabajadoras (docs/camionetas-2.md: La Carguera, La Ligera, La Larga, La Serrana).
// Same contract as view.ts `buildCarView` (root / body / wheels / blob). Every van is built from one kit of parts, each
// placed by the van's `Frame` (its body lines) and its physical layout (sim/vans.ts `VanGeo`: wheel mounts, bed
// anchor, rope points, passenger seat): the lower body from its side profile with the wheel arches cut in, the cab's
// lower half (a tub: open inside, so the driver shows through the glass), the bed's U walls, roof, pillars and glass,
// bench and dash, wood bed floor, tailgate, bumpers, lights, mirrors, the driver and the wheels; then each van's own
// details. Static pieces are merged per material (few draw calls, few ink hulls); the moving ones (steering wheel,
// driver's head, tailgate, the lights) stay their own nodes. Materials are shared between vans (one cache). Budget
// 1,500–2,500 tris each (`tris`). Car forward +Z, right −X, the driver sits on the left (+X).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { contactGeometry, contactMaterial } from './contact.ts';
import type { VanGeo } from '../sim/car.ts';
import { VANS, type VanId } from '../sim/vans.ts';
import { DEFAULT_TUNING } from '../sim/tuning.ts';
import type { CarView } from './view.ts';

/** La Chiquita's official palette (spec). Coral + white roof is the protagonist's only: traffic never uses it. */
export const CHIQUITA = {
  body: 0xff5244,
  relief: 0xd63f36,
  cream: 0xfff0d9,
  glass: 0xa8d5df,
  tyre: 0x383536,
  wood: 0xe5b77e,
  woodDark: 0xb98a55,
  headlight: 0xffd36b,
  tail: 0xd8322c,
  amber: 0xffa53a,
  grille: 0x2a2628,
  seat: 0x7a4e35,
  skin: 0xe0b088,
  shirt: 0x4fb3a5,
  hair: 0x4a3328,
  sun: 0xffc94a,
  wave: 0x2bb3b1,
};

export interface VanView extends CarView {
  /** child of `body` holding every body part: game.ts overwrites `body`'s transform each frame, so idle shake / load
   * sag go here */
  shell: THREE.Group;
  /** turn with rotation.z (radians, + = counter-clockwise seen by the driver) */
  steeringWheel: THREE.Group;
  /** the driver; `driverHead` leans with rotation.z / nods with rotation.x */
  driver: THREE.Group;
  driverHead: THREE.Group;
  /** pivots on its bottom hinge: rotation.x > 0 drops it open (backwards/down) */
  tailgate: THREE.Group;
  headlights: THREE.Mesh;
  brakeLights: THREE.Mesh;
  reverseLights: THREE.Mesh;
  /** triangles per part (budget check) */
  tris: Record<string, number>;
  /** which van */
  id: VanId;
}

// one cache: the vans share their materials (tyres, glass, wood, seat, the driver…)
const mats = new Map<string, THREE.MeshStandardMaterial>();
const std = (color: number, roughness = 0.5, extra: THREE.MeshStandardMaterialParameters = {}, key = '') => {
  const k = `${color}:${roughness}:${key}`;
  let m = mats.get(k);
  if (!m) mats.set(k, (m = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra })));
  return m;
};

const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/** non-indexed, only position/normal/uv: everything merges */
function clean(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
  if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((n.attributes.position.count) * 2), 2));
  n.clearGroups();
  return n;
}

/** collects geometry per material, merges it into one mesh each */
class Batch {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private tris: Record<string, number>;
  private part: string;
  constructor(tris: Record<string, number>, part: string) {
    this.tris = tris;
    this.part = part;
  }
  as(part: string): this {
    this.part = part;
    return this;
  }
  add(m: THREE.Material, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): void {
    if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
    g.translate(x, y, z);
    this.tris[this.part] = (this.tris[this.part] ?? 0) + triCount(g);
    const list = this.parts.get(m) ?? [];
    list.push(clean(g));
    this.parts.set(m, list);
  }
  into(parent: THREE.Object3D, shadow = true): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const [m, gs] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(gs), m);
      const glassy = (m as THREE.MeshStandardMaterial).transparent;
      mesh.castShadow = shadow && !glassy;
      mesh.receiveShadow = !glassy;
      parent.add(mesh);
      out.push(mesh);
    }
    this.parts.clear();
    return out;
  }
}

type P2 = [number, number];
/** a polygon with its corners rounded: each corner becomes an n-point quadratic Bézier starting r before it (r per
 * corner or one for all; 0 keeps the corner) */
function rounded(pts: P2[], r: number | number[], n = 3): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  pts.forEach(([px, py], i) => {
    const ri = typeof r === 'number' ? r : r[i];
    if (!ri) return void out.push(new THREE.Vector2(px, py));
    const [ax, ay] = pts[(i + pts.length - 1) % pts.length], [bx, by] = pts[(i + 1) % pts.length];
    const la = Math.hypot(ax - px, ay - py), lb = Math.hypot(bx - px, by - py);
    const ta = Math.min(ri, la / 2) / la, tb = Math.min(ri, lb / 2) / lb;
    const s = new THREE.Vector2(px + (ax - px) * ta, py + (ay - py) * ta), e = new THREE.Vector2(px + (bx - px) * tb, py + (by - py) * tb);
    const c = new THREE.Vector2(px, py);
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1);
      out.push(s.clone().multiplyScalar((1 - u) ** 2).addScaledVector(c, 2 * u * (1 - u)).addScaledVector(e, u * u));
    }
  });
  return out;
}

/** an outline (with holes) extruded `depth` along +Z (z 0 … depth) with soft edges: the bevel stays inside the outline */
function extrude(outline: THREE.Vector2[], holes: THREE.Vector2[][], depth: number, bevel: number, segs = 2): THREE.ExtrudeGeometry {
  const sh = new THREE.Shape(outline);
  for (const h of holes) sh.holes.push(new THREE.Path(h));
  const g = new THREE.ExtrudeGeometry(sh, bevel > 0
    ? { depth: depth - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: segs, curveSegments: 1 }
    : { depth, bevelEnabled: false, curveSegments: 1 });
  return g.translate(0, 0, Math.max(0, bevel));
}
/** a plan outline (x, z points) extruded up from y0 to y1 */
const plan = (pts: THREE.Vector2[], holes: THREE.Vector2[][], y0: number, y1: number, bevel: number, segs = 2) =>
  extrude(pts.map((p) => new THREE.Vector2(p.x, -p.y)), holes.map((h) => h.map((p) => new THREE.Vector2(p.x, -p.y))), y1 - y0, bevel, segs)
    .rotateX(-Math.PI / 2).translate(0, y0, 0);
/** a side profile (z, y points) extruded across the width, x from −hw to +hw */
const side = (pts: THREE.Vector2[], hw: number, bevel: number, segs = 2) => extrude(pts, [], hw * 2, bevel, segs).rotateY(-Math.PI / 2).translate(hw, 0, 0);

/** n-sided prism along Y (a cheap chamfered post) */
const post = (w: number, h: number, d: number, n = 8) => {
  const g = new THREE.CylinderGeometry(0.5, 0.5, h, n, 1, false, Math.PI / n);
  return g.scale(w / Math.cos(Math.PI / n), 1, d / Math.cos(Math.PI / n));
};
/** an octagonal bar along X: chamfered corners in YZ (32 tris) */
const bar = (w: number, h: number, d: number) => post(h, w, d).rotateZ(Math.PI / 2);
/** a disc facing +Z (n segments) */
const disc = (r: number, depth: number, n: number) => new THREE.CylinderGeometry(r, r, depth, n).rotateX(Math.PI / 2);
/** a round tube from a to b (open ends: the joints hide them) */
const tube = (a: THREE.Vector3, b: THREE.Vector3, r: number, n = 6) => {
  const d = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), n, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5);
  return g.translate(m.x, m.y, m.z);
};
/** a flat decal from a 2D outline (x, y), facing +Z */
const decal = (pts: P2[]) => new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))));
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function plateTexture(text: string, rim: string): THREE.Texture | null {
  if (typeof document === 'undefined') return null; // node scripts
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 48;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff0d9';
  g.fillRect(0, 0, 128, 48);
  g.strokeStyle = rim;
  g.lineWidth = 4;
  g.strokeRect(3, 3, 122, 42);
  g.fillStyle = '#383536';
  g.font = 'bold 30px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 26);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A van's body lines (car space, metres). */
interface Frame {
  hx: number; // half width of the body
  zf: number; // front end (the bumper closes it)
  zr: number; // rear end
  yLow: number; // lower body bottom
  yMid: number; // lower body top (the bed floor sits on it)
  belt: number; // beltline: top of the cab tub and the bed walls
  zc: number; // the cab's back = the bed's front
  zIn: number; // the cab opening's front edge (the dash; the hood runs on from it)
  inX: number; // the cab opening's half width
  bedX: number; // the bed walls' inner faces
  roofY0: number; // roof underside (≥ seat + 0.74: heads stay under it)
  roofY1: number;
  archR: number;
  archYc: number; // the wheel arches' centre height (the wheel at rest)
}

/** Everything a van's own builder needs: the frame, its layout, the batches, its materials. */
interface Ctx {
  f: Frame;
  g: VanGeo;
  wheelR: number;
  b: Batch; // the shell's static parts
  tg: Batch; // on the tailgate (local: hinge at the origin, outer face at z −0.05)
  head: Batch;
  brake: Batch;
  reverse: Batch;
  M: Record<string, THREE.MeshStandardMaterial>;
  shell: THREE.Group;
  root: THREE.Group;
}

interface Paint {
  body: number;
  relief: number; // seams, darker panels
  roof: number;
  trim: number; // bumpers, rims, pillars' cream
  rim: number; // wheel caps
  hub: number; // the caps' centre
  plate: string; // licence plate text
}

// ---- the kit ------------------------------------------------------------------------------------------------------

/** lower body: side profile (z, y) with both wheel arches cut in, extruded across the width; a dark core between the
 * arches (they go through the whole width) */
function lowerBody(c: Ctx, frontR = 0, rearR = 0, segs = 2, twin = 0): void {
  const { f, g, b, M } = c;
  const a0 = Math.asin((f.yLow - f.archYc) / f.archR);
  const at = (z: number, a: number): P2 => [z + f.archR * Math.cos(a), f.archYc + f.archR * Math.sin(a)];
  const arch = (zw: number): P2[] => {
    const out: P2[] = [];
    for (let k = 0; k <= 5; k++) out.push(at(zw, Math.PI - a0 - ((Math.PI - 2 * a0) * k) / 5));
    return out;
  };
  /** one long arch over two tyres `t` either side of zw: a quarter round each end, flat between */
  const long = (zw: number, t: number): P2[] => {
    const out: P2[] = [];
    for (let k = 0; k <= 3; k++) out.push(at(zw - t, Math.PI - a0 - ((Math.PI / 2 - a0) * k) / 3));
    for (let k = 0; k <= 3; k++) out.push(at(zw + t, Math.PI / 2 - ((Math.PI / 2 - a0) * k) / 3));
    return out;
  };
  const prof: P2[] = [[f.zr, f.yLow], ...(twin ? long(g.wheelZR, twin) : arch(g.wheelZR)), ...arch(g.wheelZF), [f.zf, f.yLow], [f.zf, f.yMid], [f.zr, f.yMid]];
  const r = prof.map((_, i) => (i === prof.length - 2 ? frontR : i === prof.length - 1 ? rearR : 0));
  // (a bevel over 0.1 folds the short ends past the arches)
  b.add(M.body, side(rounded(prof, r), f.hx, 0.09, segs));
  const y0 = f.yLow + 0.01, y1 = f.yMid - 0.21;
  b.add(M.grille, new THREE.BoxGeometry(f.hx * 2 - 0.64, y1 - y0, f.zf - f.zr - 0.3), 0, (y0 + y1) / 2, (f.zf + f.zr) / 2);
}

const cabHole = (f: Frame) => [[f.inX, f.zc + 0.14], [f.inX, f.zIn], [-f.inX, f.zIn], [-f.inX, f.zc + 0.14]].map(([x, z]) => new THREE.Vector2(x, z));

/** the cab tub (the cab's lower half and the hood, open inside) and the bed's U walls, soft top edges */
function tubAndBed(c: Ctx, noseR = 0.16, tailR = 0, segs = 2): void {
  const { f, b, M } = c;
  b.add(M.body, plan(rounded([[f.hx, f.zc], [f.hx, f.zf], [-f.hx, f.zf], [-f.hx, f.zc]], [0, noseR, noseR, 0]), [cabHole(f)], f.yMid - 0.16, f.belt, 0.04, segs));
  for (const s of [1, -1]) {
    const wall: P2[] = [[s * f.bedX, f.zr], [s * f.hx, f.zr], [s * f.hx, f.zc], [s * f.bedX, f.zc]];
    b.add(M.body, plan(rounded(wall, [0, tailR, 0, 0]), [], f.yMid - 0.16, f.belt, 0.035, segs));
  }
}

/** doors: a subtle seam front and back, a handle */
function doors(c: Ctx, handle: THREE.Material): void {
  const { f, b, M } = c;
  const h = f.belt - f.yMid + 0.28;
  for (const s of [1, -1]) {
    for (const z of [f.zc + 0.16, f.zIn - 0.02]) b.add(M.relief, new THREE.BoxGeometry(0.012, h, 0.022), s * (f.hx + 0.002), f.belt - 0.04 - h / 2, z);
    b.add(handle, new THREE.BoxGeometry(0.03, 0.045, 0.15), s * (f.hx + 0.01), f.belt - 0.16, f.zc + 0.36);
  }
}

/** the cab's top half: roof (plan outline, corner radius, bevel), the sill round the opening, A and C pillars, glass */
function cabTop(c: Ctx, roof: { x: number; z0: number; z1: number; r: number; bevel: number; segs?: number }, pillar: THREE.Material, aTilt = -0.1): void {
  const { f, b, M } = c;
  b.as('cabina y cristales');
  b.add(M.roof, plan(rounded([[roof.x, roof.z0], [roof.x, roof.z1], [-roof.x, roof.z1], [-roof.x, roof.z0]], roof.r), [], f.roofY0, f.roofY1, roof.bevel, roof.segs ?? 2));
  b.add(pillar, plan(rounded([[f.inX + 0.06, f.zc + 0.04], [f.inX + 0.06, f.zIn + 0.16], [-f.inX - 0.06, f.zIn + 0.16], [-f.inX - 0.06, f.zc + 0.04]], 0), [cabHole(f)], f.belt - 0.01, f.belt + 0.03, 0.012, 1));
  const pilH = f.roofY0 - f.belt + 0.04, zA = f.zIn + 0.12, zC = f.zc + 0.1;
  for (const s of [1, -1]) {
    b.add(pillar, post(0.13, pilH, 0.13, 6), s * (f.hx - 0.15), f.belt + pilH / 2 - 0.02, zA, aTilt, 0, 0);
    b.add(pillar, post(0.15, pilH, 0.15, 6), s * (f.hx - 0.16), f.belt + pilH / 2 - 0.02, zC);
  }
  const winH = f.roofY0 - f.belt - 0.04, winY = f.belt + 0.04 + winH / 2;
  b.add(M.glass, new THREE.PlaneGeometry(f.hx * 2 - 0.34, winH), 0, winY, f.zIn + 0.1, aTilt, 0, 0);
  for (const s of [1, -1]) b.add(M.glass, new THREE.PlaneGeometry(zA - zC - 0.1, winH), s * (f.hx - 0.14), winY, (zA + zC) / 2 + 0.03, 0, Math.PI / 2, 0);
  b.add(M.glassRear, new THREE.PlaneGeometry(f.hx * 2 - 0.38, winH), 0, winY, zC);
}

/** floor, the bench (back under the shoulders: the chase camera sees them), the dash */
function interior(c: Ctx, dash: THREE.Material): void {
  const { f, g, b, M } = c;
  b.as('interior');
  b.add(M.grille, new THREE.BoxGeometry(f.inX * 2, 0.02, f.zIn - f.zc - 0.14), 0, f.yMid + 0.01, (f.zc + 0.14 + f.zIn) / 2);
  b.add(M.seat, new THREE.BoxGeometry(f.bedX * 2 - 0.16, 0.12, 0.42), 0, g.seat.y - 0.03, g.seat.z);
  b.add(M.seat, new THREE.BoxGeometry(f.bedX * 2 - 0.16, 0.32, 0.1), 0, g.seat.y + 0.12, g.seat.z - 0.23, -0.12, 0, 0);
  b.add(dash, new THREE.BoxGeometry(f.inX * 2, 0.14, 0.16), 0, f.belt - 0.03, f.zIn - 0.07);
}

/** wood bed floor: dark base, four planks with gaps (top at yMid + 0.05: the items sit there) */
function bedFloor(c: Ctx): void {
  const { f, b, M } = c;
  const inW = f.bedX * 2, z0 = f.zr + 0.09, z1 = f.zc - 0.01;
  b.add(M.woodDark, new THREE.BoxGeometry(inW, 0.06, z1 - z0), 0, f.yMid, (z0 + z1) / 2);
  const gap = 0.03, pw = (inW - gap * 3) / 4;
  for (let i = 0; i < 4; i++) b.add(M.wood, new THREE.BoxGeometry(pw, 0.03, z1 - z0 - 0.02), -inW / 2 + pw / 2 + i * (pw + gap), f.yMid + 0.035, (z0 + z1) / 2);
}

/** tie-down rings on the bed walls' tops (the middle ones are the rope points cargo.ts ties to) */
function rings(c: Ctx, m: THREE.Material, n = 6): void {
  const { f, g, b } = c;
  for (const s of [1, -1])
    for (const z of [g.anchor.z, f.zr + 0.22]) b.add(m, new THREE.TorusGeometry(0.05, 0.014, 3, n), s * g.cleat.x, f.belt + 0.02, z, 0, Math.PI / 2, 0);
}

/** round mirrors on arms off the A pillars */
function mirrors(c: Ctx, arm: THREE.Material, cup: THREE.Material, r = 0.075, up = 0.04, n = 8): void {
  const { f, b } = c;
  for (const s of [1, -1]) {
    b.add(arm, new THREE.BoxGeometry(0.2, 0.03, 0.03), s * (f.hx + 0.02), f.belt + 0.07, f.zIn + 0.06);
    b.add(cup, disc(r, 0.045, n), s * (f.hx + 0.11), f.belt + 0.07 + up, f.zIn + 0.05);
  }
}

/** licence plate on the back */
function plate(c: Ctx, p: Paint, y: number, z = c.f.zr - 0.004): void {
  const tex = plateTexture(p.plate, '#' + p.relief.toString(16).padStart(6, '0'));
  const m = tex ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }) : c.M.trim;
  c.b.add(m, new THREE.PlaneGeometry(0.42, 0.15), 0, y, z, 0, Math.PI, 0);
}

/** the tailgate's panel between the bed walls (hinged at its bottom edge) */
function tailgatePanel(c: Ctx, handle: THREE.Material | null): void {
  const { f, tg, M } = c;
  const w = f.bedX - 0.005, h = f.belt - f.yMid;
  tg.add(M.body, extrude(rounded([[w, 0], [w, h], [-w, h], [-w, 0]], 0), [], 0.1, 0.03), 0, 0, -0.05);
  if (handle) tg.as('detalles').add(handle, new THREE.BoxGeometry(0.44, 0.05, 0.03), 0, h - 0.16, -0.06);
  tg.as('detalles');
}

/** steering wheel (driver's side, +X) in front of the chest and the driver: the same toy person in every van, sitting
 * upright on the bench, shoulders over the beltline, hands on the rim */
function cockpit(c: Ctx, tris: Record<string, number>) {
  const { g, M, shell } = c;
  const wheelAt = V(-g.seat.x, g.seat.y + 0.36, g.seat.z + 0.36);
  const wheelTilt = new THREE.Group();
  wheelTilt.position.copy(wheelAt);
  wheelTilt.rotation.x = -0.9;
  const steeringWheel = new THREE.Group();
  wheelTilt.add(steeringWheel);
  const sw = new Batch(tris, 'interior');
  sw.add(M.grille, new THREE.TorusGeometry(0.12, 0.022, 3, 8), 0, 0, 0);
  sw.add(M.cream, new THREE.BoxGeometry(0.22, 0.03, 0.02), 0, 0, 0); // spoke: shows the turn
  sw.add(M.cream, disc(0.04, 0.04, 6), 0, 0, 0);
  sw.into(steeringWheel);
  const col = new Batch(tris, 'interior');
  col.add(M.grille, new THREE.CylinderGeometry(0.022, 0.022, 0.28, 5, 1, true), 0, -0.15, 0); // local −y = down and forward
  col.into(wheelTilt);
  shell.add(wheelTilt);

  const driver = new THREE.Group();
  driver.position.set(-g.seat.x, g.seat.y, g.seat.z);
  const d = new Batch(tris, 'conductor');
  d.add(M.shirt, new THREE.CapsuleGeometry(0.12, 0.14, 1, 8).scale(1.25, 1, 1), 0, 0.24, 0);
  const wheelLocal = wheelAt.clone().sub(driver.position);
  for (const s of [1, -1]) {
    const sh = V(0.15 * s, 0.33, 0.02);
    const hand = wheelLocal.clone().add(V(0.1 * s, 0.02, -0.03));
    const dir = hand.clone().sub(sh);
    const arm = new THREE.CapsuleGeometry(0.045, Math.max(0.05, dir.length() - 0.09), 1, 6);
    arm.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize()));
    const mid = sh.clone().add(hand).multiplyScalar(0.5);
    d.add(M.shirt, arm, mid.x, mid.y, mid.z);
    d.add(M.skin, new THREE.SphereGeometry(0.045, 6, 4), hand.x, hand.y, hand.z);
  }
  d.into(driver);
  const driverHead = new THREE.Group();
  driverHead.position.y = 0.38; // neck pivot
  const h = new Batch(tris, 'conductor');
  h.add(M.skin, new THREE.SphereGeometry(0.15, 8, 6), 0, 0.13, 0);
  h.add(M.hair, new THREE.SphereGeometry(0.158, 8, 3, 0, Math.PI * 2, 0, Math.PI * 0.45), 0, 0.14, -0.01, -0.3, 0, 0);
  for (const s of [1, -1]) h.add(M.eye, new THREE.SphereGeometry(0.02, 5, 3), 0.05 * s, 0.15, 0.135);
  h.add(M.eye, new THREE.TorusGeometry(0.03, 0.007, 3, 5, Math.PI), 0, 0.09, 0.14, 0, 0, Math.PI);
  h.into(driverHead);
  driver.add(driverHead);
  shell.add(driver);
  return { steeringWheel, driver, driverHead };
}

/** steer group > spin group (game.ts sets steer y + children[0].rotation.x): a 12-sided chunky tyre (its profile
 * scaled to the wheel radius, `wide` across; `knobs`: every other ring stands out, a knobby off-road tread), a flat
 * cap on the outer side (the inner side faces the wheel well) with a centre dot */
function wheels(c: Ctx, p: Paint, tris: Record<string, number>, o: { wide?: number; knobs?: boolean; spokes?: boolean; twin?: number } = {}): THREE.Group[] {
  const { M, root } = c;
  const k = c.wheelR / 0.42, w = o.wide ?? 1;
  const prof = [[0.25, -0.155], [0.39, -0.165], [0.42, 0], [0.39, 0.165], [0.25, 0.155]].map(([r, y]) => new THREE.Vector2(r * k, y * w));
  const lathe = new THREE.LatheGeometry(prof, 12).rotateZ(Math.PI / 2);
  if (o.knobs) {
    const pos = lathe.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i), z = pos.getZ(i), r = Math.hypot(y, z);
      if (r < 0.3 * k) continue;
      const step = Math.round(((Math.atan2(z, y) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 6));
      if (step % 2 === 0) pos.setXYZ(i, pos.getX(i), y * 1.07, z * 1.07);
    }
    lathe.computeVertexNormals();
  }
  const tyreGeo = clean(lathe);
  const half = 0.15 * w;
  const capGeo = (s: number) => clean(new THREE.CircleGeometry(0.26 * k, 12).rotateY((s * Math.PI) / 2).translate(s * half, 0, 0));
  const dotGeo = (s: number) => {
    if (!o.spokes) return clean(new THREE.CircleGeometry(0.085 * k, 6).rotateY((s * Math.PI) / 2).translate(s * (half + 0.003), 0, 0));
    // five spokes' gaps: dark wedges between them, the hub in the middle
    const gs: THREE.BufferGeometry[] = [clean(new THREE.CircleGeometry(0.06 * k, 6))];
    for (let i = 0; i < 5; i++) gs.push(clean(new THREE.CircleGeometry(0.2 * k, 2, (i * 2 * Math.PI) / 5 + 0.25, 0.7)));
    return clean(mergeGeometries(gs).rotateY((s * Math.PI) / 2).translate(s * (half + 0.003), 0, 0));
  };
  const hubs = { 1: [capGeo(1), dotGeo(1)], [-1]: [capGeo(-1), dotGeo(-1)] } as Record<number, THREE.BufferGeometry[]>;
  tris['llantas y rines'] = (o.twin ? 6 : 4) * (triCount(tyreGeo) + triCount(hubs[1][0]) + triCount(hubs[1][1]));
  const out: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const s = i % 2 === 0 ? 1 : -1; // car.ts order: FL (+x), FR, RL (+x), RR
    const steerG = new THREE.Group();
    // (a twin rear axle: two spin groups either side of the physical wheel; game.ts spins every child)
    for (const dz of i >= 2 && o.twin ? [-o.twin, o.twin] : [0]) {
      const spinG = new THREE.Group();
      spinG.position.z = dz;
      const tyre = new THREE.Mesh(tyreGeo, M.tyre);
      tyre.castShadow = true;
      spinG.add(tyre, new THREE.Mesh(hubs[s][0], M.rim), new THREE.Mesh(hubs[s][1], M.hub));
      steerG.add(spinG);
    }
    root.add(steerG);
    out.push(steerG);
  }
  return out;
}

/** a fender flare over a wheel arch: an arch band (radius r0 … r1) `t` thick across, on each side at |x| = x0 … */
function flare(c: Ctx, m: THREE.Material, zw: number, r0: number, r1: number, x0: number, t: number, bevel: number, square = false): void {
  const { f } = c;
  const yc = f.archYc, a0 = Math.asin(Math.max(-1, Math.min(1, (f.yLow - 0.04 - yc) / r1)));
  const n = square ? 3 : 4;
  const arc = (r: number, rev: boolean): P2[] => {
    const out: P2[] = [];
    for (let k = 0; k <= n; k++) {
      const u = rev ? n - k : k, a = Math.PI - a0 - ((Math.PI - 2 * a0) * u) / n;
      out.push([zw + r * Math.cos(a), yc + r * Math.sin(a) * (square ? 0.92 : 1)]);
    }
    return out;
  };
  const outline = [...arc(r1, false), ...arc(r0, true)].map(([z, y]) => new THREE.Vector2(z, y));
  for (const s of [1, -1]) c.b.add(m, extrude(outline, [], t, bevel, 1).rotateY(-Math.PI / 2), s > 0 ? x0 + t : -x0, 0, 0);
}

// ---- the vans -----------------------------------------------------------------------------------------------------

function materials(p: Paint, accent: number, accent2: number): Record<string, THREE.MeshStandardMaterial> {
  const P = CHIQUITA;
  return {
    body: std(p.body, 0.35),
    relief: std(p.relief, 0.45),
    roof: std(p.roof, 0.35),
    trim: std(p.trim, 0.35),
    rim: std(p.rim, 0.35),
    hub: std(p.hub, 0.35),
    accent: std(accent, 0.45),
    accent2: std(accent2, 0.45),
    cream: std(P.cream, 0.35),
    glass: std(P.glass, 0.1, { transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }, 'glass'),
    // the rear window stays clearer: the chase camera looks through it at who's riding
    glassRear: std(P.glass, 0.1, { transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }, 'glassRear'),
    tyre: std(P.tyre, 0.85),
    wood: std(P.wood, 0.85),
    woodDark: std(P.woodDark, 0.9),
    grille: std(P.grille, 0.6),
    seat: std(P.seat, 0.75),
    skin: std(P.skin, 0.6),
    shirt: std(P.shirt, 0.6),
    hair: std(P.hair, 0.8),
    eye: std(0x1d1820, 0.3),
    amber: std(P.amber, 0.35, { emissive: P.amber, emissiveIntensity: 0.15 }, 'amber'),
    // lights: their own copies per van (setVanLights changes the intensity: works after Looks swaps the materials too)
    head: new THREE.MeshStandardMaterial({ color: P.headlight, roughness: 0.3, emissive: P.headlight, emissiveIntensity: 0.35 }),
    brake: new THREE.MeshStandardMaterial({ color: P.tail, roughness: 0.35, emissive: 0xff3a2a, emissiveIntensity: 0 }),
    reverse: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, emissive: 0xfff8e8, emissiveIntensity: 0 }),
  };
}

/** La Chiquita: coral, a chubby cab, a short hood, round warm headlights, cream bumpers, the sun-and-waves emblem. */
function chiquita(c: Ctx, p: Paint): void {
  const { f, b, M } = c;
  lowerBody(c);
  tubAndBed(c);
  doors(c, M.cream);
  cabTop(c, { x: 0.94, z0: f.zc - 0.05, z1: f.zIn + 0.3, r: 0.2, bevel: 0.06 }, M.cream);
  interior(c, M.cream);
  b.as('detalles');
  // thick round cream bumpers
  for (const s of [1, -1]) b.add(M.cream, bar(f.hx * 2 + 0.1, 0.24, 0.26), 0, -0.18, s * (f.zf + 0.06));
  // small rounded black grille with two slats, the sun-and-waves emblem over it
  b.add(M.grille, post(0.36, 0.05, 0.15).rotateX(Math.PI / 2), 0, 0.5, f.zf + 0.005);
  for (const y of [0.47, 0.53]) b.add(M.tyre, new THREE.BoxGeometry(0.26, 0.022, 0.02), 0, y, f.zf + 0.025);
  b.add(M.accent, new THREE.CircleGeometry(0.07, 8, 0, Math.PI), 0, 0.64, f.zf + 0.004);
  b.add(M.accent2, new THREE.TorusGeometry(0.052, 0.013, 3, 5, Math.PI), 0, 0.64, f.zf + 0.006, 0, 0, Math.PI);
  // headlight rims (the warm lamps are their own mesh)
  for (const s of [1, -1]) b.add(M.cream, disc(0.16, 0.05, 10), s * 0.56, 0.5, f.zf + 0.005);
  mirrors(c, M.cream, M.body);
  rings(c, M.cream);
  // tail lamps: red (brake) over amber over white (reverse); licence plate between them
  for (const s of [1, -1]) b.add(M.amber, new THREE.BoxGeometry(0.15, 0.08, 0.04), s * 0.74, 0.15, f.zr - 0.01);
  plate(c, p, 0.14);
  bedFloor(c);
  tailgatePanel(c, M.cream);
  for (const s of [1, -1]) {
    c.head.add(M.head, new THREE.CircleGeometry(0.115, 10), s * 0.56, 0.5, f.zf + 0.032);
    c.brake.add(M.brake, new THREE.BoxGeometry(0.15, 0.15, 0.04), s * 0.74, 0.27, f.zr - 0.01);
    c.reverse.add(M.reverse, new THREE.BoxGeometry(0.15, 0.05, 0.04), s * 0.74, 0.07, f.zr - 0.01);
  }
}

/** La Chispa: mint, small and tall: a round bubble cab, a stubby bed, big round lamps with cream rims, yellow rims,
 * round mirrors on stalks, a yellow lightning bolt on the tailgate. */
function chispa(c: Ctx, p: Paint): void {
  const { f, b, M } = c;
  lowerBody(c, 0.08, 0.08);
  tubAndBed(c, 0.32, 0.12);
  doors(c, M.cream);
  cabTop(c, { x: 0.9, z0: f.zc - 0.06, z1: f.zIn + 0.22, r: 0.36, bevel: 0.1 }, M.cream, -0.16);
  interior(c, M.cream);
  b.as('detalles');
  // a soft cream bumper each end
  for (const s of [1, -1]) {
    b.add(M.cream, bar(f.hx * 2 + 0.06, 0.22, 0.24), 0, -0.17, s * (f.zf + 0.05));
  }
  // a friendly face: a small dark smile of a grille between big round headlights
  b.add(M.grille, new THREE.TorusGeometry(0.13, 0.025, 3, 6, Math.PI), 0, 0.42, f.zf + 0.01, 0, 0, Math.PI);
  for (const s of [1, -1]) b.add(M.cream, disc(0.17, 0.05, 10), s * 0.52, 0.52, f.zf + 0.005);
  // round blue-glass mirrors with cream rims on tall stalks
  for (const s of [1, -1]) {
    b.add(M.cream, tube(V(s * (f.hx - 0.02), f.belt + 0.02, f.zIn + 0.06), V(s * (f.hx + 0.14), f.belt + 0.2, f.zIn + 0.02), 0.018, 4));
    b.add(M.cream, disc(0.095, 0.05, 8), s * (f.hx + 0.16), f.belt + 0.26, f.zIn + 0.02);
    b.add(M.accent2, new THREE.CircleGeometry(0.07, 8), s * (f.hx + 0.16), f.belt + 0.26, f.zIn - 0.007, 0, Math.PI, 0);
  }
  rings(c, M.cream, 4);
  // round tail lamps with cream rims (brake = the red discs), small white reverse lamps, plate between
  for (const s of [1, -1]) b.add(M.cream, disc(0.15, 0.04, 8), s * 0.6, 0.15, f.zr - 0.005);
  plate(c, p, 0.13);
  bedFloor(c);
  tailgatePanel(c, null);
  // the lightning bolt on the tailgate
  const bolt: P2[] = [[0.06, 0.2], [-0.1, -0.01], [-0.01, -0.01], [-0.06, -0.2], [0.11, 0.04], [0.02, 0.04]];
  c.tg.add(M.accent, decal(bolt), 0, (f.belt - f.yMid) / 2, -0.056, 0, Math.PI, 0);
  for (const s of [1, -1]) {
    c.head.add(M.head, new THREE.CircleGeometry(0.125, 10), s * 0.52, 0.52, f.zf + 0.032);
    c.brake.add(M.brake, new THREE.CircleGeometry(0.11, 10), s * 0.6, 0.15, f.zr - 0.027, 0, Math.PI, 0);
    c.reverse.add(M.reverse, new THREE.CircleGeometry(0.04, 6), s * 0.33, 0.15, f.zr - 0.008, 0, Math.PI, 0);
  }
}

/** La Centella: deep blue, low and long: a long hood and a long bed, two cream racing stripes over hood, roof and
 * tailgate, side skirts, a sporty cream rear bumper with dark vents, thin wide tail lamps, five-spoke rims. */
function centella(c: Ctx, p: Paint): void {
  const { f, b, M } = c;
  lowerBody(c);
  tubAndBed(c, 0.12);
  doors(c, M.cream);
  cabTop(c, { x: f.hx - 0.02, z0: f.zc - 0.04, z1: f.zIn + 0.28, r: 0.16, bevel: 0.05 }, M.relief, -0.32);
  interior(c, M.cream);
  b.as('detalles');
  // racing stripes: hood, roof (the tailgate gets its own)
  const sx = [0.12, -0.12];
  for (const x of sx) {
    b.add(M.trim, new THREE.BoxGeometry(0.11, 0.012, f.zf - f.zIn - 0.06), x, f.belt + 0.002, (f.zf + f.zIn) / 2 - 0.02);
    b.add(M.trim, new THREE.BoxGeometry(0.11, 0.012, f.zIn - f.zc + 0.2), x, f.roofY1 + 0.002, (f.zIn + f.zc) / 2 + 0.12);
  }
  // side skirts between the arches
  for (const s of [1, -1]) b.add(M.relief, bar(c.g.wheelZF - c.g.wheelZR - 2 * f.archR - 0.06, 0.1, 0.07).rotateY(Math.PI / 2), s * (f.hx + 0.02), f.yLow + 0.03, (c.g.wheelZF + c.g.wheelZR) / 2);
  // front: a low cream lip bumper, a wide dark grille slit between rectangular headlamps
  b.add(M.trim, bar(f.hx * 2 + 0.06, 0.16, 0.22), 0, -0.14, f.zf + 0.05);
  b.add(M.grille, new THREE.BoxGeometry(0.62, 0.09, 0.03), 0, 0.38, f.zf + 0.005);
  for (const s of [1, -1]) b.add(M.trim, new THREE.BoxGeometry(0.36, 0.14, 0.03), s * 0.6, 0.4, f.zf + 0.004);
  // back: the cream sporty bumper with three dark vents
  b.add(M.trim, bar(f.hx * 2 + 0.06, 0.2, 0.26), 0, -0.13, f.zr - 0.06);
  for (const x of [-0.42, 0, 0.42]) b.add(M.grille, new THREE.BoxGeometry(0.22, 0.05, 0.03), x, -0.15, f.zr - 0.19);
  mirrors(c, M.relief, M.body, 0.07, 0.03);
  rings(c, M.cream, 5);
  plate(c, p, 0.08);
  bedFloor(c);
  tailgatePanel(c, null);
  for (const x of sx) c.tg.add(M.trim, new THREE.PlaneGeometry(0.11, f.belt - f.yMid - 0.02), x, (f.belt - f.yMid) / 2, -0.057, 0, Math.PI, 0);
  // a small lip spoiler on the tailgate's top edge
  c.tg.add(M.relief, new THREE.BoxGeometry(f.bedX * 2 - 0.04, 0.04, 0.12), 0, f.belt - f.yMid + 0.03, -0.04, -0.2, 0, 0);
  for (const s of [1, -1]) {
    c.head.add(M.head, new THREE.PlaneGeometry(0.3, 0.09), s * 0.6, 0.4, f.zf + 0.021);
    c.brake.add(M.brake, new THREE.BoxGeometry(0.4, 0.07, 0.04), s * 0.62, 0.22, f.zr - 0.01);
    c.reverse.add(M.reverse, new THREE.BoxGeometry(0.12, 0.05, 0.04), s * 0.28, 0.22, f.zr - 0.01);
  }
}

/** La Trompo: purple with hot-pink flared fenders, a pink roof spoiler, a cream swirl on the tailgate and pink
 * swooshes along the sides, a pink rear bumper, stacked red-over-orange tail lamps. */
function trompo(c: Ctx, p: Paint): void {
  const { f, g, b, M } = c;
  lowerBody(c, 0, 0, 1);
  tubAndBed(c, 0.2, 0, 1);
  doors(c, M.cream);
  cabTop(c, { x: 0.95, z0: f.zc - 0.05, z1: f.zIn + 0.28, r: 0.2, bevel: 0.06, segs: 1 }, M.cream, -0.14);
  interior(c, M.cream);
  b.as('detalles');
  // pink flared fenders (the tyres stand out past the body: a wide stance)
  for (const zw of [g.wheelZF, g.wheelZR]) flare(c, M.accent, zw, f.archR - 0.02, f.archR + 0.13, f.hx - 0.06, 0.2, 0);
  // the roof spoiler: a pink wing over the roof's back edge, lifting toward the bed, with an end plate each side
  const wing: P2[] = [[f.zc + 0.3, f.roofY1 - 0.02], [f.zc - 0.3, f.roofY1 + 0.08], [f.zc - 0.34, f.roofY1 + 0.15], [f.zc + 0.26, f.roofY1 + 0.05]];
  b.add(M.accent, side(rounded(wing, 0.03, 2), 0.97, 0.025, 1));
  for (const s of [1, -1]) b.add(M.accent, new THREE.BoxGeometry(0.04, 0.16, 0.42), s * 0.95, f.roofY1 + 0.07, f.zc - 0.08, -0.15, 0, 0);
  // pink swooshes along each side (doors to bed)
  for (const s of [1, -1]) {
    const sw: P2[] = [[-1.2, 0.0], [0.1, 0.14], [0.55, 0.2], [0.15, 0.2], [-0.6, 0.12]];
    const sw2: P2[] = [[-1.0, -0.14], [0.2, -0.02], [0.5, 0.02], [0.1, 0.02], [-0.5, -0.06]];
    // (mirrored on the right so both point the same way: ShapeGeometry keeps the face toward +Z either way)
    for (const pts of [sw, sw2]) b.add(M.accent, decal(pts.map(([x, y]) => [s > 0 ? -x : x, y])), s * (f.hx + 0.004), f.belt - 0.26, 0, 0, (s * Math.PI) / 2, 0);
  }
  // front: round headlamps on cream rims, a wide dark grille; pink bumpers
  b.add(M.grille, post(0.6, 0.05, 0.12, 6).rotateX(Math.PI / 2), 0, 0.48, f.zf + 0.005);
  for (const s of [1, -1]) b.add(M.cream, disc(0.13, 0.05, 8), s * 0.6, 0.5, f.zf + 0.005);
  b.add(M.accent, bar(f.hx * 2 + 0.16, 0.22, 0.26), 0, -0.16, f.zf + 0.06);
  b.add(M.accent, new THREE.BoxGeometry(f.hx * 2 + 0.16, 0.26, 0.3), 0, -0.14, f.zr - 0.08);
  mirrors(c, M.cream, M.body, 0.075, 0.04, 6);
  rings(c, M.cream, 4);
  for (const s of [1, -1]) b.add(M.grille, new THREE.BoxGeometry(0.19, 0.3, 0.03), s * 0.76, 0.2, f.zr - 0.004);
  plate(c, p, 0.14);
  bedFloor(c);
  tailgatePanel(c, null);
  // the cream swirl: a spiral tube flattened on the tailgate, its tail sweeping out
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16, a = u * Math.PI * 2.4, r = 0.035 + u * 0.15;
    pts.push(V(Math.cos(a) * r, Math.sin(a) * r, 0));
  }
  pts.push(V(-0.42, 0.06, 0), V(-0.62, -0.02, 0));
  const spiral = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.034, 3, false).scale(1, 1, 0.35);
  c.tg.add(M.trim, spiral, 0.12, (f.belt - f.yMid) / 2, -0.058);
  for (const s of [1, -1]) {
    c.head.add(M.head, new THREE.CircleGeometry(0.095, 10), s * 0.6, 0.5, f.zf + 0.032);
    c.brake.add(M.brake, new THREE.BoxGeometry(0.14, 0.12, 0.04), s * 0.76, 0.28, f.zr - 0.012);
    c.reverse.add(M.reverse, new THREE.BoxGeometry(0.14, 0.05, 0.04), s * 0.76, 0.08, f.zr - 0.012);
  }
  for (const s of [1, -1]) b.add(M.amber, new THREE.BoxGeometry(0.14, 0.08, 0.04), s * 0.76, 0.17, f.zr - 0.012);
}

/** La Roca: mango orange, tall, big knobby tyres under chunky dark flares, black bumpers with cream tow hooks, a dark
 * tubular roll bar behind the cab with two round aux lights, rails along the bed, a mountain logo on the tailgate. */
function roca(c: Ctx, p: Paint): void {
  const { f, g, b, M } = c;
  lowerBody(c, 0, 0, 1);
  tubAndBed(c, 0.1, 0, 1);
  doors(c, M.cream);
  cabTop(c, { x: f.hx - 0.02, z0: f.zc - 0.04, z1: f.zIn + 0.26, r: 0.12, bevel: 0.05, segs: 1 }, M.cream, -0.06);
  interior(c, M.cream);
  b.as('detalles');
  // chunky dark flares (squarer, no bevel: moulded plastic)
  for (const zw of [g.wheelZF, g.wheelZR]) flare(c, M.accent, zw, f.archR - 0.03, f.archR + 0.12, f.hx - 0.06, 0.22, 0, true);
  // black bumpers (box with chamfers) and cream tow hooks; a dark grille with three slats
  for (const s of [1, -1]) {
    b.add(M.accent, bar(f.hx * 2 + 0.12, 0.28, 0.28), 0, -0.12, s * (f.zf + 0.07));
    if (s > 0) for (const x of [0.45, -0.45]) b.add(M.trim, new THREE.TorusGeometry(0.06, 0.02, 3, 3, Math.PI), x, -0.2, f.zf + 0.2, Math.PI / 2, 0, 0);
  }
  b.add(M.grille, new THREE.BoxGeometry(0.62, 0.24, 0.03), 0, 0.52, f.zf + 0.005);
  for (const x of [-0.16, 0, 0.16]) b.add(M.body, new THREE.BoxGeometry(0.05, 0.2, 0.02), x, 0.52, f.zf + 0.022);
  for (const s of [1, -1]) b.add(M.accent, disc(0.16, 0.06, 6), s * 0.62, 0.52, f.zf + 0.005);
  // the roll bar: two hoops' posts off the bed walls just behind the cab, a top bar, stays back to the walls
  const xr = f.hx - 0.09, top = f.roofY1 + 0.22, z0 = f.zc - 0.12, zb = f.zc - 0.78;
  for (const s of [1, -1]) {
    b.add(M.accent, tube(V(s * xr, f.belt, z0), V(s * xr, top - 0.08, z0), 0.05, 5));
    b.add(M.accent, tube(V(s * xr, top - 0.08, z0), V(s * (xr - 0.1), top, z0), 0.05, 5));
    b.add(M.accent, tube(V(s * xr, top - 0.06, z0), V(s * xr, f.belt + 0.02, zb), 0.045, 5));
  }
  b.add(M.accent, tube(V(xr - 0.1, top, z0), V(-xr + 0.1, top, z0), 0.05, 5));
  // two round aux lights sitting on the bar (their lenses glow with the headlights)
  for (const s of [1, -1]) b.add(M.accent, disc(0.12, 0.12, 6), s * 0.3, top + 0.14, z0 + 0.02);
  // bed rails: a tube along each wall on three short posts
  for (const s of [1, -1]) {
    const x = f.hx - 0.06, y = f.belt + 0.2;
    b.add(M.accent, tube(V(s * x, y, zb - 0.12), V(s * x, y, f.zr + 0.1), 0.035, 5));
    for (const z of [zb - 0.12, (zb + f.zr) / 2, f.zr + 0.1]) b.add(M.accent, tube(V(s * x, f.belt, z), V(s * x, y + 0.03, z), 0.03, 4));
  }
  mirrors(c, M.accent, M.accent, 0.085, 0.05, 6);
  rings(c, M.cream, 4);
  for (const s of [1, -1]) b.add(M.accent, new THREE.BoxGeometry(0.24, 0.3, 0.03), s * 0.76, 0.18, f.zr - 0.004);
  plate(c, p, 0.12);
  bedFloor(c);
  tailgatePanel(c, null);
  // the mountain logo: two dark peaks on the tailgate, a cream snowcap on the tall one
  const mtn: P2[] = [[-0.3, -0.1], [-0.13, 0.08], [-0.05, 0.0], [0.07, 0.16], [0.3, -0.1]];
  c.tg.add(M.trim, decal([[0.07, 0.16], [0.0, 0.08], [0.04, 0.1], [0.07, 0.07], [0.1, 0.1], [0.135, 0.09]]), 0, (f.belt - f.yMid) / 2, -0.057, 0, Math.PI, 0);
  c.tg.add(M.accent, decal(mtn), 0, (f.belt - f.yMid) / 2, -0.056, 0, Math.PI, 0);
  for (const s of [1, -1]) {
    c.head.add(M.head, new THREE.CircleGeometry(0.12, 10), s * 0.62, 0.52, f.zf + 0.04);
    c.head.add(M.head, new THREE.CircleGeometry(0.09, 8), s * 0.3, top + 0.14, z0 + 0.085);
    c.brake.add(M.brake, new THREE.BoxGeometry(0.16, 0.13, 0.04), s * 0.76, 0.24, f.zr - 0.012);
    c.reverse.add(M.reverse, new THREE.BoxGeometry(0.16, 0.06, 0.04), s * 0.76, 0.09, f.zr - 0.012);
  }
}

// ---- las trabajadoras (docs/camionetas-2.md, docs/ref/camionetas-trabajadoras.png; open cabs like La Chiquita) ----

/** La Carguera's two rear axles on show: each tyre this far either side of the physical wheel (sim/vans.ts). */
const CARGUERA_TWIN = 0.3;

/** La Carguera: a terracotta stake-bed truck: short round hood, big round lamps, a dark grille with the sun, big
 * mirrors, a step under the doors, a reinforced rear bumper, six tyres on show. The bed: wood floor, three spaced planks
 * a side on dark posts (low enough that the chase camera still sees the load), a wood tailgate, mustard straps. */
function carguera(c: Ctx, p: Paint): void {
  const { f, g, b, M } = c;
  lowerBody(c, 0.06, 0, 1, CARGUERA_TWIN);
  tubAndBed(c, 0.22, 0, 1);
  doors(c, M.cream);
  cabTop(c, { x: f.hx - 0.03, z0: f.zc - 0.05, z1: f.zIn + 0.26, r: 0.18, bevel: 0.06, segs: 1 }, M.cream, -0.08);
  interior(c, M.cream);
  b.as('detalles');
  // dark grey bumpers: the rear one deep and squared (reinforced); a low step under each door
  b.add(M.accent, bar(f.hx * 2 + 0.1, 0.24, 0.26), 0, -0.16, f.zf + 0.06);
  b.add(M.accent, new THREE.BoxGeometry(f.hx * 2 + 0.12, 0.28, 0.32), 0, -0.14, f.zr - 0.1);
  const stepZ = (f.zc + g.wheelZF - f.archR) / 2 + 0.04;
  for (const s of [1, -1]) b.add(M.accent, new THREE.BoxGeometry(0.18, 0.05, 0.44), s * (f.hx + 0.05), f.yLow + 0.03, stepZ);
  // the grille with the sun on it, big round headlights on cream rims
  b.add(M.grille, new THREE.BoxGeometry(0.72, 0.28, 0.03), 0, 0.5, f.zf + 0.005);
  for (const x of [-0.24, 0.24]) b.add(M.accent, new THREE.BoxGeometry(0.03, 0.24, 0.02), x, 0.5, f.zf + 0.02);
  b.add(M.accent2, new THREE.CircleGeometry(0.075, 8), 0, 0.5, f.zf + 0.022);
  for (const s of [1, -1]) b.add(M.cream, disc(0.18, 0.05, 10), s * 0.7, 0.52, f.zf + 0.005);
  mirrors(c, M.accent, M.accent, 0.11, 0.07, 6);
  rings(c, M.cream, 4);
  // the stakes: dark posts along each side, three wood planks with gaps, a front rail behind the cab
  const H = 0.5, z0 = f.zc - 0.06, z1 = f.zr + 0.06, n = 5, xp = f.hx - 0.05;
  for (const s of [1, -1]) {
    for (let k = 0; k < n; k++) b.add(M.accent, new THREE.BoxGeometry(0.07, H, 0.07), s * xp, f.belt + H / 2 - 0.02, z0 + ((z1 - z0) * k) / (n - 1));
    for (const y of [0.1, 0.25, 0.4]) b.add(M.wood, new THREE.BoxGeometry(0.04, 0.09, z0 - z1 + 0.06), s * (xp + 0.05), f.belt + y, (z0 + z1) / 2);
    // a mustard strap round the top plank either side of the middle post
    for (const dz of [-0.35, 0.35]) b.add(M.accent2, new THREE.BoxGeometry(0.07, 0.13, 0.06), s * (xp + 0.05), f.belt + 0.4, (z0 + z1) / 2 + dz);
  }
  b.add(M.wood, new THREE.BoxGeometry(xp * 2, 0.09, 0.04), 0, f.belt + 0.4, z0);
  // rectangular tail lamps (amber between), plate
  for (const s of [1, -1]) b.add(M.amber, new THREE.BoxGeometry(0.16, 0.07, 0.04), s * 0.8, 0.17, f.zr - 0.01);
  plate(c, p, 0.16);
  bedFloor(c);
  tailgatePanel(c, null);
  const h = f.belt - f.yMid;
  for (const y of [0.1, 0.24]) c.tg.add(M.wood, new THREE.BoxGeometry(f.bedX * 2 - 0.08, 0.1, 0.02), 0, y * (h / 0.42), -0.062);
  for (const s of [1, -1]) {
    c.head.add(M.head, new THREE.CircleGeometry(0.135, 10), s * 0.7, 0.52, f.zf + 0.032);
    c.brake.add(M.brake, new THREE.BoxGeometry(0.16, 0.12, 0.04), s * 0.8, 0.28, f.zr - 0.01);
    c.reverse.add(M.reverse, new THREE.BoxGeometry(0.16, 0.05, 0.04), s * 0.8, 0.08, f.zr - 0.01);
  }
}

/** La Ligera: a butter-yellow kei truck: the narrow cab over the front wheels, a flat face with an upright
 * windscreen, small round lamps, amber indicators, a thin bumper, small wheels with cream caps. The bed: low metal
 * drop sides on hinges, light wood floor, two latches on the tailgate. */
function ligera(c: Ctx, p: Paint): void {
  const { f, b, M } = c;
  lowerBody(c, 0.04, 0.04, 1);
  tubAndBed(c, 0.07, 0.02, 1);
  doors(c, M.cream);
  cabTop(c, { x: f.hx - 0.07, z0: f.zc - 0.04, z1: f.zIn + 0.12, r: 0.12, bevel: 0.04, segs: 1 }, M.cream, -0.03);
  interior(c, M.cream);
  b.as('detalles');
  // thin cream bumpers
  for (const s of [1, -1]) b.add(M.cream, bar(f.hx * 2 + 0.04, 0.12, 0.14), 0, -0.13, s * (f.zf + 0.04));
  // the flat face: a slot of a grille low down, small round lamps, amber indicators under them
  b.add(M.grille, new THREE.BoxGeometry(0.44, 0.05, 0.02), 0, 0.3, f.zf + 0.005);
  for (const s of [1, -1]) {
    b.add(M.cream, disc(0.115, 0.05, 8), s * 0.56, 0.44, f.zf + 0.005);
    b.add(M.amber, new THREE.BoxGeometry(0.12, 0.06, 0.03), s * 0.56, 0.26, f.zf + 0.005);
  }
  mirrors(c, M.cream, M.body, 0.065, 0.04, 6);
  rings(c, M.cream, 4);
  // the drop sides: hinges along the bottom, seams between the panels
  const bz0 = f.zr + 0.1, bz1 = f.zc - 0.1, hgt = f.belt - f.yMid + 0.16;
  for (const s of [1, -1]) {
    for (let k = 0; k < 3; k++) b.add(M.accent, new THREE.BoxGeometry(0.02, 0.05, 0.12), s * (f.hx + 0.008), f.yMid - 0.11, bz0 + ((bz1 - bz0) * k) / 2);
    b.add(M.relief, new THREE.BoxGeometry(0.012, hgt, 0.022), s * (f.hx + 0.002), f.belt - hgt / 2, (bz0 + bz1) / 2);
  }
  for (const s of [1, -1]) b.add(M.amber, new THREE.BoxGeometry(0.12, 0.06, 0.04), s * 0.68, 0.14, f.zr - 0.01);
  plate(c, p, 0.13);
  bedFloor(c);
  tailgatePanel(c, null);
  const h = f.belt - f.yMid;
  for (const s of [1, -1]) c.tg.add(M.accent, new THREE.BoxGeometry(0.08, 0.05, 0.03), s * (f.bedX - 0.14), h - 0.07, -0.062);
  c.tg.add(M.relief, new THREE.BoxGeometry(f.bedX * 2 - 0.2, 0.02, 0.012), 0, h * 0.45, -0.057);
  for (const s of [1, -1]) {
    c.head.add(M.head, new THREE.CircleGeometry(0.085, 10), s * 0.56, 0.44, f.zf + 0.032);
    c.brake.add(M.brake, new THREE.BoxGeometry(0.12, 0.1, 0.04), s * 0.68, 0.24, f.zr - 0.01);
    c.reverse.add(M.reverse, new THREE.BoxGeometry(0.12, 0.04, 0.04), s * 0.68, 0.06, f.zr - 0.01);
  }
}

/** La Larga: a sky-blue classic long-bed pickup (the prettiest): a long hood, lamps in cream rims, a horizontal
 * grille, round fenders, an ivory stripe the whole length, vertical tail lamps, a thick rear bumper. The bed: much
 * longer than any other, honey wood, low sides, four rings a side, a tailgate with two raised panels. */
function larga(c: Ctx, p: Paint): void {
  const { f, g, b, M } = c;
  lowerBody(c, 0.1, 0.04, 2);
  tubAndBed(c, 0.22, 0.06, 2);
  doors(c, M.cream);
  cabTop(c, { x: f.hx - 0.04, z0: f.zc - 0.05, z1: f.zIn + 0.28, r: 0.2, bevel: 0.06 }, M.cream, -0.12);
  interior(c, M.cream);
  b.as('detalles');
  // round fenders over both arches, the ivory stripe from nose to tail
  for (const zw of [g.wheelZF, g.wheelZR]) flare(c, M.body, zw, f.archR - 0.02, f.archR + 0.1, f.hx - 0.05, 0.12, 0);
  for (const s of [1, -1]) b.add(M.accent, new THREE.BoxGeometry(0.012, 0.06, f.zf - f.zr - 0.3), s * (f.hx + 0.004), f.belt - 0.15, 0);
  // front: the horizontal grille with cream bars, lamps in cream rims, a cream bumper
  b.add(M.grille, new THREE.BoxGeometry(0.78, 0.22, 0.03), 0, 0.46, f.zf + 0.005);
  for (const y of [0.4, 0.46, 0.52]) b.add(M.cream, new THREE.BoxGeometry(0.74, 0.022, 0.02), 0, y, f.zf + 0.02);
  for (const s of [1, -1]) b.add(M.cream, disc(0.15, 0.05, 10), s * 0.66, 0.5, f.zf + 0.005);
  b.add(M.cream, bar(f.hx * 2 + 0.08, 0.22, 0.24), 0, -0.16, f.zf + 0.06);
  // back: the thick bumper
  b.add(M.cream, new THREE.BoxGeometry(f.hx * 2 + 0.08, 0.26, 0.3), 0, -0.14, f.zr - 0.08);
  mirrors(c, M.cream, M.body);
  // four rings a side along the long bed
  for (const s of [1, -1])
    for (let k = 0; k < 4; k++) b.add(M.cream, new THREE.TorusGeometry(0.05, 0.014, 3, 4), s * g.cleat.x, f.belt + 0.02, f.zr + ((f.zc - f.zr) * (k + 0.5)) / 4, 0, Math.PI / 2, 0);
  plate(c, p, 0.14);
  bedFloor(c);
  tailgatePanel(c, M.cream);
  const h = f.belt - f.yMid;
  for (const s of [1, -1]) c.tg.add(M.relief, new THREE.BoxGeometry(0.46, h - 0.2, 0.012), s * 0.36, h / 2 - 0.02, -0.057);
  for (const s of [1, -1]) {
    c.head.add(M.head, new THREE.CircleGeometry(0.11, 10), s * 0.66, 0.5, f.zf + 0.032);
    c.brake.add(M.brake, new THREE.BoxGeometry(0.12, 0.24, 0.04), s * 0.84, 0.34, f.zr - 0.01);
    c.reverse.add(M.reverse, new THREE.BoxGeometry(0.12, 0.06, 0.04), s * 0.84, 0.15, f.zr - 0.01);
  }
}

/** La Serrana: an olive mountain truck: a round hood, an old-style upright cab, wide fenders, a grey metal bumper,
 * big round lamps, running boards, all-terrain tyres, high off the ground. The bed: green metal, dark wood floor,
 * reinforced grey rings, a ribbed tailgate. */
function serrana(c: Ctx, p: Paint): void {
  const { f, g, b, M } = c;
  lowerBody(c, 0.12, 0.06, 1);
  tubAndBed(c, 0.28, 0.04, 1);
  doors(c, M.cream);
  cabTop(c, { x: f.hx - 0.05, z0: f.zc - 0.05, z1: f.zIn + 0.22, r: 0.24, bevel: 0.07, segs: 1 }, M.cream, -0.05);
  interior(c, M.cream);
  b.as('detalles');
  // wide rounded fenders, running boards between them
  for (const zw of [g.wheelZF, g.wheelZR]) flare(c, M.relief, zw, f.archR - 0.03, f.archR + 0.14, f.hx - 0.08, 0.2, 0.03);
  const runL = g.wheelZF - g.wheelZR - 2 * f.archR - 0.1;
  for (const s of [1, -1]) b.add(M.accent, new THREE.BoxGeometry(0.22, 0.05, runL), s * (f.hx + 0.07), f.yLow + 0.04, (g.wheelZF + g.wheelZR) / 2);
  // grey metal bumpers, an upright grille with slats, big round lamps
  for (const s of [1, -1]) b.add(M.accent, bar(f.hx * 2 + 0.14, 0.22, 0.24), 0, -0.1, s * (f.zf + 0.06));
  b.add(M.grille, new THREE.BoxGeometry(0.54, 0.3, 0.03), 0, 0.56, f.zf + 0.005);
  for (const x of [-0.18, -0.06, 0.06, 0.18]) b.add(M.body, new THREE.BoxGeometry(0.04, 0.26, 0.02), x, 0.56, f.zf + 0.02);
  for (const s of [1, -1]) b.add(M.cream, disc(0.19, 0.06, 10), s * 0.66, 0.58, f.zf + 0.005);
  mirrors(c, M.accent, M.accent, 0.08, 0.05, 6);
  rings(c, M.accent, 4);
  for (const s of [1, -1]) b.add(M.amber, new THREE.BoxGeometry(0.14, 0.07, 0.04), s * 0.78, 0.2, f.zr - 0.01);
  plate(c, p, 0.16);
  bedFloor(c);
  tailgatePanel(c, null);
  const h = f.belt - f.yMid;
  for (const y of [0.3, 0.62]) c.tg.add(M.relief, new THREE.BoxGeometry(f.bedX * 2 - 0.3, 0.06, 0.012), 0, h * y, -0.057);
  for (const s of [1, -1]) {
    c.head.add(M.head, new THREE.CircleGeometry(0.145, 10), s * 0.66, 0.58, f.zf + 0.038);
    c.brake.add(M.brake, new THREE.BoxGeometry(0.14, 0.12, 0.04), s * 0.78, 0.31, f.zr - 0.01);
    c.reverse.add(M.reverse, new THREE.BoxGeometry(0.14, 0.05, 0.04), s * 0.78, 0.1, f.zr - 0.01);
  }
}

interface Style {
  paint: Paint;
  accent: number;
  accent2: number;
  frame: (g: VanGeo) => Frame;
  build: (c: Ctx, p: Paint) => void;
  wheels?: { wide?: number; knobs?: boolean; spokes?: boolean; twin?: number };
}

const STYLES: Record<VanId, Style> = {
  chiquita: {
    paint: { body: CHIQUITA.body, relief: CHIQUITA.relief, roof: CHIQUITA.cream, trim: CHIQUITA.cream, rim: CHIQUITA.cream, hub: CHIQUITA.body, plate: 'JAL-001' },
    accent: CHIQUITA.sun,
    accent2: CHIQUITA.wave,
    frame: (g) => ({ hx: g.chassis.hx, zf: g.chassis.hz - 0.03, zr: 0.03 - g.chassis.hz, yLow: -0.26, yMid: 0.36, belt: 0.78, zc: 0, zIn: 1.36, inX: 0.8, bedX: 0.83, roofY0: 1.24, roofY1: 1.42, archR: 0.52, archYc: -0.38 }),
    build: chiquita,
  },
  chispa: {
    paint: { body: 0x7fd39b, relief: 0x4fae73, roof: CHIQUITA.cream, trim: CHIQUITA.cream, rim: 0xffc83a, hub: 0xe39a1c, plate: 'JAL-002' },
    accent: 0xffc83a,
    accent2: 0x9fd0e6,
    frame: (g) => ({ hx: g.chassis.hx, zf: g.chassis.hz - 0.03, zr: 0.03 - g.chassis.hz, yLow: -0.26, yMid: 0.36, belt: 0.8, zc: -0.34, zIn: 1.12, inX: 0.75, bedX: 0.78, roofY0: 1.48, roofY1: 1.68, archR: 0.48, archYc: -0.38 }),
    build: chispa,
  },
  centella: {
    paint: { body: 0x2f5fd0, relief: 0x22449c, roof: CHIQUITA.cream, trim: 0xfff0d9, rim: CHIQUITA.cream, hub: 0x22449c, plate: 'JAL-003' },
    accent: CHIQUITA.cream,
    accent2: CHIQUITA.cream,
    frame: (g) => ({ hx: g.chassis.hx, zf: g.chassis.hz - 0.03, zr: 0.03 - g.chassis.hz, yLow: -0.2, yMid: 0.28, belt: 0.64, zc: 0.14, zIn: 1.48, inX: 0.83, bedX: 0.86, roofY0: 1.14, roofY1: 1.3, archR: 0.47, archYc: -0.3 }),
    build: centella,
    wheels: { wide: 1.12, spokes: true },
  },
  trompo: {
    paint: { body: 0x8a43cf, relief: 0x6a2ea6, roof: CHIQUITA.cream, trim: CHIQUITA.cream, rim: CHIQUITA.cream, hub: 0x6a2ea6, plate: 'JAL-004' },
    accent: 0xf2479c,
    accent2: 0xf2479c,
    frame: (g) => ({ hx: g.chassis.hx, zf: g.chassis.hz - 0.03, zr: 0.03 - g.chassis.hz, yLow: -0.24, yMid: 0.34, belt: 0.74, zc: 0, zIn: 1.36, inX: 0.82, bedX: 0.85, roofY0: 1.22, roofY1: 1.38, archR: 0.52, archYc: -0.38 }),
    build: trompo,
    wheels: { wide: 1.1, spokes: true },
  },
  roca: {
    paint: { body: 0xf6a420, relief: 0xd27f12, roof: CHIQUITA.cream, trim: CHIQUITA.cream, rim: CHIQUITA.cream, hub: 0x3a3537, plate: 'JAL-005' },
    accent: 0x3d3a3c,
    accent2: 0x3d3a3c,
    frame: (g) => ({ hx: g.chassis.hx, zf: g.chassis.hz - 0.03, zr: 0.03 - g.chassis.hz, yLow: -0.2, yMid: 0.4, belt: 0.82, zc: 0, zIn: 1.38, inX: 0.85, bedX: 0.88, roofY0: 1.28, roofY1: 1.46, archR: 0.63, archYc: -0.44 }),
    build: roca,
    wheels: { wide: 1.18, knobs: true },
  },
  carguera: {
    paint: { body: 0xb9603d, relief: 0x8f4529, roof: 0xfff0d4, trim: CHIQUITA.cream, rim: 0xfff0d4, hub: 0x4a4547, plate: 'JAL-006' },
    accent: 0x4a4547,
    accent2: 0xd9a53a,
    frame: (g) => ({ hx: g.chassis.hx, zf: g.chassis.hz - 0.03, zr: 0.03 - g.chassis.hz, yLow: -0.24, yMid: 0.38, belt: 0.8, zc: 0.4, zIn: 1.76, inX: 0.88, bedX: 0.92, roofY0: 1.32, roofY1: 1.5, archR: 0.54, archYc: -0.38 }),
    build: carguera,
    wheels: { wide: 1.05, twin: CARGUERA_TWIN },
  },
  ligera: {
    paint: { body: 0xffd354, relief: 0xe0ac36, roof: 0xfff2d5, trim: 0xfff2d5, rim: CHIQUITA.cream, hub: 0xe0ac36, plate: 'JAL-007' },
    accent: 0x9a9fa1,
    accent2: 0x9a9fa1,
    frame: (g) => ({ hx: g.chassis.hx, zf: g.chassis.hz - 0.03, zr: 0.03 - g.chassis.hz, yLow: -0.24, yMid: 0.32, belt: 0.68, zc: 0.12, zIn: 1.36, inX: 0.72, bedX: 0.76, roofY0: 1.2, roofY1: 1.36, archR: 0.44, archYc: -0.4 }),
    build: ligera,
    wheels: { wide: 0.9 },
  },
  larga: {
    paint: { body: 0x79b9de, relief: 0x5390b8, roof: 0xfff1d6, trim: CHIQUITA.cream, rim: CHIQUITA.cream, hub: 0x5390b8, plate: 'JAL-008' },
    accent: 0xfff6e6,
    accent2: 0x8a5a3a,
    frame: (g) => ({ hx: g.chassis.hx, zf: g.chassis.hz - 0.03, zr: 0.03 - g.chassis.hz, yLow: -0.26, yMid: 0.36, belt: 0.76, zc: 0.5, zIn: 1.86, inX: 0.84, bedX: 0.88, roofY0: 1.24, roofY1: 1.42, archR: 0.52, archYc: -0.38 }),
    build: larga,
  },
  serrana: {
    paint: { body: 0x929b59, relief: 0x6f7740, roof: 0xc9d39a, trim: CHIQUITA.cream, rim: CHIQUITA.cream, hub: 0x6f7740, plate: 'JAL-009' },
    accent: 0x8d9294,
    accent2: 0x7a4e35,
    frame: (g) => ({ hx: g.chassis.hx, zf: g.chassis.hz - 0.03, zr: 0.03 - g.chassis.hz, yLow: -0.18, yMid: 0.42, belt: 0.84, zc: 0, zIn: 1.4, inX: 0.86, bedX: 0.9, roofY0: 1.32, roofY1: 1.5, archR: 0.6, archYc: -0.42 }),
    build: serrana,
    wheels: { wide: 1.15, knobs: true },
  },
};

/** A van's body paint as a CSS colour (Mi cochera's tiles). */
export const vanColor = (id: VanId) => '#' + STYLES[id].paint.body.toString(16).padStart(6, '0');

export function buildVanView(scene: THREE.Scene, id: VanId = 'chiquita'): VanView {
  const def = VANS[id], st = STYLES[id], g = def.geo;
  const tris: Record<string, number> = {};
  const root = new THREE.Group();
  const body = new THREE.Group();
  const shell = new THREE.Group();
  root.add(body);
  body.add(shell);

  const blob = new THREE.Mesh(contactGeometry(g.chassis.hx * 2 + 0.9, g.chassis.hz * 2 + 1.1), contactMaterial(0.6));
  blob.renderOrder = -1;
  root.add(blob);

  const c: Ctx = {
    f: st.frame(g),
    g,
    wheelR: def.wheels?.wheelRadius ?? DEFAULT_TUNING.wheelRadius,
    b: new Batch(tris, 'carrocería'),
    tg: new Batch(tris, 'carrocería'),
    head: new Batch(tris, 'detalles'),
    brake: new Batch(tris, 'detalles'),
    reverse: new Batch(tris, 'detalles'),
    M: materials(st.paint, st.accent, st.accent2),
    shell,
    root,
  };
  st.build(c, st.paint);
  c.b.into(shell);

  // lights: their own meshes (one material each, emissive toggled)
  const [headlights] = c.head.into(shell, false);
  const [brakeLights] = c.brake.into(shell, false);
  const [reverseLights] = c.reverse.into(shell, false);
  headlights.name = 'headlights';
  brakeLights.name = 'brakeLights';
  reverseLights.name = 'reverseLights';

  // tailgate: between the bed walls, hinged at its bottom edge, its own group
  const tailgate = new THREE.Group();
  tailgate.position.set(0, c.f.yMid, c.f.zr + 0.04);
  c.tg.into(tailgate);
  shell.add(tailgate);

  const { steeringWheel, driver, driverHead } = cockpit(c, tris);
  const wheelsG = wheels(c, st.paint, tris, st.wheels);

  tris.total = Object.entries(tris).reduce((a, [k, v]) => (k === 'total' ? a : a + v), 0);
  scene.add(root);
  return { root, body, wheels: wheelsG, blob, shell, steeringWheel, driver, driverHead, tailgate, headlights, brakeLights, reverseLights, tris, id };
}

/** Takes a van view out of the scene and frees its geometry (the shared materials stay). */
export function disposeVanView(v: VanView): void {
  v.root.removeFromParent();
  const geos = new Set<THREE.BufferGeometry>();
  v.root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) geos.add((o as THREE.Mesh).geometry);
  });
  for (const geo of geos) geo.dispose();
}

/** Lights on/off. Goes through the mesh's current material, so it still works after Looks swapped it for a toon one. */
export function setVanLights(v: VanView, o: { brake?: boolean; reverse?: boolean; head?: number }): void {
  const set = (m: THREE.Mesh, i: number) => ((m.material as THREE.MeshStandardMaterial).emissiveIntensity = i);
  if (o.brake !== undefined) set(v.brakeLights, o.brake ? 1.6 : 0);
  if (o.reverse !== undefined) set(v.reverseLights, o.reverse ? 1.4 : 0);
  if (o.head !== undefined) set(v.headlights, o.head);
}

/** Per-frame life on `shell` / inner nodes (never on `body`: game.ts writes its lean/pitch/squash there; nor `root`:
 * physics): idle engine shake, rear sag with the load, steering wheel, the driver leaning into turns, lights. */
export function applyVanAnim(
  v: VanView,
  s: { t: number; speed: number; steer: number; latAccel: number; load: number; brake: boolean; reverse: boolean },
): void {
  const idle = Math.max(0, 1 - Math.abs(s.speed) / 1.5);
  v.shell.position.y = idle * 0.006 * Math.sin(s.t * Math.PI * 44) - 0.02 * s.load;
  v.shell.rotation.z = idle * 0.003 * Math.sin(s.t * Math.PI * 34);
  v.shell.rotation.x = -0.03 * s.load;
  v.steeringWheel.rotation.z = s.steer * 6;
  v.driverHead.rotation.z = THREE.MathUtils.clamp(-s.latAccel * 0.012, -0.25, 0.25);
  v.driver.rotation.z = v.driverHead.rotation.z * 0.4;
  setVanLights(v, { brake: s.brake, reverse: s.reverse });
}
