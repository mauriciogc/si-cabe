// The facade kit (stage 3, user 2026-12-20: "fachada modular", tried first on el Malecón): every house of a block
// (cut in town.ts's massPiece) gets a building type and is dressed from a small catalogue of pieces built in code,
// so they follow every map edit: flush pieces from one illustrated atlas (windows, doors, garages, shop fronts, signs,
// awning stripes, railings, all drawn here on a canvas) plus a few 3D pieces where the silhouette changes (cornices,
// awnings, balconies, door frames, sign boards, garden walls, palms, water tanks).
// Rule: if it changes the silhouette it is geometry; if it is only surface detail it is a texture.
// Five materials share the atlas: `kit` (walls: always drawn), `mid` (a house's dress: hidden past MID_FAR), `near` (the
// small 3D bits, cornices' undersides and ends, whole plants: hidden past KIT_NEAR), `far` (the plants' light versions:
// drawn only past KIT_NEAR) and `rail` (cut-out railings, alpha-tested, no ink hull). Everything carries its colour per vertex
// (white = the atlas as drawn), so a tile still merges into a few meshes.
import * as THREE from 'three';
import type { P2 } from '../sim/level.ts';
import { palm as floraPalm, roundTree } from './flora.ts';

export class Builder {
  /** where landmarks' small pieces go (landmarks.ts `Kit`): drawn in `mid`, hidden far off (city LOD) */
  small?: Builder;
  /** plant LOD (flora.ts): with it, a tree goes whole into `near` (hidden past KIT_NEAR) and as a light one into
   *  `far` (drawn only past it); `withLod`/`addBuilt` set it up and draw it */
  lod?: { near: Builder; far: Builder };
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  /** A triangle facing along n (its winding is fixed to match). */
  /** c: one colour, or one per corner (baked ambient occlusion: darker where pieces meet the ground) */
  tri(p: number[][], t: number[][], n: number[], c: THREE.Color | THREE.Color[]) {
    const [a, b, d] = p;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    const order = cx * n[0] + cy * n[1] + cz * n[2] < 0 ? [0, 2, 1] : [0, 1, 2];
    for (const k of order) {
      this.pos.push(...p[k]);
      this.nor.push(...n);
      this.uv.push(...t[k]);
      const ck = Array.isArray(c) ? c[k] : c;
      this.col.push(ck.r, ck.g, ck.b);
    }
  }
  quad(p: number[][], t: number[][], n: number[], c: THREE.Color | THREE.Color[]) {
    const a = Array.isArray(c);
    this.tri([p[0], p[1], p[2]], [t[0], t[1], t[2]], n, a ? [c[0], c[1], c[2]] : c);
    this.tri([p[0], p[2], p[3]], [t[0], t[2], t[3]], n, a ? [c[0], c[2], c[3]] : c);
  }
  geo(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

// ---- the atlas -------------------------------------------------------------------

const A = 1024, C = 128; // atlas size, cell size (8×8 cells)
type Cell = { c: number; r: number; w?: number };
const cells = {
  // windows (row 0)
  win: { c: 0, r: 0 }, shutters: { c: 1, r: 0 }, french: { c: 2, r: 0 }, blind: { c: 3, r: 0 }, small: { c: 4, r: 0 }, flowers: { c: 5, r: 0 },
  // doors and garages (row 1)
  wood: { c: 0, r: 1 }, glass: { c: 1, r: 1 }, double: { c: 2, r: 1 }, teal: { c: 3, r: 1 }, garage: { c: 4, r: 1 }, shutter: { c: 5, r: 1 }, halfShut: { c: 6, r: 1 }, gate: { c: 7, r: 1 },
  // shop fronts (rows 2–3, two cells wide)
  bakery: { c: 0, r: 2, w: 2 }, cafe: { c: 2, r: 2, w: 2 }, pharmacy: { c: 4, r: 2, w: 2 }, grocer: { c: 6, r: 2, w: 2 },
  seafood: { c: 0, r: 3, w: 2 }, icecream: { c: 2, r: 3, w: 2 }, lobby: { c: 4, r: 3, w: 2 }, forRent: { c: 6, r: 3, w: 2 },
  // awning stripes (row 4)
  awnRed: { c: 0, r: 4 }, awnBlue: { c: 1, r: 4 }, awnGreen: { c: 2, r: 4 }, awnOrange: { c: 3, r: 4 }, awnTeal: { c: 4, r: 4 },
  // signs (rows 5–6, two cells wide)
  sBakery: { c: 0, r: 5, w: 2 }, sCafe: { c: 2, r: 5, w: 2 }, sPharmacy: { c: 4, r: 5, w: 2 }, sGrocer: { c: 6, r: 5, w: 2 },
  sSeafood: { c: 0, r: 6, w: 2 }, sIcecream: { c: 2, r: 6, w: 2 }, sHotel: { c: 4, r: 6, w: 2 }, sTacos: { c: 6, r: 6, w: 2 },
  // railings (row 7, cut-out) and the plain white cell every solid colour uses
  railIron: { c: 0, r: 7 }, railWhite: { c: 1, r: 7 }, railGlass: { c: 2, r: 7 }, white: { c: 7, r: 7 },
} satisfies Record<string, Cell>;
type CellName = keyof typeof cells;

/** UV corners of a cell (inset so mipmaps bleed less): [u0, v0, u1, v1]. */
function uvOf(name: CellName): [number, number, number, number] {
  const k: Cell = cells[name];
  const w = k.w ?? 1, pad = 3;
  return [(k.c * C + pad) / A, 1 - ((k.r + 1) * C - pad) / A, ((k.c + w) * C - pad) / A, 1 - (k.r * C + pad) / A];
}
export const WHITE_UV = (() => {
  const [u0, v0, u1, v1] = uvOf('white');
  return [(u0 + u1) / 2, (v0 + v1) / 2];
})();

const NAVY = '#2e3a59', GLASS = '#8ec5e8', GLASS_D = '#6aa6d1', CREAM = '#fff6e4', WOOD = '#9a5b34', WOOD_D = '#6e3d22';

function drawAtlas(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = A;
  const x = cv.getContext('2d')!;
  const at = (name: CellName, f: (w: number, h: number) => void) => {
    const k: Cell = cells[name];
    x.save();
    x.translate(k.c * C, k.r * C);
    x.beginPath();
    x.rect(0, 0, (k.w ?? 1) * C, C);
    x.clip();
    f((k.w ?? 1) * C, C);
    x.restore();
  };
  const rect = (c: string, l: number, t: number, w: number, h: number) => ((x.fillStyle = c), x.fillRect(l, t, w, h));
  const glint = (l: number, t: number, w: number, h: number) => {
    x.fillStyle = 'rgba(255,255,255,0.45)';
    x.beginPath();
    x.moveTo(l + w * 0.2, t + h);
    x.lineTo(l + w * 0.55, t);
    x.lineTo(l + w * 0.72, t);
    x.lineTo(l + w * 0.37, t + h);
    x.fill();
  };
  /** framed glass with a cross bar */
  const pane = (l: number, t: number, w: number, h: number, frame = NAVY, fw = 8) => {
    rect(frame, l, t, w, h);
    rect(GLASS, l + fw, t + fw, w - 2 * fw, h - 2 * fw);
    rect(GLASS_D, l + fw, t + fw, w - 2 * fw, (h - 2 * fw) * 0.18);
    glint(l + fw, t + fw, w - 2 * fw, h - 2 * fw);
  };
  rect('#ffffff', 7 * C, 7 * C, C, C);
  // windows
  at('win', (w, h) => (pane(0, 0, w, h), rect(NAVY, w / 2 - 3, 0, 6, h)));
  at('shutters', (w, h) => {
    pane(30, 0, w - 60, h, '#ffffff', 7);
    for (const l of [0, w - 30]) {
      rect('#3f7fb8', l, 0, 30, h);
      for (let y = 8; y < h; y += 10) rect('#2f6596', l + 4, y, 22, 4);
    }
  });
  at('french', (w, h) => (pane(0, 0, w, h), rect(NAVY, w / 2 - 3, 0, 6, h), rect(NAVY, 0, h * 0.55, w, 5)));
  at('blind', (w, h) => {
    pane(0, 0, w, h);
    for (let y = 8; y < h * 0.55; y += 8) rect(y % 16 ? '#f2e9d8' : '#e2d6bf', 8, y, w - 16, 8);
  });
  at('small', (w, h) => (pane(0, 0, w, h, NAVY, 12), rect(NAVY, 0, h / 2 - 3, w, 6)));
  at('flowers', (w, h) => {
    pane(0, 0, w, h * 0.78);
    rect(WOOD, 0, h * 0.78, w, h * 0.22);
    for (let i = 0; i < 9; i++) {
      x.fillStyle = ['#e2457a', '#ff8fb1', '#f7c948', '#2f9e5b'][i % 4];
      x.beginPath();
      x.arc(8 + i * 14, h * 0.78, 9, 0, Math.PI * 2);
      x.fill();
    }
  });
  // doors and garages
  const door = (body: string, dark: string, knob = true) => (w: number, h: number) => {
    rect(dark, 0, 0, w, h);
    rect(body, 8, 8, w - 16, h - 8);
    rect(dark, 18, 18, w - 36, h * 0.38);
    rect(dark, 18, h * 0.5 + 6, w - 36, h * 0.42);
    rect(body, 22, 22, w - 44, h * 0.38 - 8);
    rect(body, 22, h * 0.5 + 10, w - 44, h * 0.42 - 8);
    if (knob) ((x.fillStyle = '#f2c14e'), x.beginPath(), x.arc(w - 22, h * 0.52, 5, 0, 7), x.fill());
  };
  at('wood', door(WOOD, WOOD_D));
  at('teal', (w, h) => {
    door('#2f7f7a', '#1f5a56')(w, h);
    x.fillStyle = CREAM;
    x.font = '800 22px system-ui, sans-serif';
    x.textAlign = 'center';
    x.fillText(String(10 + Math.floor(Math.random() * 80)), w / 2, 36);
  });
  at('glass', (w, h) => (pane(0, 0, w, h, NAVY, 10), rect(NAVY, w - 26, h * 0.5, 8, 22)));
  at('double', (w, h) => (pane(0, 0, w / 2 + 4, h, NAVY, 9), pane(w / 2 - 4, 0, w / 2 + 4, h, NAVY, 9)));
  at('garage', (w, h) => {
    rect('#1f5a4c', 0, 0, w, h);
    for (let y = 6; y < h; y += 14) rect('#2c7462', 6, y, w - 12, 9);
  });
  const shut = (from: number) => (w: number, h: number) => {
    rect('#3b3550', 0, 0, w, h);
    rect('#6c6478', 10, h - 30, 30, 22); // a glimpse inside
    rect('#e2a64a', 48, h - 38, 22, 30);
    for (let y = 0; y < h * from; y += 7) rect(y % 14 ? '#c9ccd3' : '#aeb2bc', 0, y, w, 7);
    rect('#8d919c', 0, h * from, w, 5);
  };
  at('shutter', shut(1));
  at('halfShut', shut(0.55));
  at('gate', (w, h) => {
    rect('#00000000', 0, 0, w, h);
    for (let l = 6; l < w; l += 16) rect(NAVY, l, 10, 6, h - 10);
    rect(NAVY, 0, 4, w, 10);
    rect(NAVY, 0, h * 0.55, w, 6);
  });
  // shop fronts: glass with an interior behind, a door on the right
  const shop = (back: string, things: (w: number, h: number) => void, frame = NAVY) => (w: number, h: number) => {
    rect(frame, 0, 0, w, h);
    rect(back, 8, 8, w - 64, h - 8);
    x.save();
    x.translate(8, 8);
    things(w - 64, h - 8);
    x.restore();
    rect('rgba(160,210,240,0.35)', 8, 8, w - 64, h - 8);
    glint(8, 8, w - 64, h - 8);
    pane(w - 52, 0, 52, h, frame, 7);
    rect('#f2c14e', w - 44, h * 0.55, 6, 14);
  };
  const shelves = (cols: string[]) => (w: number, h: number) => {
    for (let s = 0; s < 3; s++) {
      const y = 18 + s * 30;
      rect('#7b5a3e', 6, y + 18, w - 12, 4);
      for (let i = 0; i < (w - 16) / 13; i++) rect(cols[(i + s) % cols.length], 10 + i * 13, y + 4, 9, 14);
    }
  };
  at('bakery', shop('#f6d9a8', (w) => {
    for (let s = 0; s < 3; s++) {
      rect('#b07a4a', 6, 36 + s * 28, w - 12, 4);
      for (let i = 0; i < (w - 20) / 22; i++) {
        x.fillStyle = s === 1 ? '#c8763a' : '#e0a25a';
        x.beginPath();
        x.ellipse(18 + i * 22, 30 + s * 28, 9, 6, 0, 0, 7);
        x.fill();
      }
    }
  }));
  at('cafe', shop('#5a3b2e', (w, h) => {
    rect('#8a5a3c', 0, h * 0.62, w, h);
    for (let i = 0; i < 5; i++) {
      x.fillStyle = '#ffd27a';
      x.beginPath();
      x.arc(20 + i * ((w - 30) / 4), 18, 7, 0, 7);
      x.fill();
      rect('#f6efe2', 14 + i * ((w - 30) / 4), h * 0.62 - 12, 12, 12);
    }
  }));
  at('pharmacy', shop('#e8f4ee', (w, h) => {
    shelves(['#ffffff', '#7fc8a9', '#f4a6a6', '#9cc6ee'])(w, h);
    rect('#2f9e5b', w - 40, 8, 30, 10);
    rect('#2f9e5b', w - 30, -2, 10, 30);
  }));
  at('grocer', shop('#fbeecf', shelves(['#e2453c', '#f7c948', '#3f7fb8', '#2f9e5b', '#f08a3c'])));
  at('seafood', shop('#cfe9f2', (w, h) => {
    for (let i = 0; i < 3; i++) {
      const cx = 24 + i * ((w - 40) / 2);
      rect('#ffffff', cx - 16, h * 0.62, 32, 6);
      rect('#d9603b', cx - 3, h * 0.62, 6, h * 0.38);
      x.fillStyle = '#ff8a5c';
      x.beginPath();
      x.arc(cx, h * 0.62 - 8, 6, 0, 7);
      x.fill();
    }
    x.strokeStyle = '#2f6fb8';
    x.lineWidth = 4;
    x.beginPath();
    x.moveTo(4, 14);
    x.quadraticCurveTo(w / 2, 34, w - 4, 14);
    x.stroke();
  }));
  at('icecream', shop('#fde3ef', (w, h) => {
    rect('#ffffff', 0, h * 0.58, w, h);
    for (let i = 0; i < (w - 10) / 18; i++) rect(['#ff8fb1', '#ffe08a', '#9fe0cf', '#c9a0e8'][i % 4], 6 + i * 18, h * 0.58 + 6, 14, 12);
  }));
  at('lobby', shop('#f3e7cf', (w, h) => {
    rect('#b07a4a', w * 0.25, h * 0.55, w * 0.5, h * 0.45);
    rect('#2f7a5a', 6, h * 0.35, 16, h * 0.65);
    x.fillStyle = '#3d9c6a';
    x.beginPath();
    x.arc(14, h * 0.32, 14, 0, 7);
    x.fill();
    rect('#f2c14e', w * 0.45, 10, w * 0.1, 8);
  }, '#5b4a3a'));
  at('forRent', shop('#d8dbe2', (w, h) => {
    rect('#ffffff', w * 0.22, h * 0.25, w * 0.56, h * 0.42);
    x.fillStyle = '#d9603b';
    x.font = '800 22px system-ui, sans-serif';
    x.textAlign = 'center';
    x.fillText('SE RENTA', w / 2, h * 0.47);
    x.font = '700 13px system-ui, sans-serif';
    x.fillText('INFORMES', w / 2, h * 0.6);
  }));
  // awning stripes
  const stripes = (a: string, b: string) => (w: number, h: number) => {
    for (let l = 0; l < w; l += 32) rect(a, l, 0, 16, h), rect(b, l + 16, 0, 16, h);
  };
  at('awnRed', stripes('#e2453c', CREAM));
  at('awnBlue', stripes('#2f6fb8', CREAM));
  at('awnGreen', stripes('#2f7a5a', CREAM));
  at('awnOrange', stripes('#f08a3c', '#ffd66b'));
  at('awnTeal', stripes('#2a9d9a', CREAM));
  // signs
  const sign = (text: string, bg: string, fg: string, edge: string) => (w: number, h: number) => {
    rect(edge, 0, 0, w, h);
    rect(bg, 8, 8, w - 16, h - 16);
    x.fillStyle = fg;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    let size = 54;
    x.font = `900 ${size}px system-ui, sans-serif`;
    while (x.measureText(text).width > w - 36 && size > 20) x.font = `900 ${(size -= 2)}px system-ui, sans-serif`;
    x.fillText(text, w / 2, h / 2 + 3);
  };
  at('sBakery', sign('PANADERÍA', '#fff1d6', '#a8572b', '#a8572b'));
  at('sCafe', sign('CAFÉ', '#3b2a22', '#ffd27a', '#ffd27a'));
  at('sPharmacy', sign('FARMACIA', '#ffffff', '#2f9e5b', '#2f9e5b'));
  at('sGrocer', sign('ABARROTES', '#f7c948', '#c0392b', '#c0392b'));
  at('sSeafood', sign('MARISCOS', '#2f6fb8', '#ffffff', '#ffffff'));
  at('sIcecream', sign('NEVERÍA', '#ff8fb1', '#ffffff', '#ffffff'));
  at('sHotel', sign('HOTEL', NAVY, '#ffd66b', '#ffd66b'));
  at('sTacos', sign('TACOS', '#e2453c', '#ffe08a', '#ffe08a'));
  // railings (transparent between the bars)
  at('railIron', (w, h) => {
    rect(NAVY, 0, 0, w, 12);
    rect(NAVY, 0, h - 10, w, 10);
    for (let l = 4; l < w; l += 14) rect(NAVY, l, 0, 5, h);
  });
  at('railWhite', (w, h) => {
    rect('#fbf8f2', 0, 0, w, 16);
    rect('#fbf8f2', 0, h - 14, w, 14);
    for (let l = 6; l < w; l += 22) rect('#fbf8f2', l, 0, 10, h);
  });
  at('railGlass', (w, h) => (rect('rgba(170,215,240,0.75)', 0, 0, w, h), rect('#dfe6ee', 0, 0, w, 10), glint(0, 10, w, h - 10)));
  return cv;
}

let mats: { kit: THREE.MeshStandardMaterial; near: THREE.MeshStandardMaterial; rail: THREE.MeshStandardMaterial; mid: THREE.MeshStandardMaterial; far: THREE.MeshStandardMaterial } | null = null;
/** Materials of the kit's near-only pieces: town.ts hides their merged meshes past KIT_NEAR. */
export const NEAR_MATS = new Set<THREE.Material>();
export const KIT_NEAR = 150;
/** City LOD (optimization 2026-12-21): a house's dress (windows, cornices, balconies, awnings, signs: everything but
 *  its walls) is drawn in `mid`, which town.ts hides past MID_FAR: ~40 % of a street view's triangles lay past 450 m,
 *  deep in the fog, where a window is 2 px. */
export const MID_MATS = new Set<THREE.Material>();
export const MID_FAR = 480;
/** The light stand-ins (`far`: the plants' light versions, optimization 2026-12-22): town.ts draws them only past
 *  KIT_NEAR, where `near` (the whole plants) is hidden; no ink, no shadow (the sun's box ends well inside 150 m). */
export const FAR_MATS = new Set<THREE.Material>();
export function kitMats() {
  if (mats) return mats;
  const t = new THREE.CanvasTexture(drawAtlas());
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const base = { color: 0xffffff, roughness: 0.85, map: t, vertexColors: true };
  mats = {
    kit: new THREE.MeshStandardMaterial(base),
    near: new THREE.MeshStandardMaterial(base),
    rail: new THREE.MeshStandardMaterial({ ...base, transparent: true, alphaTest: 0.5 }),
    mid: new THREE.MeshStandardMaterial(base),
    far: new THREE.MeshStandardMaterial(base),
  };
  MID_MATS.add(mats.mid);
  FAR_MATS.add(mats.far);
  NEAR_MATS.add(mats.near).add(mats.rail);
  return mats;
}

/** Gives b the plant LOD (see Builder.lod); returns b. */
export function withLod(b: Builder): Builder {
  b.lod = { near: new Builder(), far: new Builder() };
  return b;
}
/** Adds b's geometry to g in `mat`, and its plant LOD's in `near`/`far`. */
export function addBuilt(g: THREE.Object3D, b: Builder, mat: THREE.Material) {
  const km = kitMats();
  for (const [x, m] of [[b, mat], [b.lod?.near, km.near], [b.lod?.far, km.far]] as const) {
    const geo = x?.geo();
    if (geo) g.add(new THREE.Mesh(geo, m));
  }
}

// ---- building types --------------------------------------------------------------

export type Kind = 'vivienda' | 'departamentos' | 'restaurante' | 'local' | 'hotel' | 'jardin';
/** each town's mix (el Malecón: the user's numbers; the others follow the colour sketch: el Centro dense and
 * commercial, los Residenciales houses and gardens, el Pueblo low and mixed, el Mirador a tourist hill) */
const MIXES: Record<number, [Kind, number][]> = {
  0: [['vivienda', 40], ['jardin', 15], ['local', 20], ['restaurante', 15], ['departamentos', 10]],
  1: [['vivienda', 30], ['jardin', 25], ['restaurante', 15], ['hotel', 10], ['departamentos', 15], ['local', 5]],
  2: [['vivienda', 25], ['departamentos', 25], ['restaurante', 15], ['local', 15], ['hotel', 10], ['jardin', 10]],
  3: [['departamentos', 35], ['local', 30], ['restaurante', 15], ['hotel', 10], ['vivienda', 10]],
  4: [['vivienda', 45], ['jardin', 35], ['departamentos', 15], ['local', 5]],
  5: [['departamentos', 30], ['vivienda', 30], ['local', 20], ['restaurante', 10], ['jardin', 10]],
};
const FLOORS_OF: Record<Kind, [number, number]> = { vivienda: [1, 2], departamentos: [3, 4], restaurante: [1, 2], local: [1, 2], hotel: [4, 5], jardin: [1, 2] };
/** each town's wall colours */
const PALETTES: Record<number, number[]> = {
  0: [0xf2c79a, 0xe8a27c, 0xf5e1b8, 0xd9b99b, 0xbfd8a8, 0xf7f1e6, 0xf0b98d, 0xe6cfa8], // el Pueblo: adobe, ochre, sage
  1: [0xf7f1e6, 0xa9d5f5, 0xffffff, 0x9fc9ea, 0xf3e3c3, 0xcfe6f5, 0xffd9a0, 0xe9f2f7], // el Mirador: whites and blues
  2: [0x9fe0cf, 0xffb3a7, 0xffe08a, 0xa9d5f5, 0xd7c3f2, 0xf7f1e6, 0x8fd3c9, 0xffc98f], // el Malecón: pastels
  3: [0xf2c14e, 0xe98a6b, 0x7fb7e6, 0xf7f1e6, 0x9fd8b8, 0xd98fa8, 0xf4a259, 0xc9b6e4], // el Centro: strong colonial
  4: [0xf7f1e6, 0xdfe7ee, 0xcfe8c8, 0xffd8c2, 0xe8e2f2, 0xf5ecd0, 0xd3e4f0, 0xfbe3e3], // los Residenciales: soft
  5: [0xc9b6e4, 0x8fd3c9, 0xf7f1e6, 0xffc4a8, 0xa9c8f0, 0xe7d9b0, 0x9fdcb8, 0xf2b8c6], // el Barrio del Lago
};
export const PALETTE = PALETTES[2];
export const paletteOf = (town: number) => PALETTES[town] ?? PALETTE;
/** Garden houses stand this far back behind their wall. */
export const SETBACK = 3.2;

export function pickKind(r: number, town = 2): Kind {
  const mix = MIXES[town] ?? MIXES[2];
  let s = r * mix.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of mix) if ((s -= w) < 0) return k;
  return 'vivienda';
}
/** floors for a type (el Centro's flats and hotels go one higher) */
export const floorsOf = (k: Kind, r: number, town = 2) => {
  const [a, b0] = FLOORS_OF[k], b = b0 + (town === 3 && (k === 'departamentos' || k === 'hotel') ? 1 : 0);
  return a + Math.floor(r * (b - a + 1));
};

/** A small deterministic random stream from a position (a house keeps its look when other streets change). */
export function seedAt(x: number, z: number): () => number {
  let s = (Math.imul(Math.round(x * 2) | 0, 73856093) ^ Math.imul(Math.round(z * 2) | 0, 19349663)) >>> 0;
  s = (s % 2147483646) + 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// ---- dressing one house --------------------------------------------------------------

export interface KitHouse {
  kind: Kind;
  /** the facade line, in loop order (material on the left: outward = (dz, -dx)) */
  pts: P2[];
  /** for garden houses: the block's edge in front (where the wall goes) */
  front?: P2[];
  /** ground height at each point of pts */
  gy: number[];
  yRef: number;
  gfH: number;
  floors: number;
  floorH: number;
  top: number;
  wall: THREE.Color;
  rr: () => number;
  /** the town (seafood only by the sea) */
  town?: number;
}

const W = new THREE.Color(1, 1, 1);
const BAY = 3.6;

export function kitHouse(h: KitHouse, B: { kit: Builder; near: Builder; rail: Builder; mid?: Builder }) {
  const { pts, gy, yRef, gfH, floors, floorH, top, wall, rr, kind } = h;
  const trim = wall.clone().multiplyScalar(0.72);
  const plinth = wall.clone().lerp(new THREE.Color(0x6b6470), 0.45);
  const light = wall.clone().lerp(W, 0.55);
  const n = pts.length;
  // edges
  const E = [] as { a: P2; b: P2; tx: number; tz: number; nx: number; nz: number; len: number; u0: number }[];
  let len = 0;
  for (let k = 0; k + 1 < n; k++) {
    const a = pts[k], b = pts[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
    if (l < 1e-6) continue;
    const tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
    E.push({ a, b, tx, tz, nx: tz, nz: -tx, len: l, u0: len });
    len += l;
  }
  if (!E.length) return;
  const WU = WHITE_UV;
  const plain = [WU, WU, WU, WU];
  // ---- walls (kit): plinth band, then the wall up to the parapet
  for (let i = 0, k = 0; k + 1 < n; k++) {
    const a = pts[k], b = pts[k + 1];
    if (Math.hypot(b.x - a.x, b.z - a.z) < 1e-6) continue;
    const e = E[i++], nrm = [e.nx, 0, e.nz];
    // (baked occlusion: the plinth darkens toward the ground, the wall's first 1.6 m fade into it)
    const p0 = yRef + 0.45, p1 = yRef + 2.0;
    const pl0 = plinth.clone().multiplyScalar(0.72), w0 = wall.clone().multiplyScalar(0.86);
    B.kit.quad([[a.x, gy[k] - 1, a.z], [b.x, gy[k + 1] - 1, b.z], [b.x, p0, b.z], [a.x, p0, a.z]], plain, nrm, [pl0, pl0, plinth, plinth]);
    B.kit.quad([[a.x, p0, a.z], [b.x, p0, b.z], [b.x, p1, b.z], [a.x, p1, a.z]], plain, nrm, [w0, w0, wall, wall]);
    B.kit.quad([[a.x, p1, a.z], [b.x, p1, b.z], [b.x, top, b.z], [a.x, top, a.z]], plain, nrm, wall);
  }
  /** a point at distance u along the facade, and whether a 'span' around it stays on one straight-ish stretch:
   * an outward (convex) bend up to ~40° is fine (the piece floats a hair in front of the curve; rounded block
   * corners are arcs and were left blank), an inward one only up to ~12° (its ends would sink into the wall) */
  const edgeAt = (u: number) => {
    for (const f of E) if (u <= f.u0 + f.len) return f;
    return E[E.length - 1];
  };
  const at = (u: number, span: number) => {
    const e = edgeAt(u), ea = edgeAt(Math.max(0, u - span / 2)), eb = edgeAt(Math.min(len, u + span / 2));
    const dot = ea.tx * eb.tx + ea.tz * eb.tz, cross = ea.tx * eb.tz - ea.tz * eb.tx;
    // (material on the left: the loop turns left (cross > 0) at a convex corner)
    const ok = u - span / 2 > -0.01 && u + span / 2 < len + 0.01 && (cross >= 0 ? dot > 0.76 : dot > 0.978);
    const s = u - e.u0;
    return { x: e.a.x + e.tx * s, z: e.a.z + e.tz * s, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, ok };
  };
  type At = ReturnType<typeof at>;
  /** a flat piece on the wall: centred on p, width w, from y0 to y1, `off` out from the wall */
  const flat = (b: Builder, p: At, w: number, y0: number, y1: number, off: number, cell: CellName, c = W) => {
    const [u0, v0, u1, v1] = uvOf(cell);
    const ox = p.x + p.nx * off, oz = p.z + p.nz * off, hx = (p.tx * w) / 2, hz = (p.tz * w) / 2;
    // (seen from the front, the viewer's right is -t: u runs that way, or text reads mirrored)
    const t = [[u1, v0], [u0, v0], [u0, v1], [u1, v1]];
    b.quad([[ox - hx, y0, oz - hz], [ox + hx, y0, oz + hz], [ox + hx, y1, oz + hz], [ox - hx, y1, oz - hz]], t, [p.nx, 0, p.nz], c);
  };
  /** a box against the wall: along -w/2..w/2, y0..y1, out o0..o1 (no back face) */
  const box = (b: Builder, p: At, w: number, y0: number, y1: number, o0: number, o1: number, c: THREE.Color, along = 0) => {
    const cx = p.x + p.tx * along, cz = p.z + p.tz * along;
    const P = (s: number, y: number, o: number) => [cx + p.tx * s + p.nx * o, y, cz + p.tz * s + p.nz * o];
    const hw = w / 2;
    b.quad([P(-hw, y0, o1), P(hw, y0, o1), P(hw, y1, o1), P(-hw, y1, o1)], plain, [p.nx, 0, p.nz], c); // front
    b.quad([P(-hw, y1, o0), P(hw, y1, o0), P(hw, y1, o1), P(-hw, y1, o1)], plain, [0, 1, 0], c); // top
    // (kit LOD, optimization 2026-12-22: a cornice's or band's underside and ends go to `near`: past KIT_NEAR the
    // underside is a sliver under a 6° look up and the ends sit inside the next edge's box; 10 → 4 tris out there)
    const d = B.near;
    const under = c.clone().multiplyScalar(0.7); // (undersides stay in shade: balconies, cornices, lintels)
    d.quad([P(-hw, y0, o0), P(hw, y0, o0), P(hw, y0, o1), P(-hw, y0, o1)], plain, [0, -1, 0], under); // bottom
    d.quad([P(-hw, y0, o0), P(-hw, y0, o1), P(-hw, y1, o1), P(-hw, y1, o0)], plain, [-p.tx, 0, -p.tz], c);
    d.quad([P(hw, y0, o0), P(hw, y0, o1), P(hw, y1, o1), P(hw, y1, o0)], plain, [p.tx, 0, p.tz], c);
  };
  // (past the walls everything is the house's dress: drawn in `mid` (hidden far off) when the caller gives one)
  if (B.mid) B = { kit: B.mid, near: B.near, rail: B.rail };
  // ---- cornice on top and a band over the ground floor, edge by edge (silhouette: kit)
  for (const e of E) {
    const p = { x: e.a.x, z: e.a.z, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, ok: true };
    box(B.kit, p, e.len + 0.5, top - 0.32, top + 0.08, -0.05, 0.42, light, e.len / 2);
    if (floors > 1) box(B.kit, p, e.len + 0.2, yRef + gfH - 0.14, yRef + gfH + 0.1, -0.05, 0.16, light, e.len / 2);
  }
  // ---- bays
  const nb = Math.max(1, Math.round(len / BAY)), bw = len / nb;
  const slots = Array.from({ length: nb }, (_, i) => (i + 0.5) * bw);
  const g0 = yRef, g1 = yRef + gfH;
  const winCell: CellName = (['win', 'shutters', 'win', 'flowers', 'shutters'] as const)[Math.floor(rr() * 5)];
  const awn: CellName = (['awnRed', 'awnBlue', 'awnGreen', 'awnOrange', 'awnTeal'] as const)[Math.floor(rr() * 5)];
  const rail: CellName = (['railIron', 'railWhite', 'railGlass', 'railIron'] as const)[Math.floor(rr() * 4)];
  const balD = 0.6 + rr() * 0.6;
  const shops: [CellName, CellName][] = [['bakery', 'sBakery'], ['cafe', 'sCafe'], ['pharmacy', 'sPharmacy'], ['grocer', 'sGrocer'], ['icecream', 'sIcecream'], ['forRent', 'sGrocer']];
  const eats: [CellName, CellName][] =
    (h.town ?? 2) === 2 ? [['seafood', 'sSeafood'], ['cafe', 'sTacos'], ['seafood', 'sTacos'], ['cafe', 'sCafe']] : [['cafe', 'sTacos'], ['cafe', 'sCafe'], ['bakery', 'sTacos'], ['icecream', 'sIcecream']];
  const [front, signC] =
    kind === 'hotel' ? (['lobby', 'sHotel'] as [CellName, CellName]) : kind === 'restaurante' ? eats[Math.floor(rr() * eats.length)] : shops[Math.floor(rr() * shops.length)];
  const doorSlot = Math.floor(rr() * nb);
  // (a house keeps one habit: flower boxes under its windows, or little awnings over them)
  const homey = kind === 'vivienda' || kind === 'jardin' || kind === 'departamentos';
  const pots = homey && rr() < 0.35, hoods = (kind === 'vivienda' || kind === 'jardin') && !pots && rr() < 0.3;
  const win = (p: At, y0: number, w = 1.25, hgt = 1.5) => {
    const cell: CellName = rr() < 0.15 ? 'blind' : winCell;
    flat(B.kit, p, w, y0, y0 + hgt, 0.05, cell);
    box(B.near, p, w + 0.3, y0 - 0.12, y0, 0, 0.16, light); // sill
    box(B.near, p, w + 0.16, y0 + hgt, y0 + hgt + 0.1, 0, 0.08, trim); // lintel
    if (pots && rr() < 0.7) {
      box(B.near, p, w + 0.1, y0 - 0.42, y0 - 0.12, 0.02, 0.3, POT);
      for (let f = 0; f < 4; f++) box(B.near, p, 0.26, y0 - 0.12, y0 + 0.1 + rr() * 0.08, 0.06, 0.26, f % 2 ? LEAF : FLOWERS[Math.floor(rr() * 3)], (f - 1.5) * (w / 4));
    } else if (hoods && y0 - g0 < 2) awning(p, w + 0.4, y0 + hgt + 0.45, 0.55, awn);
  };
  /** a step in front of a door */
  const step = (p: At, w: number) => box(B.near, p, w, g0 - 0.3, g0 + 0.14, 0, 0.4, plinth);
  /** a door with a stone frame standing out of the wall */
  const doorway = (p: At, cell: CellName, w = 1.1, hgt = 2.25) => {
    flat(B.kit, p, w, g0, g0 + hgt, 0.05, cell);
    step(p, w + 0.5);
    box(B.near, p, 0.18, g0, g0 + hgt + 0.2, 0, 0.14, light, -w / 2 - 0.09);
    box(B.near, p, 0.18, g0, g0 + hgt + 0.2, 0, 0.14, light, w / 2 + 0.09);
    box(B.near, p, w + 0.36, g0 + hgt, g0 + hgt + 0.22, 0, 0.16, light);
  };
  const awning = (p: At, w: number, y: number, d: number, cell: CellName) => {
    const [u0, v0, u1, v1] = uvOf(cell);
    const P = (s: number, yy: number, o: number) => [p.x + p.tx * s + p.nx * o, yy, p.z + p.tz * s + p.nz * o];
    const hw = w / 2, drop = d * 0.55, sl = Math.hypot(d, drop);
    const ny = d / sl, no = drop / sl; // the slope's normal: up and out
    const T = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
    B.near.quad([P(-hw, y, 0.05), P(hw, y, 0.05), P(hw, y - drop, d), P(-hw, y - drop, d)], T, [p.nx * no, ny, p.nz * no], W);
    B.near.quad([P(-hw, y, 0.05), P(hw, y, 0.05), P(hw, y - drop, d), P(-hw, y - drop, d)], T, [-p.nx * no, -ny, -p.nz * no], W.clone().multiplyScalar(0.8));
    // valance
    B.near.quad([P(-hw, y - drop, d), P(hw, y - drop, d), P(hw, y - drop - 0.28, d), P(-hw, y - drop - 0.28, d)], T, [p.nx, 0, p.nz], W);
    B.near.quad([P(-hw, y - drop, d), P(hw, y - drop, d), P(hw, y - drop - 0.28, d), P(-hw, y - drop - 0.28, d)], T, [-p.nx, 0, -p.nz], W);
    for (const s of [-hw, hw]) {
      const side = [p.tx * Math.sign(s), 0, p.tz * Math.sign(s)];
      B.near.tri([P(s, y, 0.05), P(s, y - drop, d), P(s, y - drop - 0.28, d)], [T[0], T[1], T[2]], side, W);
    }
  };
  const balcony = (p: At, w: number, y: number) => {
    box(B.near, p, w, y - 0.18, y, 0, balD, light);
    const [u0, v0, u1, v1] = uvOf(rail);
    const P = (s: number, yy: number, o: number) => [p.x + p.tx * s + p.nx * o, yy, p.z + p.tz * s + p.nz * o];
    const hw = w / 2, y1 = y + 1.0;
    const sides: [number[], number[], number[]][] = [
      [P(-hw, y, balD), P(hw, y, balD), [p.nx, 0, p.nz]],
      [P(-hw, y, 0), P(-hw, y, balD), [-p.tx, 0, -p.tz]],
      [P(hw, y, balD), P(hw, y, 0), [p.tx, 0, p.tz]],
    ];
    for (const [a, b, nn] of sides) {
      const ws = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const ur = u0 + (u1 - u0) * Math.min(1, ws / 2.4);
      const q = [a, b, [b[0], y1, b[2]], [a[0], y1, a[2]]];
      const T = [[u0, v0], [ur, v0], [ur, v1], [u0, v1]];
      B.rail.quad(q, T, nn, W);
      B.rail.quad(q, T, nn.map((v) => -v), W);
    }
  };

  // ground floor
  const shopKind = kind === 'local' || kind === 'restaurante' || kind === 'hotel';
  let garageDone = false;
  slots.forEach((u, i) => {
    const p = at(u, bw - 0.3);
    if (!p.ok) return;
    if (shopKind) {
      if (kind === 'hotel' && i === doorSlot) doorway(p, 'double', Math.min(2.2, bw - 0.8), 2.5);
      else {
        // (the shop-front pictures are 2:1: never stretched taller than ~1.6:1)
        const hgt = g1 - 0.75 - (g0 + 0.35), w = Math.min(bw - 0.55, hgt * 2);
        flat(B.kit, p, w, g0 + 0.35, g1 - 0.75, 0.05, front);
        // its frame stands out of the wall: piers either side, a riser under the glass
        box(B.near, p, 0.22, g0, g1 - 0.6, 0, 0.18, trim, -w / 2 - 0.11);
        box(B.near, p, 0.22, g0, g1 - 0.6, 0, 0.18, trim, w / 2 + 0.11);
        box(B.near, p, w, g0 - 0.2, g0 + 0.35, 0, 0.12, plinth);
      }
      if (kind !== 'hotel' || i === doorSlot) awning(p, bw - 0.2, g1 - 0.45, kind === 'hotel' ? 1.6 : 1.25, kind === 'hotel' ? 'awnBlue' : awn);
      return;
    }
    if (kind === 'vivienda' && !garageDone && nb >= 2 && i !== doorSlot && bw > 3) {
      garageDone = true;
      const gw = Math.min(2.9, bw - 0.5);
      flat(B.kit, p, gw, g0, g0 + 2.4, 0.03, rr() < 0.3 ? 'halfShut' : 'garage');
      box(B.near, p, gw + 0.4, g0 + 2.4, g0 + 2.62, 0, 0.18, light);
      return;
    }
    if (i === doorSlot) {
      doorway(p, kind === 'departamentos' ? 'glass' : rr() < 0.5 ? 'wood' : 'teal');
      if (kind === 'departamentos') awning(p, 1.9, g0 + 2.85, 0.9, awn);
      return;
    }
    win(p, g0 + 1.0, 1.25, 1.45);
  });
  // the shop's name: a board over the awnings, and a blade sign for restaurants
  if (shopKind && kind !== 'hotel') {
    const p = at(len / 2, Math.min(len - 0.6, 4.2));
    if (p.ok) {
      const w = Math.min(len - 0.8, 4.2);
      box(B.near, p, w + 0.2, g1 - 0.22, g1 + 0.62, 0, 0.12, trim);
      flat(B.near, p, w, g1 - 0.16, g1 + 0.56, 0.13, signC);
    }
  }
  if (kind === 'restaurante' || (kind === 'local' && rr() < 0.4)) {
    const p = at(Math.min(len - 0.5, 0.6), 0.5);
    if (p.ok) {
      // perpendicular to the wall: the sign's face looks along the street
      const q = { x: p.x + p.nx * 0.75, z: p.z + p.nz * 0.75, tx: -p.nx, tz: -p.nz, nx: p.tx, nz: p.tz, ok: true };
      box(B.near, p, 0.1, g1 + 0.95, g1 + 1.03, 0, 1.4, NAVY_C);
      flat(B.near, q, 1.3, g1 + 0.2, g1 + 0.85, 0.02, signC);
      const r = { ...q, nx: -q.nx, nz: -q.nz, tx: -q.tx, tz: -q.tz }; // (its back face)
      flat(B.near, r, 1.3, g1 + 0.2, g1 + 0.85, 0.02, signC);
    }
  }
  // upper floors
  const balconies = kind === 'hotel' || kind === 'departamentos';
  for (let f = 1; f < floors; f++) {
    const y0 = g1 + (f - 1) * floorH;
    slots.forEach((u, i) => {
      const p = at(u, bw - 0.3);
      if (!p.ok) return;
      if (balconies && (kind === 'hotel' || (i + f) % 2 === 0)) {
        const w = Math.min(bw - 0.5, 2.6);
        flat(B.kit, p, 1.25, y0 + 0.02, y0 + 2.3, 0.03, 'french');
        balcony(p, w, y0 + 0.05);
        return;
      }
      win(p, y0 + 0.85);
    });
  }
  // pilasters between the bays of flats and hotels (from the band over the ground floor to the cornice)
  if ((kind === 'departamentos' || kind === 'hotel') && floors > 2) {
    for (let i = 1; i < nb; i++) {
      const p = at(i * bw, 0.5);
      if (p.ok) box(B.near, p, 0.36, g1 + 0.1, top - 0.32, 0, 0.1, light);
    }
  }
  // a drainpipe down one end of taller houses
  if (floors >= 2 && rr() < 0.6) {
    const u = rr() < 0.5 ? 0.25 : len - 0.25, p = at(u, 0.3);
    if (p.ok) {
      box(B.near, p, 0.12, g0, top - 0.3, 0.04, 0.16, PIPE);
      box(B.near, p, 0.22, top - 0.45, top - 0.3, 0.02, 0.24, PIPE);
    }
  }
  // roof clutter: air-conditioning units on flats, shops and hotels
  if ((kind === 'departamentos' || kind === 'local' || kind === 'hotel' || kind === 'restaurante') && rr() < 0.7) {
    const n = 1 + Math.floor(rr() * 3);
    for (let k = 0; k < n; k++) {
      const p = at(len * (0.15 + rr() * 0.7), 1);
      const back = 1.4 + rr() * 2;
      const q = { ...p, x: p.x - p.nx * back, z: p.z - p.nz * back };
      box(B.near, q, 0.9, top, top + 0.65, -0.35, 0.35, AC);
      box(B.near, q, 0.5, top + 0.65, top + 0.7, -0.25, 0.25, AC_D);
    }
  }
  // the hotel's name on the roof
  if (kind === 'hotel') {
    const p = at(len / 2, 4);
    if (p.ok) {
      box(B.near, p, 4.6, top, top + 1.5, -0.6, -0.4, NAVY_C);
      flat(B.near, p, 4.4, top + 0.1, top + 1.45, -0.38, 'sHotel');
    }
  }
  // a water tank on some roofs (a dark hexagonal drum)
  if ((kind === 'vivienda' || kind === 'jardin' || kind === 'departamentos') && rr() < 0.55) {
    const p = at(len * (0.25 + rr() * 0.5), 1);
    const cx = p.x - p.nx * 2.4, cz = p.z - p.nz * 2.4, r = 0.55, y0 = top - 0.6, y1 = y0 + 1.1;
    for (let s = 0; s < 6; s++) {
      const a0 = (s / 6) * Math.PI * 2, a1 = ((s + 1) / 6) * Math.PI * 2, am = (a0 + a1) / 2;
      const P0 = [cx + Math.cos(a0) * r, 0, cz + Math.sin(a0) * r], P1 = [cx + Math.cos(a1) * r, 0, cz + Math.sin(a1) * r];
      B.near.quad([[P0[0], y0, P0[2]], [P1[0], y0, P1[2]], [P1[0], y1, P1[2]], [P0[0], y1, P0[2]]], plain, [Math.cos(am), 0, Math.sin(am)], TANK);
      B.near.tri([[cx, y1 + 0.12, cz], [P0[0], y1, P0[2]], [P1[0], y1, P1[2]]], [WU, WU, WU], [0, 1, 0], TANK);
    }
  }
  // garden houses: the yard, a low wall with a gate, bushes with flowers, maybe a palm
  if (h.front) {
    const F = h.front;
    for (let k = 0; k + 1 < F.length; k++) {
      const a = F[k], b = F[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l < 1e-6) continue;
      const p = { x: a.x, z: a.z, tx: (b.x - a.x) / l, tz: (b.z - a.z) / l, nx: (b.z - a.z) / l, nz: -(b.x - a.x) / l, ok: true };
      const y = Math.min(gy[Math.min(k, gy.length - 1)], gy[Math.min(k + 1, gy.length - 1)]);
      box(B.kit, p, l + 0.3, y - 0.5, yRef + 1.25, -0.3, 0, light, l / 2);
      box(B.kit, p, l + 0.4, yRef + 1.25, yRef + 1.4, -0.36, 0.06, trim, l / 2);
      // the yard between the wall and the house
      const k2 = Math.min(k + 1, pts.length - 1), pa = pts[Math.min(k, pts.length - 1)], pb = pts[k2];
      B.kit.quad([[a.x, yRef + 0.04, a.z], [b.x, yRef + 0.04, b.z], [pb.x, yRef + 0.04, pb.z], [pa.x, yRef + 0.04, pa.z]], plain, [0, 1, 0], LAWN);
    }
    // gate, bushes, a palm: along the longest front edge
    let best = 0, bi = 0;
    for (let k = 0; k + 1 < F.length; k++) {
      const l = Math.hypot(F[k + 1].x - F[k].x, F[k + 1].z - F[k].z);
      if (l > best) (best = l), (bi = k);
    }
    const a = F[bi], b = F[bi + 1];
    if (best > 3) {
      const tx = (b.x - a.x) / best, tz = (b.z - a.z) / best;
      const p = { x: a.x + tx * best * 0.5, z: a.z + tz * best * 0.5, tx, tz, nx: tz, nz: -tx, ok: true };
      flat(B.rail, p, 1.6, yRef, yRef + 1.55, 0.04, 'gate');
      flat(B.rail, { ...p, nx: -p.nx, nz: -p.nz, tx: -p.tx, tz: -p.tz }, 1.6, yRef, yRef + 1.55, -0.04, 'gate');
      for (const s of [-0.32, 0.3]) {
        const q = { ...p, x: a.x + tx * best * (0.5 + s), z: a.z + tz * best * (0.5 + s) };
        const bx = q.x - q.nx * 1.0, bz = q.z - q.nz * 1.0;
        blob(B.near, bx, yRef, bz, 0.95, BUSH);
        for (let f = 0; f < 4; f++) blob(B.near, bx + (rr() - 0.5) * 1.2, yRef + 1.2 + rr() * 0.4, bz + (rr() - 0.5) * 1.2, 0.28, FLOWERS[f % FLOWERS.length]);
      }
      // (palms only by the sea, in el Malecón; elsewhere the round trees, green or now and then a jacaranda: ~380
      // triangles against a palm's ~520, user 2026-12-20 "reducir las palmeras")
      if (rr() < 0.7) {
        const tx2 = p.x - p.nx * 1.6 + tx * best * 0.38, tz2 = p.z - p.nz * 1.6 + tz * best * 0.38;
        if ((h.town ?? 2) === 2) floraPalm(B.kit, tx2, yRef, tz2, 6.5 + rr() * 2.5, rr);
        else roundTree(B.kit, tx2, yRef, tz2, 0.85 + rr() * 0.3, rr, rr() < 0.25 ? JACA_GARDEN : undefined);
      }
    }
  }
}

const NAVY_C = new THREE.Color(NAVY);
const JACA_GARDEN = new THREE.Color(0xb48be0);
const TANK = new THREE.Color(0x34343c);
const LAWN = new THREE.Color(0x9fd27a);
const BUSH = new THREE.Color(0x4f9a4f);
const FLOWERS = [new THREE.Color(0xe2457a), new THREE.Color(0xff8fb1), new THREE.Color(0xf7c948)];
const POT = new THREE.Color(0xc8673f);
const LEAF = new THREE.Color(0x4f9a4f);
const PIPE = new THREE.Color(0x8a8a96);
const AC = new THREE.Color(0xdedfe6);
const AC_D = new THREE.Color(0x8a8f9e);

/** a low-poly round bush (an octahedron squashed a little) */
function blob(b: Builder, x: number, y: number, z: number, r: number, c: THREE.Color) {
  const WU = WHITE_UV;
  const top = [x, y + r * 1.6, z], bot = [x, y, z];
  const ring = [0, 1, 2, 3, 4, 5].map((i) => [x + Math.cos((i / 6) * Math.PI * 2) * r, y + r * 0.8, z + Math.sin((i / 6) * Math.PI * 2) * r]);
  for (let i = 0; i < 6; i++) {
    const p = ring[i], q = ring[(i + 1) % 6], mx = (p[0] + q[0]) / 2 - x, mz = (p[2] + q[2]) / 2 - z, l = Math.hypot(mx, mz) || 1;
    b.tri([top, p, q], [WU, WU, WU], [mx / l * 0.7, 0.7, mz / l * 0.7], c);
    b.tri([bot, p, q], [WU, WU, WU], [mx / l * 0.7, -0.7, mz / l * 0.7], c);
  }
}

/** A house's side wall (from its front corner `a` back to `i`, facing `along`): where a lower neighbour leaves it in
 * view it would be a blank slab, so the upper floors get a window per bay (hidden ones sit inside the neighbour). */
export function kitEndWall(b: Builder, a: P2, i: P2, along: number[], yRef: number, gfH: number, floors: number, floorH: number, rr: () => number) {
  const L = Math.hypot(i.x - a.x, i.z - a.z);
  if (L < 3.5 || floors < 2) return;
  const tx = (i.x - a.x) / L, tz = (i.z - a.z) / L;
  // keep the pieces' right-hand side consistent with the wall's normal
  const flip = tx * along[2] - tz * along[0] < 0 ? -1 : 1;
  const nb = Math.max(1, Math.floor(L / 3.4)), bw = L / nb;
  const cell: CellName = rr() < 0.5 ? 'small' : 'win';
  const [u0, v0, u1, v1] = uvOf(cell);
  for (let f = 1; f < floors; f++) {
    const y0 = yRef + gfH + (f - 1) * floorH + 0.9, y1 = y0 + 1.3;
    for (let s = 0; s < nb; s++) {
      if (rr() < 0.25) continue;
      const m = (s + 0.5) * bw, hw = 0.55;
      const cx = a.x + tx * m + along[0] * 0.03, cz = a.z + tz * m + along[2] * 0.03;
      const p0 = [cx - tx * hw * flip, 0, cz - tz * hw * flip], p1 = [cx + tx * hw * flip, 0, cz + tz * hw * flip];
      b.quad([[p0[0], y0, p0[2]], [p1[0], y0, p1[2]], [p1[0], y1, p1[2]], [p0[0], y1, p0[2]]], [[u1, v0], [u0, v0], [u0, v1], [u1, v1]], along, W);
    }
  }
}
