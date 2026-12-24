// Plaza Marea (World Polish 2026-12-20, user's three pictures + notes): la Plaza Comercial's two long halls dressed as a
// three-level mall you drive through. Inside: shop fronts on three floors (ground 5.5 m, then 4.5 + 4.5), balconies
// with glass rails and hanging plants, escalators, footbridges across the passage, hanging banners, a skylight roof,
// planters and directories. Outside: rounded ends, glass bands between coral columns, teal balcony bands, the PLAZA
// MAREA logo over both entrances with a marquee and palms, a cinema with its vertical sign and posters, a wave mural,
// a department store sign and a loading dock. Budget: every solid piece is baked into the tile's Builder (the kit's
// atlas material, colour per vertex: no new draw calls); the pictures (logo, shop icons, posters, banners) share one
// 1024² canvas atlas (one material). The upper floors are decoration (user: "parcialmente transitable" later): the
// colliders stay the halls' boxes (level.ts).
import * as THREE from 'three';
import { Builder } from './facade-kit.ts';
import { Kit } from './landmarks.ts';
import { palm } from './flora.ts';
import { groundY } from '../sim/level.ts';

const TEAL = 0x2bb3b1, TEAL_D = 0x1f8f8e, CORAL = 0xe8735f, CREAM = 0xfbf1e1, CREAM_D = 0xeadfcb, GLASS = 0x7fc4dc, GLASS_D = 0x4e8fae;
const LEAF = 0x5fb55a, LEAF_D = 0x3f8a3c, VINE = 0x7cc46a;
/** Floor heights over the passage (m): the ground floor's top, the first's, the roof's. */
export const MALL_FLOORS = [5.5, 10, 14.5];
export const MALL_TOP = 16.6;

// ---- the atlas --------------------------------------------------------------------------------------------------

const AT = 1024;
const CELLS = {
  logo: [0, 0, 1024, 192], mural: [0, 192, 1024, 128], cine: [0, 320, 128, 512], dept: [128, 320, 512, 96],
  posterA: [128, 416, 128, 192], posterB: [256, 416, 128, 192], posterC: [384, 416, 128, 192],
  bannerA: [512, 320, 128, 256], bannerB: [640, 320, 128, 256], dir: [768, 320, 128, 256], carga: [128, 608, 512, 96],
  shop0: [0, 832, 256, 96], shop1: [256, 832, 256, 96], shop2: [512, 832, 256, 96], shop3: [768, 832, 256, 96],
  shop4: [0, 928, 256, 96], shop5: [256, 928, 256, 96], shop6: [512, 928, 256, 96], shop7: [768, 928, 256, 96],
  icons: [512, 576, 512, 256], // 4 × 2 icon tiles of 128 px
  waves: [128, 704, 256, 128], // el Túnel's outside: one 40 m stretch of the wall-high wave mural (tiles left-right)
  fish: [384, 704, 128, 64], sun: [384, 768, 64, 64],
} as const;
type Cell = keyof typeof CELLS;
// the shop signs' pictures, drawn (never emoji, user 2026-12-22): dress, bag, coffee, fork + knife, ice cream, game
// pad, shoe, ring, each in a 100 × 100 box: `fill` cream shapes, `cut` strokes in the tile's colour, `line` cream strokes
interface Pict { fill?: string[]; line?: string[]; cut?: string[] }
const ICONS: Pict[] = [
  { fill: ['M38 12h24l-2 16 12 12-6 6 18 42H16l18-42-6-6 12-12z'] },
  { fill: ['M20 36h60l-6 52H26z'], line: ['M36 36v-8a14 14 0 0 1 28 0v8'] },
  { fill: ['M22 38h48v22a22 22 0 0 1-22 22h-4a22 22 0 0 1-22-22z'], line: ['M70 46a10 10 0 0 1 0 20', 'M38 12q7 8 0 16M54 12q7 8 0 16'] },
  { fill: ['M26 12h4v22h4V12h4v22h4V12h4v26a9 9 0 0 1-7 9v41h-10V47a9 9 0 0 1-7-9z', 'M62 12c12 6 14 26 12 38h-4v38H60V12z'] },
  { fill: ['M30 46h40L50 92z', 'M50 12a20 20 0 0 1 20 22a6 6 0 0 1-2 12H32a6 6 0 0 1-2-12A20 20 0 0 1 50 12z'] },
  { fill: ['M30 32h40a18 18 0 0 1 17 25l-6 16a9 9 0 0 1-15 3l-7-8H41l-7 8a9 9 0 0 1-15-3l-6-16a18 18 0 0 1 17-25z'], cut: ['M24 50h14M31 43v14', 'M66 46l0 .1M74 54l0 .1'] },
  { fill: ['M12 46c12 0 18-6 24-16l8 4c6 12 20 16 36 18 7 1 10 6 10 12v10H12z'], cut: ['M12 70h78', 'M40 40l6 6M46 36l6 6'] },
  { fill: ['M50 14l14 14-14 16-14-16z'], line: ['M50 66m-22 0a22 22 0 1 0 44 0a22 22 0 1 0-44 0'] },
];
const ICON_BG = ['#e8735f', '#2bb3b1', '#c98a4b', '#f2a93b', '#f28cb1', '#8a6fd6', '#3f9ad6', '#d6a63f'];
const FONT = (px: number, w = 900) => `${w} ${px}px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif`;

function drawAtlas(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = AT;
  const x = cv.getContext('2d')!;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const C = (k: Cell) => CELLS[k];
  const wave = (cx: number, cy: number, s: number, col: string) => {
    x.strokeStyle = col;
    x.lineWidth = s * 0.16;
    x.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      x.beginPath();
      const y0 = cy + i * s * 0.32;
      x.moveTo(cx - s, y0);
      x.bezierCurveTo(cx - s * 0.5, y0 - s * 0.55, cx - s * 0.1, y0 + s * 0.35, cx + s * 0.35, y0 - s * 0.15);
      x.quadraticCurveTo(cx + s * 0.7, y0 - s * 0.45, cx + s, y0 - s * 0.05);
      x.stroke();
    }
  };
  // the logo: teal-blue glass, a white wave, PLAZA MAREA
  {
    const [cx, cy, cw, ch] = C('logo');
    const g = x.createLinearGradient(0, cy, 0, cy + ch);
    g.addColorStop(0, '#3f8fc0');
    g.addColorStop(1, '#2f6f9f');
    x.fillStyle = g;
    x.fillRect(cx, cy, cw, ch);
    for (let i = 1; i < 8; i++) (x.fillStyle = 'rgba(255,255,255,.12)'), x.fillRect(cx + (i * cw) / 8 - 2, cy, 4, ch);
    wave(cx + cw / 2, cy + ch * 0.27, 70, '#7fe8e0');
    x.fillStyle = '#ffffff';
    x.font = FONT(84);
    x.fillText('PLAZA MAREA', cx + cw / 2, cy + ch * 0.7);
  }
  // the mural: a big curling wave on teal / cream
  {
    const [cx, cy, cw, ch] = C('mural');
    x.fillStyle = '#fbf1e1';
    x.fillRect(cx, cy, cw, ch);
    for (let i = 0; i < 5; i++) {
      x.fillStyle = ['#2bb3b1', '#1f8f8e', '#7fe0dc', '#e8f8f6', '#2bb3b1'][i];
      x.beginPath();
      const ox = cx + i * 210 - 40;
      x.moveTo(ox, cy + ch);
      x.bezierCurveTo(ox + 40, cy + 20, ox + 220, cy - 10, ox + 240, cy + 60);
      x.bezierCurveTo(ox + 200, cy + 40, ox + 170, cy + 70, ox + 190, cy + ch);
      x.fill();
    }
    x.fillStyle = '#f2a93b';
    x.beginPath();
    x.arc(cx + cw - 80, cy + 40, 28, 0, Math.PI * 2);
    x.fill();
  }
  // CINE: a vertical coral sign, cream letters, bulbs round it
  {
    const [cx, cy, cw, ch] = C('cine');
    x.fillStyle = '#e8735f';
    x.beginPath();
    x.roundRect(cx + 6, cy + 6, cw - 12, ch - 12, 50);
    x.fill();
    x.lineWidth = 8;
    x.strokeStyle = '#fbf1e1';
    x.stroke();
    x.fillStyle = '#fbf1e1';
    x.font = FONT(88);
    'CINE'.split('').forEach((l, i) => x.fillText(l, cx + cw / 2, cy + 90 + i * 112));
  }
  const plaque = (k: Cell, bg: string, ink: string, t: string, px: number) => {
    const [cx, cy, cw, ch] = C(k);
    x.fillStyle = bg;
    x.beginPath();
    x.roundRect(cx + 4, cy + 4, cw - 8, ch - 8, 20);
    x.fill();
    x.fillStyle = ink;
    let f = px;
    do x.font = FONT(f);
    while (x.measureText(t).width > cw - 40 && --f > 12);
    x.fillText(t, cx + cw / 2, cy + ch / 2 + 2);
  };
  plaque('dept', '#fbf1e1', '#e8735f', 'LA GRAN TIENDA', 64);
  plaque('carga', '#f2c14e', '#3a3040', 'CARGA Y DESCARGA', 56);
  // posters: a desert hat, a sailboat, palms at sunset
  const poster = (k: Cell, sky: string, ground: string, draw: (px: number, py: number) => void) => {
    const [cx, cy, cw, ch] = C(k);
    x.fillStyle = '#3a3040';
    x.fillRect(cx, cy, cw, ch);
    const g = x.createLinearGradient(0, cy, 0, cy + ch);
    g.addColorStop(0, sky);
    g.addColorStop(1, ground);
    x.fillStyle = g;
    x.fillRect(cx + 8, cy + 8, cw - 16, ch - 16);
    draw(cx + cw / 2, cy + ch / 2);
  };
  poster('posterA', '#f2a93b', '#e8735f', (px, py) => {
    x.fillStyle = '#3a2a2a';
    x.beginPath();
    x.ellipse(px, py + 10, 22, 34, 0, 0, Math.PI * 2);
    x.fill();
    x.fillRect(px - 36, py - 28, 72, 8);
    x.fillRect(px - 16, py - 50, 32, 24);
  });
  poster('posterB', '#7fd0ee', '#2f8fc0', (px, py) => {
    x.fillStyle = '#ffd34d';
    x.beginPath();
    x.arc(px + 20, py - 40, 16, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#fbf1e1';
    x.beginPath();
    x.moveTo(px - 5, py - 30);
    x.lineTo(px - 5, py + 30);
    x.lineTo(px - 40, py + 30);
    x.fill();
    x.fillStyle = '#e8735f';
    x.fillRect(px - 45, py + 32, 70, 10);
  });
  poster('posterC', '#c792ea', '#f28c6b', (px, py) => {
    x.fillStyle = '#2a2a3a';
    x.fillRect(px - 3, py - 20, 6, 70);
    for (let i = 0; i < 6; i++) {
      x.beginPath();
      x.ellipse(px + Math.cos(i) * 20, py - 24 + Math.sin(i) * 6, 26, 7, i, 0, Math.PI * 2);
      x.fill();
    }
  });
  // banners: teal with a wave, coral with a flower
  {
    const [ax, ay, aw, ah] = C('bannerA');
    x.fillStyle = '#2bb3b1';
    x.fillRect(ax + 8, ay, aw - 16, ah - 28);
    x.beginPath();
    x.moveTo(ax + 8, ay + ah - 28);
    x.lineTo(ax + aw / 2, ay + ah);
    x.lineTo(ax + aw - 8, ay + ah - 28);
    x.fill();
    wave(ax + aw / 2, ay + ah * 0.42, 38, '#fbf1e1');
    const [bx, by, bw, bh] = C('bannerB');
    x.fillStyle = '#e8735f';
    x.fillRect(bx + 8, by, bw - 16, bh - 28);
    x.beginPath();
    x.moveTo(bx + 8, by + bh - 28);
    x.lineTo(bx + bw / 2, by + bh);
    x.lineTo(bx + bw - 8, by + bh - 28);
    x.fill();
    x.fillStyle = '#fbf1e1';
    for (let i = 0; i < 5; i++) {
      x.beginPath();
      x.ellipse(bx + bw / 2 + Math.cos((i * Math.PI * 2) / 5) * 18, by + bh * 0.42 + Math.sin((i * Math.PI * 2) / 5) * 18, 15, 10, (i * Math.PI * 2) / 5, 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = '#f2c14e';
    x.beginPath();
    x.arc(bx + bw / 2, by + bh * 0.42, 9, 0, Math.PI * 2);
    x.fill();
  }
  // the directory: a dark board, a map of coloured blocks, a "you are here"
  {
    const [cx, cy, cw, ch] = C('dir');
    x.fillStyle = '#2f3a4a';
    x.fillRect(cx + 4, cy + 4, cw - 8, ch - 8);
    for (let i = 0; i < 10; i++) {
      x.fillStyle = ICON_BG[i % ICON_BG.length];
      x.fillRect(cx + 16 + (i % 2) * 50, cy + 40 + Math.floor(i / 2) * 36, 44, 28);
    }
    x.fillStyle = '#fbf1e1';
    x.font = FONT(20, 800);
    x.fillText('DIRECTORIO', cx + cw / 2, cy + 22);
  }
  // shop fronts: glass with shelves and goods behind, a frame
  for (let i = 0; i < 8; i++) {
    const [cx, cy, cw, ch] = C(`shop${i}` as Cell);
    x.fillStyle = '#bfe6f2';
    x.fillRect(cx, cy, cw, ch);
    x.fillStyle = 'rgba(255,255,255,.35)';
    x.beginPath();
    x.moveTo(cx + 20, cy + ch);
    x.lineTo(cx + 70, cy);
    x.lineTo(cx + 100, cy);
    x.lineTo(cx + 50, cy + ch);
    x.fill();
    const goods = ['#e8735f', '#2bb3b1', '#f2c14e', '#c792ea', '#f28cb1', '#7fcf6e'];
    for (let r = 0; r < 2; r++) {
      x.fillStyle = '#a8c8d4';
      x.fillRect(cx + 10, cy + 40 + r * 32, cw - 20, 4);
      for (let k = 0; k < 7; k++) {
        x.fillStyle = goods[(i + k + r) % goods.length];
        const h = 12 + ((i * 7 + k * 3 + r) % 4) * 3;
        x.fillRect(cx + 18 + k * 32, cy + 40 + r * 32 - h, 18, h);
      }
    }
    if (i % 3 === 0) {
      // mannequins
      x.fillStyle = '#f4f0ea';
      for (const mx of [60, 196]) {
        x.beginPath();
        x.arc(cx + mx, cy + 22, 7, 0, Math.PI * 2);
        x.fill();
        x.fillRect(cx + mx - 9, cy + 30, 18, 40);
      }
    }
    x.lineWidth = 6;
    x.strokeStyle = '#fbf1e1';
    x.strokeRect(cx + 3, cy + 3, cw - 6, ch - 6);
    x.fillStyle = '#fbf1e1';
    x.fillRect(cx + cw / 2 - 2, cy, 4, ch);
  }
  // el Túnel's mural (user's picture 2026-12-20): cream wall, three soft wave bands over the lower half, tiling left-right
  {
    const [cx, cy, cw, ch] = C('waves');
    x.fillStyle = '#efe3cd';
    x.fillRect(cx, cy, cw, ch);
    const band = (col: string, top: number, amp: number, k: number, ph: number) => {
      x.fillStyle = col;
      x.beginPath();
      x.moveTo(cx, cy + ch);
      for (let i = 0; i <= cw; i += 2) x.lineTo(cx + i, cy + ch * (1 - top) + amp * ch * Math.sin((i / cw) * Math.PI * 2 * k + ph));
      x.lineTo(cx + cw, cy + ch);
      x.fill();
    };
    band('#9fd8cf', 0.62, 0.05, 1, 0.6);
    band('#5cbcb6', 0.48, 0.045, 2, 2.2);
    band('#2f9aa0', 0.26, 0.035, 1, 4.1);
  }
  {
    const [cx, cy, cw, ch] = C('fish');
    x.fillStyle = '#ef7a5c';
    x.beginPath();
    x.ellipse(cx + cw * 0.55, cy + ch / 2, cw * 0.3, ch * 0.3, 0, 0, Math.PI * 2);
    x.fill();
    x.beginPath();
    x.moveTo(cx + cw * 0.28, cy + ch / 2);
    x.lineTo(cx + cw * 0.06, cy + ch * 0.18);
    x.lineTo(cx + cw * 0.1, cy + ch / 2);
    x.lineTo(cx + cw * 0.06, cy + ch * 0.82);
    x.fill();
    x.beginPath();
    x.moveTo(cx + cw * 0.45, cy + ch * 0.25);
    x.lineTo(cx + cw * 0.6, cy + ch * 0.06);
    x.lineTo(cx + cw * 0.66, cy + ch * 0.26);
    x.fill();
    x.fillStyle = '#fff';
    x.beginPath();
    x.arc(cx + cw * 0.74, cy + ch * 0.42, 5, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#2a2a3a';
    x.beginPath();
    x.arc(cx + cw * 0.745, cy + ch * 0.42, 2.5, 0, Math.PI * 2);
    x.fill();
  }
  {
    const [cx, cy, cw, ch] = C('sun');
    x.fillStyle = '#f5c84a';
    x.beginPath();
    x.arc(cx + cw / 2, cy + ch / 2, cw / 2 - 3, 0, Math.PI * 2);
    x.fill();
  }
  // icon tiles
  {
    const [cx, cy] = C('icons');
    ICONS.forEach((ic, i) => {
      const tx = cx + (i % 4) * 128, ty = cy + Math.floor(i / 4) * 128;
      x.fillStyle = ICON_BG[i];
      x.beginPath();
      x.roundRect(tx + 6, ty + 6, 116, 116, 22);
      x.fill();
      x.save();
      x.translate(tx + 14, ty + 14);
      x.fillStyle = x.strokeStyle = '#fff6e6';
      x.lineCap = x.lineJoin = 'round';
      for (const d of ic.fill ?? []) x.fill(new Path2D(d));
      x.lineWidth = 8;
      for (const d of ic.line ?? []) x.stroke(new Path2D(d));
      x.strokeStyle = ICON_BG[i];
      x.lineWidth = 6;
      for (const d of ic.cut ?? []) x.stroke(new Path2D(d));
      x.restore();
    });
  }
  return cv;
}

let mat: THREE.MeshStandardMaterial | null = null;
export function mallMat(): THREE.MeshStandardMaterial {
  if (mat) return mat;
  const t = new THREE.CanvasTexture(drawAtlas());
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return (mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, alphaTest: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.18 }));
}

/** A picture: one atlas cell (or a sub-rect of the icon tiles) on a w × h plane at local (x, y, z) of frame m, facing +z
 *  turned by ry. Merged by the tile (all share the one material). */
function pic(g: THREE.Object3D, frame: THREE.Matrix4, k: Cell, w: number, h: number, x: number, y: number, z: number, ry = 0, sub?: [number, number, number, number]) {
  const geo = new THREE.PlaneGeometry(w, h);
  let [cx, cy, cw, ch] = CELLS[k] as readonly number[];
  if (sub) [cx, cy, cw, ch] = [cx + sub[0], cy + sub[1], sub[2], sub[3]];
  const uv = geo.attributes.uv, inset = 1.5 / AT;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, cx / AT + inset + uv.getX(i) * (cw / AT - 2 * inset), 1 - (cy + ch) / AT + inset + uv.getY(i) * (ch / AT - 2 * inset));
  geo.rotateY(ry).translate(x, y, z).applyMatrix4(frame);
  const m = new THREE.Mesh(geo, mallMat());
  m.userData.noHull = true;
  g.add(m);
}
const icon = (i: number): [number, number, number, number] => [(i % 4) * 128, Math.floor(i / 4) * 128, 128, 128];

// ---- one hall, between x0 and x1 of its length -----------------------------------------------------------------

/** off/full (2026-12-21: each hall is two halves either side of the way across): this half's centre along the whole
 *  hall's local x, and the whole hall's length; the features (cinema, mural, dock, escalators) keep their places. */
export interface Hall { x: number; z: number; y: number; w: number; d: number; h: number; yaw: number; off?: number; full?: number }

/** The piece of a hall from x0 to x1 (local, along its length: the view builds it in ~40 m chunks so each lands in its
 *  own tile). y0: the passage's height; local +z faces the passage. */
export function hallChunk(g: THREE.Object3D, b: Builder, H: Hall, y0: number, x0: number, x1: number, passHW: number) {
  const base = H.y, top = y0 + MALL_TOP, L = H.w, D = H.d;
  const k = new Kit(b, H.x, 0, H.z, H.yaw);
  const frame = k.base;
  const front = D / 2, back = -D / 2, R = 7; // R: the rounded outer corners at both ends
  const rnd = mrand(Math.round(H.x * 3 + H.z + x0));
  const isEnd0 = x0 <= -L / 2 + 0.01, isEnd1 = x1 >= L / 2 - 0.01;
  // ---- the body: a box from x0 to x1, its outer corners rounded at the ends (a quarter cylinder; the box stops R short)
  {
    const a = isEnd0 ? x0 + R : x0, c = isEnd1 ? x1 - R : x1;
    k.box(CREAM, c - a, top - base, D, (a + c) / 2, (top + base) / 2, 0);
    for (const [on, sx] of [[isEnd0, -1], [isEnd1, 1]] as const) {
      if (!on) continue;
      const ex = sx * (L / 2 - R);
      // the end: a block from the passage side back to R before the outer face, then the quarter round
      k.box(CREAM, R, top - base, D - R, ex + (sx * R) / 2, (top + base) / 2, R / 2);
      k.geo(new THREE.CylinderGeometry(R, R, top - base, 16, 1, false, sx > 0 ? Math.PI / 2 : Math.PI, Math.PI / 2), CREAM, ex, (top + base) / 2, back + R);
      // the coral column rounding it and the teal bands round the curve
      for (const yy of [y0 + MALL_FLOORS[0] - 0.4, y0 + MALL_FLOORS[1] - 0.4])
        k.geo(new THREE.CylinderGeometry(R + 0.25, R + 0.25, 0.7, 16, 1, true, sx > 0 ? Math.PI / 2 : Math.PI, Math.PI / 2), TEAL, ex, yy, back + R);
      for (const yy of [y0 + 2.6, y0 + 7.6, y0 + 12.2])
        k.geo(new THREE.CylinderGeometry(R + 0.08, R + 0.08, 2.4, 16, 1, true, sx > 0 ? Math.PI / 2 : Math.PI, Math.PI / 2), GLASS_D, ex, yy, back + R);
      k.geo(new THREE.CylinderGeometry(R + 0.35, R + 0.35, 0.9, 16, 1, true, sx > 0 ? Math.PI / 2 : Math.PI, Math.PI / 2), CORAL, ex, top - 0.2, back + R);
      // the end face (toward the plaza at the passage's mouth): glass bands, columns
      const fx = sx * (L / 2) + sx * 0.06;
      for (const yy of [y0 + 2.6, y0 + 7.6, y0 + 12.2]) k.box(GLASS, 0.12, 2.4, D - R - 2, fx, yy, (R - 2) / 2 + 1 - 1, 0);
      for (const zz of [front - 1.2, 0]) k.box(CORAL, 0.9, top - base, 1.2, fx, (top + base) / 2, zz);
    }
  }
  // ---- inside (the passage side, local +z): three floors of shop fronts, balconies, escalators
  const bay = 10;
  const first = Math.ceil((x0 + L / 2) / bay) * bay - L / 2;
  for (let bx = first; bx < x1 - 0.01; bx += bay) {
    const cx = bx + bay / 2;
    if (cx > x1 || cx - bay / 2 < -L / 2 + 0.5 || cx + bay / 2 > L / 2 - 0.5) continue;
    const n = Math.round((bx + L / 2) / bay);
    // pilasters (coral) between the bays
    k.box(CORAL, 0.8, top - y0 - 1, 0.5, bx, y0 + (top - y0 - 1) / 2, front + 0.2);
    for (let f = 0; f < 3; f++) {
      const fy = y0 + [0, MALL_FLOORS[0], MALL_FLOORS[1]][f], fh = f ? 4.5 : 5.5;
      // the shop: a recessed dark back, the glass front picture, a sign band with its icon
      k.box(0x3d4a5c, bay - 1.2, fh - 1.4, 0.2, cx, fy + (fh - 1.4) / 2 + 0.1, front + 0.02);
      const s = (((n * 3 + f * 5 + Math.round(H.z)) % 8) + 8) % 8;
      pic(g, frame, `shop${s}` as Cell, bay - 1.4, fh - 1.9, cx, fy + (fh - 1.9) / 2 + 0.2, front + 0.16);
      k.box(f === 1 ? TEAL : CREAM_D, bay - 1, 0.8, 0.3, cx, fy + fh - 0.95, front + 0.2);
      pic(g, frame, 'icons', 0.75, 0.75, cx - bay / 2 + 1.2, fy + fh - 0.95, front + 0.37, 0, icon((n + f * 3) % 8));
      // a door in the middle of the ground floor's glass
      if (f === 0) k.box(0x2f3a4a, 1.8, 2.6, 0.1, cx + 1.8, fy + 1.3, front + 0.2);
    }
    // ceiling lamps under the balconies
    for (const f of [0, 1]) k.box(0xfff3d0, 0.8, 0.06, 0.8, cx, y0 + MALL_FLOORS[f] - 0.42, front + 1.2);
  }
  // the balconies (floor slabs out over the sidewalk), glass rails on teal posts, hanging plants
  for (const f of [0, 1]) {
    const fy = y0 + MALL_FLOORS[f], out = 2.3;
    k.box(CREAM, x1 - x0, 0.5, out, (x0 + x1) / 2, fy - 0.15, front + out / 2);
    k.box(TEAL, x1 - x0, 0.32, 0.12, (x0 + x1) / 2, fy - 0.15, front + out + 0.04);
    k.box(0xcdeef5, x1 - x0, 0.9, 0.06, (x0 + x1) / 2, fy + 0.6, front + out - 0.1);
    k.box(TEAL_D, x1 - x0, 0.1, 0.14, (x0 + x1) / 2, fy + 1.08, front + out - 0.1);
    for (let px = x0 + 1; px < x1; px += 2.5) k.box(TEAL_D, 0.08, 1, 0.08, px, fy + 0.55, front + out - 0.1);
    for (let px = x0 + 4 + (f * 7) % 9; px < x1 - 2; px += 13 + Math.floor(rnd() * 6)) {
      k.box(0xf4e6cc, 2.2, 0.6, 0.6, px, fy + 1.4, front + out - 0.3); // planter on the rail
      for (let i = 0; i < 6; i++) k.ball(i % 2 ? VINE : LEAF, 0.32, px - 0.9 + (i % 3) * 0.9, fy + 1.4 - Math.floor(i / 3) * 0.6 - rnd() * 0.3, front + out + 0.05, 1, 1.4, 0.7);
      for (let i = 0; i < 4; i++) k.ball(VINE, 0.22, px - 0.6 + i * 0.4, fy + 0.4 - rnd() * 1.1, front + out + 0.1, 0.8, 1.6, 0.6);
    }
  }
  // escalators: one pair every ~90 m, against the facade on the sidewalk side (local x along)
  const Lf = H.full ?? L, off = H.off ?? 0;
  for (const exf of [-Lf / 2 + 55, -Lf / 4, Lf / 4, Lf / 2 - 55]) {
    const ex = exf - off;
    if (ex < -L / 2 + 8 || ex > L / 2 - 8) continue;
    if (ex < x0 || ex >= x1) continue;
    for (const [dir, f0] of [[1, 0], [-1, 1]] as const) {
      const lo = f0 === 0 ? y0 + 0.1 : y0 + MALL_FLOORS[0], hi = f0 === 0 ? y0 + MALL_FLOORS[0] : y0 + MALL_FLOORS[1];
      const run = (hi - lo) * 1.6, sx = ex + dir * 1.5, zz = front + (f0 ? 1.3 : 0.75);
      const ang = Math.atan2(hi - lo, run), len = Math.hypot(run, hi - lo), mx = sx + (dir * run) / 2, my = (lo + hi) / 2;
      k.geo(new THREE.BoxGeometry(len, 0.25, 1.1), 0x3a3a48, mx, my, zz, 0, 0, dir * ang);
      for (const e of [-0.6, 0.6]) {
        k.geo(new THREE.BoxGeometry(len, 0.9, 0.08), 0xcdeef5, mx, my + 0.6, zz + e, 0, 0, dir * ang);
        k.geo(new THREE.BoxGeometry(len + 0.4, 0.1, 0.12), 0x2a2a33, mx, my + 1.08, zz + e, 0, 0, dir * ang);
      }
      for (let i = 0; i < 10; i++) {
        const t = (i + 0.5) / 10;
        k.box(0x8a8fa0, 0.5, 0.06, 1, sx + dir * run * t, lo + (hi - lo) * t + 0.16, zz);
      }
    }
  }
  // directories and planters with a little palm on the ground floor, benches
  for (let px = x0 + 9; px < x1 - 3; px += 31) {
    pic(g, frame, 'dir', 1.2, 2.4, px, y0 + 1.6, front + 0.45);
    k.box(0x2f3a4a, 1.35, 2.6, 0.12, px, y0 + 1.55, front + 0.36);
  }
  // ---- outside (local -z), after the user's picture (2026-12-20): a cream body in 12 m bays between coral columns
  // flush with it; on the ground floor glass shop windows under a deep cream canopy with a teal fascia and downlights;
  // window bands with mullions above; a paved walk at the foot with planters; the cinema's rounded block with its
  // CINE blade and posters, a wave mural, the department store's sign, the loading dock.
  const isCinema = H.yaw === 0; // (the south hall faces the town with the cinema; the north one has the dock)
  const gy = (lx: number, lz: number) => {
    const v = new THREE.Vector3(lx, 0, lz).applyMatrix4(frame);
    return groundY(v.x, v.z);
  };
  const cinX = -Lf * 0.22 - off, muralX = (isCinema ? Lf * 0.18 : Lf * 0.25) - off, dockX = -Lf * 0.3 - off;
  const inCinema = (px: number) => isCinema && Math.abs(px - cinX) < 10;
  const inMural = (px: number) => Math.abs(px - muralX) < 20;
  const inDock = (px: number) => !isCinema && Math.abs(px - dockX) < 14;
  for (let px = x0; px < x1 - 0.01; px += 12) {
    const a = Math.max(px, isEnd0 ? -L / 2 + R : -1e9), c = Math.min(px + 12, x1, isEnd1 ? L / 2 - R : 1e9);
    if (c - a < 0.5) continue;
    const mx = (a + c) / 2, wb = c - a;
    // the walk at the foot (draped per bay) and a planter with agaves mid-bay
    // (2026-12-21: the paved walk went, the boardwalk round the mall is the floor here)
    const fy = gy(mx, back - 2.2);
    if (!inCinema(mx) && !inDock(mx) && wb > 6) {
      k.box(CREAM_D, 3, 0.7, 1.1, mx, fy + 0.5, back - 2.8);
      k.box(0x6b4a33, 2.8, 0.05, 0.9, mx, fy + 0.86, back - 2.8);
      for (let q = 0; q < 3; q++)
        for (let l = 0; l < 5; l++) k.geo(new THREE.ConeGeometry(0.13, 0.9, 4).translate(0, 0.45, 0).rotateZ(0.5).rotateY((l / 5) * Math.PI * 2 + q), LEAF, mx - 0.9 + q * 0.9, fy + 0.85, back - 2.8);
    }
    if (inDock(mx)) {
      // plain wall and roller doors here (the dock adds its own)
    } else if (!inCinema(mx)) {
      // ground floor: shop windows set in, with goods behind (the storefront pictures), a door in every other bay
      k.box(GLASS_D, wb - 1.4, 4, 0.1, mx, y0 + 2.1, back - 0.05);
      pic(g, frame, (`shop${((Math.round(mx / 12) % 8) + 8) % 8}`) as Cell, wb - 1.6, 3.2, mx, y0 + 2.2, back - 0.12, Math.PI);
      for (let m = a + 3; m < c - 1; m += 3) k.box(0xfbf1e1, 0.14, 4, 0.16, m, y0 + 2.1, back - 0.1);
    }
    // the canopy over the ground floor: cream slab with a teal fascia under its lip, downlights
    if (!inCinema(mx)) {
      k.box(CREAM, wb, 0.45, 2.4, mx, y0 + 4.75, back - 1.2);
      k.box(TEAL, wb, 0.5, 0.12, mx, y0 + 4.45, back - 2.36);
      for (let m = a + 2; m < c - 1; m += 4) k.box(0xfff3d0, 0.35, 0.05, 0.35, m, y0 + 4.5, back - 1.6);
    }
    // the upper floors: window bands with mullions, a thin teal line under each
    if (!inMural(mx) && !inCinema(mx)) {
      for (const yy of [y0 + 7.7, y0 + 12.2]) {
        k.box(GLASS, wb - 1.6, 2.5, 0.1, mx, yy, back - 0.05);
        for (let m = a + 3; m < c - 1; m += 3) k.box(0xfbf1e1, 0.14, 2.5, 0.16, m, yy, back - 0.1);
        k.box(CREAM_D, wb - 1.4, 0.18, 0.4, mx, yy - 1.35, back - 0.2); // the sill
      }
    }
    k.box(TEAL, wb, 0.35, 0.2, mx, y0 + MALL_FLOORS[1] - 0.3, back - 0.1);
    if (a === px) k.box(CORAL, 1.1, top - base - 0.4, 0.5, px, (top + base - 0.4) / 2, back - 0.25);
  }
  k.box(CORAL, x1 - x0 - (isEnd0 ? R : 0) - (isEnd1 ? R : 0), 0.9, 1.0, (x0 + (isEnd0 ? R : 0) + x1 - (isEnd1 ? R : 0)) / 2, top - 0.2, back - 0.3);
  // the roof edge inside, a parapet
  k.box(CORAL, x1 - x0, 0.9, 0.8, (x0 + x1) / 2, top - 0.2, front + 0.2);
  // features along the outside
  const feat = (fx: number, fn: () => void) => fx >= x0 && fx < x1 && fn();
  feat(muralX, () => {
    // the wave mural over both upper floors (no windows there)
    pic(g, frame, 'mural', 38, 7.2, muralX, y0 + 9.9, back - 0.08, Math.PI);
  });
  if (isCinema) {
    feat(cinX, () => {
      const fx = cinX, W = 16, Rr = 2.4, dz = 3.2; // the block stands dz out of the wall, rounded at both ends
      const hb = top - base + 1.4;
      k.box(CREAM, W - 2 * Rr, hb, dz, fx, base + hb / 2, back - dz / 2);
      for (const sx of [-1, 1]) k.geo(new THREE.CylinderGeometry(Rr, Rr, hb, 12), CREAM, fx + sx * (W / 2 - Rr), base + hb / 2, back - dz + Rr);
      // its curved marquee: a cream slab (rounded ends) with a teal underside and downlights
      k.box(CREAM, W - 2 * Rr + 0.4, 0.7, 2.2, fx, y0 + 5.2, back - dz - 1);
      for (const sx of [-1, 1]) k.geo(new THREE.CylinderGeometry(Rr + 1.1, Rr + 1.1, 0.7, 14, 1, false, sx > 0 ? 0 : Math.PI, Math.PI), CREAM, fx + sx * (W / 2 - Rr), y0 + 5.2, back - dz + Rr - 0.2);
      k.box(TEAL, W, 0.25, 0.1, fx, y0 + 4.78, back - dz - 2.12);
      for (let i = 0; i < 6; i++) k.box(0xfff3d0, 0.4, 0.05, 0.4, fx - 6 + i * 2.4, y0 + 4.84, back - dz - 1);
      // glass doors under it, with coral jambs
      k.box(GLASS_D, W - 2 * Rr - 1, 4, 0.1, fx, y0 + 2.1, back - dz - 0.06);
      for (let m = -5; m <= 5; m += 2.5) k.box(0xfbf1e1, 0.14, 4, 0.16, fx + m, y0 + 2.1, back - dz - 0.1);
      for (const sx of [-1, 1]) k.box(CORAL, 0.9, 4.6, 0.9, fx + sx * (W / 2 - Rr - 0.4), y0 + 2.3, back - dz - 0.3);
      // the CINE blade: coral, standing out of the left end, above the roof
      const bx = fx - W / 2 + 1.2;
      k.box(CORAL, 0.5, 11, 2.6, bx, y0 + 12, back - dz - 1.2);
      pic(g, frame, 'cine', 2.2, 9.6, bx - 0.27, y0 + 12, back - dz - 1.2, -Math.PI / 2);
      pic(g, frame, 'cine', 2.2, 9.6, bx + 0.27, y0 + 12, back - dz - 1.2, Math.PI / 2);
      // three posters in cream frames
      for (const [i, p] of (['posterA', 'posterB', 'posterC'] as const).entries()) {
        const pxx = fx - 2.4 + i * 3.4;
        k.box(0xf6ead4, 2.9, 4.2, 0.2, pxx, y0 + 10.2, back - dz - 0.1);
        pic(g, frame, p, 2.5, 3.8, pxx, y0 + 10.2, back - dz - 0.22, Math.PI);
      }
      k.box(CORAL, W - 2 * Rr + 0.2, 0.8, 0.6, fx, base + hb - 0.4, back - dz - 0.1); // its cap
    });
    feat(Lf * 0.38 - off, () => pic(g, frame, 'dept', 14, 2.6, Lf * 0.38 - off, y0 + 13.3, back - 0.15, Math.PI));
  } else {
    feat(dockX, () => {
      const fx = dockX;
      // the loading dock: a raised platform, three roller doors, boxes, a yellow-black edge
      k.box(0xd8d2c8, 26, 1.2, 4, fx, y0 + 0.6, back - 2);
      for (let i = 0; i < 26; i += 2) k.box(i % 4 ? 0x2a2a33 : 0xf2c14e, 2, 0.3, 0.1, fx - 12 + i, y0 + 1.05, back - 4.02);
      for (const dx of [-8, 0, 8]) {
        k.box(0x5aa88a, 5.6, 3.4, 0.12, fx + dx, y0 + 2.9, back - 0.1);
        for (let j = 0; j < 6; j++) k.box(0x478a70, 5.6, 0.06, 0.14, fx + dx, y0 + 1.5 + j * 0.55, back - 0.12);
      }
      for (const [bx, bz, s2] of [[-4, -1.5, 1.1], [-3, -1.6, 1], [-3.5, -1.5, 0.9], [5, -2.5, 1.2]] as const) k.box(0xd1a165, s2, s2, s2, fx + bx, y0 + 1.2 + s2 / 2 + (bx === -3.5 ? 1 : 0), back + bz);
      pic(g, frame, 'carga', 10, 1.9, fx, y0 + 6.2, back - 0.14, Math.PI);
    });
  }
}

/** The passage's roof: a skylight (pale glass panes between cream ribs) over the whole length, beams and footbridges
 *  across, hanging banners; and at both mouths the entrance: a glass front with the logo, a marquee, palms. */
export function mallRoof(g: THREE.Object3D, b: Builder, a: { x: number; z: number }, c: { x: number; z: number }, y0: number, hw: number, x0: number, x1: number) {
  const len = Math.hypot(c.x - a.x, c.z - a.z), yaw = Math.atan2(c.x - a.x, c.z - a.z) - Math.PI / 2;
  const mx = (a.x + c.x) / 2, mz = (a.z + c.z) / 2;
  // local x along the passage (from a to c), z across
  const k = new Kit(b, mx, y0, mz, yaw), frame = k.base;
  const top = MALL_TOP, W = hw * 2 + 2;
  const xs0 = -len / 2 + x0, xs1 = -len / 2 + x1;
  // the skylight: glass, ribs every 6 m, two long beams
  k.box(0xbfe6f2, xs1 - xs0, 0.12, W - 2, (xs0 + xs1) / 2, top - 0.6, 0);
  for (const zz of [-W / 2 + 1, W / 2 - 1, 0]) k.box(CREAM, xs1 - xs0, 0.6, 0.5, (xs0 + xs1) / 2, top - 0.45, zz);
  for (let px = Math.ceil(xs0 / 6) * 6; px < xs1; px += 6) k.box(CREAM, 0.4, 0.7, W, px, top - 0.45, 0);
  // footbridges across at the second floor, every ~80 m; banners hung from the ribs
  for (let px = Math.ceil((xs0 + 40) / 80) * 80 - 40; px < xs1; px += 80) {
    const by = MALL_FLOORS[1];
    k.box(CREAM, 4, 0.5, W, px, by - 0.15, 0);
    k.box(TEAL, 4.1, 0.3, W, px, by - 0.35, 0);
    for (const e of [-1.9, 1.9]) {
      k.box(0xcdeef5, 0.06, 0.9, W, px + e, by + 0.6, 0);
      k.box(TEAL_D, 0.14, 0.1, W, px + e, by + 1.08, 0);
    }
  }
  for (let px = Math.ceil(xs0 / 18) * 18 + 9; px < xs1; px += 18) {
    const z = ((px / 18) % 2 ? -1 : 1) * hw * 0.45;
    const kind = (Math.round(px / 18) % 2 ? 'bannerA' : 'bannerB') as Cell;
    pic(g, frame, kind, 1.8, 3.6, px, top - 3.4, z + 0.02, 0);
    pic(g, frame, kind, 1.8, 3.6, px, top - 3.4, z - 0.02, Math.PI);
    k.box(0xd8d0c2, 0.05, 1.6, 0.05, px, top - 1.4, z);
    k.box(TEAL_D, 2, 0.1, 0.1, px, top - 1.6, z);
  }
  // the entrances (at the passage's two ends): a glass front over the mouth with the logo, a marquee, palms
  for (const [sx, ex] of [[-1, -len / 2], [1, len / 2]] as const) {
    if (ex < xs0 - 0.5 || ex > xs1 + 0.5) continue;
    k.box(GLASS_D, 1.2, top + 1.4 - MALL_FLOORS[1] + 0.6, W + 4, ex, (top + 1.4 + MALL_FLOORS[1] - 0.6) / 2, 0);
    k.box(CORAL, 1.6, 0.8, W + 5, ex, top + 1.4, 0);
    pic(g, frame, 'logo', W * 0.92, W * 0.92 * (192 / 1024), ex + sx * 0.62, (top + MALL_FLOORS[1]) / 2 + 0.6, 0, (sx * Math.PI) / 2);
    // the marquee over the way in, its downlights
    k.box(CREAM, 6, 0.5, W + 2, ex + sx * 3, MALL_FLOORS[0] + 1.2, 0);
    k.box(TEAL, 6.1, 0.25, W + 2.1, ex + sx * 3, MALL_FLOORS[0] + 0.85, 0);
    for (let i = 0; i < 5; i++) k.box(0xfff3d0, 0.5, 0.05, 0.5, ex + sx * 3, MALL_FLOORS[0] + 0.7, -W / 2 + 2 + (i * (W - 4)) / 4);
  }
}

/** Palms in planters at the outside corners of both mouths (world points), facing the plaza. */
export function mallPlanters(b: Builder, pts: { x: number; y: number; z: number }[]) {
  for (const p of pts) {
    const k = new Kit(b, p.x, p.y, p.z, 0);
    k.box(CREAM, 3, 1.1, 3, 0, 0.55, 0);
    k.box(CORAL, 3.2, 0.2, 3.2, 0, 1.15, 0);
    for (let i = 0; i < 6; i++) k.ball(i % 2 ? LEAF : LEAF_D, 0.55, Math.cos(i) * 0.9, 1.45, Math.sin(i) * 0.9, 1, 0.7, 1);
    palm(b, p.x, p.y + 1.2, p.z, 7.5, mrand(Math.round(p.x * 7 + p.z)));
  }
}

function mrand(seed: number) {
  let s = Math.abs(seed) % 2147483646 || 7;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

export const MURAL_P = 40; // m of wall one copy of the mural covers

/** A piece of el Túnel's wave mural: wall from arc length s0 to s1 (m), h tall, centred at (x, y, z) facing +z turned
 *  by ry. Split at the mural's period so the atlas never wraps. */
export function muralPiece(g: THREE.Object3D, s0: number, s1: number, h: number, x: number, y: number, z: number, ry: number, tx: number, tz: number) {
  const [, , cw] = CELLS.waves;
  let s = s0;
  while (s < s1 - 1e-3) {
    const e = Math.min(s1, (Math.floor(s / MURAL_P + 1e-6) + 1) * MURAL_P);
    const u0 = (s / MURAL_P) % 1, u1 = u0 + (e - s) / MURAL_P;
    const mid = (s + e) / 2 - (s0 + s1) / 2; // along the wall from the piece's centre
    pic(g, new THREE.Matrix4(), 'waves', e - s + 0.02, h, x + tx * mid, y, z + tz * mid, ry, [u0 * cw, 0, (u1 - u0) * cw, 128]);
    s = e;
  }
}
/** A painted fish (or the sun) on the mural. */
export function muralSticker(g: THREE.Object3D, k: 'fish' | 'sun', w: number, h: number, x: number, y: number, z: number, ry: number) {
  pic(g, new THREE.Matrix4(), k, w, h, x, y, z, ry);
}
