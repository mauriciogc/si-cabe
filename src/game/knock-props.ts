// The knockable dress (2026-12-21, user: "choca y no se mueven"; their plan: only a few models, reused everywhere and
// drawn instanced so it weighs less than the varied baked pieces): a street cart under a parasol, a table with stools
// under a parasol, a planter pot with a shrub and flowers, a cooler. Each model = a few parts, one InstancedMesh per
// part in view.ts; a part either has its own colour or takes one from its palette by the prop's `tint` (per-instance
// colour). Built life size × S, centred on the prop's collider (level.ts PROP_SIZE: the sizes there are the drawn ones).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PROP_SIZE } from '../sim/level.ts';

const S = 1.35;
export interface KnockPart { geo: THREE.BufferGeometry; color: number; palette?: number[]; shift?: number }

const CREAM = 0xfff3da, STEEL = 0x3d4a55, TERRA = 0xe8795d, LEAF = 0x5fb55a;
const BODIES = [0xfff3da, 0x8dd3f0, 0xffb3c7, 0xd8c4f2, 0xffe08a, 0xbfe8c4];
const BRIGHT = [0xe9574e, 0x239e9d, 0xffc93d, 0xc792ea, 0xff86b8, 0x5fb5ff, 0x8bd450];
const FLOWERS = [0xff7aa8, 0xffd34d, 0xff9a5a, 0xf2f2ff, 0xc792ea, 0xff5d6c];

/** Pieces → one geometry (non-indexed), scaled × S and dropped by the collider's half height. */
function part(pieces: THREE.BufferGeometry[], halfH: number): THREE.BufferGeometry {
  const g = mergeGeometries(pieces.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => {
    for (const k of Object.keys(p.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') p.deleteAttribute(k);
    return p;
  }))!;
  return g.scale(S, S, S).translate(0, -halfH, 0);
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0) =>
  new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).translate(x, y, z);
const cyl = (rt: number, rb: number, h: number, x: number, y: number, z: number, seg = 8) =>
  new THREE.CylinderGeometry(rt, rb, h, seg).translate(x, y + h / 2, z);

export function knockParts(): Record<'cart' | 'table' | 'pot' | 'cooler' | 'lounger' | 'parasol', KnockPart[]> {
  // a cart: its long side along x, wheels either end, handles at the back (-z), a parasol over one end, a steel pot
  const ch = PROP_SIZE.cart.h / 2;
  const cart: KnockPart[] = [
    { geo: part([box(1.9, 0.75, 0.95, 0, 0.75, 0)], ch), color: CREAM, palette: BODIES },
    { geo: part([box(1.92, 0.16, 0.97, 0, 0.72, 0), box(1.95, 0.06, 1.0, 0, 1.15, 0)], ch), color: CREAM, palette: BRIGHT, shift: 2 },
    {
      geo: part([
        ...[-0.8, 0.8].flatMap((x) => [new THREE.TorusGeometry(0.32, 0.07, 5, 12).rotateY(Math.PI / 2).translate(x, 0.36, 0), cyl(0.05, 0.05, 0.36, x, 0.18, 0, 6)]),
        box(0.06, 0.06, 0.6, -0.7, 1.0, -0.62, 0.4), box(0.06, 0.06, 0.6, 0.7, 1.0, -0.62, 0.4),
        cyl(0.3, 0.26, 0.5, -0.45, 1.18, 0, 10),
      ], ch), color: STEEL,
    },
    { geo: part([cyl(0.035, 0.035, 2.2, 0.85, 1.15, -0.35, 6), new THREE.CylinderGeometry(1.41, 1.41, 0.16, 8, 1, true).translate(0.85, 3.02, -0.35)], ch), color: CREAM },
    { geo: part([new THREE.ConeGeometry(1.4, 0.6, 8).translate(0.85, 3.35, -0.35)], ch), color: CREAM, palette: BRIGHT },
  ];
  // a table with three stools under a parasol
  const th = PROP_SIZE.table.h / 2;
  const stools = [0, 1, 2].map((i) => (i / 3) * Math.PI * 2 + 0.4);
  const table: KnockPart[] = [
    { geo: part([cyl(0.05, 0.08, 0.72, 0, 0, 0, 6), ...stools.map((a) => cyl(0.04, 0.05, 0.42, Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95, 5))], th), color: STEEL },
    { geo: part([cyl(0.55, 0.55, 0.06, 0, 0.72, 0, 12), cyl(0.03, 0.03, 2.3, 0, 0.78, 0, 5), new THREE.CylinderGeometry(1.46, 1.46, 0.14, 8, 1, true).translate(0, 2.48, 0)], th), color: CREAM },
    { geo: part([...stools.map((a) => cyl(0.2, 0.2, 0.07, Math.cos(a) * 0.95, 0.42, Math.sin(a) * 0.95, 8)), new THREE.ConeGeometry(1.45, 0.55, 8).translate(0, 2.77, 0)], th), color: CREAM, palette: BRIGHT },
  ];
  // a terracotta pot: a round shrub, a ring of flowers
  const ph = PROP_SIZE.pot.h / 2 / S; // (the pot's rim is at ~0.7 life size: centre it on the pot, the shrub sits above)
  const pot: KnockPart[] = [
    { geo: part([cyl(0.72, 0.58, 0.68, 0, 0, 0, 10), cyl(0.78, 0.78, 0.1, 0, 0.62, 0, 10)], ph * S), color: TERRA },
    { geo: part([new THREE.IcosahedronGeometry(0.5, 0).scale(1, 0.9, 1).translate(0, 1.05, 0), ...[0, 1, 2, 3, 4, 5, 6].map((i) => new THREE.IcosahedronGeometry(0.24, 0).translate(Math.cos((i / 7) * Math.PI * 2) * 0.5, 0.82, Math.sin((i / 7) * Math.PI * 2) * 0.5))], ph * S), color: LEAF },
    { geo: part([0, 1, 2, 3, 4, 5, 6].map((i) => new THREE.IcosahedronGeometry(0.15, 0).translate(Math.cos((i / 7) * Math.PI * 2 + 0.3) * 0.56, 1.05 + (i % 3) * 0.08, Math.sin((i / 7) * Math.PI * 2 + 0.3) * 0.56)), ph * S), color: CREAM, palette: FLOWERS },
  ];
  // a cooler (life size: it's small already)
  const cw = PROP_SIZE.cooler.w / S, chh = PROP_SIZE.cooler.h / S, cd = PROP_SIZE.cooler.d / S;
  const cooler: KnockPart[] = [
    { geo: part([box(cw, chh * 0.8, cd, 0, chh * 0.4, 0)], (chh / 2) * S), color: CREAM, palette: [0x239e9d, 0xe9574e, 0x2f6fa8, 0xffc93d] },
    { geo: part([box(cw + 0.04, chh * 0.2, cd + 0.04, 0, chh * 0.9, 0), box(cw * 0.5, 0.05, 0.05, 0, chh + 0.04, 0)], (chh / 2) * S), color: CREAM },
  ];
  // Playa La Siesta (2026-12-22): a wood lounger, its back raised at -z, a striped pad (the stripes: the palette part)
  const lh = PROP_SIZE.lounger.h / 2, L = PROP_SIZE.lounger.d / S, Wd = PROP_SIZE.lounger.w / S;
  const tilt = -0.75, backZ = -L / 2 + 0.35;
  const frame = [
    box(Wd, 0.06, L * 0.68, 0, 0.3, L * 0.16), box(Wd, 0.06, 0.75, 0, 0.55, backZ, tilt),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => box(0.06, 0.3, 0.06, (sx * Wd) / 2 - sx * 0.05, 0.15, sz * (L / 2 - 0.12)))),
  ];
  const stripes = (z0: number, z1: number, y: number, n: number, rx = 0, pivotZ = 0, pivotY = 0) =>
    Array.from({ length: n }, (_, i) => {
      const g = new THREE.BoxGeometry(Wd * 0.92, 0.05, (z1 - z0) / n / 2);
      if (rx) g.translate(0, 0, z0 + ((i + 0.25) * (z1 - z0)) / n - pivotZ).rotateX(rx).translate(0, pivotY, pivotZ);
      else g.translate(0, y, z0 + ((i + 0.25) * (z1 - z0)) / n);
      return g;
    });
  const padBase = [box(Wd * 0.9, 0.05, L * 0.66, 0, 0.35, L * 0.16), box(Wd * 0.9, 0.05, 0.72, 0, 0.6, backZ, tilt)];
  const padStripes = [...stripes(L * 0.16 - L * 0.33, L * 0.16 + L * 0.33, 0.37, 5), ...stripes(backZ - 0.36, backZ + 0.36, 0, 2, tilt, backZ, 0.62)];
  const lounger: KnockPart[] = [
    { geo: part(frame, lh), color: 0xb5794a },
    { geo: part(padBase, lh), color: 0xfff6e6 },
    { geo: part(padStripes, lh), color: 0xffffff, palette: [0x2bb3b1, 0xe9574e, 0xffc93d, 0x8dd3f0, 0xff86b8, 0x5fb55a] },
  ];
  // a beach parasol stuck in the sand: a pole, a pastel canopy in eight panels (alternate ones white), a little top
  const PH = PROP_SIZE.parasol.h / S, ph2 = PROP_SIZE.parasol.h / 2;
  const canopy = (odd: boolean) => {
    const g: THREE.BufferGeometry[] = [];
    for (let i = odd ? 1 : 0; i < 8; i += 2) g.push(new THREE.ConeGeometry(1.35, 0.45, 8, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4).translate(0, PH - 0.1, 0));
    return g;
  };
  const parasol: KnockPart[] = [
    { geo: part([cyl(0.03, 0.035, PH - 0.2, 0, 0, 0, 5), new THREE.IcosahedronGeometry(0.06, 0).translate(0, PH + 0.15, 0)], ph2), color: 0xfff3da },
    { geo: part(canopy(false), ph2), color: 0xffffff, palette: [0x2bb3b1, 0xff86b8, 0xffc93d, 0x8dd3f0, 0xe9574e, 0xc792ea, 0x8bd450] },
    { geo: part(canopy(true), ph2), color: 0xfff8ea },
  ];
  return { cart, table, pot, cooler, lounger, parasol };
}
