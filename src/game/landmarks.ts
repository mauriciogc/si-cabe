// The landmarks' dress (2026-12-20, from the user's reference pictures: glorietas, Estadio Bahía, the piers, el Faro,
// el Mirador, Túnel Marea, la Salida's arch). Budget first (user: "que esté optimizado, sin subidas de peso ni bajadas
// de fps"): every solid piece is baked into a Builder (the facade kit's atlas material, colour per vertex), so it merges
// into its tile's one mesh: no new draw calls. Signs, the pitch, the compass rose and the start line share ONE canvas
// atlas (two materials: upright and on the ground). Only two things move (the Ferris wheel, the lighthouse beam): own
// small meshes. Colliders come from sim/level.ts (MONUMENTS, BLOCKS); nothing here touches the physics.
import * as THREE from 'three';
import { Builder, WHITE_UV } from './facade-kit.ts';
import { roundTree } from './flora.ts';
import { BEAR, SOFA } from './items.ts';
import { PITCH, type Monument, type BlockDef, type P2 } from '../sim/level.ts';

// ---- baking any geometry into a Builder ---------------------------------------------------------------------------

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const col = (c: number | THREE.Color) => (typeof c === 'number' ? new THREE.Color(c) : c);

/** Bakes a geometry (flat shaded, one colour) through matrix m into b. */
export function bakeGeo(b: Builder, geo: THREE.BufferGeometry, c: number | THREE.Color, m: THREE.Matrix4) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position, cc = col(c), WU = WHITE_UV, T3 = [WU, WU, WU];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i + 2 < p.count; i += 3) {
    A.fromBufferAttribute(p, i).applyMatrix4(m);
    B.fromBufferAttribute(p, i + 1).applyMatrix4(m);
    C.fromBufferAttribute(p, i + 2).applyMatrix4(m);
    n.subVectors(B, A).cross(t.subVectors(C, A));
    if (n.lengthSq() < 1e-12) continue;
    n.normalize();
    b.tri([A.toArray(), B.toArray(), C.toArray()], T3, n.toArray(), cc);
  }
  if (g !== geo) g.dispose();
  geo.dispose();
}

/** A local frame (position + yaw) to build a piece in: x right, y up, z forward. */
/** Pieces smaller than this (m, every way) are 'small' for the city LOD (Kit.geo). */
const SMALL = 1.2;
export class Kit {
  readonly base: THREE.Matrix4;
  readonly b: Builder;
  readonly s: number;
  constructor(b: Builder, x: number, y: number, z: number, yaw = 0, s = 1) {
    this.b = b;
    this.s = s;
    this.base = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s));
  }
  geo(geo: THREE.BufferGeometry, c: number | THREE.Color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)).premultiply(this.base);
    // (city LOD, optimization 2026-12-21: a piece under SMALL m every way (balusters, posts, lamps, pots, bolts) goes
    // to the builder's `small` one when it has it: drawn in `mid`, hidden past MID_FAR, where it is 2–3 px)
    let to = this.b;
    if (this.b.small) {
      if (!geo.boundingBox) geo.computeBoundingBox();
      const bb = geo.boundingBox!, k = this.s;
      if (Math.max((bb.max.x - bb.min.x) * Math.abs(sx), (bb.max.y - bb.min.y) * Math.abs(sy), (bb.max.z - bb.min.z) * Math.abs(sz)) * k < SMALL) to = this.b.small;
    }
    bakeGeo(to, geo, c, _m);
    return this;
  }
  box(c: number | THREE.Color, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) {
    return this.geo(new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
  }
  /** A cylinder standing on y (its base), seg sides. */
  cyl(c: number | THREE.Color, rTop: number, rBot: number, h: number, x: number, y: number, z: number, seg = 10, rx = 0, rz = 0, ry = 0) {
    return this.geo(new THREE.CylinderGeometry(rTop, rBot, h, seg).translate(0, h / 2, 0), c, x, y, z, rx, ry, rz);
  }
  cone(c: number | THREE.Color, r: number, h: number, x: number, y: number, z: number, seg = 8) {
    return this.geo(new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0), c, x, y, z);
  }
  ball(c: number | THREE.Color, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, detail = 0) {
    return this.geo(new THREE.IcosahedronGeometry(r, detail), c, x, y, z, 0, 0, 0, sx, sy, sz);
  }
  torus(c: number | THREE.Color, r: number, tube: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2, seg = 16) {
    return this.geo(new THREE.TorusGeometry(r, tube, 5, seg, arc), c, x, y, z, rx, ry, rz);
  }
  /** Every mesh of an object (an item's model), baked with its own colours. */
  object(o: THREE.Object3D, x: number, y: number, z: number, ry: number, s: number) {
    o.position.set(x, y, z);
    o.rotation.set(0, ry, 0);
    o.scale.setScalar(s);
    o.updateMatrixWorld(true);
    // stood on (x, y, z): its own origin may be anywhere (the sofa's is where it sits on the van's bed walls)
    const bb = new THREE.Box3().setFromObject(o), ctr = bb.getCenter(new THREE.Vector3());
    o.position.set(x + (x - ctr.x), y + (y - bb.min.y), z + (z - ctr.z));
    o.updateMatrixWorld(true);
    o.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible) return;
      const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
      _m.copy(mesh.matrixWorld).premultiply(this.base);
      bakeGeo(this.b, mesh.geometry.clone(), mat.color ?? new THREE.Color(0xffffff), _m);
    });
    return this;
  }
}

// ---- one atlas for every landmark sign ----------------------------------------------------------------------------

/** Cells of the landmark atlas (px in a 1024² canvas). */
const CELLS = {
  estadio: [0, 0, 512, 128], tunel: [512, 0, 512, 128], salida: [0, 128, 512, 256], cargadores: [512, 128, 512, 128],
  marcador: [512, 256, 256, 128], checker: [768, 256, 256, 128], pitch: [0, 384, 512, 340], rose: [512, 384, 512, 512],
  alegria: [0, 736, 512, 128], punta: [0, 864, 512, 128], jalon: [512, 896, 512, 128],
} as const;
type CellKey = keyof typeof CELLS;
const AT = 1024;
let atlas: { sign: THREE.MeshStandardMaterial; lit: THREE.MeshStandardMaterial; ground: THREE.MeshStandardMaterial; centre: THREE.MeshStandardMaterial } | null = null;
const centreTex = () => {
  const t = new THREE.CanvasTexture(centreCanvas());
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

const FONT = (px: number, w = 900) => `${w} ${px}px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif`;
function drawAtlas(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = AT;
  const x = cv.getContext('2d')!;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const fit = (t: string, px: number, maxW: number, w = 900) => {
    let f = px;
    do x.font = FONT(f, w);
    while (x.measureText(t).width > maxW && --f > 12);
  };
  const plaque = (k: CellKey, bg: string, border: string, text: string, ink: string, px: number, sub?: string) => {
    const [cx, cy, cw, ch] = CELLS[k];
    x.fillStyle = bg;
    x.beginPath();
    x.roundRect(cx + 6, cy + 6, cw - 12, ch - 12, 26);
    x.fill();
    x.lineWidth = 10;
    x.strokeStyle = border;
    x.stroke();
    x.fillStyle = ink;
    fit(text, px, cw - 60);
    x.fillText(text, cx + cw / 2, cy + (sub ? ch * 0.42 : ch / 2) + 2);
    if (sub) {
      fit(sub, px * 0.42, cw - 80, 800);
      x.fillText(sub, cx + cw / 2, cy + ch * 0.8);
    }
  };
  plaque('estadio', '#fff4e2', '#e8665c', 'ESTADIO BAHÍA', '#2f3a4a', 70);
  // Túnel Marea's name (user 2026-12-20: fatter letters, "que quede pro"): no plaque, it stands on the portal's cream
  // face; navy letters thickened by their own round stroke over a teal drop shade
  {
    const [cx, cy, cw, ch] = CELLS.tunel, t = 'TÚNEL MAREA';
    fit(t, 92, cw - 40);
    x.lineJoin = 'round';
    x.lineWidth = 12;
    x.fillStyle = x.strokeStyle = '#1f8f8e';
    x.strokeText(t, cx + cw / 2, cy + ch / 2 + 9);
    x.fillText(t, cx + cw / 2, cy + ch / 2 + 9);
    x.fillStyle = x.strokeStyle = '#26324a';
    x.strokeText(t, cx + cw / 2, cy + ch / 2 + 2);
    x.fillText(t, cx + cw / 2, cy + ch / 2 + 2);
  }
  plaque('cargadores', '#2bb3b1', '#ffd34d', 'LOS CARGADORES', '#fff8ea', 62, '¡vamos, Cargadores!');
  plaque('alegria', '#fff4e2', '#e8665c', 'MUELLE ALEGRÍA', '#e8665c', 70);
  plaque('punta', '#fff4e2', '#2f6fa8', 'PUNTA CORAL', '#2f6fa8', 70);
  drawJalonSign(x);
  // la Salida's sign: the town's name (user 2026-12-22) on two lines, SAN small over APRETÓN big, on one teal plate
  // that fills the whole cell (a part-filled cell showed a grey band)
  {
    const [cx, cy, cw, ch] = CELLS.salida;
    x.fillStyle = '#2bb3b1';
    x.beginPath();
    x.roundRect(cx + 8, cy + 8, cw - 16, ch - 16, 40);
    x.fill();
    x.lineWidth = 12;
    x.strokeStyle = '#fff4e2';
    x.stroke();
    x.lineJoin = 'round';
    x.strokeStyle = '#1f6f75';
    x.fillStyle = '#fff8ea';
    for (const [t, px, y, lw] of [['SAN', 62, 0.27, 10], ['APRETÓN', 150, 0.64, 16]] as const) {
      fit(t, px, cw - 70);
      x.lineWidth = lw;
      x.strokeText(t, cx + cw / 2, cy + ch * y);
      x.fillText(t, cx + cw / 2, cy + ch * y);
    }
  }
  // the scoreboard: dark panel, the score in yellow dots
  {
    const [cx, cy, cw, ch] = CELLS.marcador;
    x.fillStyle = '#23283a';
    x.fillRect(cx, cy, cw, ch);
    x.fillStyle = '#ffd34d';
    x.font = FONT(26, 800);
    x.fillText('CARGADORES  2', cx + cw / 2, cy + ch * 0.32);
    x.fillStyle = '#7fe0dc';
    x.fillText('VISITA  1', cx + cw / 2, cy + ch * 0.62);
    x.fillStyle = '#ff8a7a';
    x.font = FONT(18, 800);
    x.fillText("89'", cx + cw / 2, cy + ch * 0.86);
  }
  // a chequered start line
  {
    const [cx, cy, cw, ch] = CELLS.checker, n = 16, m = 4;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        x.fillStyle = (i + j) % 2 ? '#2a2a33' : '#fbf7ee';
        x.fillRect(cx + (i * cw) / n, cy + (j * ch) / m, cw / n + 1, ch / m + 1);
      }
  }
  // the pitch (PITCH.l × PITCH.w plus a 4 m grass border on 512 × 340 px): mown stripes, the lines, the spots, the corner
  // arcs, and the club's crest in the centre circle
  {
    const [cx, cy, cw, ch] = CELLS.pitch, L = PITCH.l + 8, Wd = PITCH.w + 8;
    for (let i = 0; i < 18; i++) {
      x.fillStyle = i % 2 ? '#8fcf6e' : '#a3da7c';
      x.fillRect(cx + (i * cw) / 18, cy, cw / 18 + 1, ch);
    }
    const sx = cw / L, sy = ch / Wd, m = 4;
    const X = (u: number) => cx + (m + u) * sx, Y = (v: number) => cy + (m + v) * sy; // pitch metres → px
    x.strokeStyle = '#fbfbf2';
    x.fillStyle = '#fbfbf2';
    x.lineWidth = 3;
    x.strokeRect(X(0), Y(0), PITCH.l * sx, PITCH.w * sy);
    x.beginPath();
    x.moveTo(X(PITCH.l / 2), Y(0));
    x.lineTo(X(PITCH.l / 2), Y(PITCH.w));
    x.stroke();
    const ell = (u: number, v: number, r: number, a0 = 0, a1 = Math.PI * 2) => {
      x.beginPath();
      x.ellipse(X(u), Y(v), r * sx, r * sy, 0, a0, a1);
      x.stroke();
    };
    // (the centre circle and the crest are their own sharp decal: `centreCanvas`)
    x.fillStyle = '#fbfbf2';
    for (const s of [0, 1]) {
      const ex = s ? PITCH.l : 0, dir = s ? -1 : 1;
      x.strokeRect(Math.min(X(ex), X(ex + dir * 16.5)), Y(PITCH.w / 2 - 20.15), 16.5 * sx, 40.3 * sy);
      x.strokeRect(Math.min(X(ex), X(ex + dir * 5.5)), Y(PITCH.w / 2 - 9.15), 5.5 * sx, 18.3 * sy);
      x.beginPath();
      x.ellipse(X(ex + dir * 11), Y(PITCH.w / 2), 0.5 * sx, 0.5 * sy, 0, 0, Math.PI * 2);
      x.fill();
      // the arc outside the box
      const a = Math.acos(5.5 / 9.15);
      ell(ex + dir * 11, PITCH.w / 2, 9.15, s ? Math.PI - a : -a, s ? Math.PI + a : a);
      for (const v of [0, PITCH.w]) ell(ex, v, 1, 0, Math.PI * 2);
    }
  }
  // the compass rose (el Mirador's plaza): a paler disc, an eight-point star in teal, N in coral
  {
    const [cx, cy, cw] = CELLS.rose, R = cw / 2, ox = cx + R, oy = cy + R;
    x.fillStyle = '#eadfca';
    x.beginPath();
    x.arc(ox, oy, R - 4, 0, Math.PI * 2);
    x.fill();
    x.lineWidth = 8;
    x.strokeStyle = '#c9b796';
    x.beginPath();
    x.arc(ox, oy, R - 14, 0, Math.PI * 2);
    x.stroke();
    x.beginPath();
    x.arc(ox, oy, R * 0.62, 0, Math.PI * 2);
    x.stroke();
    const star = (n: number, r0: number, r1: number, a0: number, fill: string, fill2: string) => {
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * Math.PI * 2, da = Math.PI / n;
        for (const [side, f] of [[-1, fill], [1, fill2]] as const) {
          x.fillStyle = f;
          x.beginPath();
          x.moveTo(ox, oy);
          x.lineTo(ox + Math.cos(a) * r1, oy + Math.sin(a) * r1);
          x.lineTo(ox + Math.cos(a + side * da) * r0, oy + Math.sin(a + side * da) * r0);
          x.closePath();
          x.fill();
        }
      }
    };
    star(4, R * 0.16, R * 0.7, Math.PI / 4, '#7fcfcb', '#5bb6b3');
    star(4, R * 0.2, R * 0.9, -Math.PI / 2, '#2f9e9b', '#23807e');
    x.fillStyle = '#e8665c';
    x.font = FONT(56);
    x.fillText('N', ox, cy + 44);
  }
  return cv;
}

/** The pitch's centre (user 2026-12-21: it read pixelated at 4 px/m in the shared atlas): the centre circle, the
 *  halfway line through it and the club's crest on their own 512² canvas over CENTRE × CENTRE m (~23 px/m), clear
 *  elsewhere so the pitch's grass shows through. */
export const CENTRE = 22;
function centreCanvas(): HTMLCanvasElement {
  const N = 512, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const x = cv.getContext('2d')!, k = N / CENTRE, o = N / 2;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.strokeStyle = x.fillStyle = '#fbfbf2';
  x.lineWidth = 0.14 * k;
  x.beginPath();
  x.arc(o, o, 9.15 * k, 0, Math.PI * 2);
  x.stroke();
  // the halfway line runs across the pitch's short side: local x here (the decal is turned like the pitch)
  x.beginPath();
  x.moveTo(o, 0);
  x.lineTo(o, N);
  x.stroke();
  // the crest: cream ring, teal disc, a yellow C in a coral ring, little stars round it
  x.beginPath();
  x.arc(o, o, 6.4 * k, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#2bb3b1';
  x.beginPath();
  x.arc(o, o, 5.8 * k, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = '#e8665c';
  x.lineWidth = 0.55 * k;
  x.beginPath();
  x.arc(o, o, 4.3 * k, 0, Math.PI * 2);
  x.stroke();
  x.fillStyle = '#fff4e2';
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.42, r = 5.05 * k, cx = o + Math.cos(a) * r, cy = o + Math.sin(a) * r;
    x.beginPath();
    for (let j = 0; j < 10; j++) {
      const b = (j / 10) * Math.PI * 2 - Math.PI / 2, rr2 = (j % 2 ? 0.17 : 0.42) * k;
      x.lineTo(cx + Math.cos(b) * rr2, cy + Math.sin(b) * rr2);
    }
    x.fill();
  }
  x.font = FONT(Math.round(5 * k));
  x.lineJoin = 'round';
  x.lineWidth = 0.5 * k;
  x.strokeStyle = '#c9564d';
  x.strokeText('C', o, o + 0.25 * k);
  x.fillStyle = '#ffd34d';
  x.fillText('C', o, o + 0.25 * k);
  x.fillStyle = '#fbfbf2';
  x.beginPath();
  x.arc(o, o + 3.5 * k, 0.35 * k, 0, Math.PI * 2); // the spot, under the crest's foot
  x.fill();
  return cv;
}

/** The two atlas materials: `sign` (upright: signs, the scoreboard) and `ground` (flat: the pitch, the rose, the start
 *  line); register `ground` as flat paint with the caller's `decal`. */
/** The depot's sign, lettered like the start screen's title (user 2026-12-23): a teal plate with a coral drop, ¡Sí Cabe!
 *  in Shrikhand (sun fill, ink outline, coral shade) over 'Fletes, mudanzas y jalones' in cream Barlow. */
const SIGN_FONTS = ['400 80px Shrikhand', "800 30px 'Barlow Condensed'"];
function drawJalonSign(x: CanvasRenderingContext2D): void {
  const [cx, cy, cw, ch] = CELLS.jalon;
  x.clearRect(cx, cy, cw, ch);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = '#f56b60';
  x.beginPath();
  x.roundRect(cx + 14, cy + 14, cw - 20, ch - 20, 22);
  x.fill();
  x.fillStyle = '#0e4f56';
  x.beginPath();
  x.roundRect(cx + 4, cy + 4, cw - 20, ch - 20, 22);
  x.fill();
  const mid = cx + 4 + (cw - 20) / 2, t = '¡Sí Cabe!';
  let px = 78;
  do x.font = `400 ${px}px Shrikhand, serif`;
  while (x.measureText(t).width > cw - 90 && --px > 20);
  const ty = cy + 50;
  x.lineJoin = 'round';
  x.lineWidth = px * 0.18;
  x.fillStyle = x.strokeStyle = '#f56b60';
  x.strokeText(t, mid + px * 0.06, ty + px * 0.07);
  x.fillText(t, mid + px * 0.06, ty + px * 0.07);
  x.strokeStyle = '#3a2f2a';
  x.strokeText(t, mid, ty);
  x.fillStyle = '#f9c23c';
  x.fillText(t, mid, ty);
  x.font = SIGN_FONTS[1];
  x.fillStyle = '#fff8e8';
  x.fillText('Fletes, mudanzas y jalones', mid, cy + 98);
}

export function landmarkAtlas(decal: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial) {
  if (atlas) return atlas;
  const cv = drawAtlas();
  const t = new THREE.CanvasTexture(cv);
  // (the sign's fonts are the UI's own: if they are not in yet, the sign is drawn again once they are)
  if (!SIGN_FONTS.every((f) => document.fonts.check(f)))
    Promise.all(SIGN_FONTS.map((f) => document.fonts.load(f))).then(() => {
      drawJalonSign(cv.getContext('2d')!);
      t.needsUpdate = true;
    });
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  atlas = {
    sign: new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, alphaTest: 0.5 }), // (the plaques' round corners are clear: they drew black)
    // the depot's sign, partly self-lit: its face is in the sun's shade and the sun yellow read as mustard
    lit: new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, alphaTest: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.3 }),
    ground: decal(new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, alphaTest: 0.5 })), // (the rose's corners are clear)
    centre: decal(new THREE.MeshStandardMaterial({ map: centreTex(), roughness: 0.9, alphaTest: 0.5 })),
  };
  return atlas;
}

/** A plane showing one atlas cell, w × h m, standing at (x, y, z) facing +z turned by ry (or lying flat: `flat`). */
export function atlasQuad(g: THREE.Object3D, m: THREE.Material, k: CellKey, w: number, h: number, x: number, y: number, z: number, ry: number, flat = false, rot = 0) {
  const geo = new THREE.PlaneGeometry(w, h);
  const [cx, cy, cw, ch] = CELLS[k], uv = geo.attributes.uv;
  const inset = 1.5 / AT;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    uv.setXY(i, cx / AT + inset + u * (cw / AT - 2 * inset), 1 - (cy + ch) / AT + inset + v * (ch / AT - 2 * inset));
  }
  if (flat) geo.rotateX(-Math.PI / 2).rotateY(rot);
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  if (!flat) mesh.rotation.y = ry;
  g.add(mesh);
  return mesh;
}

// ---- colours ----------------------------------------------------------------------------------------------------

const TEAL = 0x2bb3b1, CORAL = 0xe8665c, YELLOW = 0xffd34d, CREAM = 0xfff1dc, STONE = 0xd6cbbb, STONE_D = 0xb9ae9e;
const LEAF = 0x5fb55a, LEAF_D = 0x3f8a3c, AGAVE = 0x7fb8a8, AGAVE_D = 0x5f9c8d, NOPAL = 0x6aae4f, WOOD = 0xa86f45, WOOD_D = 0x7d5233;
const FLOWERS = [0xff7aa8, 0xffd34d, 0xff9a5a, 0xf2f2ff, 0xc792ea, 0xff5d6c];
const JACA_C = new THREE.Color(0xb48be0);
const rr = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---- the glorietas' pieces ----------------------------------------------------------------------------------------

/** A ring of flowers (little faceted balls) and leaves round (0, 0) of k at radius r. */
function flowerRing(k: Kit, r: number, n: number, rnd: () => number, palette = FLOWERS) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.2, x = Math.cos(a) * r, z = Math.sin(a) * r;
    k.ball(i % 3 === 0 ? LEAF_D : LEAF, 0.45, x, 0.25, z, 1, 0.7, 1);
    k.ball(palette[Math.floor(rnd() * palette.length)], 0.22, x + (rnd() - 0.5) * 0.5, 0.62, z + (rnd() - 0.5) * 0.5);
  }
}
export function agave(k: Kit, x: number, z: number, s: number, rnd: () => number) {
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.3, tilt = 0.35 + rnd() * 0.5, L = (1.1 + rnd() * 0.5) * s;
    // a blade: a flattened pyramid leaning out
    k.geo(new THREE.ConeGeometry(0.16 * s, L, 4).translate(0, L / 2, 0), i % 2 ? AGAVE : AGAVE_D, x, 0, z, tilt, a, 0, 1.6, 1, 0.5);
  }
}
function rocks(k: Kit, r: number, n: number, rnd: () => number) {
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = r * (0.6 + rnd() * 0.4);
    k.ball(i % 2 ? STONE : STONE_D, 0.35 + rnd() * 0.35, Math.cos(a) * d, 0.1, Math.sin(a) * d, 1.3, 0.7, 1);
  }
}
function bushes(k: Kit, r: number, n: number, s: number) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    k.ball(i % 2 ? LEAF : LEAF_D, 0.7 * s, Math.cos(a) * r, 0.45 * s, Math.sin(a) * r, 1, 0.8, 1, 1);
  }
}
/** A stepped stone plinth, its top at y = h. */
function plinth(k: Kit, w: number, h: number, c = STONE) {
  k.box(STONE_D, w + 0.8, 0.3, w + 0.8, 0, 0.15, 0);
  k.box(c, w, h - 0.3, w, 0, 0.3 + (h - 0.3) / 2, 0);
}

/** How far each theme's centre piece reaches (its plinth or basin): the planted bed goes round it. */
const CORE_R: Partial<Record<Monument['theme'], number>> = {
  agave: 2.3, nopal: 2.2, arbustos: 1.6, jacaranda: 1.7, palma: 2.2, palmas: 1.2, ancla: 1.9, ola: 2.9, obelisco: 2.4,
  reloj: 2.4, bandera: 1.9, propina: 2.2, sillon: 4.2, oso: 2.4, flores: 1.4,
};
/** The island's garden round any centre piece (user 2026-12-20, "las rotondas están bien tristes", their picture): a
 *  low cream stone ring round a bed of dark soil packed with flowers, clipped hedges and flower clumps along the kerb,
 *  and low agaves, shrubs and rocks between. All little faceted pieces baked into the tile's one mesh. */
function islandGarden(k: Kit, m: Monument, roomR: number, rnd: () => number, palette: number[]) {
  const core = CORE_R[m.theme];
  if (core === undefined || roomR < 2.2) return;
  const bed = Math.min(core + 1.6, roomR - 0.6);
  if (bed > core + 0.5) {
    k.geo(new THREE.RingGeometry(core * 0.9, bed, 28, 1).rotateX(-Math.PI / 2), 0x7a5a44, 0, 0.12, 0); // soil
    k.torus(STONE, bed, 0.24, 0, 0.16, 0, Math.PI / 2, 0, 0, Math.PI * 2, 28);
    const n = Math.round(((core + bed) * Math.PI) / 0.55);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.15, r = core + 0.35 + rnd() * (bed - core - 0.6);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (i % 3 === 0) k.ball(i % 2 ? LEAF : LEAF_D, 0.32, x, 0.3, z, 1, 0.75, 1);
      else k.ball(palette[Math.floor(rnd() * palette.length)], 0.2 + rnd() * 0.08, x, 0.36 + rnd() * 0.12, z);
    }
  }
  // along the kerb: a clipped hedge ball, then a clump of three flowers, round and round
  const edge = roomR - 0.25, ne = Math.max(8, Math.round((edge * Math.PI * 2) / 1.5));
  for (let i = 0; i < ne; i++) {
    const a = (i / ne) * Math.PI * 2, x = Math.cos(a) * edge, z = Math.sin(a) * edge;
    if (i % 2 === 0) k.ball(i % 4 ? LEAF : LEAF_D, 0.55, x, 0.35, z, 1.15, 0.8, 1.15, 1);
    else for (let j = 0; j < 3; j++) k.ball(palette[(i + j) % palette.length], 0.22, x + (rnd() - 0.5) * 0.6, 0.3 + rnd() * 0.15, z + (rnd() - 0.5) * 0.6);
  }
  // between the bed and the kerb: low agaves, round shrubs and a few rocks
  const r0 = bed + 1.1, r1 = edge - 1.1;
  if (r1 - r0 > 0.6) {
    const n = Math.max(3, Math.round(((r0 + r1) * Math.PI) / 4.5));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.4 + rnd() * 0.5, r = r0 + rnd() * (r1 - r0), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (i % 3 === 0) agave(k, x, z, 0.55, rnd);
      else if (i % 3 === 1) k.ball(i % 2 ? LEAF : LEAF_D, 0.6 + rnd() * 0.25, x, 0.4, z, 1, 0.85, 1, 1);
      else k.ball(i % 2 ? STONE : STONE_D, 0.35 + rnd() * 0.25, x, 0.12, z, 1.3, 0.7, 1);
    }
  }
}
const GARDEN: Partial<Record<Monument['theme'], number[]>> = {
  jacaranda: [0xc792ea, 0xf2f2ff, 0xff9ad0], ola: [0xf2f2ff, 0x5bb6ff, 0xffd34d], ancla: [0xf2f2ff, 0x5bb6ff, 0xffd34d],
  propina: [0xffd34d, 0xff9a5a, 0xf2f2ff], oso: [0xff9ad0, 0xf2f2ff, 0xffd34d], nopal: [0xff9a5a, 0xffd34d, 0xff6f91],
};

/** One island's piece (MONUMENTS). */
export function monument(b: Builder, m: Monument) {
  const rnd = rr(Math.abs(Math.round(m.x * 13 + m.z * 7)) + 11);
  const k = new Kit(b, m.x, m.y, m.z, m.yaw);
  const roomR = m.r - 1.4; // (inside the kerb)
  islandGarden(k, m, roomR, rnd, GARDEN[m.theme] ?? FLOWERS);
  switch (m.theme) {
    case 'agave': {
      // on a round terracotta planter with a cream rim (the picture's agave)
      k.cyl(0xd9805a, 2.1, 2.2, 0.7, 0, 0, 0, 16);
      k.torus(0xf3e6cc, 2.1, 0.14, 0, 0.7, 0, Math.PI / 2, 0, 0, Math.PI * 2, 16);
      const up = new Kit(b, m.x, m.y + 0.7, m.z, m.yaw);
      agave(up, 0, 0, 1.15, rnd);
      flowerRing(up, 1.6, 9, rnd);
      break;
    }
    case 'nopal': {
      rocks(k, 1.6, 5, rnd);
      // pads: flattened balls stacked and branching, pink tunas on the top ones
      const pad = (x: number, y: number, z: number, ry: number, rz: number, s: number, top: boolean) => {
        k.geo(new THREE.IcosahedronGeometry(0.75 * s, 1), NOPAL, x, y, z, 0, ry, rz, 1, 1.3, 0.3);
        if (top) for (const t of [-0.4, 0, 0.4]) k.ball(0xff6f91, 0.16, x + t * s * Math.cos(ry), y + 0.95 * s, z - t * s * Math.sin(ry));
      };
      pad(0, 0.95, 0, 0, 0, 1.3, false);
      pad(-0.7, 2.2, 0, 0, 0.45, 1, true);
      pad(0.75, 2.3, 0.1, 0.3, -0.4, 1, false);
      pad(0.9, 3.3, 0.1, 0.3, -0.1, 0.8, true);
      pad(0, 2.6, 0.5, 1.4, 0.1, 0.9, true);
      if (roomR > 3) flowerRing(k, roomR * 0.8, Math.round(roomR * 3), rnd, [0xff9a5a, 0xffd34d, 0xff6f91]);
      break;
    }
    case 'flores':
      for (let r = roomR * 0.85, i = 0; r > 0.8 && i < 4; r -= 1.6, i++) flowerRing(k, r, Math.max(4, Math.round(r * 3.2)), rnd);
      k.ball(LEAF_D, 0.9, 0, 0.5, 0, 1, 0.8, 1, 1);
      break;
    case 'arbustos':
      bushes(k, Math.max(0.9, roomR * 0.7), Math.max(5, Math.round(roomR * 2.4)), 0.9);
      // a trimmed topiary in the middle: three stacked balls
      for (const [y, r] of [[0.7, 0.9], [1.8, 0.7], [2.7, 0.5]] as const) k.ball(LEAF_D, r, 0, y, 0, 1, 1, 1, 1);
      break;
    case 'jacaranda':
      // (the tree is an ISLAND_TREES block) a round stone bed and flowers
      k.torus(STONE, 1.3, 0.25, 0, 0.18, 0, Math.PI / 2, 0, 0, Math.PI * 2, 12);
      if (roomR > 2.4) flowerRing(k, roomR * 0.85, Math.round(roomR * 3), rnd, [0xc792ea, 0xf2f2ff, 0xff9ad0]);
      break;
    case 'palma':
    case 'palmas':
      rocks(k, Math.min(2.2, roomR), 6, rnd);
      bushes(k, roomR * 0.85, Math.max(5, Math.round(roomR * 1.8)), 0.6);
      break;
    case 'ancla': {
      plinth(k, 1.8, 1.2, 0xe9e3d6);
      const navy = 0x2f3d5c;
      k.cyl(navy, 0.18, 0.18, 2.6, 0, 1.2, 0, 8);
      k.torus(navy, 0.38, 0.13, 0, 4.1, 0, 0, 0, 0, Math.PI * 2, 10);
      k.box(navy, 1.6, 0.22, 0.22, 0, 3.3, 0);
      k.torus(navy, 1.0, 0.16, 0, 2.2, 0, 0, 0, Math.PI, Math.PI, 12);
      for (const s of [-1, 1]) k.cone(navy, 0.25, 0.55, s * 1.0, 2.0, 0, 4);
      k.torus(0xd9b77a, 0.55, 0.08, 0, 3.8, 0.05, 0.3, 0, 0, Math.PI * 2, 10); // (a loop of rope)
      if (roomR > 2.6) flowerRing(k, roomR * 0.82, Math.round(roomR * 3), rnd, [0xf2f2ff, 0x5bb6ff, 0xffd34d]);
      break;
    }
    case 'ola': {
      // a curling wave on a stone base: a sweep of slabs along a spiral, teal fading to foam at the lip
      k.cyl(STONE, 2.4, 2.6, 0.6, 0, 0, 0, 12);
      const N = 16;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1), a = t * Math.PI * 1.35, R = 2.6 - t * 1.4;
        const y = 0.6 + Math.sin(a) * R * 1.4 + t * 1.6, z = -Math.cos(a) * R + 0.8;
        const c = new THREE.Color(0x1f8f9a).lerp(new THREE.Color(0x7fe0dc), t);
        k.geo(new THREE.BoxGeometry(3.6 - t * 1.4, 0.5, 1.1), t > 0.85 ? 0xf4fbff : c, 0, y, z, a + Math.PI / 2, 0, 0);
      }
      rocks(k, 2.6, 6, rnd);
      if (roomR > 4) flowerRing(k, roomR * 0.85, Math.round(roomR * 2.5), rnd, [0xf2f2ff, 0x5bb6ff]);
      break;
    }
    case 'obelisco':
      k.box(STONE_D, 3.2, 0.4, 3.2, 0, 0.2, 0);
      k.box(STONE, 2.6, 1.2, 2.6, 0, 1, 0);
      k.geo(new THREE.CylinderGeometry(0.55, 0.95, 9, 4, 1).rotateY(Math.PI / 4).translate(0, 4.5, 0), 0xe9e1d2, 0, 1.6, 0);
      k.cone(YELLOW, 0.78, 1.4, 0, 10.6, 0, 4);
      if (roomR > 3) flowerRing(k, roomR * 0.82, Math.round(roomR * 3), rnd);
      break;
    case 'reloj': {
      k.box(STONE_D, 3.4, 0.5, 3.4, 0, 0.25, 0);
      k.box(0xf1e6d2, 2.4, 6.4, 2.4, 0, 3.7, 0);
      k.box(CORAL, 2.8, 1.9, 2.8, 0, 7.4, 0);
      k.geo(new THREE.ConeGeometry(2.2, 1.6, 4).rotateY(Math.PI / 4).translate(0, 0.8, 0), 0x3f5a8a, 0, 8.35, 0);
      for (let f = 0; f < 4; f++) {
        const a = (f * Math.PI) / 2, s = Math.sin(a), c = Math.cos(a);
        k.geo(new THREE.CylinderGeometry(0.75, 0.75, 0.1, 16).rotateX(Math.PI / 2), 0xfffbf0, s * 1.42, 7.4, c * 1.42, 0, a, 0);
        k.box(0x2a2a33, 0.08, 0.55, 0.05, s * 1.49 + c * 0.0, 7.6, c * 1.49, a);
        k.box(0x2a2a33, 0.4, 0.07, 0.05, s * 1.49 + c * 0.15, 7.4, c * 1.49 - s * 0.15, a);
      }
      if (roomR > 3) flowerRing(k, roomR * 0.82, Math.round(roomR * 3), rnd);
      break;
    }
    case 'bandera': {
      k.box(STONE_D, 2.6, 0.4, 2.6, 0, 0.2, 0);
      k.box(STONE, 1.8, 0.6, 1.8, 0, 0.7, 0);
      k.cyl(0xe9e9ef, 0.09, 0.13, 13, 0, 1, 0, 8);
      k.ball(YELLOW, 0.2, 0, 14.1, 0);
      // the town's flag (teal · cream · coral), waving: strips bent on a sine
      const N = 8, W = 4.4, H = 2.6;
      for (let i = 0; i < N; i++) {
        const t0 = i / N, t1 = (i + 1) / N, z0 = Math.sin(t0 * 5) * 0.35 * t0, z1 = Math.sin(t1 * 5) * 0.35 * t1;
        const x0 = 0.1 + t0 * W, x1 = 0.1 + t1 * W, ln = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0);
        const bands = [TEAL, CREAM, CORAL];
        for (let j = 0; j < 3; j++) k.box(bands[j], ln + 0.02, H / 3, 0.05, (x0 + x1) / 2, 13.8 - H / 6 - (j * H) / 3, (z0 + z1) / 2, a);
      }
      if (roomR > 3) flowerRing(k, roomR * 0.82, Math.round(roomR * 3), rnd);
      break;
    }
    case 'fuente': {
      const rb = Math.min(6, m.r * 0.55);
      // the basin: a stone rim round a pool, two bowls up the middle, the top finial
      k.cyl(STONE, rb, rb + 0.15, 0.8, 0, 0, 0, 20);
      k.cyl(0x8fd6ea, rb - 0.35, rb - 0.35, 0.05, 0, 0.8, 0, 20);
      k.cyl(STONE, 0.5, 0.7, 2.2, 0, 0.8, 0, 10);
      k.cyl(STONE, rb * 0.5, rb * 0.25, 0.5, 0, 2.6, 0, 16);
      k.cyl(0x8fd6ea, rb * 0.45, rb * 0.45, 0.05, 0, 3.08, 0, 16);
      k.cyl(STONE, 0.3, 0.4, 1.4, 0, 3.1, 0, 8);
      k.cyl(STONE, rb * 0.26, rb * 0.12, 0.35, 0, 4.4, 0, 12);
      k.cyl(0x8fd6ea, rb * 0.22, rb * 0.22, 0.05, 0, 4.73, 0, 12);
      k.ball(STONE, 0.3, 0, 5.1, 0, 1, 1.4, 1);
      // falling water: pale cones from each bowl's rim
      k.geo(new THREE.CylinderGeometry(rb * 0.47, rb * 0.6, 1.8, 16, 1, true).translate(0, 0.9, 0), 0xc9f0fa, 0, 0.8, 0);
      k.geo(new THREE.CylinderGeometry(rb * 0.24, rb * 0.32, 1.4, 12, 1, true).translate(0, 0.7, 0), 0xc9f0fa, 0, 3.1, 0);
      if (roomR > rb + 1.6) {
        flowerRing(k, (roomR + rb) / 2 + 0.3, Math.round(roomR * 3), rnd);
        bushes(k, roomR - 0.6, Math.round(roomR * 1.2), 0.55);
      }
      break;
    }
    case 'cajas': {
      // Jalón's own: three giant moving boxes stacked, the top one about to fall (user's favourite)
      plinth(k, 13, 0.9, 0xe9e3d6);
      const box = (w: number, h: number, d: number, x: number, y: number, z: number, ry: number, rz: number) => {
        k.geo(new THREE.BoxGeometry(w, h, d), 0xd1a165, x, y, z, 0, ry, rz);
        k.geo(new THREE.BoxGeometry(w * 0.2, h + 0.04, d + 0.04), 0xe8cf9e, x, y, z, 0, ry, rz); // tape
        // "this way up" arrows on the front, dark
        for (const s of [-0.18, 0.18]) {
          const ax = x + Math.cos(ry) * s * w, az = z - Math.sin(ry) * s * w;
          k.geo(new THREE.BoxGeometry(0.14 * w, 0.3 * h, 0.05), 0x3b2c22, ax + Math.sin(ry) * (d / 2 + 0.02), y + 0.08 * h, az + Math.cos(ry) * (d / 2 + 0.02), 0, ry, rz);
          k.geo(new THREE.ConeGeometry(0.16 * w, 0.16 * h, 3).rotateZ(0).translate(0, 0.25 * h, 0), 0x3b2c22, ax + Math.sin(ry) * (d / 2 + 0.03), y + 0.08 * h, az + Math.cos(ry) * (d / 2 + 0.03), 0, ry, rz);
        }
      };
      box(6, 5.6, 6, -3, 0.9 + 2.8, 0.4, 0.12, 0);
      box(5.4, 5.2, 5.4, 3.2, 0.9 + 2.6, -0.5, -0.2, 0);
      box(5, 4.8, 5, 0.8, 0.9 + 5.6 + 2.45, 0.1, 0.35, 0.16);
      flowerRing(k, 8.4, 26, rnd);
      agave(k, -5.6, 5.6, 1, rnd);
      agave(k, 5.8, 5.2, 1, rnd);
      break;
    }
    case 'propina': {
      // the tip: a giant gold coin standing on its edge on a pedestal, "$" on its face
      plinth(k, 2.6, 0.9, 0xe9e3d6);
      const gold = 0xf2c14e, goldD = 0xd59a2a;
      k.geo(new THREE.CylinderGeometry(2.1, 2.1, 0.55, 24).rotateX(Math.PI / 2), gold, 0, 3.05, 0, 0, 0, 0.1);
      k.torus(goldD, 1.85, 0.12, 0, 3.05, 0.29, 0, 0, 0.1, Math.PI * 2, 24);
      k.torus(goldD, 1.85, 0.12, 0, 3.05, -0.29, 0, 0, 0.1, Math.PI * 2, 24);
      for (const zz of [0.3, -0.3]) {
        k.box(goldD, 0.22, 2.2, 0.08, 0, 3.05, zz, 0, 0, 0.1);
        k.torus(goldD, 0.42, 0.13, 0.05, 3.5, zz, 0, 0, 0.1, Math.PI * 1.2, 10);
        k.torus(goldD, 0.42, 0.13, -0.03, 2.65, zz, 0, 0, Math.PI + 0.1, Math.PI * 1.2, 10);
      }
      if (roomR > 3) flowerRing(k, roomR * 0.8, Math.round(roomR * 3), rnd, [0xffd34d, 0xff9a5a, 0xf2f2ff]);
      break;
    }
    case 'sillon':
      plinth(k, 6.8, 0.7, 0xe9e3d6);
      k.object(SOFA.build().root, 0, 0.7, 0, 0, 2.3);
      if (roomR > 4.6) flowerRing(k, roomR * 0.86, Math.round(roomR * 3), rnd);
      break;
    case 'parque': {
      // a little park (la glorieta del Parque): a round sand walk with benches and lamps, flower beds, a low fountain
      const rw = m.r * 0.66, PATH = 0xf1dcb4;
      k.geo(new THREE.RingGeometry(rw - 1.4, rw + 1.4, 48, 1).rotateX(-Math.PI / 2), PATH, 0, 0.05, 0);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a);
        // spokes from the walk in to the fountain
        k.geo(new THREE.PlaneGeometry(2.4, rw - 4).rotateX(-Math.PI / 2).translate(0, 0.05, (rw - 4) / 2 + 3.2), PATH, 0, 0, 0, 0, a + Math.PI / 2, 0);
        // a bench either side of each spoke on the walk's outer edge, a lamp between
        for (const sd of [-0.18, 0.18]) {
          const ba = a + sd, bx = Math.cos(ba) * (rw + 2), bz = Math.sin(ba) * (rw + 2), face = Math.atan2(-bx, -bz);
          k.box(0xc98a4b, 1.8, 0.12, 0.55, bx, 0.48, bz, face);
          k.geo(new THREE.BoxGeometry(1.8, 0.45, 0.1), 0xc98a4b, bx - Math.sin(face) * 0.26, 0.78, bz - Math.cos(face) * 0.26, -0.15, face, 0);
          for (const lx of [-0.75, 0.75]) k.box(0x2e3a59, 0.08, 0.48, 0.5, bx + Math.cos(face) * lx, 0.24, bz - Math.sin(face) * lx, face);
        }
        const lx = Math.cos(a + Math.PI / 4) * (rw + 1.9), lz = Math.sin(a + Math.PI / 4) * (rw + 1.9);
        k.cyl(0x2e3a59, 0.07, 0.1, 3.4, lx, 0, lz, 6);
        k.ball(0xfff3c4, 0.3, lx, 3.55, lz);
        // flower beds in the quarters between the spokes, inside the walk
        const fa = a + Math.PI / 4, fx = Math.cos(fa) * rw * 0.55, fz = Math.sin(fa) * rw * 0.55;
        const fk = new Kit(b, m.x + fx, m.y, m.z + fz, fa);
        flowerRing(fk, 1.3, 8, rnd, i % 2 ? [0xc792ea, 0xf2f2ff, 0xff9ad0] : FLOWERS);
        fk.ball(LEAF_D, 0.7, 0, 0.45, 0, 1, 0.8, 1, 1);
      }
      // the fountain: a low stone basin, a bowl, a jet
      k.cyl(STONE, 2.7, 2.85, 0.6, 0, 0, 0, 18);
      k.cyl(0x8fd6ea, 2.35, 2.35, 0.05, 0, 0.6, 0, 18);
      k.cyl(STONE, 0.35, 0.5, 1.4, 0, 0.6, 0, 8);
      k.cyl(STONE, 1.1, 0.55, 0.35, 0, 2, 0, 12);
      k.geo(new THREE.CylinderGeometry(1.0, 1.4, 1.4, 12, 1, true).translate(0, 0.7, 0), 0xc9f0fa, 0, 0.6, 0);
      k.geo(new THREE.ConeGeometry(0.22, 1.1, 8).translate(0, 0.55, 0), 0xe4f8fd, 0, 2.3, 0);
      if (m.r > 14) bushes(k, m.r - 2.2, Math.round(m.r * 1.6), 0.6);
      break;
    }
    case 'oso':
      plinth(k, 3.2, 0.7, 0xe9e3d6);
      k.object(BEAR.build().root, 0, 0.7, 0, 0, 2.8);
      if (roomR > 3) flowerRing(k, roomR * 0.84, Math.round(roomR * 3), rnd, [0xff9ad0, 0xf2f2ff, 0xffd34d]);
      break;
  }
}

// ---- Estadio Bahía ------------------------------------------------------------------------------------------------

/** One stand block (level.ts: 48 round the field, local +z toward it): a raked bowl of coloured seats behind a
 *  parapet with ad boards, a canopy on top, and outside a cream facade with pilasters, team-colour bands, pennants and
 *  a gate or ticket windows at the foot. Same box as its collider. */
export function stadiumSector(b: Builder, blk: BlockDef, c: P2, gates: number[]) {
  const k = new Kit(b, blk.x, blk.y ?? 0, blk.z, blk.yaw ?? 0);
  const w = blk.w, a = Math.atan2(blk.z - c.z, blk.x - c.x);
  const idx = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / ((Math.PI * 2) / 48) - 0.5);
  const nearGate = gates.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.5);
  const seat = nearGate ? CORAL : Math.floor(idx / 2) % 2 ? TEAL : YELLOW;
  const seatD = new THREE.Color(seat).multiplyScalar(0.82);
  // the parapet and its ad boards
  k.box(0xf1e6d2, w, 2.4, 0.6, 0, 1.2, 7.7);
  const ads = [TEAL, YELLOW, CORAL, 0xfff1dc];
  k.box(ads[idx % 4], w - 1.2, 1.1, 0.06, 0, 1.25, 8.02);
  k.box(ads[(idx + 2) % 4], w * 0.35, 0.45, 0.07, 0, 1.25, 8.04);
  // the rake: ten steps, solid down to the parapet's top; one aisle of cream steps on one side
  const N = 10, z0 = 7.4, z1 = -6.6, y0 = 2.4, y1 = 21, dz = (z0 - z1) / N, aisle = 1.1;
  for (let i = 0; i < N; i++) {
    const yt = y0 + ((y1 - y0) * (i + 1)) / N, zc = z0 - dz * (i + 0.5);
    k.box(i % 2 ? seat : seatD, w - aisle, yt - y0 + 0.4, dz, aisle / 2, y0 - 0.4 + (yt - y0 + 0.4) / 2, zc);
    k.box(0xe9e1d2, aisle, yt - y0 + 0.2, dz, -w / 2 + aisle / 2, y0 - 0.4 + (yt - y0 + 0.2) / 2, zc);
  }
  // a gate beside it: the stand's end closed by a cream tower wall (its stepped side showed through the gate)
  const step = (Math.PI * 2) / 48;
  for (const sd of [-1, 1]) {
    const na = a + sd * step;
    if (!gates.some((g) => Math.abs(Math.atan2(Math.sin(na - g), Math.cos(na - g))) < 0.13)) continue;
    k.box(0xf1e6d2, 1, 24.6, 16.4, sd * (w / 2 - 0.3), 12.3, -0.4);
    k.box(TEAL, 1.1, 0.9, 16.5, sd * (w / 2 - 0.3), 6.2, -0.4);
    k.box(YELLOW, 1.1, 0.45, 16.5, sd * (w / 2 - 0.3), 7.05, -0.4);
    k.box(CORAL, 1.1, 0.8, 16.5, sd * (w / 2 - 0.3), 23.4, -0.4);
  }
  // the back wall and the canopy
  k.box(0xf4ecdd, w, 24, 1.4, 0, 12, -7.3);
  k.geo(new THREE.BoxGeometry(w + 0.06, 0.45, 13), idx % 2 ? 0xfbf7ee : 0xf2e8d6, 0, 24.5, -1.2, -0.07, 0, 0);
  k.geo(new THREE.BoxGeometry(w * 0.5, 0.1, 9), idx % 4 < 2 ? TEAL : 0xe9dfcf, 0, 24.78, -1.6, -0.07, 0, 0); // (roof panels: from the air it was one cream ring)
  k.box(CORAL, w + 0.06, 0.7, 0.5, 0, 24.3, 5.3);
  for (const s of [-1, 1]) k.geo(new THREE.BoxGeometry(0.35, 0.35, 9), 0xd8d0c2, s * (w / 2 - 0.4), 22.6, 0, -0.42, 0, 0);
  // the facade outside (local -z) (2026-12-21, user's picture: el Túnel's wave mural on it (town.ts), yellow pilasters,
  // a coral plinth, pennants up high; the stalls at its foot are STADIUM_DRESS)
  for (const s of [-1, 1]) {
    k.box(0xf2c14e, 1.3, 23, 0.8, s * (w / 2 - 0.65), 11.5, -8.2);
    k.box(0xfbf1dc, 1.6, 0.5, 1, s * (w / 2 - 0.65), 22.9, -8.25); // its capital
    k.box(CORAL, 1.5, 1.4, 1, s * (w / 2 - 0.65), 0.7, -8.25); // its base
  }
  k.box(CORAL, w, 1.2, 0.3, 0, 0.6, -8.1);
  k.box(CORAL, w + 0.1, 0.8, 0.3, 0, 23.4, -8.1);
  k.box(0xfbf1dc, w + 0.1, 0.35, 0.36, 0, 22.85, -8.12);
  const P = [CORAL, YELLOW, TEAL, 0xfff1dc];
  k.box(0x8a7f74, w - 1.6, 0.05, 0.05, 0, 21.55, -8.3);
  for (let i = 0; i < 7; i++) {
    const t = (i + 0.5) / 7, x = -w / 2 + 1 + t * (w - 2), sag = Math.sin(t * Math.PI) * 0.55;
    k.geo(new THREE.ConeGeometry(0.4, 0.95, 3).rotateX(Math.PI), P[(i + idx) % 4], x, 21.5 - sag - 0.45, -8.3, 0, 0, 0, 1, 1, 0.3);
  }
}

/** A stretch of Estadio Bahía's esplanade railing (level.ts STADIUM_RAIL; user 2026-12-21: "barandal bonito tipo
 *  estadio"): a coral kerb, teal posts and tube rails, a cream pillar with a yellow ball every ~13 m, big pillars with a
 *  pennant pole at a run's ends (first/last flag the run's real ends). */
export function stadiumRail(b: Builder, pts: { x: number; z: number }[], ys: number[], i0: number, first: boolean, last: boolean) {
  const n = pts.length;
  for (let i = 0; i + 1 < n; i++) {
    const a = pts[i], c = pts[i + 1], L = Math.hypot(c.x - a.x, c.z - a.z), dy = ys[i + 1] - ys[i];
    const k = new Kit(b, (a.x + c.x) / 2, (ys[i] + ys[i + 1]) / 2, (a.z + c.z) / 2, Math.atan2(c.x - a.x, c.z - a.z));
    const rx = -Math.atan2(dy, L);
    k.geo(new THREE.BoxGeometry(0.55, 0.75, L + 0.04), CORAL, 0, 0, 0, rx);
    k.geo(new THREE.BoxGeometry(0.6, 0.08, L + 0.04), 0xfbf1dc, 0, 0.38, 0, rx);
    k.geo(new THREE.BoxGeometry(0.13, 0.13, L + 0.02), TEAL, 0, 1.2, 0, rx);
    k.geo(new THREE.BoxGeometry(0.07, 0.07, L + 0.02), 0xfbf1dc, 0, 0.8, 0, rx);
  }
  for (let i = 0; i < n; i++) {
    const p = pts[i], y = ys[i], gi = i0 + i;
    const end = (first && i === 0) || (last && i === n - 1);
    const q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)], yaw = Math.atan2(q.x - o.x, q.z - o.z);
    const k = new Kit(b, p.x, y, p.z, yaw);
    if (end) {
      k.box(0xfbf1dc, 1, 2.3, 1, 0, 1.0, 0);
      k.box(CORAL, 1.15, 0.5, 1.15, 0, 0.1, 0);
      k.box(TEAL, 1.06, 0.3, 1.06, 0, 1.75, 0);
      k.box(CORAL, 1.2, 0.2, 1.2, 0, 2.25, 0);
      k.cyl(0x8a7f74, 0.05, 0.05, 3.2, 0, 2.35, 0, 6);
      k.geo(new THREE.BoxGeometry(0.04, 0.8, 1.2), gi % 2 ? YELLOW : CORAL, 0, 5.1, 0.62);
    } else if (gi % 10 === 0) {
      k.box(0xfbf1dc, 0.6, 1.45, 0.6, 0, 0.72, 0);
      k.box(CORAL, 0.72, 0.16, 0.72, 0, 1.5, 0);
      k.ball(YELLOW, 0.24, 0, 1.75, 0, 1, 1, 1, 1);
    } else if (gi % 2 === 0) k.cyl(TEAL, 0.065, 0.065, 0.85, 0, 0.38, 0, 6);
  }
}

// ---- Estadio Bahía's esplanade: stalls at the facade's foot (level.ts STADIUM_DRESS) -------------------------------------

const GLASS_D = 0x2f3445;
/** Sloped awning in stripes across w (local x), from the wall at z0 out d, its top edge at y. */
function awning(k: Kit, w: number, d: number, x: number, y: number, z0: number, a: number, b: number, n = Math.max(3, Math.round(w / 0.45))) {
  const sw = w / n, tilt = 0.42;
  for (let i = 0; i < n; i++) k.geo(new THREE.BoxGeometry(sw + 0.005, 0.07, d), i % 2 ? b : a, x - w / 2 + sw * (i + 0.5), y - Math.sin(tilt) * d / 2, z0 + Math.cos(tilt) * d / 2, tilt, 0, 0);
  // the valance: a scalloped edge (little half-discs) hanging off the front
  const fy = y - Math.sin(tilt) * d, fz = z0 + Math.cos(tilt) * d;
  for (let i = 0; i < n; i++) k.geo(new THREE.CircleGeometry(sw / 2, 6, Math.PI, Math.PI), i % 2 ? b : a, x - w / 2 + sw * (i + 0.5), fy - 0.02, fz + 0.04);
}
/** A jersey (flat): body + sleeves, in vertical stripes of the colours given. */
function jersey(k: Kit, x: number, y: number, z: number, cols: number[], s = 1) {
  const n = cols.length, bw = 0.9 * s;
  for (let i = 0; i < n; i++) k.box(cols[i], bw / n + 0.002, 1.0 * s, 0.06, x - bw / 2 + (bw / n) * (i + 0.5), y, z);
  k.box(cols[0], 0.42 * s, 0.32 * s, 0.06, x - bw / 2 - 0.12 * s, y + 0.3 * s, z, 0, 0, 0.6);
  k.box(cols[n - 1], 0.42 * s, 0.32 * s, 0.06, x + bw / 2 + 0.12 * s, y + 0.3 * s, z, 0, 0, -0.6);
  k.box(0xfbf7ee, 0.3 * s, 0.08 * s, 0.07, x, y + 0.48 * s, z + 0.005); // the collar
}
/** One piece of Estadio Bahía's esplanade dress (level.ts STADIUM_DRESS): back on the facade (z = -d/2), front +z. */
export function stadiumStall(b: Builder, it: { kind: string; x: number; y: number; z: number; yaw: number; w: number; d: number; v: number; s: number }) {
  // (drawn it.s × life size: beside a 24 m facade life size read as toys; w, d are the scaled footprint)
  const k = new Kit(b, it.x, it.y, it.z, it.yaw, it.s), w = it.w / it.s, d = it.d / it.s, v = it.v, F = d / 2, rnd = rr(9001 + v * 31);
  if (it.kind === 'planter') {
    k.box(0xd9805a, 1.6, 1.4, 1.6, 0, 0.3, 0);
    k.box(0xfbf1dc, 1.75, 0.16, 1.75, 0, 1.02, 0);
    k.box(0x6b4a35, 1.35, 0.05, 1.35, 0, 1.06, 0);
    agave(new Kit(b, it.x, it.y + 1.05 * it.s, it.z, it.yaw + v, it.s), 0, 0, 0.85, rnd);
    return;
  }
  if (it.kind === 'tickets') {
    // a ticket booth: cream, two windows with yellow shades, a teal roof, a board
    k.box(CORAL, w, 1, d, 0, 0, 0);
    k.box(0xf6ead6, w, 2.5, d - 0.2, 0, 1.75, -0.1);
    k.box(TEAL, w + 0.4, 0.35, d + 0.5, 0, 3.15, 0.1);
    for (const x of [-1.1, 1.1]) {
      k.box(0xfbf7ee, 1.5, 1.3, 0.06, x, 1.95, F - 0.17);
      k.box(GLASS_D, 1.25, 1.05, 0.1, x, 1.95, F - 0.13);
      k.box(0xfbf7ee, 1.5, 0.08, 0.4, x, 1.38, F + 0.05);
      k.geo(new THREE.BoxGeometry(1.6, 0.06, 0.7), YELLOW, x, 2.75, F + 0.25, 0.4, 0, 0);
    }
    k.box(CORAL, 3.2, 0.8, 0.14, 0, 3.85, F - 0.3);
    k.box(0xfbf7ee, 2.8, 0.45, 0.16, 0, 3.85, F - 0.28);
    k.box(TEAL, 1.6, 0.15, 0.17, 0, 3.85, F - 0.27);
    return;
  }
  // (both stalls: a coral plinth, a roof slab, a board on top)
  k.box(CORAL, w, 1.1, d, 0, 0, 0);
  if (it.kind === 'food') {
    // a food stall: three service windows with their own red-and-white awnings (user's picture, left of the gate)
    const body = v % 2 ? 0xf6c445 : 0xf3e3c3;
    k.box(body, w, 2.7, d - 0.2, 0, 1.9, -0.1);
    k.box(0xfbf7ee, w + 0.3, 0.3, d + 0.2, 0, 3.35, 0);
    for (const x of [-2.4, 0, 2.4]) {
      k.box(0xfbf7ee, 1.95, 1.55, 0.06, x, 2.0, F - 0.17);
      k.box(GLASS_D, 1.7, 1.3, 0.1, x, 2.0, F - 0.13);
      k.box(0xfbf7ee, 1.95, 0.1, 0.5, x, 1.3, F + 0.05);
      awning(k, 1.95, 1.0, x, 3.05, F - 0.05, CORAL, 0xfff8ee, 5);
    }
    // goods on the counters: cups, a jar, a little stack
    k.cyl(0xfff3c4, 0.1, 0.08, 0.25, -2.7, 1.35, F + 0.05, 6);
    k.cyl(0xff9a5a, 0.15, 0.15, 0.35, 0.3, 1.35, F + 0.05, 8);
    k.box(0xf2c14e, 0.4, 0.2, 0.3, 2.2, 1.45, F + 0.05);
    // the board: cream with a coral rim, a big round food sign (a bun, a cup) at one end
    k.box(CORAL, 5, 1.15, 0.16, 0, 4.15, F - 0.75);
    k.box(0xfbf7ee, 4.7, 0.85, 0.18, 0, 4.15, F - 0.74);
    for (let i = 0; i < 3; i++) k.box([TEAL, CORAL, YELLOW][(i + v) % 3], 0.9, 0.22, 0.19, -1.2 + i * 1.2, 4.15, F - 0.73);
    if (v % 2) {
      k.cyl(0xe8a95c, 0.6, 0.6, 0.35, 2.9, 4.8, F - 0.75, 12, Math.PI / 2); // a bun
      k.cyl(0xc7503e, 0.62, 0.62, 0.12, 2.9, 4.8, F - 0.6, 12, Math.PI / 2);
    } else {
      k.cyl(0xfbf7ee, 0.42, 0.32, 1.1, 2.9, 4.3, F - 0.75, 8); // a cup with a straw
      k.box(CORAL, 0.86, 0.25, 0.86, 2.9, 4.95, F - 0.75);
      k.box(0x2bb3b1, 0.07, 0.8, 0.07, 3.0, 5.4, F - 0.75, 0, 0, -0.2);
    }
    return;
  }
  // a team shop (user's picture, right of the gate): coral front, two dark cases with jerseys, a ball and a cap,
  // a door between, one wide teal-and-white awning
  k.box(CORAL, w, 2.9, d - 0.2, 0, 2.0, -0.1);
  k.box(0xfbf7ee, w + 0.3, 0.3, d + 0.2, 0, 3.55, 0);
  for (const x of [-2.35, 2.35]) {
    k.box(0xfbf7ee, 2.75, 2.15, 0.06, x, 1.95, F - 0.17);
    k.box(GLASS_D, 2.5, 1.9, 0.1, x, 1.95, F - 0.13);
  }
  // left case: the jerseys (green-white-red, the team's teal-yellow)
  jersey(k, -2.95, 2.1, F - 0.05, [0x2e9e5b, 0xfbf7ee, 0xd64545], 0.95);
  jersey(k, -1.75, 2.1, F - 0.05, v % 2 ? [TEAL, YELLOW, TEAL] : [CORAL, 0xfbf7ee, CORAL], 0.95);
  // right case: a shelf, a ball, a cap, a scarf
  k.box(0xfbf7ee, 2.3, 0.06, 0.3, 2.35, 1.45, F - 0.05);
  k.ball(0xfbfbf6, 0.32, 1.75, 1.82, F - 0.05, 1, 1, 1, 1);
  for (const [bx, by] of [[1.75, 1.95], [1.62, 1.72], [1.9, 1.7]]) k.ball(0x2a2a33, 0.1, bx, by, F + 0.22);
  k.geo(new THREE.SphereGeometry(0.3, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), CORAL, 2.8, 1.5, F - 0.05);
  k.box(CORAL, 0.6, 0.04, 0.35, 2.8, 1.52, F + 0.25);
  for (let i = 0; i < 6; i++) k.box(i % 2 ? YELLOW : TEAL, 0.32, 0.22, 0.05, 1.85 + i * 0.32, 2.55, F - 0.05);
  // the door
  k.box(0xfbf7ee, 1.15, 2.45, 0.06, 0, 1.75, F - 0.17);
  k.box(0x3a3445, 0.95, 2.3, 0.1, 0, 1.7, F - 0.13);
  awning(k, w + 0.1, 1.35, 0, 3.3, F - 0.05, TEAL, 0xfbf7ee);
  // the board: a teal sign with a ball on it
  k.box(TEAL, 4.4, 1.0, 0.16, 0, 4.35, F - 0.8);
  k.box(0xfbf7ee, 4.1, 0.7, 0.18, 0, 4.35, F - 0.79);
  k.box(CORAL, 3.0, 0.2, 0.19, -0.3, 4.35, F - 0.78);
  k.ball(0xfbfbf6, 0.45, 1.75, 4.35, F - 0.6, 1, 1, 0.5, 1);
}

let glowMat: THREE.MeshStandardMaterial | null = null;
/** Lamp faces: emissive, solid (mergeStatic shares one material per emissive colour). */
function glow(): THREE.MeshStandardMaterial {
  return (glowMat ??= new THREE.MeshStandardMaterial({ color: 0xfff6dc, roughness: 0.4, emissive: 0xffd27a, emissiveIntensity: 0.5 }));
}

/** The pitch, the goals, four light towers, the scoreboard and the south gate's arch. */
export function stadiumExtras(g: THREE.Object3D, b: Builder, S: { c: P2; r: number; y: number; gates: number[] }, A: ReturnType<typeof landmarkAtlas>) {
  const { c, r, y } = S;
  // (its long side north-south: the way between the gates crosses the middle)
  atlasQuad(g, A.ground, 'pitch', PITCH.l + 8, PITCH.w + 8, c.x, y + 0.08, c.z, 0, true, Math.PI / 2);
  {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(CENTRE, CENTRE).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), A.centre);
    q.position.set(c.x, y + 0.1, c.z);
    g.add(q);
  }
  const k = new Kit(b, c.x, y, c.z, 0);
  const gk0 = new Kit(b, c.x, y, c.z, Math.PI / 2); // (goals: built along local x, turned north-south)
  // goals: posts, crossbar, the net as a grid of thin white bars
  for (const s of [-1, 1]) {
    const gx = s * PITCH.l / 2;
    for (const z of [-3.66, 3.66]) gk0.cyl(0xfbfbf6, 0.12, 0.12, 2.44, gx, 0, z, 6);
    gk0.box(0xfbfbf6, 0.24, 0.24, 7.56, gx, 2.44, 0);
    const back = gx + s * 2;
    for (const z of [-3.66, 3.66]) gk0.box(0xf0f0ea, 0.08, 2.44, 0.08, back, 1.22, z);
    gk0.box(0xf0f0ea, 0.08, 0.08, 7.32, back, 2.44, 0);
    for (let i = 0; i <= 8; i++) gk0.box(0xe6e6e0, 0.04, 2.44, 0.04, back, 1.22, -3.66 + (7.32 * i) / 8);
    for (let j = 1; j <= 3; j++) gk0.box(0xe6e6e0, 0.04, 0.04, 7.32, back, (2.44 * j) / 4, 0);
    for (const z of [-3.66, 3.66]) gk0.geo(new THREE.BoxGeometry(2, 0.06, 0.06), 0xf0f0ea, gx + s, 2.44, z);
    for (const z of [-3.66, 3.66]) gk0.geo(new THREE.BoxGeometry(0.04, 2.44, 2).rotateY(0), 0xe6e6e0, gx + s, 1.22, z, 0, Math.PI / 2, 0);
  }
  // the running track round the pitch (terracotta, five white lanes), the ad boards, corner flags, the dugouts
  {
    const [r0, r1] = PITCH.track;
    k.geo(new THREE.RingGeometry(r0, r1, 96, 1).rotateX(-Math.PI / 2), 0xd9805a, 0, 0.05, 0);
    for (let i = 0; i <= 5; i++) k.geo(new THREE.RingGeometry(r0 + 0.4 + i * 1.62, r0 + 0.52 + i * 1.62, 96, 1).rotateX(-Math.PI / 2), 0xfbf3e6, 0, 0.065, 0);
    k.geo(new THREE.RingGeometry(r0 - 0.5, r0, 96, 1).rotateX(-Math.PI / 2), 0xe9e1d2, 0, 0.06, 0); // its kerb
    const hl = PITCH.l / 2, hw = PITCH.w / 2, AD = [TEAL, YELLOW, CORAL, 0xfff1dc, 0x2f6fa8];
    const board = (x0: number, z0: number, x1: number, z1: number, n0: number) => {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 6)), ry = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t, cc = AD[(i + n0) % AD.length];
        k.box(cc, L / n - 0.08, 1, 0.3, px, 0.5, pz, ry);
        k.box(cc === 0xfff1dc ? CORAL : 0xfff8ea, (L / n) * 0.55, 0.26, 0.32, px, 0.55, pz, ry); // (its slogan, as a stripe)
      }
    };
    for (const sz of [-1, 1]) board(-hw - 3, sz * (hl + 4.5), hw + 3, sz * (hl + 4.5), sz > 0 ? 0 : 2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) board(sx * (hw + 3), sz * PITCH.gap, sx * (hw + 3), sz * (hl + 4.5), sx + sz + 4);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      k.cyl(0xfbfbf6, 0.04, 0.04, 1.6, sx * hw, 0, sz * hl, 5);
      k.geo(new THREE.BoxGeometry(0.02, 0.4, 0.55), YELLOW, sx * hw, 1.4, sz * hl + 0.28, 0, 0, 0);
    }
    for (const sz of [-1, 1]) {
      const dz = sz * (PITCH.gap + 9), dx = -(hw + 6.2);
      k.box(0xe9e1d2, 2.4, 0.3, 9, dx, 0.15, dz); // floor
      k.box(0x3d4352, 0.25, 2.3, 9, dx - 1.1, 1.15, dz); // back
      for (const e of [-1, 1]) k.box(0x9fd3e6, 2.2, 2.1, 0.08, dx, 1.05, dz + e * 4.45);
      k.geo(new THREE.BoxGeometry(2.8, 0.12, 9.3), 0xcfe9f2, dx + 0.15, 2.35, dz, 0, 0, 0.12); // the clear roof
      for (let i = 0; i < 7; i++) k.box(sz > 0 ? TEAL : CORAL, 0.6, 0.5, 0.9, dx - 0.6, 0.55, dz - 3.6 + i * 1.2);
    }
    // TV cameras on the west side, at midfield, and a few photographers' stools behind the goals
    for (const sz of [-1, 1]) {
      const cx = hw + 7.5, cz = sz * 5;
      k.cyl(0x3d4352, 0.05, 0.2, 1.5, cx, 0, cz, 5);
      k.box(0x2b3040, 0.6, 0.5, 1.1, cx, 1.75, cz);
      k.cyl(0x2b3040, 0.18, 0.18, 0.4, cx - 0.55, 1.75, cz, 8, 0, Math.PI / 2);
    }
  }
  // light towers in the stands' corners
  for (let q = 0; q < 4; q++) {
    const a = Math.PI / 4 + (q * Math.PI) / 2, x = Math.cos(a) * (r + 12), z = Math.sin(a) * (r + 12), face = Math.atan2(-x, -z);
    k.geo(new THREE.CylinderGeometry(0.5, 0.9, 42, 6).translate(0, 21, 0), 0x6b7385, x, 0, z);
    const hk = new Kit(b, c.x + x, y + 42, c.z + z, face);
    hk.box(0x3d4352, 7, 3.6, 0.7, 0, 0, 0);
    hk.box(0x3d4352, 7.4, 0.3, 1.4, 0, -1.9, 0.3);
    const lamps = new THREE.Group();
    lamps.position.set(c.x + x, y + 42, c.z + z);
    lamps.rotation.y = face;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.25, 0.2), glow());
      m.position.set(-2.55 + i * 1.7, -0.75 + j * 1.5, 0.42);
      lamps.add(m);
    }
    g.add(lamps);
  }
  // the scoreboard over the north stands, facing the pitch
  {
    const z = r + 10, yy = 30;
    k.box(0x2b3040, 15.4, 8, 0.8, 0, yy, z);
    k.box(CORAL, 15.8, 0.6, 1, 0, yy + 4.2, z);
    for (const s of [-1, 1]) k.box(0x6b7385, 0.6, 10, 0.6, s * 5, yy - 9, z + 0.4);
    atlasQuad(g, A.sign, 'marcador', 14, 7, c.x, y + yy, c.z + z - 0.52, Math.PI);
  }
  // the gates (user's sketch 2026-12-20: west from el Muelle del Estadio, east to the city): two pillars beside each gap
  // and a beam with the name over it (clear 9 m: nothing to hit); outside it reads ESTADIO BAHÍA, inside LOS CARGADORES
  for (const ga of S.gates) {
    const ox = Math.cos(ga), oz = Math.sin(ga), yaw = Math.atan2(ox, oz); // (local +z = outward)
    const R = r + 8.5, gx = c.x + ox * R, gz = c.z + oz * R;
    const gk = new Kit(b, gx, y, gz, yaw);
    for (const s of [-1, 1]) {
      gk.box(0xf1e6d2, 3, 17, 3.4, s * 13.2, 8.5, 0);
      gk.box(YELLOW, 3.2, 1, 3.6, s * 13.2, 12, 0);
      gk.box(CORAL, 3.4, 1.2, 3.8, s * 13.2, 0.6, 0);
    }
    gk.box(0xfff4e2, 23.4, 4.2, 2.6, 0, 11.6, 0);
    gk.box(CORAL, 24, 0.7, 3, 0, 9.4, 0);
    gk.box(TEAL, 24, 0.5, 3, 0, 13.9, 0);
    gk.ball(0xfbfbf6, 1.5, 0, 15.9, 0, 1, 1, 1, 1);
    gk.ball(0x2a2a33, 0.6, 0, 16.6, 1.2);
    // (user 2026-12-21: it flickered and read crooked/clipped by the stands' ends: 15 m so it sits inside the gap,
    // 12 cm off the beam's face so it doesn't fight it from the far stands)
    atlasQuad(g, A.sign, 'cargadores', 15, 3, gx - ox * 1.42, y + 11.6, gz - oz * 1.42, yaw + Math.PI);
    // (2026-12-21, user's picture) on the facade line: a thick coral portal round the way in, cream reveals, and the
    // wall over it closed up to the cornice with the name on it (clear under it: 10 m, like the beam)
    const FR = r + 12.9, fk = new Kit(b, c.x + ox * FR, y - 0.6, c.z + oz * FR, yaw);
    // (the frame stands well out of the facade: at 3 m deep it sank into the stands' angled walls)
    for (const s of [-1, 1]) {
      fk.box(CORAL, 3.4, 11.6, 5.2, s * 14.1, 5.4, 1.4);
      fk.box(0xfbf1dc, 0.3, 10.6, 5.36, s * 12.4, 4.9, 1.4); // the reveal
      fk.box(0xc9564d, 3.6, 0.5, 5.4, s * 14.1, 0.25, 1.4);
      fk.box(0xf2c14e, 3.6, 0.5, 5.4, s * 14.1, 7.6, 1.4);
    }
    fk.box(CORAL, 31.6, 2.2, 5.2, 0, 11.3, 1.4);
    fk.box(0xfbf1dc, 24.8, 0.3, 5.36, 0, 10.27, 1.4); // (its underside 8 cm under the coral one: they shared a plane and striped)
    fk.box(0xf2c14e, 31.8, 0.4, 5.4, 0, 12.3, 1.4);
    fk.box(0xf1e6d2, 28, 11.6, 1.2, 0, 18.1, -0.4);
    fk.box(CORAL, 28.6, 0.8, 1.6, 0, 23.6, -0.3);
    fk.box(0xfbf1dc, 28.6, 0.35, 1.7, 0, 23.05, -0.3);
    for (const s of [-1, 1]) fk.box(0xf2c14e, 1.3, 11.4, 1.6, s * 13.6, 17.9, -0.2);
    // (user 2026-12-21: at the west gate the stands' curved facade (r + 16) stood 3 m in front of the plaque and hid
    // its right end: the plaque is a deep block now, its face flush with the portal frame's front, ahead of the facade)
    fk.box(0xfff4e2, 22.4, 4.6, 3.9, 0, 16.7, 1.7);
    fk.box(CORAL, 23.2, 5.4, 3.7, 0, 16.7, 1.6);
    atlasQuad(g, A.sign, 'estadio', 21, 3.6, c.x + ox * (FR + 3.77), y - 0.6 + 16.7, c.z + oz * (FR + 3.77), yaw);
    // pennants across the portal
    const P = [CORAL, YELLOW, TEAL, 0xfff1dc];
    for (let i = 0; i < 14; i++) {
      const t = (i + 0.5) / 14, x = -12 + t * 24, sag = Math.sin(t * Math.PI) * 0.7;
      fk.geo(new THREE.ConeGeometry(0.4, 0.95, 3).rotateX(Math.PI), P[i % 4], x, 21.4 - sag - 0.45, 0.4, 0, 0, 0, 1, 1, 0.3);
    }
  }
}

// ---- the piers ----------------------------------------------------------------------------------------------------

/** A little fishing boat at (x, y, z) heading yaw: hull, cabin, a mast. */
export function boat(b: Builder, x: number, y: number, z: number, yaw: number, s: number, hull: number) {
  const k = new Kit(b, x, y, z, yaw, s);
  k.geo(new THREE.CylinderGeometry(1.4, 0.9, 1.3, 6, 1).rotateZ(Math.PI / 2).scale(1, 1, 1).translate(0, 0, 0), hull, 0, 0.2, 0, 0, Math.PI / 2, 0, 1, 1, 1.6);
  k.box(0xfbf7ee, 2.3, 0.25, 4.6, 0, 0.88, 0);
  k.box(0xfbf7ee, 1.6, 1.3, 1.6, 0, 1.6, -0.5);
  k.box(0x9fd3e6, 1.62, 0.45, 1.3, 0, 1.85, -0.5);
  k.box(hull, 1.8, 0.18, 1.8, 0, 2.35, -0.5);
  k.cyl(0x8a5a3c, 0.06, 0.08, 3.2, 0, 2.4, 0.9, 5);
  k.box(0xd9b77a, 0.06, 0.06, 2.6, 0, 4.2, 0.2, 0, -0.5);
}

/** A shack on stilts (el Puerto's fishermen) or a seafood terrace with umbrellas (el Muelle Dos), beside a pier. */
export function pierHut(b: Builder, x: number, y: number, z: number, yaw: number, kind: 'shack' | 'terraza', water: number) {
  const k = new Kit(b, x, y, z, yaw);
  const W = kind === 'shack' ? 9 : 12, D = kind === 'shack' ? 8 : 10;
  k.box(0xc89a6a, W, 0.5, D, 0, -0.25, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(WOOD_D, 0.3, 0.3, y - water + 1.5, sx * (W / 2 - 0.5), water - y - 1.5, sz * (D / 2 - 0.5), 6);
  if (kind === 'shack') {
    k.box(0x2f8f8a, 5.4, 3.2, 4.6, 0, 1.6, -0.8);
    k.box(0xfbf7ee, 0.9, 1.9, 0.08, 1.2, 0.95, 1.52);
    k.box(0x9fd3e6, 1.2, 0.9, 0.08, -1.3, 1.8, 1.52);
    k.geo(new THREE.ConeGeometry(4.2, 1.5, 4).rotateY(Math.PI / 4).translate(0, 0.75, 0), 0xfbf1dc, 0, 3.2, -0.8, 0, 0, 0, 1, 1, 0.85);
    for (const [cx, cz] of [[3, 2], [3.4, 0.6], [-3.2, 2.6]]) k.box(0xc79a5e, 0.9, 0.6, 0.7, cx, 0.3, cz, 0.3);
    k.torus(0xff6a4d, 0.4, 0.1, -2.7, 1.8, 1.55, 0, 0, 0, Math.PI * 2, 10);
  } else {
    k.box(0xf3d7c2, 7, 3.4, 4.2, 0, 1.7, -2.6);
    k.geo(new THREE.BoxGeometry(7.6, 0.25, 2.2), 0xffffff, 0, 3.1, -0.2, 0.35, 0, 0);
    for (let i = 0; i < 4; i++) k.geo(new THREE.BoxGeometry(0.95, 0.27, 2.22), CORAL, -3.3 + i * 2.2, 3.1, -0.2, 0.35, 0, 0);
    k.box(0x9fd3e6, 5, 1.4, 0.08, 0, 1.6, -0.47);
    for (const [ux, uz, uc] of [[-3.6, 2.6, CORAL], [0, 3.2, TEAL], [3.6, 2.4, YELLOW]] as const) {
      k.cyl(0xfbf7ee, 0.05, 0.05, 2.5, ux, 0, uz, 5);
      k.cone(uc, 1.5, 0.7, ux, 2.3, uz, 8);
      k.cyl(0xe9dfcf, 0.6, 0.6, 0.08, ux, 0.75, uz, 8);
    }
  }
}

/** The Ferris wheel of los Muelles del Estadio ("Muelle Alegría"): its legs (`ferrisBase`, static, into the tile)
 *  and the wheel (`ferrisWheel`: one mesh turning, its cabins one instanced mesh kept upright). */
export function ferrisBase(b: Builder, x: number, y: number, z: number, yaw: number, water: number) {
  const R = FERRIS_R, H = R + 4, S = FERRIS_S;
  const k = new Kit(b, x, y, z, yaw);
  // (2026-12-21: it stands on la plaza de la Rueda's boards now, no platform of its own) a low cream plinth under its
  // feet (the hidden block round them), the legs (an A on each side, braced)
  k.box(0xfbf1dc, 38, 0.35, 22, 0, 0.17, 3);
  k.box(CORAL, 38.3, 0.12, 22.3, 0, 0.3, 3);
  for (const sz of [-1, 1])
    for (const sx of [-1, 1]) {
      const bx = sx * 5.5 * S, top = H, len = Math.hypot(bx, top), tilt = Math.atan2(bx, top);
      k.geo(new THREE.BoxGeometry(0.55 * S, len, 0.55 * S).translate(0, len / 2, 0), 0xfbf7ee, bx, 0, sz * 2.2 * S, 0, 0, -tilt);
      // braces across the A, every third of the way up
      for (const f of [0.33, 0.62]) k.box(CORAL, Math.abs(bx) * (1 - f) * 2 + 0.6, 0.35 * S, 0.35 * S, 0, top * f, sz * 2.2 * S);
    }
  k.box(0xfbf7ee, 0.6 * S, 0.6 * S, 5 * S, 0, H, 0);
  // the ticket booth with a striped awning, a queue rail
  k.box(TEAL, 6, 3, 4, 4.5 * S, 1.5, 3.2 * S);
  k.geo(new THREE.BoxGeometry(6.6, 0.25, 2), 0xfbf7ee, 4.5 * S, 3.2, 3.2 * S + 2.1, 0.35, 0, 0);
  for (let i = 0; i < 5; i++) k.geo(new THREE.BoxGeometry(0.66, 0.27, 2.02), CORAL, 4.5 * S - 2.64 + i * 1.32, 3.2, 3.2 * S + 2.1, 0.35, 0, 0);
  for (let i = 0; i < 6; i++) k.cyl(0xfbf7ee, 0.06, 0.06, 1.1, -4 + i * 1.6, 0, 4.2 * S, 5);
  k.box(0xfbf7ee, 9, 0.08, 0.08, 0, 1.1, 4.2 * S);
  // bulbs along the legs (emissive look: pale yellow balls)
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) for (let i = 1; i < 9; i++) {
    const t = i / 9;
    k.ball(YELLOW, 0.22 * S, sx * 5.5 * S * (1 - t), H * t, sz * 2.2 * S + sz * 0.4 * S);
  }
}
/** (World Polish 2026-12-20, user: "unas 4 veces más grande": a landmark seen from the whole coast) */
const FERRIS_S = 3.2;
export const FERRIS_R = 14 * FERRIS_S;
export function ferrisWheel(x: number, y: number, z: number, yaw: number, kitMat: THREE.Material) {
  const R = FERRIS_R, H = R + 4, S = FERRIS_S, NS = 24;
  // the wheel: two rims (coral outside, cream inside), spokes, cross ties, the hub (axis along local z)
  const wb = new Builder(), wk = new Kit(wb, 0, 0, 0, 0);
  const W = 1.3 * S;
  for (const sz of [-W, W]) {
    wk.torus(0xe8665c, R, 0.28 * S, 0, 0, sz, 0, 0, 0, Math.PI * 2, 48);
    wk.torus(0xfbf7ee, R * 0.55, 0.16 * S, 0, 0, sz, 0, 0, 0, Math.PI * 2, 32);
    wk.torus(YELLOW, R * 0.22, 0.14 * S, 0, 0, sz, 0, 0, 0, Math.PI * 2, 16);
    for (let i = 0; i < NS; i++) {
      const a = (i / NS) * Math.PI * 2;
      wk.geo(new THREE.BoxGeometry(0.18 * S, R, 0.18 * S).translate(0, R / 2, 0), 0xfbf7ee, 0, 0, sz, 0, 0, a);
    }
  }
  for (let i = 0; i < NS; i++) {
    const a = (i / NS) * Math.PI * 2;
    wk.geo(new THREE.BoxGeometry(0.16 * S, 0.16 * S, W * 2), 0xfbf7ee, Math.cos(a) * R, Math.sin(a) * R, 0);
    wk.ball(YELLOW, 0.3 * S, Math.cos(a + Math.PI / NS) * R, Math.sin(a + Math.PI / NS) * R, W + 0.2 * S);
    wk.ball(YELLOW, 0.3 * S, Math.cos(a + Math.PI / NS) * R, Math.sin(a + Math.PI / NS) * R, -W - 0.2 * S);
  }
  wk.geo(new THREE.CylinderGeometry(0.9 * S, 0.9 * S, 3.4 * S, 12).rotateX(Math.PI / 2), YELLOW, 0, 0, 0);
  const wheel = new THREE.Mesh(wb.geo()!, kitMat);
  const root = new THREE.Group();
  root.position.set(x, y + H, z);
  root.rotation.y = yaw;
  root.add(wheel);
  // cabins: one instanced mesh, kept upright (gondolas: a body, a roof, windows)
  const cb = new Builder(), ck = new Kit(cb, 0, 0, 0, 0), C = 1.9;
  ck.box(0xffffff, 1.6 * C, 1.4 * C, 1.6 * C, 0, -1.3 * C, 0);
  ck.geo(new THREE.ConeGeometry(1.25 * C, 0.6 * C, 4).rotateY(Math.PI / 4).translate(0, 0.3 * C, 0), 0xffffff, 0, -0.6 * C, 0);
  ck.box(0x9fd3e6, 1.65 * C, 0.5 * C, 1.3 * C, 0, -1.1 * C, 0);
  ck.box(0x6b7385, 0.12 * C, 0.6 * C, 0.12 * C, 0, -0.3 * C, 0);
  const N = NS;
  const cabins = new THREE.InstancedMesh(cb.geo()!, kitMat, N);
  const cols = [CORAL, YELLOW, TEAL, 0xc792ea, 0xff9a5a, 0x7fcf6e];
  for (let i = 0; i < N; i++) cabins.setColorAt(i, new THREE.Color(cols[i % cols.length]));
  cabins.userData.ink = true;
  root.add(cabins);
  const m4 = new THREE.Matrix4();
  const update = (t: number) => {
    const a = t * 0.05;
    wheel.rotation.z = a;
    for (let i = 0; i < N; i++) {
      const ai = a + (i / N) * Math.PI * 2;
      m4.makeTranslation(Math.cos(ai) * R, Math.sin(ai) * R, 0);
      cabins.setMatrixAt(i, m4);
    }
    cabins.instanceMatrix.needsUpdate = true;
  };
  update(0);
  cabins.computeBoundingSphere();
  cabins.boundingSphere!.radius = R + 6;
  return { root, update };
}

// ---- el Faro, el Mirador ------------------------------------------------------------------------------------------

/** The lighthouse: a slightly conic tower in red and white bands with round windows, a door, a blue iron balcony,
 *  the glazed lantern and a red cap. The beam (moving) is separate: `faroBeam`. */
export function lighthouse(b: Builder, blk: BlockDef) {
  const k = new Kit(b, blk.x, blk.y ?? 0, blk.z, 0);
  const r0 = blk.w / 2, r1 = blk.w * 0.34, bands = 6, h = (blk.h - 6) / bands;
  k.cyl(STONE, r0 + 1.6, r0 + 2.1, 1.2, 0, 0, 0, 14);
  for (let i = 0; i < bands; i++) {
    const a = r0 + ((r1 - r0) * i) / bands, c = r0 + ((r1 - r0) * (i + 1)) / bands;
    k.cyl(i % 2 ? 0xe8665c : 0xfbf7ee, c, a, h, 0, 1.2 + h * i, 0, 16);
    // a round window on every other band, turning round the tower
    if (i > 0 && i % 2 === 0) {
      const wa = i * 1.3, rr = (a + c) / 2 + 0.02;
      k.geo(new THREE.CylinderGeometry(0.45, 0.45, 0.2, 10).rotateX(Math.PI / 2), 0x2f3d5c, Math.sin(wa) * rr, 1.2 + h * (i + 0.5), Math.cos(wa) * rr, 0, wa, 0);
    }
  }
  k.box(0x7a5038, 1.4, 2.4, 0.4, 0, 2.4, r0 + 0.05);
  const top = 1.2 + h * bands;
  k.cyl(0x2f3d5c, r1 + 1.1, r1 + 0.9, 0.45, 0, top, 0, 16);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    k.box(0x2f3d5c, 0.1, 1, 0.1, Math.cos(a) * (r1 + 1), top + 0.95, Math.sin(a) * (r1 + 1));
  }
  k.torus(0x2f3d5c, r1 + 1, 0.06, 0, top + 1.45, 0, Math.PI / 2, 0, 0, Math.PI * 2, 16);
  k.cyl(0xfbf7ee, r1 * 0.85, r1 * 0.85, 0.4, 0, top + 0.45, 0, 12);
  k.cyl(0xfff1c8, r1 * 0.8, r1 * 0.8, 2.2, 0, top + 0.85, 0, 12);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.box(0x2f3d5c, 0.12, 2.2, 0.12, Math.cos(a) * r1 * 0.82, top + 1.95, Math.sin(a) * r1 * 0.82);
  }
  k.cone(0xe8665c, r1 + 0.5, 2, 0, top + 3.05, 0, 12);
  k.ball(0x2f3d5c, 0.3, 0, top + 5.2, 0);
}

/** The lighthouse's turning beam: two faint additive cones from the lantern, fading out (no light: a look only;
 *  as flat planes it read as a white bar across the sky in daylight). */
export function faroBeam(blk: BlockDef) {
  const h = blk.h - 6, top = (blk.y ?? 0) + 1.2 + h + 1.95, L = 34;
  const geo = new THREE.ConeGeometry(3.2, L, 12, 1, true).translate(0, -L / 2, 0).rotateZ(Math.PI / 2); // (apex at the lamp, opening +x)
  const p = geo.attributes.position, colA = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const f = Math.max(0, 1 - p.getX(i) / L) ** 1.5;
    colA.set([f, f * 0.95, f * 0.75], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colA, 3));
  const mat = new THREE.MeshBasicMaterial({ color: 0xfff2c0, vertexColors: true, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }); // (added light: no order, one pass)
  const root = new THREE.Group();
  root.position.set(blk.x, top, blk.z);
  for (const a of [0, Math.PI]) {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.y = a;
    m.userData.noLooks = true;
    root.add(m);
  }
  return { root, update: (t: number) => (root.rotation.y = t * 0.9) };
}

/** A park bandstand (kiosco): a raised octagon with steps, white columns, a railing, a two-tier teal roof with a coral
 *  band and a finial, bunting from the eaves (World Polish 2026-12-20: it was a plain blue cone). */
export function bandstand(b: Builder, blk: BlockDef, y: number) {
  // (palette from the brief, 2026-12-22: roof #20AE9F shaded #168C85, ivory columns, pale stone base, gold finial)
  const ROOF = 0x20ae9f, ROOF_D = 0x168c85, IVORY = 0xfff0d4, BASE = 0xe6cbb0, GOLD = 0xf5c65c;
  const k = new Kit(b, blk.x, y, blk.z, Math.PI / 8), r = blk.w / 2, H = Math.max(blk.h, 3.6);
  k.cyl(BASE, r + 1.6, r + 1.8, 0.4, 0, 0, 0, 8);
  k.cyl(0xf1e0c8, r + 0.6, r + 0.7, 1, 0, 0.4, 0, 8);
  k.cyl(0xd9bea0, r + 0.75, r + 0.75, 0.12, 0, 1.35, 0, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    k.cyl(IVORY, 0.16, 0.18, H - 0.2, cx, 1.4, cz, 8);
    k.cyl(BASE, 0.24, 0.24, 0.2, cx, 1.4, cz, 8);
    k.cyl(IVORY, 0.26, 0.2, 0.18, cx, H + 1.02, cz, 8);
    // the railing between columns (one gap: the steps)
    if (i !== 2) {
      const a2 = ((i + 1) / 8) * Math.PI * 2, mx = (cx + Math.cos(a2) * r) / 2, mz = (cz + Math.sin(a2) * r) / 2;
      const L = 2 * r * Math.sin(Math.PI / 8), ry = Math.atan2(mx, mz) + Math.PI / 2;
      k.geo(new THREE.BoxGeometry(L, 0.1, 0.12), ROOF_D, mx, 2.4, mz, 0, ry, 0);
      for (let j = 1; j < 5; j++) k.geo(new THREE.BoxGeometry(0.06, 0.9, 0.06), IVORY, mx + Math.cos(ry) * (j / 5 - 0.5) * L, 1.9, mz - Math.sin(ry) * (j / 5 - 0.5) * L, 0, 0, 0);
    }
  }
  // steps on the open side
  const sa = (2.5 / 8) * Math.PI * 2;
  for (let i = 0; i < 3; i++) k.geo(new THREE.BoxGeometry(2.4, 0.4, 0.7), BASE, Math.cos(sa) * (r + 1 + i * 0.6), 1.1 - i * 0.4 - 0.2, Math.sin(sa) * (r + 1 + i * 0.6), 0, Math.atan2(Math.cos(sa), Math.sin(sa)), 0);
  // the roof: an eave ring with a moulding, a coral band, two teal tiers (the lower one's underside shaded), a gold finial
  k.cyl(IVORY, r + 0.9, r + 0.9, 0.3, 0, H + 1.2, 0, 8);
  k.cyl(BASE, r + 1.0, r + 1.0, 0.1, 0, H + 1.5, 0, 8);
  k.cyl(CORAL, r + 0.95, r + 0.95, 0.35, 0, H + 0.9, 0, 8);
  k.geo(new THREE.ConeGeometry(r + 1.25, 0.35, 8).rotateX(Math.PI).translate(0, 0.17, 0), ROOF_D, 0, H + 1.6, 0);
  k.geo(new THREE.ConeGeometry(r + 1.2, 1.6, 8).translate(0, 0.8, 0), ROOF, 0, H + 1.6, 0);
  k.cyl(IVORY, 0.9, 0.9, 0.5, 0, H + 2.8, 0, 8);
  k.geo(new THREE.ConeGeometry(1.2, 1, 8).translate(0, 0.5, 0), ROOF_D, 0, H + 3.3, 0);
  k.cyl(GOLD, 0.08, 0.12, 0.5, 0, H + 4.2, 0, 6);
  k.ball(GOLD, 0.3, 0, H + 4.8, 0);
  // bunting from the eaves
  const P = [CORAL, YELLOW, TEAL, 0xfff1dc, 0xc792ea];
  for (let i = 0; i < 8; i++)
    for (let j = 1; j < 4; j++) {
      const a = ((i + j / 4) / 8) * Math.PI * 2, rr2 = r + 0.95;
      k.geo(new THREE.ConeGeometry(0.16, 0.4, 3).rotateX(Math.PI), P[(i + j) % P.length], Math.cos(a) * rr2, H + 0.7 - Math.sin((j / 4) * Math.PI) * 0.3, Math.sin(a) * rr2, 0, -a, 0, 1, 1, 0.3);
    }
}

/** el Mirador's lookout tower (2026-12-22, user: "uno más grande, más bonito", in place of the bandstand): an octagonal
 *  stone core on a stepped plinth, a wide first deck at 4.4 m on eight teal posts with a white balustrade and two coin
 *  telescopes, a straight stair up to it from the back (local -z), the core rising to a small top deck at 8.6 m under a
 *  terracotta roof on slim columns, a flag, bunting from the roof down to the deck's posts. Local +z faces the view. */
export function lookoutTower(b: Builder, blk: BlockDef, y: number) {
  const k = new Kit(b, blk.x, y, blk.z, blk.yaw ?? 0), O = Math.PI / 8;
  const WHITE = 0xfbf7ee, TERRA = 0xd9674e, TERRA_D = 0xb8503b, DOOR = 0x7a5038, GLASS = 0x9fd3e6;
  const R = 6.5, H1 = 4.4, R2 = 3.6, H2 = 8.6;
  const vtx = (r: number, i: number) => ({ x: r * Math.sin(O + (i * Math.PI) / 4), z: r * Math.cos(O + (i * Math.PI) / 4) });
  const bar = (c: number, a: { x: number; z: number }, q: { x: number; z: number }, y0: number, t: number, h = t) => {
    const L = Math.hypot(q.x - a.x, q.z - a.z);
    k.box(c, t, h, L + t, (a.x + q.x) / 2, y0, (a.z + q.z) / 2, Math.atan2(q.x - a.x, q.z - a.z));
  };
  /** a balustrade round an octagon of radius r at height y0, the face toward -z left open when `gap` */
  const balustrade = (r: number, y0: number, gap: boolean) => {
    for (let i = 0; i < 8; i++) {
      if (gap && i === 3) continue;
      const a = vtx(r, i), q = vtx(r, (i + 1) % 8);
      bar(TEAL, a, q, y0 + 1.05, 0.16, 0.12);
      bar(WHITE, a, q, y0 + 0.12, 0.2, 0.18);
      for (let j = 1; j < 6; j++) k.cyl(WHITE, 0.06, 0.08, 0.85, a.x + ((q.x - a.x) * j) / 6, y0 + 0.2, a.z + ((q.z - a.z) * j) / 6, 6);
    }
  };
  // the plinth: two stone steps
  k.cyl(STONE_D, R + 1.0, R + 1.25, 0.35, 0, 0, 0, 8, 0, 0, O);
  k.cyl(STONE, R + 0.3, R + 0.45, 0.4, 0, 0.35, 0, 8, 0, 0, O);
  // the core: stone, a door at the stair's foot side, little windows, a coral band under each deck
  k.cyl(CREAM, 2.3, 2.6, H2 - 0.75, 0, 0.75, 0, 8, 0, 0, O);
  k.box(DOOR, 1.1, 2.1, 0.12, 0, 1.8, -2.45);
  k.box(WHITE, 1.4, 0.2, 0.16, 0, 2.95, -2.45);
  for (const i of [0, 2, 5, 7]) { const w = vtx(2.42, i); k.box(GLASS, 0.5, 0.8, 0.1, w.x * 0.93, 6.6, w.z * 0.93, Math.atan2(w.x, w.z)); }
  // the first deck: slab on eight teal posts with brackets, a coral band, the balustrade (open at the stair)
  for (let i = 0; i < 8; i++) {
    const p = vtx(R - 0.45, i);
    k.cyl(TEAL, 0.2, 0.24, H1 - 0.75, p.x, 0.75, p.z, 8);
    k.box(WHITE, 0.5, 0.3, 0.5, p.x, 0.9, p.z);
    k.box(TEAL, 0.14, 0.9, 0.9, p.x * 0.93, H1 - 0.6, p.z * 0.93, Math.atan2(p.x, p.z), 0.6);
  }
  k.cyl(WHITE, R, R - 0.2, 0.36, 0, H1 - 0.18, 0, 8, 0, 0, O);
  k.cyl(CORAL, R + 0.04, R + 0.04, 0.12, 0, H1 - 0.05, 0, 8, 0, 0, O);
  k.cyl(0xc89a6a, R - 0.12, R - 0.12, 0.06, 0, H1 + 0.18, 0, 8, 0, 0, O);
  balustrade(R - 0.25, H1 + 0.18, true);
  // two coin telescopes looking out over the view
  for (const s of [-1, 1]) {
    const a = s * 0.55, x = Math.sin(a) * (R - 1.1), z = Math.cos(a) * (R - 1.1);
    k.cyl(0x3d4a55, 0.08, 0.1, 1.0, x, H1 + 0.22, z, 6);
    k.geo(new THREE.CylinderGeometry(0.13, 0.17, 0.75, 8).rotateX(Math.PI / 2 - 0.25), TEAL, x, H1 + 1.35, z, 0, a, 0);
  }
  // the stair: from the ground behind (local -z) up to the deck's open face
  const run = 6.2, sw = 1.9, z0 = -R + 0.1, steps = 13, slope = Math.atan2(H1 + 0.18, run), L = Math.hypot(H1 + 0.18, run);
  for (let i = 0; i < steps; i++) k.box(i % 2 ? 0xd6cbbb : STONE, sw, 0.18, run / steps + 0.05, 0, 0.25 + ((H1 + 0.18 - 0.35) * (i + 0.5)) / steps, z0 - run + ((run * (steps - i - 0.5)) / steps));
  for (const s of [-1, 1]) {
    k.box(WHITE, 0.22, 0.5, L, s * (sw / 2 + 0.11), (H1 + 0.18) / 2, z0 - run / 2, 0, slope);
    k.box(TEAL, 0.12, 0.1, L, s * (sw / 2 + 0.11), (H1 + 0.18) / 2 + 1.0, z0 - run / 2, 0, slope);
    k.cyl(WHITE, 0.18, 0.18, 1.1, s * (sw / 2 + 0.11), 0, z0 - run, 6);
    k.ball(YELLOW, 0.2, s * (sw / 2 + 0.11), 1.25, z0 - run);
  }
  // the top deck on the core, its balustrade, slim columns, the terracotta roof, a finial and a flag
  k.cyl(WHITE, R2, 2.4, 0.9, 0, H2 - 0.6, 0, 8, 0, 0, O);
  k.cyl(CORAL, R2 + 0.04, R2 + 0.04, 0.12, 0, H2 + 0.12, 0, 8, 0, 0, O);
  balustrade(R2 - 0.2, H2 + 0.3, false);
  for (let i = 0; i < 8; i++) { const p = vtx(R2 - 0.25, i); k.cyl(WHITE, 0.1, 0.12, 2.6, p.x, H2 + 0.3, p.z, 6); }
  k.cyl(WHITE, R2 + 0.5, R2 + 0.5, 0.3, 0, H2 + 2.9, 0, 8, 0, 0, O);
  k.geo(new THREE.ConeGeometry(R2 + 0.8, 2.4, 8).rotateY(O).translate(0, 1.2, 0), TERRA, 0, H2 + 3.2, 0);
  k.geo(new THREE.ConeGeometry(R2 + 0.85, 0.35, 8).rotateY(O).translate(0, 0.17, 0), TERRA_D, 0, H2 + 3.05, 0);
  k.ball(YELLOW, 0.32, 0, H2 + 5.75, 0);
  k.cyl(WHITE, 0.04, 0.04, 1.8, 0, H2 + 5.9, 0, 4);
  k.box(CORAL, 0.03, 0.6, 1.0, 0, H2 + 7.3, 0.5);
  // bunting from the roof's eave down to the first deck's posts
  const P = [CORAL, YELLOW, TEAL, CREAM, 0xc792ea];
  for (let i = 0; i < 8; i++) {
    const a = vtx(R2 + 0.5, i), q = vtx(R - 0.45, i), ya = H2 + 2.9, yq = H1 + 1.6;
    for (let j = 1; j < 6; j++) {
      const t = j / 6, x = a.x + (q.x - a.x) * t, z = a.z + (q.z - a.z) * t, yy = ya + (yq - ya) * t - Math.sin(Math.PI * t) * 0.6;
      k.geo(new THREE.ConeGeometry(0.17, 0.42, 3).rotateX(Math.PI), P[(i + j) % P.length], x, yy - 0.2, z, 0, Math.atan2(q.x - a.x, q.z - a.z) + Math.PI / 2, 0, 1, 1, 0.3);
    }
  }
}

/** A small gabled house (el Faro's keeper): white walls, red tile roof, a door, two windows. */
export function house(b: Builder, blk: BlockDef) {
  const k = new Kit(b, blk.x, blk.y ?? 0, blk.z, blk.yaw ?? 0);
  const w = blk.w, d = blk.d, h = blk.h - 1.6;
  k.box(0xfaf4ea, w, h, d, 0, h / 2, 0);
  k.box(0xe9dfcf, w + 0.2, 0.5, d + 0.2, 0, 0.25, 0);
  // the roof: a prism along x
  const roof = new THREE.CylinderGeometry(1, 1, w + 0.8, 3, 1).rotateZ(Math.PI / 2).rotateX(Math.PI / 2 + Math.PI / 6);
  k.geo(roof, 0xd9584e, 0, h + 0.55, 0, 0, 0, 0, 1, 1.15, (d / 2 + 0.6) / 0.87);
  k.box(0x7a5038, 1.1, 2.1, 0.1, -w * 0.18, 1.05, d / 2 + 0.03);
  for (const x of [w * 0.12, w * 0.33]) {
    k.box(0x9fd3e6, 1, 0.9, 0.1, x, 1.8, d / 2 + 0.03);
    k.box(0xfbf7ee, 1.3, 0.12, 0.25, x, 1.3, d / 2 + 0.08);
  }
  k.box(0xc792ea, 0.6, 0.4, 0.4, w * 0.12, 1.15, d / 2 + 0.25);
}

/** Big blocky letters (el Mirador's ¡SÍ CABE!): each glyph a grid of boxes 7 rows tall (as wide as its rows), each
 *  letter its own colour; the cell shrinks so the word fits the block's width. */
const GLYPHS: Record<string, string[]> = {
  '¡': ['#', '.', '#', '#', '#', '#', '#'],
  '!': ['#', '#', '#', '#', '#', '.', '#'],
  ' ': ['..', '..', '..', '..', '..', '..', '..'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  Í: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
};
const ACUTE = new Set(['Í']);
export function letters(b: Builder, blk: BlockDef) {
  const glyphs = [...(blk.sign ?? '¡SÍ CABE!')].map((ch) => [ch, GLYPHS[ch]] as const).filter(([, g]) => g);
  const k = new Kit(b, blk.x, blk.y ?? 0, blk.z, blk.yaw ?? 0);
  const units = glyphs.reduce((s, [, g]) => s + g[0].length, 0) + (glyphs.length - 1) * 0.9; // (in cells)
  const cell = Math.min(blk.h / 7.5, (blk.w - 1) / units), gap = cell * 0.9, total = units * cell;
  const cols = [CORAL, YELLOW, TEAL, 0xc792ea, 0xff9a5a];
  let x0 = -total / 2, li = 0;
  for (const [ch, rows] of glyphs) {
    const col = cols[li % cols.length];
    rows.forEach((row, ri) =>
      [...row].forEach((c, ci) => {
        if (c === '#') k.box(col, cell * 1.02, cell * 1.02, blk.d, x0 + (ci + 0.5) * cell, 7 * cell - (ri + 0.5) * cell, 0);
      }),
    );
    if (ACUTE.has(ch)) k.box(col, cell * 1.6, cell * 0.6, blk.d, x0 + (rows[0].length / 2 + 0.5) * cell, 7 * cell + cell * 0.7, 0, 0, 0, 0.5); // (´ rises to the right: -0.5 read as `)
    if (ch !== ' ') li++;
    x0 += rows[0].length * cell + gap;
  }
  k.box(0xe9e3d6, total + 1, 0.3, blk.d + 0.8, 0, 0.15, 0);
}

/** el Faro's headland: big rocks half in the sea along its foot, agaves on the grass. */
export function faroRocks(b: Builder, c: P2, landDist: (x: number, z: number) => number, groundY: (x: number, z: number) => number, nearRoad: (x: number, z: number, m: number) => boolean) {
  const rnd = rr(9191);
  const k = new Kit(b, 0, 0, 0, 0);
  for (let i = 0; i < 260; i++) {
    const a = rnd() * Math.PI * 2, d = 40 + rnd() * 120, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
    const L = landDist(x, z);
    if (nearRoad(x, z, 4)) continue;
    if (L > -5 && L < 4) {
      const s = 1.2 + rnd() * 2.2;
      k.geo(new THREE.IcosahedronGeometry(s, 0), rnd() < 0.5 ? 0xbab3aa : 0xa79f95, x, groundY(x, z) + s * 0.25, z, rnd(), rnd() * 6, 0, 1.3, 0.8, 1.1);
    } else if (L > 12 && L < 60 && rnd() < 0.35) agave(new Kit(b, x, groundY(x, z), z, 0), 0, 0, 0.8 + rnd() * 0.4, rnd);
  }
}

// ---- Jalón's depot (World Polish 2026-12-20, user's picture) -----------------------------------------------------

/** How far the depot yard's paving is drawn over the ground (over la Salida's asphalt, 0.12): game.ts lifts the van's
 *  view by it in the yard. */
export const YARD_LIFT = 0.2;
/** The house you start from and its open garage, across the end of la Salida: a mint house with a terracotta tile
 *  roof, a cream garage with ¡SÍ CABE! over the open teal roller door (boxes and a hand truck inside), a little shed, the
 *  paved yard in front with low cream walls capped in coral, flower pots, a palm. Colliders: level.ts (DEPOT). */
export function jalonDepot(g: THREE.Object3D, b: Builder, D: { c: P2; y: number; yardHW: number; yardD: number; neck: number; roadHW: number }, A: ReturnType<typeof landmarkAtlas>, groundY: (x: number, z: number) => number) {
  const { c, y } = D, k = new Kit(b, c.x, y, c.z, 0), rnd = rr(4242);
  const MINT = 0xa8dcc0, CREAM2 = 0xfbefd9, TILE = 0xe07b55, TILE_D = 0xc4623f;
  // the yard: warm paving from the building to the neck, a darker border
  const ring = [[-D.yardHW, 0], [D.yardHW, 0], [D.yardHW, D.yardD], [D.roadHW, D.yardD + D.neck], [-D.roadHW, D.yardD + D.neck], [-D.yardHW, D.yardD]];
  const inside = (px: number, pz: number) => {
    let o = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, zi] = ring[i], [xj, zj] = ring[j];
      if (zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) o = !o;
    }
    return o;
  };
  // (a 1.5 m grid draped on the ground, cells whose middle is in the yard: one flat polygon sank and floated)
  // (paving in three tones, user 2026-12-20: plain it read as an empty slab: two warm tones of setts in a checker,
  // a terracotta band along the walls; the colour is baked per piece, still one mesh with the tile)
  const tones = [[] as number[], [] as number[], [] as number[]], G = 1.5, hy = (px: number, pz: number) => Math.max(groundY(c.x + px, c.z + pz), y - 0.25) - y + YARD_LIFT;
  for (let px = -D.yardHW, i = 0; px < D.yardHW; px += G, i++)
    for (let pz = 0, j = 0; pz < D.yardD + D.neck; pz += G, j++) {
      const mx = px + G / 2, mz = pz + G / 2;
      if (!inside(mx, mz)) continue;
      const edge = pz > 0.5 && [[G, 0], [-G, 0], [0, G]].some(([u, v]) => !inside(mx + u, mz + v));
      const q = [[px, pz], [px + G, pz], [px + G, pz + G], [px, pz + G]].map(([u, v]) => [u, hy(u, v), v]);
      tones[edge ? 2 : (i + j) % 2].push(...q[0], ...q[2], ...q[1], ...q[0], ...q[3], ...q[2]);
    }
  [0xf2d6ae, 0xe9c99b, 0xd59a72].forEach((col, t) => {
    if (!tones[t].length) return;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(tones[t], 3));
    k.geo(pg, col);
  });
  // parking bays painted in front of the house and the shed (white lines, a coral wheel stop each)
  for (const sd of [-1, 1])
    for (let n = 0; n < 4; n++) {
      const lx = sd * (7.6 + n * 2.9), mz = 3.6;
      k.box(0xfffaf0, 0.16, 0.04, 5.2, lx, hy(lx, mz) + 0.02, mz);
      if (n < 3) k.box(CORAL, 1.4, 0.18, 0.3, lx + sd * 1.45, hy(lx + sd * 1.45, 1.4) + 0.09, 1.4);
    }
  // the house (+x): walls, a tile roof (a prism) with its eaves, door, window, lamp, pots
  {
    const hx = 13, hz = -6, w = 12, d = 10, h = 4.6;
    k.box(MINT, w, h, d, hx, h / 2, hz);
    k.box(0xeee2cf, w + 0.3, 0.5, d + 0.3, hx, 0.25, hz);
    // a gable roof (user 2026-12-23: it read as loose sheets): two tiled slopes meeting at a ridge cap, the mint
    // gables filling the ends, eave boards along both lower edges
    const ov = 0.8, run = d / 2 + ov, rise = 1.9, ang = Math.atan2(rise, run), len = Math.hypot(run, rise);
    for (const sd of [-1, 1]) {
      k.box(TILE, w + 1.2, 0.24, len, hx, h + rise / 2 + 0.12, hz + sd * (run / 2), 0, sd * ang);
      k.box(TILE_D, w + 1.3, 0.22, 0.22, hx, h - 0.02, hz + sd * (run - 0.05));
    }
    k.box(TILE_D, w + 1.3, 0.26, 0.6, hx, h + rise + 0.18, hz);
    const gy = (rise * (d / 2)) / run, gable: number[] = [];
    for (const sd of [-1, 1]) {
      const gx = sd * (w / 2), t = [[gx, h, hz - d / 2], [gx, h, hz + d / 2], [gx, h + gy, hz]];
      gable.push(...t[0], ...t[1], ...t[2], ...t[0], ...t[2], ...t[1]); // both faces
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(gable, 3));
    gg.computeVertexNormals();
    k.geo(gg, MINT, hx);
    k.box(0x9a7a5a, 0.1, 1.1, 0.1, hx - 3.6, 0.55, hz + d / 2 + 0.9); // mailbox on a post
    k.box(TEAL, 0.5, 0.35, 0.3, hx - 3.6, 1.25, hz + d / 2 + 0.9);
    k.box(0x4a86c0, 1.4, 2.4, 0.15, hx - 1.5, 1.45, hz + d / 2 + 0.05); // door (blue, a cream frame, a pane)
    k.box(0xfbf1dc, 1.8, 2.75, 0.1, hx - 1.5, 1.45, hz + d / 2 + 0.02);
    k.box(0x9fcbe8, 0.7, 1.1, 0.04, hx - 1.5, 1.85, hz + d / 2 + 0.14);
    k.box(0x3f6fb0, 2.4, 1.4, 0.12, hx + 2.6, 2.3, hz + d / 2 + 0.05); // window
    for (let i = 0; i < 7; i++) k.box(i % 2 ? 0xfff8ea : TEAL, 0.44, 0.06, 0.95, hx + 2.6 - 1.32 + i * 0.44, 3.35, hz + d / 2 + 0.45, 0, -0.45); // striped awning
    k.box(0xfbf1dc, 2.8, 0.18, 0.4, hx + 2.6, 1.5, hz + d / 2 + 0.2);
    k.box(0xfbf1dc, 0.1, 1.4, 0.14, hx + 2.6, 2.3, hz + d / 2 + 0.1);
    k.box(0x3a3040, 0.35, 0.45, 0.2, hx - 0.2, 2.9, hz + d / 2 + 0.12); // lamp
    k.box(0xfff3c4, 0.25, 0.3, 0.22, hx - 0.2, 2.85, hz + d / 2 + 0.14);
    for (const [px, fc] of [[hx - 3.4, 0xff7aa8], [hx + 0.6, 0xffd34d], [hx + 4.7, 0xff9a5a]] as const) {
      k.cyl(0xd9805a, 0.42, 0.3, 0.6, px, 0.5, hz + d / 2 + 0.7, 8);
      k.ball(LEAF, 0.45, px, 1.35, hz + d / 2 + 0.7, 1, 0.8, 1);
      for (let i = 0; i < 4; i++) k.ball(fc, 0.17, px + (rnd() - 0.5) * 0.6, 1.6 + rnd() * 0.2, hz + d / 2 + 0.7 + (rnd() - 0.5) * 0.6);
    }
  }
  // the garage (centred on the road): cream box, open front with a rolled-up teal door, ¡SÍ CABE! over it
  {
    const w = 14, d = 11, h = 6.4, gz = -5.5;
    k.box(CREAM2, w, 0.8, d, 0, h - 0.4, gz); // roof slab
    k.box(CREAM2, w + 0.4, 0.4, d + 0.4, 0, h + 0.1, gz);
    for (const sd of [-1, 1]) k.box(CREAM2, 0.8, h, d, sd * (w / 2 - 0.4), h / 2, gz);
    k.box(CREAM2, w, h, 0.8, 0, h / 2, gz - d / 2 + 0.4);
    k.box(0xe2d4bb, w - 1.6, 0.06, d - 1, 0, 0.05, gz); // floor
    k.box(TEAL, w - 1.4, 1.1, 0.5, 0, h - 1.4, gz + d / 2 - 0.3); // the rolled door
    for (const sd of [-1, 1]) k.box(0x1f8f8e, 0.3, h - 1.9, 0.34, sd * (w / 2 - 0.95), (h - 1.9) / 2, gz + d / 2 - 0.2); // its rails
    // inside: the walls petrol green to half height, cream above; three warm ceiling lights
    k.box(0x1f6f6a, w - 1.6, 2.6, 0.05, 0, 1.3, gz - d / 2 + 0.83);
    for (const sd of [-1, 1]) k.box(0x1f6f6a, 0.05, 2.6, d - 1.2, sd * (w / 2 - 0.83), 1.3, gz - 0.4);
    for (const lx of [-3.6, 0, 3.6]) k.box(0xfff1b8, 2.2, 0.08, 0.7, lx, h - 0.84, gz - 0.5);
    // yellow bollards at the corners, two yellow dashes at the door
    for (const sd of [-1, 1]) {
      k.cyl(0xf2c230, 0.2, 0.2, 1.1, sd * (w / 2 + 0.3), 0.55, 0.6, 10);
      k.box(0xf2c230, 0.22, 0.03, 1.4, sd * 1.7, 0.09, -1.2, sd * 0.35);
    }
    // gooseneck lamps over the sign
    for (const sd of [-1, 1]) {
      k.box(0x2a2a33, 0.12, 0.7, 0.12, sd * 3.9, h + 3.4, 0.0);
      k.box(0x2a2a33, 0.12, 0.12, 1.0, sd * 3.9, h + 3.72, 0.5);
      k.cyl(0x2a2a33, 0.14, 0.36, 0.32, sd * 3.9, h + 3.5, 1.0, 10);
      k.ball(0xfff1b8, 0.16, sd * 3.9, h + 3.36, 1.0);
    }
    for (let i = 0; i < 4; i++) k.box(0x1f8f8e, w - 1.4, 0.06, 0.52, 0, h - 1.85 + i * 0.27, gz + d / 2 - 0.3);
    // a fresh coat (user 2026-12-23): a coral band round the roof, a taller parapet capped in coral for the bigger sign
    k.box(CORAL, w + 0.5, 0.3, d + 0.5, 0, h + 0.35, gz);
    k.box(0xfff6e6, w + 0.2, 2.9, 0.5, 0, h + 1.55, gz + d / 2 - 0.2); // the parapet the sign hangs on
    k.box(CORAL, w + 0.4, 0.28, 0.7, 0, h + 3.1, gz + d / 2 - 0.2);
    // a teal metal shelf of boxes (left), the hand truck, a purple sofa on a pallet with the cat on it (right)
    const BX = 0xd1a165;
    for (const px of [-5.9, -3.3]) for (const pz of [gz - 4.4, gz - 3.4]) k.box(0x1f6f6a, 0.1, 2.6, 0.1, px, 1.3, pz);
    for (const sy of [0.15, 1.05, 1.95, 2.6]) k.box(0x1f8f8e, 2.7, 0.08, 1.1, -4.6, sy, gz - 3.9);
    for (const [bx, by, s] of [[-5.2, 0.19, 0.8], [-4.1, 0.19, 0.75], [-5.1, 1.09, 0.7], [-4.0, 1.09, 0.8], [-4.6, 1.99, 0.55]] as const) {
      k.box(BX, s, s * 0.75, s, bx, by + s * 0.375, gz - 3.9, rnd() * 0.2);
      k.box(0xe8cf9e, s * 0.2, s * 0.75 + 0.02, s + 0.02, bx, by + s * 0.375, gz - 3.9, 0);
    }
    k.box(0xc79a5e, 2.8, 0.3, 1.3, 3.7, 0.15, gz - 2.6); // pallet
    k.box(0xb08fd0, 2.5, 0.5, 1.05, 3.7, 0.55, gz - 2.55); // seat
    k.box(0xa07fc4, 2.5, 0.85, 0.3, 3.7, 0.95, gz - 3.05); // back
    for (const sd of [-1, 1]) k.box(0xa07fc4, 0.3, 0.75, 1.1, 3.7 + sd * 1.25, 0.72, gz - 2.55);
    k.ball(0x2a2a33, 0.26, 4.1, 0.95, gz - 2.5, 1.3, 0.6, 1); // the cat, curled up
    k.ball(0x2a2a33, 0.15, 4.42, 1.0, gz - 2.35);
    k.box(0xc79a5e, 2.2, 0.3, 1.2, 4.3, 0.15, gz - 4.3); // a second pallet: a wrapped lamp and boxes
    k.box(BX, 0.8, 0.6, 0.8, 3.7, 0.6, gz - 4.3, 0.2);
    k.box(BX, 0.6, 0.5, 0.6, 3.75, 1.15, gz - 4.3, -0.15);
    k.cyl(0xe9e2d2, 0.08, 0.08, 1.3, 4.8, 0.95, gz - 4.3, 8);
    k.cyl(0xffd9a0, 0.2, 0.42, 0.5, 4.8, 1.75, gz - 4.3, 10);
    k.box(0xe8665c, 0.08, 1.5, 0.08, 1.6, 0.85, gz - 3);
    k.box(0xe8665c, 0.08, 1.5, 0.08, 2.2, 0.85, gz - 3);
    k.box(0xe8665c, 0.8, 0.08, 0.5, 1.9, 0.12, gz - 2.8);
    for (const sx of [1.6, 2.2]) k.cyl(0x2a2a33, 0.18, 0.18, 0.12, sx, 0.18, gz - 3.1, 8, 0, Math.PI / 2);
  }
  // the sign stands off the parapet on a dark spacer (its depth seen from the side); the face carries the coral drop
  k.box(0x0b3f45, 9.2, 1.6, 0.28, 0, 6.4 + 1.5, 0.2);
  atlasQuad(g, A.lit, 'jalon', 10.4, 2.6, c.x, y + 7.95, c.z + 0.36, 0);
  // the shed (-x): plain cream with a little tiled lean-to roof, a bougainvillea over it
  {
    const sx = -11.5, sz = -6, w = 9, d = 10, h = 3.6;
    k.box(0xf7ead2, w, h, d, sx, h / 2, sz);
    k.geo(new THREE.BoxGeometry(w + 0.8, 0.3, d + 0.8), CORAL, sx, h + 0.35, sz, 0.12, 0, 0);
    const fz = sz + d / 2;
    k.box(0xfbf1dc, 1.8, 2.75, 0.08, sx + 1, 1.37, fz + 0.03); // the door: teal in a cream frame, a lamp over it
    k.box(0x1f7a72, 1.4, 2.45, 0.1, sx + 1, 1.22, fz + 0.06);
    k.box(0xd8d2c4, 0.18, 0.06, 0.1, sx + 1.45, 1.2, fz + 0.14);
    k.box(0x2a2a33, 0.36, 0.3, 0.3, sx + 1, 3.0, fz + 0.16);
    k.box(0xfff1b8, 0.24, 0.08, 0.2, sx + 1, 2.84, fz + 0.2);
    for (const [bx, bs, by] of [[sx - 1.0, 0.7, 0.35], [sx - 1.8, 0.55, 0.28], [sx - 1.35, 0.5, 0.95]] as const) k.box(0xd1a165, bs, bs, bs, bx, by, fz + 0.6, rnd() * 0.4);
    for (let i = 0; i < 6; i++) k.ball(LEAF_D, 0.45 + rnd() * 0.2, sx - w / 2 + 0.8 + rnd() * 3, h - 0.6 + rnd() * 0.9, sz + d / 2 + 0.1, 1, 0.8, 0.6);
    for (let i = 0; i < 14; i++) k.ball([0xff4f9a, 0xff7ab8, 0xe8336f][i % 3], 0.4 + rnd() * 0.25, sx - w / 2 + 0.6 + rnd() * 3.4, h - 0.9 + rnd() * 1.3, sz + d / 2 + 0.25, 1, 0.8, 0.6);
  }
  // the yard's low walls (cream, coral cap) and their posts; a palm and planters at the neck
  for (const sd of [-1, 1]) {
    const pts = [{ x: sd * D.yardHW, z: 0 }, { x: sd * D.yardHW, z: D.yardD }, { x: sd * D.roadHW, z: D.yardD + D.neck }];
    for (let i = 0; i < 2; i++) {
      const p = pts[i], q = pts[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z), ry = Math.atan2(q.x - p.x, q.z - p.z);
      const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, gy = groundY(c.x + mx, c.z + mz) - y;
      k.geo(new THREE.BoxGeometry(0.6, 1.3, l + 0.6), 0xfbf1dc, mx, gy + 0.65, mz, 0, ry, 0);
      k.geo(new THREE.BoxGeometry(0.8, 0.22, l + 0.8), CORAL, mx, gy + 1.4, mz, 0, ry, 0);
    }
    for (const p of pts) k.box(0xfbf1dc, 1, 1.7, 1, p.x, groundY(c.x + p.x, c.z + p.z) - y + 0.85, p.z);
    const px = sd * (D.yardHW - 2.2), pz = D.yardD - 2.5;
    k.box(0xfbf1dc, 2.2, 0.8, 2.2, px, groundY(c.x + px, c.z + pz) - y + 0.4, pz);
    roundTree(b, c.x + px, groundY(c.x + px, c.z + pz) + 0.8, c.z + pz, 1.1, rr(77 + sd), sd > 0 ? JACA_C : undefined);
  }
}

// ---- la Salida's arch ---------------------------------------------------------------------------------------------

/** The start: an arch over the road (two pillars beside it, colliders in level.ts) with ¡SÍ CABE! / SALIDA, a sun on top,
 *  pennants strung to palms each side, planters of bougainvillea, and a chequered line across the road. */
export function salidaArch(g: THREE.Object3D, b: Builder, S: { c: P2; y: number; yaw: number; w: number }, A: ReturnType<typeof landmarkAtlas>, groundY: (x: number, z: number) => number) {
  const k = new Kit(b, S.c.x, S.y, S.c.z, S.yaw);
  const px = S.w / 2 + 2.2, H = 9.5;
  for (const s of [-1, 1]) {
    k.box(CORAL, 2.8, 1.4, 2.8, s * px, 0.3, 0);
    k.box(0xfff1dc, 2.2, H, 2.2, s * px, H / 2 + 0.6, 0);
    k.box(TEAL, 2.6, 0.5, 2.6, s * px, H - 1.4, 0);
    k.box(CORAL, 2.6, 0.9, 2.6, s * px, H + 1.1, 0);
  }
  // the arch: a curved beam of segments
  const N = 12, span = px * 2, rise = 3.2;
  for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = (i + 1) / N;
    const x0 = -px + span * t0, x1 = -px + span * t1, y0 = H + 1 + Math.sin(t0 * Math.PI) * rise, y1 = H + 1 + Math.sin(t1 * Math.PI) * rise;
    const ln = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
    k.geo(new THREE.BoxGeometry(ln + 0.1, 1.3, 1.8), TEAL, (x0 + x1) / 2, (y0 + y1) / 2, 0, 0, 0, a);
    k.geo(new THREE.BoxGeometry(ln + 0.1, 0.3, 1.9), 0xfff1dc, (x0 + x1) / 2, (y0 + y1) / 2 - 0.75, 0, 0, 0, a);
  }
  // the sun on top: a whole disc over the sign (user 2026-12-20: half of it hid behind the sign, "se ve cortado"),
  // rays all round, on a short teal stem from the sign's top
  const sy = H + 2.6 + 2.75 + 2.4;
  k.box(TEAL, 0.45, 1.2, 0.45, 0, sy - 1.9, 0);
  k.geo(new THREE.CylinderGeometry(1.75, 1.75, 0.6, 20).rotateX(Math.PI / 2), YELLOW, 0, sy, 0);
  k.geo(new THREE.CylinderGeometry(1.25, 1.25, 0.66, 20).rotateX(Math.PI / 2), 0xffe27a, 0, sy, 0);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 10;
    k.geo(new THREE.BoxGeometry(0.34, 1.0, 0.4).translate(0, 2.55, 0), 0xffc23a, 0, sy, 0, 0, 0, a);
  }
  // the sign, both faces
  const sx = S.c.x, sz = S.c.z, c = Math.cos(S.yaw), sn = Math.sin(S.yaw);
  for (const f of [1, -1]) {
    const q = atlasQuad(g, A.sign, 'salida', 11, 5.5, sx + sn * f * 0.97, S.y + H + 2.6, sz + c * f * 0.97, S.yaw + (f > 0 ? 0 : Math.PI));
    q.position.y += 0;
  }
  // the chequered line across the road under the arch
  atlasQuad(g, A.ground, 'checker', S.w, 1.8, sx, groundY(sx, sz) + 0.2, sz, 0, true, S.yaw);
  // palms, planters with bougainvillea, pennants from the arch to the palms
  const bou = [0xff4f9a, 0xff7ab8, 0xe8336f];
  for (const s of [-1, 1]) {
    const pxp = s * (px + 6.5);
    const wx = S.c.x + c * pxp, wz = S.c.z - sn * pxp;
    // (round trees, user 2026-12-20: the green and purple ones instead of palms; lighter too)
    roundTree(b, wx, groundY(wx, wz), wz, 1.35, rr(Math.abs(Math.round(wx * 31)) + 5), s < 0 ? JACA_C : undefined);
    const lx = s * (px + 2.6), lz = -3.4;
    const kk = new Kit(b, S.c.x + c * lx + sn * lz, groundY(S.c.x + c * lx + sn * lz, S.c.z - sn * lx + c * lz), S.c.z - sn * lx + c * lz, S.yaw);
    kk.box(0xfff1dc, 2.6, 1.1, 2.6, 0, 0.55, 0);
    kk.box(CORAL, 2.8, 0.25, 2.8, 0, 1.15, 0);
    for (let i = 0; i < 9; i++) kk.ball(bou[i % 3], 0.42, ((i % 3) - 1) * 0.7, 1.55 + (i % 2) * 0.25, (Math.floor(i / 3) - 1) * 0.7, 1, 0.8, 1);
    // pennants: a sagging string of little triangles from the pillar's top to the palm
    const P = [CORAL, YELLOW, TEAL, 0xfff1dc, 0xc792ea];
    const ax = s * px, ay = H + 0.6, bx = pxp, by = 7.5;
    for (let i = 1; i < 9; i++) {
      const t = i / 9, x = ax + (bx - ax) * t, y = ay + (by - ay) * t - Math.sin(t * Math.PI) * 1.1;
      k.geo(new THREE.ConeGeometry(0.3, 0.7, 3).rotateX(Math.PI), P[i % P.length], x, y - 0.35, 0, 0, Math.PI / 2, 0, 0.3, 1, 1);
    }
  }
}
