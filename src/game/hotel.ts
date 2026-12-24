// el Hotel Brisa (2026-12-20, user's picture + spec): the town's one tall landmark, art déco tropical like the old
// Acapulco hotels, about twice the height of everything round it. It fills its whole block (level.ts HOTEL: the block's
// houses are not drawn, its sidewalk is); the drop-off bay is its zone pad on the street, under the marquee.
// Tower: a rounded slab (square-ish end left, a full half-round end right), 12 modular floors over a tall lobby, each
// floor = ivory slab + wrap-round balcony + glass rail + turquoise ribbon window with ivory mullions; the coral vertical
// sign BRISA with raised letters and Jalón's sun-and-waves on top; a curved coral marquee with HOTEL over the entrance,
// palms and bougainvillea in planters; the lobby a painted interior behind the glass (only the reception); a roof
// terrace with a pergola, planters and the lift house. Podium: the rest of the block one floor high, a garden roof with
// the pool, loungers and palms. Budget: every floor reuses one set of geometries (built once), everything solid goes
// into the tile's kit Builder (one mesh), the signs share one small canvas. Colliders: the block's own wall (level.ts).
import * as THREE from 'three';
import { WHITE_UV, type Builder } from './facade-kit.ts';
import { Kit } from './landmarks.ts';
import { palm } from './flora.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { P2 } from '../sim/level.ts';

const C = (h: number) => new THREE.Color(h);
const IVORY = C(0xfff3da), IVORY_D = C(0xf1e2c4), CORAL = C(0xe9574e), CORAL_D = C(0xc94440), TEAL = C(0x239e9d);
const GLASS = C(0x58c2c9), GLASS_RAIL = C(0x9adfe0), TERRA = C(0xe8795d), LEAF = C(0x5fb55a), LEAF_D = C(0x3f8a3c);
const POOL = C(0x46c8e0), GRASS = C(0x9fd17a), DECK = C(0xf3e3c6), PINK = [C(0xff5fa2), C(0xe8418a), C(0xff86b8)];

/** Tower size (local x along the street, z toward it), floors. */
const W = 36, D = 20, LOBBY = 5.5, FH = 3.3, FLOORS = 12, BAL = 1.5;
const TOP = LOBBY + FLOORS * FH;

// ---- the footprint: a rounded slab, half-round on the right ----------------------------------------------------------

/** The outline offset by `off` (+ out), counter-clockwise seen from above, in local (x, z). */
function outline(off: number): P2[] {
  const pts: P2[] = [];
  const rR = D / 2 + off, cxR = W / 2 - D / 2, rL = Math.max(0.3, 4 + off), xL = -W / 2 - off, zf = D / 2 + off;
  // right half-round: from the back (z = -rR) round through +x to the front (z = +rR)
  for (let i = 0; i <= 14; i++) {
    const a = -Math.PI / 2 + (i / 14) * Math.PI;
    pts.push({ x: cxR + Math.cos(a) * rR, z: Math.sin(a) * rR });
  }
  // the front-left corner (from +z round to -x), then the back-left one (from -x round to -z)
  for (const [cz, a0] of [[zf - rL, Math.PI / 2], [-zf + rL, Math.PI]] as const)
    for (let i = 0; i <= 4; i++) {
      const a = a0 + (i / 4) * (Math.PI / 2);
      pts.push({ x: xL + rL + Math.cos(a) * rL, z: cz + Math.sin(a) * rL });
    }
  return pts;
}
function shapeOf(off: number, hole?: number): THREE.Shape {
  const s = new THREE.Shape(outline(off).map((p) => new THREE.Vector2(p.x, -p.z)));
  if (hole !== undefined) s.holes.push(new THREE.Path(outline(hole).map((p) => new THREE.Vector2(p.x, -p.z)).reverse()));
  return s;
}
/** An extruded outline from y0 to y1 (local), y up. */
const slab = (s: THREE.Shape, y0: number, y1: number) =>
  new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 1 }).rotateX(-Math.PI / 2).translate(0, y0, 0);

/** One floor's pieces, built once (local y 0 = the floor's level). */
let FLOOR_GEO: { geo: THREE.BufferGeometry; c: THREE.Color }[] | null = null;
function floorGeo() {
  if (FLOOR_GEO) return FLOOR_GEO;
  const out: { geo: THREE.BufferGeometry; c: THREE.Color }[] = [];
  out.push({ geo: slab(shapeOf(BAL), 0, 0.24), c: IVORY });
  out.push({ geo: slab(shapeOf(0, -0.3), 0.24, 1.2), c: IVORY_D });
  out.push({ geo: slab(shapeOf(-0.06, -0.3), 1.2, 2.75), c: GLASS });
  out.push({ geo: slab(shapeOf(0, -0.3), 2.75, FH), c: IVORY });
  // the balcony's glass rail and its teal hand rail
  out.push({ geo: slab(shapeOf(BAL - 0.05, BAL - 0.12), 0.24, 1.05), c: GLASS_RAIL });
  out.push({ geo: slab(shapeOf(BAL - 0.02, BAL - 0.15), 1.05, 1.15), c: TEAL });
  // mullions: along the straight front and back every 2.4 m, radial round the half-round end every ~2.4 m
  const mull: THREE.BufferGeometry[] = [];
  const cxR = W / 2 - D / 2;
  for (const zs of [1, -1])
    for (let x = -W / 2 + 2.2; x < cxR; x += 2.4) mull.push(new THREE.BoxGeometry(0.5, 1.6, 0.16).translate(x, 1.97, zs * (D / 2 + 0.02)));
  for (let i = 1; i < 13; i++) {
    const a = -Math.PI / 2 + (i / 13) * Math.PI;
    mull.push(new THREE.BoxGeometry(0.5, 1.6, 0.16).rotateY(-a + Math.PI / 2).translate(cxR + Math.cos(a) * (D / 2 + 0.02), 1.97, Math.sin(a) * (D / 2 + 0.02)));
  }
  for (let z = -D / 2 + 4.4; z < D / 2 - 4; z += 2.6) mull.push(new THREE.BoxGeometry(0.16, 1.6, 0.5).translate(-W / 2 - 0.02, 1.97, z));
  for (const g of mull) out.push({ geo: g.index ? g.toNonIndexed() : g, c: IVORY });
  FLOOR_GEO = out;
  return out;
}

// ---- the signs: one canvas ------------------------------------------------------------------------------------------

const CELLS = { brisa: [0, 0, 256, 1024], hotel: [256, 0, 768, 192], emblem: [256, 192, 256, 256], lobby: [512, 192, 512, 256], beach: [256, 448, 768, 288], sea: [256, 736, 768, 288] } as const;
let signMat: THREE.MeshStandardMaterial | null = null;
function signs(): THREE.MeshStandardMaterial {
  if (signMat) return signMat;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1024;
  const x = cv.getContext('2d')!;
  const FONT = (px: number) => `900 ${px}px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  // BRISA stacked: cream raised letters with a darker coral shade under them (the relief)
  [...'BRISA'].forEach((ch, i) => {
    const cy = 110 + i * 200;
    x.font = FONT(190);
    x.fillStyle = '#a8322c';
    x.fillText(ch, 128 + 8, cy + 10);
    x.fillStyle = '#fff3da';
    x.fillText(ch, 128, cy);
  });
  // HOTEL
  x.font = FONT(150);
  x.fillStyle = '#a8322c';
  x.fillText('HOTEL', 640 + 6, 100 + 8);
  x.fillStyle = '#fff3da';
  x.fillText('HOTEL', 640, 100);
  // the emblem: sun over two waves on an ivory disc
  {
    const cx = 384, cy = 320;
    x.fillStyle = '#fff3da';
    x.beginPath();
    x.arc(cx, cy, 120, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#ffc93d';
    x.beginPath();
    x.arc(cx, cy + 14, 58, Math.PI, 0);
    x.fill();
    x.strokeStyle = '#ffc93d';
    x.lineWidth = 12;
    x.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (Math.PI * (i + 0.5)) / 7;
      x.beginPath();
      x.moveTo(cx + Math.cos(a) * 72, cy + 14 + Math.sin(a) * 72);
      x.lineTo(cx + Math.cos(a) * 98, cy + 14 + Math.sin(a) * 98);
      x.stroke();
    }
    x.strokeStyle = '#239e9d';
    x.lineWidth = 14;
    for (const dy of [38, 70]) {
      x.beginPath();
      for (let t = 0; t <= 24; t++) {
        const px = cx - 90 + (t / 24) * 180, py = cy + dy + Math.sin((t / 24) * Math.PI * 4) * 9;
        if (t === 0) x.moveTo(px, py);
        else x.lineTo(px, py);
      }
      x.stroke();
    }
  }
  // the lobby behind the glass: warm walls, a coral reception desk, lamps, plants, a rug, mullions
  {
    const [lx, ly, lw, lh] = CELLS.lobby;
    const gr = x.createLinearGradient(0, ly, 0, ly + lh);
    gr.addColorStop(0, '#f8e3bb');
    gr.addColorStop(1, '#eccf9c');
    x.fillStyle = gr;
    x.fillRect(lx, ly, lw, lh);
    x.fillStyle = '#d9b27a';
    x.fillRect(lx, ly + lh * 0.78, lw, lh * 0.22);
    x.fillStyle = '#c9574e';
    x.fillRect(lx + lw * 0.3, ly + lh * 0.56, lw * 0.4, lh * 0.24);
    x.fillStyle = '#fff3da';
    x.fillRect(lx + lw * 0.3, ly + lh * 0.54, lw * 0.4, lh * 0.04);
    x.font = FONT(26);
    x.fillStyle = '#fff3da';
    x.fillText('RECEPCIÓN', lx + lw / 2, ly + lh * 0.68);
    for (const fx of [0.18, 0.5, 0.82]) {
      x.fillStyle = '#ffe9a8';
      x.beginPath();
      x.arc(lx + lw * fx, ly + lh * 0.16, 18, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#b08a4a';
      x.fillRect(lx + lw * fx - 2, ly, 4, lh * 0.12);
    }
    for (const fx of [0.08, 0.92]) {
      x.fillStyle = '#e8795d';
      x.fillRect(lx + lw * fx - 18, ly + lh * 0.66, 36, lh * 0.14);
      x.fillStyle = '#4f9d4a';
      x.beginPath();
      x.arc(lx + lw * fx, ly + lh * 0.56, 34, 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = 'rgba(35,158,157,0.25)';
    x.fillRect(lx, ly, lw, lh);
    x.fillStyle = '#fff3da';
    for (let i = 0; i <= 8; i++) x.fillRect(lx + (i / 8) * lw - 4, ly, 8, lh);
    x.fillRect(lx, ly, lw, 8);
  }
  murals(x, FONT);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  signMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, alphaTest: 0.5 });
  return signMat;
}
/** The drive-through's walls (2026-12-21, user: "adentro es entrada, debe ser como recepción"): the hotel's own
 *  entrance hall, painted. One wall the reception (wood panels, a coral counter with a clerk and a bell, the key board,
 *  three clocks, plants, lamps); the other the lounge (glass doors into the lobby, two lifts, HOTEL BRISA with the
 *  emblem, armchairs on a rug, a luggage cart, a palm). */
function murals(x: CanvasRenderingContext2D, FONT: (px: number) => string) {
  const wall = (cx: number, cy: number, cw: number, ch: number) => {
    const gr = x.createLinearGradient(0, cy, 0, cy + ch);
    gr.addColorStop(0, '#f8e6c4');
    gr.addColorStop(1, '#efd3a2');
    x.fillStyle = gr;
    x.fillRect(cx, cy, cw, ch);
    // wood wainscot + a teal band over it, the floor's skirting
    x.fillStyle = '#c8955c';
    x.fillRect(cx, cy + ch * 0.62, cw, ch * 0.38);
    x.fillStyle = '#b07c46';
    for (let i = 0; i < 24; i++) x.fillRect(cx + (i / 24) * cw, cy + ch * 0.62, 3, ch * 0.38);
    x.fillStyle = '#239e9d';
    x.fillRect(cx, cy + ch * 0.6, cw, 8);
    x.fillStyle = '#8a5a3c';
    x.fillRect(cx, cy + ch - 10, cw, 10);
    // the cornice and pendant lamps
    x.fillStyle = '#fff3da';
    x.fillRect(cx, cy, cw, 10);
  };
  const lamp = (lx: number, ly: number) => {
    x.fillStyle = '#b08a4a';
    x.fillRect(lx - 2, ly - 40, 4, 40);
    x.fillStyle = '#ffe9a8';
    x.beginPath();
    x.arc(lx, ly + 8, 16, Math.PI, 0);
    x.fill();
    x.fillStyle = 'rgba(255,233,168,0.35)';
    x.beginPath();
    x.arc(lx, ly + 14, 34, 0, Math.PI * 2);
    x.fill();
  };
  const plant = (px: number, py: number, s = 1) => {
    x.fillStyle = '#e8795d';
    x.fillRect(px - 20 * s, py - 34 * s, 40 * s, 34 * s);
    x.fillStyle = '#4f9d4a';
    for (const [dx, dy, r] of [[0, -62, 26], [-20, -48, 20], [20, -50, 20]]) {
      x.beginPath();
      x.arc(px + dx * s, py + dy * s, r * s, 0, Math.PI * 2);
      x.fill();
    }
  };
  // ---- the reception ----
  {
    const [cx, cy, cw, ch] = CELLS.beach;
    wall(cx, cy, cw, ch);
    for (const f of [0.15, 0.38, 0.62, 0.85]) lamp(cx + cw * f, cy + 44);
    // RECEPCIÓN on a teal board
    x.fillStyle = '#239e9d';
    x.fillRect(cx + cw * 0.3, cy + 30, cw * 0.4, 52);
    x.font = FONT(38);
    x.fillStyle = '#fff3da';
    x.fillText('RECEPCIÓN', cx + cw / 2, cy + 58);
    // the key board: little hooks with keys and coral tags
    x.fillStyle = '#a8763e';
    x.fillRect(cx + cw * 0.36, cy + 96, cw * 0.28, 72);
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 9; c++) {
        x.fillStyle = '#ffc93d';
        x.fillRect(cx + cw * 0.37 + c * 23, cy + 104 + r * 22, 6, 10);
        x.fillStyle = (r + c) % 3 ? '#e8665c' : '#239e9d';
        x.fillRect(cx + cw * 0.37 + c * 23 - 1, cy + 114 + r * 22, 8, 6);
      }
    // three clocks
    [['BAHÍA', 0.14], ['CDMX', 0.24], ['TOKIO', 0.76]].forEach(([n, f], i) => {
      const kx = cx + cw * (f as number), ky = cy + 118;
      x.fillStyle = '#fff3da';
      x.beginPath();
      x.arc(kx, ky, 24, 0, Math.PI * 2);
      x.fill();
      x.strokeStyle = '#8a5a3c';
      x.lineWidth = 4;
      x.stroke();
      x.beginPath();
      x.moveTo(kx, ky);
      x.lineTo(kx + Math.cos(i * 2.1) * 14, ky + Math.sin(i * 2.1) * 14);
      x.moveTo(kx, ky);
      x.lineTo(kx, ky - 18);
      x.stroke();
      x.font = FONT(14);
      x.fillStyle = '#5a3c28';
      x.fillText(n as string, kx, ky + 36);
    });
    // the clerk behind the counter
    const mx = cx + cw * 0.5;
    x.fillStyle = '#239e9d';
    x.fillRect(mx - 30, cy + 168, 60, 50);
    x.fillStyle = '#e0a27a';
    x.beginPath();
    x.arc(mx, cy + 156, 18, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#4a3020';
    x.beginPath();
    x.arc(mx, cy + 150, 18, Math.PI, 0);
    x.fill();
    // the counter
    x.fillStyle = '#e8665c';
    x.fillRect(cx + cw * 0.22, cy + 196, cw * 0.56, ch - 206);
    x.fillStyle = '#c9564d';
    for (let i = 0; i < 8; i++) x.fillRect(cx + cw * 0.22 + (i + 0.5) * ((cw * 0.56) / 8) - 3, cy + 206, 6, ch - 220);
    x.fillStyle = '#fff3da';
    x.fillRect(cx + cw * 0.21, cy + 190, cw * 0.58, 10);
    // the bell and a guest book
    x.fillStyle = '#ffc93d';
    x.beginPath();
    x.arc(cx + cw * 0.6, cy + 190, 10, Math.PI, 0);
    x.fill();
    x.fillStyle = '#fff';
    x.fillRect(cx + cw * 0.4, cy + 184, 30, 6);
    plant(cx + cw * 0.08, cy + ch - 10, 1.2);
    plant(cx + cw * 0.92, cy + ch - 10, 1.2);
  }
  // ---- the lounge ----
  {
    const [cx, cy, cw, ch] = CELLS.sea;
    wall(cx, cy, cw, ch);
    for (const f of [0.12, 0.88]) lamp(cx + cw * f, cy + 44);
    // the glass doors into the lobby (middle)
    const dx = cx + cw * 0.36, dw = cw * 0.28;
    x.fillStyle = '#c9a15c';
    x.fillRect(dx - 8, cy + 70, dw + 16, ch - 80);
    const gl = x.createLinearGradient(dx, cy + 78, dx + dw, cy + ch);
    gl.addColorStop(0, '#bfe9ef');
    gl.addColorStop(1, '#58c2c9');
    x.fillStyle = gl;
    x.fillRect(dx, cy + 78, dw, ch - 88);
    x.fillStyle = '#c9a15c';
    x.fillRect(dx + dw / 2 - 3, cy + 78, 6, ch - 88);
    x.fillStyle = '#ffc93d';
    x.fillRect(dx + dw / 2 - 16, cy + 170, 6, 40);
    x.fillRect(dx + dw / 2 + 10, cy + 170, 6, 40);
    x.fillStyle = 'rgba(255,255,255,0.45)';
    x.beginPath();
    x.moveTo(dx + 14, cy + ch - 20);
    x.lineTo(dx + 44, cy + 90);
    x.lineTo(dx + 60, cy + 90);
    x.lineTo(dx + 30, cy + ch - 20);
    x.fill();
    // HOTEL BRISA over them
    x.font = FONT(34);
    x.fillStyle = '#c9564d';
    x.fillText('HOTEL BRISA', dx + dw / 2, cy + 44);
    // two lifts on the right
    for (const f of [0.7, 0.8]) {
      const lx = cx + cw * f;
      x.fillStyle = '#9aa7ad';
      x.fillRect(lx, cy + 96, 56, ch - 106);
      x.fillStyle = '#c3ced3';
      x.fillRect(lx + 4, cy + 100, 23, ch - 110);
      x.fillRect(lx + 29, cy + 100, 23, ch - 110);
      x.fillStyle = '#ffc93d';
      x.beginPath();
      x.moveTo(lx + 28, cy + 76);
      x.lineTo(lx + 20, cy + 88);
      x.lineTo(lx + 36, cy + 88);
      x.fill();
    }
    // armchairs on a rug, left
    x.fillStyle = '#239e9d';
    x.fillRect(cx + cw * 0.08, cy + ch - 26, cw * 0.24, 16);
    for (const f of [0.1, 0.22]) {
      const ax = cx + cw * f;
      x.fillStyle = '#e8665c';
      x.fillRect(ax, cy + ch - 92, 62, 30);
      x.fillRect(ax - 8, cy + ch - 70, 78, 36);
      x.fillStyle = '#c9564d';
      x.fillRect(ax - 8, cy + ch - 36, 8, 14);
      x.fillRect(ax + 62, cy + ch - 36, 8, 14);
    }
    // a luggage cart on the far right
    const lx = cx + cw * 0.93;
    x.strokeStyle = '#ffc93d';
    x.lineWidth = 5;
    x.strokeRect(lx - 26, cy + ch - 120, 52, 96);
    x.fillStyle = '#5a7fbf';
    x.fillRect(lx - 20, cy + ch - 70, 40, 44);
    x.fillStyle = '#e8795d';
    x.fillRect(lx - 16, cy + ch - 104, 30, 32);
    x.fillStyle = '#333';
    x.beginPath();
    x.arc(lx - 18, cy + ch - 20, 7, 0, Math.PI * 2);
    x.arc(lx + 18, cy + ch - 20, 7, 0, Math.PI * 2);
    x.fill();
    plant(cx + cw * 0.04, cy + ch - 10, 1.1);
  }
}

function signQuad(g: THREE.Object3D, k: Kit, cell: keyof typeof CELLS, w: number, h: number, x: number, y: number, z: number, back = false) {
  const geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv;
  const [cx, cy, cw, ch] = CELLS[cell];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + uv.getX(i) * cw) / 1024, 1 - (cy + ch) / 1024 + (uv.getY(i) * ch) / 1024);
  const m = new THREE.Mesh(geo, signs());
  m.position.copy(new THREE.Vector3(x, y, z).applyMatrix4(k.base));
  m.rotation.y = Math.atan2(k.base.elements[8], k.base.elements[10]) + (back ? Math.PI : 0);
  g.add(m);
}

// ---- pieces -----------------------------------------------------------------------------------------------------------

function planterPalm(b: Builder, k: Kit, x: number, z: number, h: number, rnd: () => number) {
  k.cyl(TERRA, 1.0, 0.8, 0.9, x, 0, z, 12);
  k.cyl(C(0x7a5a3e), 0.92, 0.92, 0.05, x, 0.86, z, 12);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    k.ball(i % 2 ? LEAF : LEAF_D, 0.3, x + Math.cos(a) * 0.75, 1.0, z + Math.sin(a) * 0.75);
    k.ball(PINK[i % 3], 0.24, x + Math.cos(a + 0.3) * 0.85, 1.2 + (i % 2) * 0.15, z + Math.sin(a + 0.3) * 0.85);
  }
  const p = new THREE.Vector3(x, 0.9, z).applyMatrix4(k.base);
  palm(b, p.x, p.y, p.z, h, rnd);
}

/** The whole hotel into a tile: g for the signs, b the kit Builder. pad = its zone rect, f = toward the street. */
export function hotel(g: THREE.Object3D, b: Builder, H: { pad: { x: number; z: number; d: number }; fx: number; fz: number; masses: { loops: P2[][] }[]; door: number; pass: { a: P2; b: P2 } | null; passHw: number }, groundY: (x: number, z: number) => number) {
  let seed = 4711;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const { pad, fx, fz } = H, dx = H.door;
  // the tower's front on the pad's back edge
  const ox = pad.x - fx * (pad.d / 2 + D / 2), oz = pad.z - fz * (pad.d / 2 + D / 2);
  const loops = H.masses.map((m) => m.loops[0]), all = loops.flat();
  const gall = all.map((p) => groundY(p.x, p.z));
  const y0 = Math.max(groundY(ox, oz), ...(gall.length ? gall : [groundY(ox, oz)])) + 0.1;
  const k = new Kit(b, ox, y0, oz, Math.atan2(fx, fz));
  const toLocal = (p: P2) => {
    const dx = p.x - ox, dz = p.z - oz, cy = Math.cos(Math.atan2(fx, fz)), sy = Math.sin(Math.atan2(fx, fz));
    return { x: dx * cy - dz * sy, z: dx * sy + dz * cy };
  };

  // the drive-through (level.ts HOTEL_PASS): local x within [px0, px1], from the tower's front back to pz1
  const HW = H.passHw, px0 = dx - HW, px1 = dx + HW, pz1 = H.pass ? toLocal(H.pass.b).z : 0;
  const onPass = (p: P2) => H.pass !== null && Math.min(Math.abs(toLocal(p).x - px0), Math.abs(toLocal(p).x - px1)) < 0.06;
  // ---- the podium: the rest of the block one floor high (its front skipped behind the lobby) ----
  for (const loop of loops) {
    if (loop.length < 3) continue;
    const gys = loop.map((p) => groundY(p.x, p.z));
    const kw = new Kit(b, 0, 0, 0);
    const top = y0 + LOBBY;
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i], c = loop[(i + 1) % loop.length], la = toLocal(a), lc = toLocal(c);
      const mx = (la.x + lc.x) / 2, mz = (la.z + lc.z) / 2;
      const len = Math.hypot(c.x - a.x, c.z - a.z);
      // (the lobby's front: the edges along the back of the drop-off bay)
      if (Math.abs(mx) < W / 2 - 2 && mz > D / 2 - 1.5 && Math.abs(lc.z - la.z) < 0.5 * len + 0.01) continue;
      if (len < 0.05) continue;
      if (onPass(a) && onPass(c)) continue; // (the drive-through's walls: murals, below)
      const nx = (c.z - a.z) / len, nz = -(c.x - a.x) / len; // (outward: the loop is CCW with the block on its left)
      const q = (y1: number, y2: number, col: THREE.Color, o = 0) =>
        b.quad([[a.x + nx * o, y1, a.z + nz * o], [c.x + nx * o, y1, c.z + nz * o], [c.x + nx * o, y2, c.z + nz * o], [a.x + nx * o, y2, a.z + nz * o]],
          [WHITE_UV, WHITE_UV, WHITE_UV, WHITE_UV], [nx, 0, nz], col);
      const gA = Math.min(gys[i], gys[(i + 1) % loop.length]) - 0.5;
      q(gA, top - 1.2, IVORY);
      q(top - 1.2, top - 0.9, TEAL, 0.02);
      q(top - 0.9, top, IVORY, 0);
      q(top, top + 0.9, IVORY_D, 0); // the garden roof's parapet
      kw.box(CORAL, len + 0.05, 0.22, 0.3, (a.x + c.x) / 2 + nx * 0.1, top + 0.95, (a.z + c.z) / 2 + nz * 0.1, Math.atan2(c.x - a.x, c.z - a.z) + Math.PI / 2);
      // arched windows painted as dark teal panels every ~4 m
      for (let t = 2; t < len - 1.5; t += 4) {
        const px = a.x + (c.x - a.x) * (t / len), pz = a.z + (c.z - a.z) * (t / len);
        kw.box(GLASS, 2.2, 2.6, 0.1, px + nx * 0.03, top - 3.2, pz + nz * 0.03, Math.atan2(c.x - a.x, c.z - a.z) + Math.PI / 2);
        kw.box(IVORY, 2.6, 0.2, 0.25, px + nx * 0.08, top - 4.6, pz + nz * 0.08, Math.atan2(c.x - a.x, c.z - a.z) + Math.PI / 2);
      }
    }
    // the garden roof (the loop, triangulated) at the podium's top
    const shape = loop.map((p) => new THREE.Vector2(p.x, p.z));
    for (const [i0, i1, i2] of THREE.ShapeUtils.triangulateShape(shape, []))
      b.tri([i0, i1, i2].map((i) => [loop[i].x, top + 0.05, loop[i].z]), [WHITE_UV, WHITE_UV, WHITE_UV], [0, 1, 0], GRASS);
  }
  if (loops.length) {
    // the pool behind the tower, a deck round it, loungers and parasols (beside the drive-through's roof)
    // (no further back than the drive-through's far end: with the side street straight, note 25, the block is shallower
    // and the deck stuck out over the sidewalk)
    const pz = H.pass ? Math.max(-D / 2 - 9, pz1 + 6) : -D / 2 - 9;
    k.box(DECK, 22, 0.12, 11, 0, LOBBY + 0.1, pz);
    k.box(POOL, 16, 0.14, 6, 0, LOBBY + 0.14, pz);
    k.box(C(0xdff6fb), 16.4, 0.1, 6.4, 0, LOBBY + 0.1, pz);
    for (let i = 0; i < 5; i++) {
      const lx = -8 + i * 4;
      k.box(C(0xffffff), 0.8, 0.25, 2, lx, LOBBY + 0.35, pz + 4.2, 0, 0.25);
      if (i % 2 === 0) {
        k.cyl(IVORY, 0.04, 0.04, 2.2, lx + 1.8, LOBBY + 0.15, pz + 4.4, 5);
        k.geo(new THREE.ConeGeometry(1.4, 0.5, 8).translate(0, 0.25, 0), [CORAL, TEAL, C(0xffc93d)][(i / 2) % 3], lx + 1.8, LOBBY + 2.3, pz + 4.4);
      }
    }
    // palms on the garden roof, round the pool and along the sides
    for (const [px, pzz, h] of [[-12, pz - 2, 7], [12, pz + 1, 8], [-15, pz + 5, 6.5], [15, pz - 4, 7.5], [0, pz - 5, 6]] as const) {
      const p = new THREE.Vector3(px, LOBBY + 0.1, pzz).applyMatrix4(k.base);
      if (!loops.some((l) => inside(p, l))) continue;
      palm(b, p.x, p.y, p.z, h, rnd);
    }
  }

  // ---- the drop-off bay: paved from the lobby out to the street, a coral kerb line, two yellow bay marks ----
  {
    const z0 = D / 2 - 0.7, z1 = D / 2 + pad.d + 0.3, hx = 13.6;
    const P = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(k.base);
    const n = 6;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 3; j++) {
        const xa = -hx + (2 * hx * i) / n, xb = -hx + (2 * hx * (i + 1)) / n, za = z0 + ((z1 - z0) * j) / 3, zb = z0 + ((z1 - z0) * (j + 1)) / 3;
        const q = [P(xa, za), P(xb, za), P(xb, zb), P(xa, zb)];
        b.quad(q.map((v) => [v.x, groundY(v.x, v.z) + 0.1, v.z]), [WHITE_UV, WHITE_UV, WHITE_UV, WHITE_UV], [0, 1, 0], (i + j) % 2 ? DECK : C(0xf7ead2));
      }
    const yb = groundY(pad.x, pad.z) + 0.13 - y0;
    for (const sx of [-1, 1]) k.box(CORAL, 0.3, 0.12, z1 - z0, sx * hx, yb, (z0 + z1) / 2);
    for (const bx of [dx - 9, dx, dx + 9]) k.box(C(0xffc93d), 0.15, 0.03, 4.5, bx, yb - 0.02, D / 2 + 5);
  }

  // ---- the tower ----
  // lobby: recessed ring, the painted reception behind glass on the front, the entrance doors
  if (!H.pass) {
    k.geo(slab(shapeOf(-0.6, -1), -1.5, LOBBY), IVORY); // (from under the ground: the tower stands on the block's highest point)
    signQuad(g, k, 'lobby', 12, 4.2, dx, 2.2, D / 2 - 0.58);
    k.box(TEAL, 12.4, 0.25, 0.3, dx, 4.45, D / 2 - 0.5);
    k.box(C(0x2f6f73), 4.4, 3.2, 0.12, dx, 1.6, D / 2 - 0.5);
    k.box(IVORY, 0.18, 3.2, 0.2, dx, 1.6, D / 2 - 0.44);
  } else {
    // the lobby's wall round the tower, open where the drive-through crosses it; the reception beside the way in
    const ol = outline(-0.6), cxo = ol.reduce((s2, p) => s2 + p.x, 0) / ol.length;
    for (let i = 0; i < ol.length; i++) {
      const p0 = ol[i], p1 = ol[(i + 1) % ol.length];
      // the piece(s) of this edge outside [px0, px1]
      const pieces: [number, number][] = [];
      const xa = p0.x, xb = p1.x, t0 = (px0 - xa) / (xb - xa || 1e-9), t1 = (px1 - xa) / (xb - xa || 1e-9);
      const lo = Math.min(t0, t1), hi = Math.max(t0, t1);
      if (Math.abs(xb - xa) < 1e-6) { if (xa < px0 || xa > px1) pieces.push([0, 1]); }
      else {
        if (lo > 0) pieces.push([0, Math.min(1, lo)]);
        if (hi < 1) pieces.push([Math.max(0, hi), 1]);
      }
      for (const [ta, tb] of pieces) {
        if (tb - ta < 1e-4) continue;
        let A = { x: xa + (xb - xa) * ta, z: p0.z + (p1.z - p0.z) * ta }, B = { x: xa + (xb - xa) * tb, z: p0.z + (p1.z - p0.z) * tb };
        const l = Math.hypot(B.x - A.x, B.z - A.z) || 1;
        let nx = (B.z - A.z) / l, nz = -(B.x - A.x) / l;
        const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
        if (nx * (mx - cxo) + nz * mz < 0) [A, B, nx, nz] = [B, A, -nx, -nz];
        const W0 = new THREE.Vector3(A.x, 0, A.z).applyMatrix4(k.base), W1 = new THREE.Vector3(B.x, 0, B.z).applyMatrix4(k.base);
        const n = new THREE.Vector3(nx, 0, nz).transformDirection(k.base);
        b.quad([[W0.x, y0 - 1.5, W0.z], [W1.x, y0 - 1.5, W1.z], [W1.x, y0 + LOBBY, W1.z], [W0.x, y0 + LOBBY, W0.z]], [WHITE_UV, WHITE_UV, WHITE_UV, WHITE_UV], [n.x, 0, n.z], IVORY);
      }
    }
    const rx = px1 + 6.5 <= W / 2 - 4 ? px1 + 6.5 : px0 - 6.5;
    signQuad(g, k, 'lobby', 9, 3.6, rx, 2.2, D / 2 - 0.58);
    k.box(TEAL, 9.4, 0.25, 0.3, rx, 4.45, D / 2 - 0.5);
    passage(g, b, k, px0, px1, D / 2, pz1, y0, groundY);
  }
  // floors
  const fg = floorGeo();
  for (let f = 0; f < FLOORS; f++) {
    const y = LOBBY + f * FH;
    for (const p of fg) k.geo(p.geo, p.c, 0, y, 0);
  }
  // bougainvillea spilling over a few balconies
  for (let f = 0; f < FLOORS; f += 3)
    for (const [bx, bz] of [[-W / 2 + 3, D / 2 + BAL - 0.2], [W / 2 - D / 2 + 3, D / 2 + BAL - 1]] as const)
      for (let i = 0; i < 4; i++) k.ball(PINK[(i + f) % 3], 0.35, bx + i * 0.6, LOBBY + f * FH + 0.9 - (i % 2) * 0.3, bz + 0.1, 1, 0.8, 1);
  // the roof: slab, parapet with a teal rail, the lift house, the pergola, planters
  k.geo(slab(shapeOf(0.3), TOP, TOP + 0.5), IVORY);
  k.geo(slab(shapeOf(0.3, 0.05), TOP + 0.5, TOP + 1.5), IVORY);
  k.geo(slab(shapeOf(0.32, 0.18), TOP + 1.5, TOP + 1.65), TEAL);
  k.box(IVORY, 8, 4, 7, 9, TOP + 2.5, -3);
  k.box(TEAL, 8.1, 0.4, 7.1, 9, TOP + 4.3, -3);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) k.box(IVORY, 0.35, 3, 0.35, -15 + i * 4.3, TOP + 2, -6 + j * 6);
  for (let i = 0; i < 4; i++) k.box(IVORY, 13.6, 0.3, 0.4, -8.55, TOP + 3.6, -6 + i * 4);
  for (let i = 0; i < 17; i++) k.box(IVORY_D, 0.2, 0.2, 12.8, -15 + i * 0.8, TOP + 3.85, 0);
  for (let i = 0; i < 6; i++) {
    const px = -16 + i * 4.4;
    k.box(TERRA, 1.8, 0.7, 0.9, px, TOP + 0.85, D / 2 - 0.4);
    k.ball(i % 2 ? LEAF : LEAF_D, 0.6, px, TOP + 1.5, D / 2 - 0.4, 1.4, 0.8, 0.8);
    if (i % 2) k.ball(PINK[i % 3], 0.35, px + 0.4, TOP + 1.8, D / 2 - 0.3);
  }
  // the marquee: a half-round coral canopy over the drop-off, HOTEL on its front
  k.geo(new THREE.CylinderGeometry(7.5, 7.5, 0.9, 20, 1, false, -Math.PI / 2, Math.PI), CORAL, dx, 4.6, D / 2 - 0.6);
  k.geo(new THREE.CylinderGeometry(7.62, 7.62, 0.22, 20, 1, true, -Math.PI / 2, Math.PI), IVORY, dx, 4.2, D / 2 - 0.6);
  k.box(CORAL_D, 6.6, 1.5, 0.3, dx, 5.5, D / 2 + 6.6);
  signQuad(g, k, 'hotel', 6.2, 1.55, dx, 5.5, D / 2 + 6.77);
  // palms in planters with bougainvillea either side of the door
  for (const px of [dx - 7.2, dx + 7.2]) planterPalm(b, k, px, D / 2 - 0.2, 8.5, rnd);
  // the vertical sign: coral blade with an ivory frame, rounded top, BRISA in relief, the emblem on top (both faces)
  {
    const sx = dx + 10.5 <= 8 ? dx + 10.5 : dx - 10.5, sz = D / 2 + BAL + 1.1, y1 = 7, y2 = TOP + 8;
    k.box(IVORY, 5.1, y2 - y1, 1.0, sx, (y1 + y2) / 2, sz - 0.1);
    k.box(CORAL, 4.6, y2 - y1, 1.5, sx, (y1 + y2) / 2, sz);
    // (full discs: their lower halves stay inside the blade)
    k.geo(new THREE.CylinderGeometry(2.55, 2.55, 0.96, 20).rotateX(Math.PI / 2), IVORY, sx, y2, sz - 0.1);
    k.geo(new THREE.CylinderGeometry(2.3, 2.3, 1.46, 20).rotateX(Math.PI / 2), CORAL, sx, y2, sz);
    k.box(CORAL_D, 4.6, 0.6, 1.6, sx, y1 + 0.3, sz);
    signQuad(g, k, 'brisa', 3.6, 30, sx, y1 + 18.5, sz + 0.77);
    signQuad(g, k, 'emblem', 4.0, 4.0, sx, y2 - 0.6, sz + 0.77);
    signQuad(g, k, 'emblem', 4.0, 4.0, sx, y2 - 0.6, sz - 0.77, true);
    // the struts holding it to the balconies
    for (let f = 1; f < FLOORS; f += 2) k.box(IVORY_D, 0.4, 0.4, 1.4, sx, LOBBY + f * FH + 0.6, sz - 1.1);
  }
}

/** The drive-through's dress: the way paved in setts, mural walls (beach / under the sea panels between coral
 *  pilasters), a ceiling with round lamps, a coral portal at both mouths, a yellow line down the middle. Local frame k
 *  (tower), x within [x0, x1], z from z0 (the front) back to z1. */
function passage(g: THREE.Object3D, b: Builder, k: Kit, x0: number, x1: number, z0: number, z1: number, y0: number, groundY: (x: number, z: number) => number) {
  const W2 = x1 - x0, len = z0 - z1, cx = (x0 + x1) / 2, H2 = LOBBY - 0.2;
  const P = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(k.base);
  // the floor: setts in two tones with a terracotta edge, draped on the ground
  const SETT = [C(0xe9d9bd), C(0xdcc8a6)], EDGE = C(0xd9825f);
  const nz = Math.ceil(len / 2.5), nx = 4;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const xa = x0 + (W2 * i) / nx, xb = x0 + (W2 * (i + 1)) / nx, za = z0 + 2 - ((len + 2) * j) / nz, zb = z0 + 2 - ((len + 2) * (j + 1)) / nz;
      const q = [P(xa, za), P(xb, za), P(xb, zb), P(xa, zb)];
      const col = i === 0 || i === nx - 1 ? (j % 2 ? EDGE : C(0xe8987a)) : SETT[(i + j) % 2];
      b.quad(q.map((v) => [v.x, groundY(v.x, v.z) + 0.08, v.z]), [WHITE_UV, WHITE_UV, WHITE_UV, WHITE_UV], [0, 1, 0], col);
    }
  for (let z = z0 - 1; z > z1 + 1; z -= 4) {
    const v = P(cx, z - 1), w = P(cx, z + 1), n = new THREE.Vector3(0.12, 0, 0).transformDirection(k.base).multiplyScalar(0.12);
    b.quad([[v.x - n.x, groundY(v.x, v.z) + 0.1, v.z - n.z], [v.x + n.x, groundY(v.x, v.z) + 0.1, v.z + n.z], [w.x + n.x, groundY(w.x, w.z) + 0.1, w.z + n.z], [w.x - n.x, groundY(w.x, w.z) + 0.1, w.z - n.z]], [WHITE_UV, WHITE_UV, WHITE_UV, WHITE_UV], [0, 1, 0], C(0xffc93d));
  }
  // the ceiling (the tower's first floor covers the front; the podium's roof over the back) + the garden over it
  k.box(IVORY, W2 + 0.4, 0.3, len, cx, H2 + 0.15, (z0 + z1) / 2);
  k.box(GRASS, W2 + 0.6, 0.1, len - 20, cx, LOBBY + 0.1, (z0 - 20 + z1) / 2);
  // lamps down the middle, a teal rail either side of the ceiling
  for (let z = z0 - 3; z > z1 + 2; z -= 6) {
    k.cyl(C(0xfff6c8), 0.55, 0.55, 0.14, cx, H2 - 0.07, z, 10);
    k.cyl(IVORY_D, 0.7, 0.7, 0.08, cx, H2 - 0.01, z, 10);
  }
  for (const sx of [x0 + 0.1, x1 - 0.1]) k.box(TEAL, 0.25, 0.3, len, sx, H2 - 0.25, (z0 + z1) / 2);
  // the walls: panels 12 m long, murals alternating, coral pilasters between, a teal base band
  const quads: THREE.BufferGeometry[] = [];
  const PW = 12, n = Math.max(1, Math.round(len / PW)), pw = len / n;
  for (const side of [-1, 1]) {
    const x = side < 0 ? x0 + 0.03 : x1 - 0.03;
    for (let i = 0; i < n; i++) {
      const zc = z0 - pw * (i + 0.5), cell = (i + (side > 0 ? 1 : 0)) % 2 ? CELLS.sea : CELLS.beach;
      const geo = new THREE.PlaneGeometry(pw - 0.9, H2 - 1.1), uv = geo.attributes.uv;
      const [ccx, ccy, ccw, cch] = cell;
      for (let v = 0; v < uv.count; v++) uv.setXY(v, (ccx + uv.getX(v) * ccw) / 1024, 1 - (ccy + cch) / 1024 + (uv.getY(v) * cch) / 1024);
      geo.rotateY(side < 0 ? Math.PI / 2 : -Math.PI / 2).translate(x, 0.9 + (H2 - 1.1) / 2, zc).applyMatrix4(k.base);
      quads.push(geo);
      k.box(CORAL, 0.5, H2 + 3, 0.6, x - side * 0.2, (H2 - 3) / 2, z0 - pw * i);
    }
    k.box(CORAL, 0.5, H2 + 3, 0.6, x - side * 0.2, (H2 - 3) / 2, z1);
    // (down to 3 m under the tower's floor: the way's ground lies lower than the block's highest point)
    k.box(TEAL, 0.12, 3.9, len, x + side * 0.02, -1.05, (z0 + z1) / 2);
    k.box(IVORY_D, 0.12, 0.2, len, x + side * 0.02, H2 - 0.1, (z0 + z1) / 2);
  }
  // (one mesh for every panel, in world space: the Kit's base carries the tower's floor y0)
  const merged = mergeGeometries(quads);
  if (merged) g.add(new THREE.Mesh(merged, signs()));
  // the mouths: a coral portal frame with a yellow keystone band
  for (const z of [z0 + 0.2, z1]) {
    for (const sx of [x0 - 0.6, x1 + 0.6]) k.box(CORAL, 1.2, LOBBY, 1.0, sx, LOBBY / 2, z);
    k.box(CORAL, W2 + 2.4, 1.0, 1.0, cx, LOBBY - 0.5, z);
    k.box(C(0xffc93d), W2 + 2.6, 0.25, 1.1, cx, LOBBY - 1.05, z);
  }
  // HOTEL over both mouths, facing out (user: the far side said nothing about the hotel)
  signQuad(g, k, 'hotel', 5.2, 1.3, cx, LOBBY + 0.9, z0 + 0.75);
  k.box(TEAL, 5.8, 1.7, 0.3, cx, LOBBY + 0.9, z0 + 0.45);
  // (the far side: on the portal's beam, under the podium's eave that hid a sign up high)
  k.box(TEAL, Math.min(W2 + 1.6, 7.4), 1.3, 0.2, cx, LOBBY - 0.95, z1 - 0.6);
  signQuad(g, k, 'hotel', Math.min(W2 + 0.8, 6.6), 1.2, cx, LOBBY - 0.95, z1 - 0.72, true);
}

function inside(p: { x: number; z: number }, poly: P2[]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++)
    if (poly[i].z > p.z !== poly[j].z > p.z && p.x < ((poly[j].x - poly[i].x) * (p.z - poly[i].z)) / (poly[j].z - poly[i].z) + poly[i].x) c = !c;
  return c;
}
