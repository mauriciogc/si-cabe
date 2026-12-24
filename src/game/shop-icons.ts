// Rooftop icons of the businesses (visual pass 2, phase 6, docs/negocios.md: "pan gigante", "cono", "cruz verde",
// "llantas apiladas"…): each one a handful of low-poly primitives in the business's two colours plus a few fixed ones,
// about 1 unit tall, standing on y = 0, facing +z (the street). town.ts scales it and merges it into the tile.
import * as THREE from 'three';
import type { Icon } from '../sim/business.ts';

export interface IconPart { geo: THREE.BufferGeometry; color: number }

const WHITE = 0xfaf6ee, DARK = 0x2a2a35, GOLD = 0xf2c24a, WOOD = 0x9a6a3c, GREEN = 0x5aa84a, RED = 0xd9452b, GLASS = 0xbfe3f2;

/** Parts list for an icon. `m` main colour, `a` accent. */
export function iconParts(icon: Icon, m: number, a: number): IconPart[] {
  const out: IconPart[] = [];
  const put = (geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: [number, number, number] = [1, 1, 1]) => {
    geo.scale(...s);
    geo.rotateX(rx), geo.rotateY(ry), geo.rotateZ(rz);
    geo.translate(x, y, z);
    out.push({ geo, color });
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const cyl = (r0: number, r1: number, h: number, n = 10) => new THREE.CylinderGeometry(r0, r1, h, n);
  const ball = (r: number, n = 8) => new THREE.IcosahedronGeometry(r, n > 8 ? 2 : 1);
  const torus = (r: number, t: number, n = 14) => new THREE.TorusGeometry(r, t, 6, n);
  switch (icon) {
    case 'bread': // a fat loaf with cuts
      put(ball(0.5), 0xe0a85a, 0, 0.42, 0, 0, 0, 0, [1.4, 0.75, 0.8]);
      for (const x of [-0.35, 0, 0.35]) put(box(0.08, 0.05, 0.55), 0xf6dca0, x, 0.8, 0, 0, 0, 0.5);
      break;
    case 'cake':
      put(cyl(0.5, 0.5, 0.35, 14), m, 0, 0.18, 0);
      put(cyl(0.38, 0.38, 0.3, 14), WHITE, 0, 0.5, 0);
      put(ball(0.1), RED, 0, 0.75, 0);
      put(cyl(0.52, 0.52, 0.06, 14), a, 0, 0.36, 0);
      break;
    case 'cone':
      put(cyl(0.3, 0.04, 0.75, 10), 0xe0b070, 0, 0.38, 0);
      put(ball(0.32), a, 0, 0.85, 0);
      put(ball(0.26), m, 0.05, 1.12, 0);
      break;
    case 'cup':
      put(cyl(0.38, 0.3, 0.6, 14), WHITE, 0, 0.3, 0);
      put(torus(0.16, 0.05), WHITE, 0.42, 0.33, 0, 0, 0, 0);
      put(cyl(0.34, 0.34, 0.04, 14), 0x6a3a1c, 0, 0.6, 0);
      put(cyl(0.5, 0.5, 0.05, 14), a, 0, 0.02, 0);
      break;
    case 'taco':
      put(new THREE.CylinderGeometry(0.55, 0.55, 0.35, 14, 1, false, 0, Math.PI), 0xf2cf6a, 0, 0.55, 0, 0, 0, Math.PI / 2);
      put(box(0.3, 0.12, 0.3), GREEN, 0, 0.62, 0);
      put(box(0.2, 0.1, 0.2), RED, 0.12, 0.66, 0.05);
      break;
    case 'pizza': {
      const g = new THREE.CylinderGeometry(0.7, 0.7, 0.1, 3, 1, false, 0, Math.PI / 3);
      put(g, 0xf2c46a, 0, 0.5, 0, Math.PI / 2, 0, 0);
      put(ball(0.08), RED, 0.15, 0.85, 0.07);
      put(ball(0.08), RED, 0.3, 0.6, 0.07);
      put(box(0.75, 0.12, 0.14), 0xc8823a, 0.35, 0.2, 0, 0, 0, 0);
      break;
    }
    case 'burger':
      put(cyl(0.45, 0.48, 0.2, 14), 0xe0a050, 0, 0.12, 0);
      put(cyl(0.5, 0.5, 0.14, 14), 0x6a3a1c, 0, 0.3, 0);
      put(cyl(0.52, 0.52, 0.05, 14), GREEN, 0, 0.4, 0);
      put(ball(0.48), 0xe8a858, 0, 0.45, 0, 0, 0, 0, [1, 0.55, 1]);
      break;
    case 'fish':
      put(ball(0.45), a, 0, 0.5, 0, 0, 0, 0, [1.4, 0.8, 0.4]);
      put(new THREE.ConeGeometry(0.35, 0.45, 4), a, -0.75, 0.5, 0, 0, 0, Math.PI / 2);
      put(ball(0.07), DARK, 0.4, 0.6, 0.16);
      break;
    case 'chicken':
      put(ball(0.42), 0xf6e050, 0, 0.42, 0);
      put(ball(0.26), 0xf6e050, 0.25, 0.85, 0);
      put(new THREE.ConeGeometry(0.08, 0.2, 4), 0xef8a2e, 0.5, 0.85, 0, 0, 0, -Math.PI / 2);
      put(box(0.1, 0.18, 0.06), RED, 0.25, 1.1, 0);
      break;
    case 'pot':
      put(cyl(0.5, 0.42, 0.55, 12), a, 0, 0.3, 0);
      put(cyl(0.55, 0.55, 0.06, 12), shadeOf(a, 0.8), 0, 0.6, 0);
      put(box(1.3, 0.08, 0.1), shadeOf(a, 0.8), 0, 0.45, 0);
      put(ball(0.08), WHITE, 0, 0.75, 0);
      break;
    case 'cross':
      put(box(0.34, 1, 0.2), a, 0, 0.5, 0);
      put(box(1, 0.34, 0.2), a, 0, 0.5, 0);
      put(box(0.42, 1.08, 0.16), WHITE, 0, 0.5, -0.04);
      put(box(1.08, 0.42, 0.16), WHITE, 0, 0.5, -0.04);
      break;
    case 'tooth':
      put(box(0.7, 0.55, 0.35), WHITE, 0, 0.75, 0);
      put(box(0.22, 0.5, 0.3), WHITE, -0.2, 0.25, 0);
      put(box(0.22, 0.5, 0.3), WHITE, 0.2, 0.25, 0);
      put(box(0.7, 0.06, 0.37), a, 0, 0.95, 0);
      break;
    case 'glasses':
      put(torus(0.26, 0.06), DARK, -0.32, 0.5, 0);
      put(torus(0.26, 0.06), DARK, 0.32, 0.5, 0);
      put(cyl(0.22, 0.22, 0.04, 12), GLASS, -0.32, 0.5, 0, Math.PI / 2);
      put(cyl(0.22, 0.22, 0.04, 12), GLASS, 0.32, 0.5, 0, Math.PI / 2);
      put(box(0.16, 0.06, 0.06), DARK, 0, 0.55, 0);
      break;
    case 'paw':
      put(ball(0.32), a, 0, 0.4, 0, 0, 0, 0, [1.1, 0.9, 0.35]);
      for (const [x, y] of [[-0.38, 0.8], [-0.13, 0.95], [0.13, 0.95], [0.38, 0.8]]) put(ball(0.13), a, x, y, 0, 0, 0, 0, [1, 1.2, 0.5]);
      break;
    case 'scissors':
      put(torus(0.16, 0.05), a, -0.18, 0.25, 0);
      put(torus(0.16, 0.05), a, 0.18, 0.25, 0);
      put(box(0.08, 0.75, 0.05), 0xc8ccd4, -0.08, 0.75, 0, 0, 0, 0.2);
      put(box(0.08, 0.75, 0.05), 0xc8ccd4, 0.08, 0.75, 0, 0, 0, -0.2);
      break;
    case 'pole': // a barber's pole
      put(cyl(0.2, 0.2, 0.9, 12), WHITE, 0, 0.55, 0);
      for (let k = 0; k < 4; k++) put(box(0.42, 0.08, 0.42), k % 2 ? 0x2f5fd0 : RED, 0, 0.25 + k * 0.2, 0, 0, k * 0.5, 0.35);
      put(ball(0.22), a, 0, 1.05, 0);
      put(cyl(0.24, 0.24, 0.08, 12), DARK, 0, 0.08, 0);
      break;
    case 'shoe':
      put(box(0.9, 0.22, 0.36), a, 0.05, 0.11, 0);
      put(box(0.4, 0.5, 0.36), a, -0.2, 0.42, 0);
      put(box(0.1, 0.42, 0.1), shadeOf(a, 0.7), 0.42, -0.1 + 0.2, 0);
      break;
    case 'diamond':
      put(new THREE.ConeGeometry(0.5, 0.6, 6), 0x9fe0f6, 0, 0.3, 0, Math.PI);
      put(cyl(0.3, 0.5, 0.25, 6), 0xc8f0fb, 0, 0.72, 0);
      break;
    case 'clock':
      put(cyl(0.48, 0.48, 0.14, 16), a, 0, 0.55, 0, Math.PI / 2);
      put(cyl(0.4, 0.4, 0.16, 16), WHITE, 0, 0.55, 0, Math.PI / 2);
      put(box(0.05, 0.3, 0.2), DARK, 0, 0.66, 0);
      put(box(0.22, 0.05, 0.2), DARK, 0.1, 0.55, 0);
      break;
    case 'pencil':
      put(cyl(0.16, 0.16, 0.9, 6), 0xf2c24a, 0, 0.6, 0, 0, 0, 0.5);
      put(new THREE.ConeGeometry(0.16, 0.25, 6), 0xf0d8b0, 0.27, 0.12, 0, 0, 0, Math.PI + 0.5);
      put(cyl(0.165, 0.165, 0.14, 6), 0xf090a0, -0.28, 1.0, 0, 0, 0, 0.5);
      break;
    case 'book':
      put(box(0.9, 0.18, 0.65), a, 0, 0.09, 0);
      put(box(0.84, 0.14, 0.6), WHITE, 0.02, 0.09, 0);
      put(box(0.8, 0.18, 0.6), m === WHITE ? RED : shadeOf(a, 0.7), 0, 0.27, 0, 0, 0.3, 0);
      put(box(0.7, 0.18, 0.5), GOLD, 0, 0.45, 0, 0, -0.2, 0);
      break;
    case 'screen':
      put(box(1, 0.65, 0.1), DARK, 0, 0.6, 0);
      put(box(0.88, 0.53, 0.04), a, 0, 0.6, 0.05);
      put(box(0.1, 0.3, 0.1), DARK, 0, 0.15, 0);
      put(box(0.45, 0.06, 0.3), DARK, 0, 0.03, 0);
      break;
    case 'gamepad':
      put(box(0.9, 0.35, 0.25), a, 0, 0.4, 0);
      put(ball(0.25), a, -0.42, 0.33, 0, 0, 0, 0, [1, 1.1, 0.5]);
      put(ball(0.25), a, 0.42, 0.33, 0, 0, 0, 0, [1, 1.1, 0.5]);
      put(box(0.22, 0.07, 0.05), WHITE, -0.25, 0.45, 0.13);
      put(box(0.07, 0.22, 0.05), WHITE, -0.25, 0.45, 0.13);
      for (const [x, y] of [[0.22, 0.48], [0.32, 0.4]]) put(ball(0.05), GOLD, x, y, 0.13);
      break;
    case 'guitar':
      put(ball(0.3), 0xd08a4a, 0, 0.3, 0, 0, 0, 0, [1, 1, 0.35]);
      put(ball(0.22), 0xd08a4a, 0, 0.62, 0, 0, 0, 0, [1, 1, 0.35]);
      put(box(0.08, 0.7, 0.06), WOOD, 0, 1.0, 0);
      put(cyl(0.08, 0.08, 0.04, 10), DARK, 0, 0.45, 0.11, Math.PI / 2);
      break;
    case 'sofa':
      put(box(1, 0.3, 0.45), a, 0, 0.25, 0);
      put(box(1, 0.45, 0.15), a, 0, 0.45, -0.2);
      put(box(0.14, 0.4, 0.45), shadeOf(a, 0.85), -0.5, 0.3, 0);
      put(box(0.14, 0.4, 0.45), shadeOf(a, 0.85), 0.5, 0.3, 0);
      break;
    case 'bed':
      put(box(1, 0.25, 0.6), WHITE, 0, 0.25, 0);
      put(box(0.08, 0.7, 0.62), a, -0.52, 0.35, 0);
      put(box(0.6, 0.1, 0.62), a, 0.18, 0.42, 0);
      put(box(0.25, 0.14, 0.45), WHITE, -0.32, 0.45, 0);
      break;
    case 'tire':
      put(torus(0.38, 0.16, 14), DARK, 0, 0.55, 0);
      put(cyl(0.25, 0.25, 0.12, 10), 0xc8ccd4, 0, 0.55, 0, Math.PI / 2);
      put(torus(0.36, 0.15, 14), DARK, 0, 0.16, 0, Math.PI / 2);
      break;
    case 'wrench':
      put(box(0.16, 0.9, 0.1), 0xb8bec8, 0, 0.5, 0, 0, 0, 0.6);
      put(torus(0.18, 0.08, 8), 0xb8bec8, 0.3, 0.92, 0, 0, 0, 0.6);
      put(torus(0.12, 0.06, 8), a, -0.28, 0.1, 0, 0, 0, 0.6);
      break;
    case 'bucket':
      put(cyl(0.4, 0.3, 0.6, 12), a, 0, 0.3, 0);
      put(torus(0.38, 0.03, 12), DARK, 0, 0.75, 0, 0, Math.PI / 2, 0, [1, 1.2, 1]);
      put(cyl(0.36, 0.36, 0.03, 12), WHITE, 0, 0.58, 0);
      break;
    case 'key':
      put(torus(0.2, 0.08, 10), GOLD, -0.35, 0.5, 0);
      put(box(0.65, 0.1, 0.08), GOLD, 0.12, 0.5, 0);
      put(box(0.08, 0.2, 0.08), GOLD, 0.32, 0.4, 0);
      put(box(0.08, 0.14, 0.08), GOLD, 0.18, 0.42, 0);
      break;
    case 'drop':
      put(ball(0.4, 10), a, 0, 0.42, 0, 0, 0, 0, [1, 1, 0.6]);
      put(new THREE.ConeGeometry(0.33, 0.5, 10), a, 0, 0.9, 0, 0, 0, 0, [1, 1, 0.6]);
      put(ball(0.08), WHITE, 0.15, 0.55, 0.22);
      break;
    case 'tank': // gas cylinder
      put(cyl(0.3, 0.3, 0.8, 12), a, 0, 0.45, 0);
      put(ball(0.3), a, 0, 0.85, 0, 0, 0, 0, [1, 0.5, 1]);
      put(cyl(0.06, 0.06, 0.18, 6), 0xb8bec8, 0, 1.0, 0);
      put(cyl(0.12, 0.12, 0.05, 8), DARK, 0, 1.1, 0, 0, 0, Math.PI / 2);
      break;
    case 'flower':
      put(cyl(0.04, 0.04, 0.6, 6), GREEN, 0, 0.3, 0);
      for (let k = 0; k < 5; k++) put(ball(0.18), a, Math.cos((k * 2 * Math.PI) / 5) * 0.22, 0.75 + Math.sin((k * 2 * Math.PI) / 5) * 0.22, 0, 0, 0, 0, [1, 1, 0.4]);
      put(ball(0.12), GOLD, 0, 0.75, 0.04);
      put(ball(0.14), GREEN, 0.15, 0.25, 0, 0, 0, 0, [1.4, 0.5, 0.5]);
      break;
    case 'tree':
      put(cyl(0.08, 0.1, 0.4, 6), WOOD, 0, 0.2, 0);
      put(new THREE.ConeGeometry(0.4, 0.5, 7), GREEN, 0, 0.6, 0);
      put(new THREE.ConeGeometry(0.3, 0.4, 7), GREEN, 0, 0.9, 0);
      break;
    case 'star': {
      const s = new THREE.Shape();
      for (let k = 0; k < 10; k++) {
        const r = k % 2 ? 0.22 : 0.5, t = (k * Math.PI) / 5 + Math.PI / 2;
        k ? s.lineTo(Math.cos(t) * r, Math.sin(t) * r) : s.moveTo(Math.cos(t) * r, Math.sin(t) * r);
      }
      put(new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false }), GOLD, 0, 0.55, -0.07);
      break;
    }
    case 'ball':
      put(ball(0.45, 10), a, 0, 0.45, 0);
      put(torus(0.455, 0.04, 16), WHITE, 0, 0.45, 0, Math.PI / 2);
      put(torus(0.455, 0.04, 16), WHITE, 0, 0.45, 0);
      break;
    case 'film':
      put(box(0.9, 0.55, 0.12), DARK, 0, 0.35, 0);
      put(box(0.9, 0.18, 0.12), WHITE, 0, 0.75, 0, 0, 0, 0.25);
      for (const x of [-0.3, 0, 0.3]) put(box(0.12, 0.17, 0.13), DARK, x - 0.03, 0.75 + x * 0.25, 0, 0, 0, 0.25);
      break;
    case 'bottle':
      put(cyl(0.22, 0.22, 0.6, 10), a, 0, 0.3, 0);
      put(cyl(0.08, 0.2, 0.25, 10), a, 0, 0.72, 0);
      put(cyl(0.09, 0.09, 0.12, 8), GOLD, 0, 0.9, 0);
      put(cyl(0.225, 0.225, 0.22, 10), WHITE, 0, 0.3, 0);
      break;
    case 'box':
      put(box(0.7, 0.55, 0.55), 0xd8a868, 0, 0.28, 0);
      put(box(0.72, 0.08, 0.2), a, 0, 0.57, 0);
      put(box(0.45, 0.4, 0.4), 0xe8bc80, 0.15, 0.75, 0, 0, 0.4, 0);
      break;
    case 'shirt':
      put(box(0.55, 0.65, 0.12), a, 0, 0.45, 0);
      put(box(0.3, 0.2, 0.12), a, -0.36, 0.68, 0, 0, 0, 0.5);
      put(box(0.3, 0.2, 0.12), a, 0.36, 0.68, 0, 0, 0, -0.5);
      put(torus(0.1, 0.03, 8), 0xb8bec8, 0, 0.95, 0);
      break;
    case 'spool':
      put(cyl(0.3, 0.3, 0.08, 12), WOOD, 0, 0.04, 0);
      put(cyl(0.24, 0.24, 0.5, 12), a, 0, 0.33, 0);
      put(cyl(0.3, 0.3, 0.08, 12), WOOD, 0, 0.62, 0);
      put(cyl(0.02, 0.02, 0.7, 4), 0xc8ccd4, 0.3, 0.75, 0, 0, 0, 0.6);
      break;
    case 'anchor':
      put(box(0.12, 0.9, 0.12), DARK, 0, 0.55, 0);
      put(torus(0.13, 0.05, 8), DARK, 0, 1.08, 0);
      put(box(0.5, 0.1, 0.12), DARK, 0, 0.85, 0);
      put(new THREE.TorusGeometry(0.42, 0.06, 6, 12, Math.PI), DARK, 0, 0.42, 0, 0, 0, Math.PI);
      break;
    case 'camera':
      put(box(0.9, 0.55, 0.4), DARK, 0, 0.35, 0);
      put(cyl(0.2, 0.22, 0.25, 12), 0x5a5a6a, 0, 0.35, 0.3, Math.PI / 2);
      put(cyl(0.14, 0.14, 0.04, 12), GLASS, 0, 0.35, 0.43, Math.PI / 2);
      put(box(0.22, 0.12, 0.2), DARK, -0.25, 0.68, 0);
      break;
    case 'bulb':
      put(ball(0.36, 10), 0xfff2a0, 0, 0.6, 0);
      put(cyl(0.16, 0.16, 0.25, 10), 0xb8bec8, 0, 0.18, 0);
      break;
    case 'none':
      break;
  }
  return out;
}

function shadeOf(c: number, k: number): number {
  return new THREE.Color(c).multiplyScalar(k).getHex();
}
