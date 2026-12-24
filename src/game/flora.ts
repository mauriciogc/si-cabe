// Low-poly vegetation built into a Builder (stage 3 phase 4, 2026-12-20): palms with a curved ringed trunk and
// drooping, folded fronds in segments; round trees whose crown is a few faceted blobs. Everything goes into the
// facade kit's atlas material on its white cell (colour per vertex), so a tile's plants merge into its one mesh.
import * as THREE from 'three';
import { Builder, WHITE_UV } from './facade-kit.ts';

// (WHITE_UV read inside each function: facade-kit imports this module too)
const TRUNK = new THREE.Color(0xa77648), TRUNK_D = new THREE.Color(0x8a5d36);
const FROND = new THREE.Color(0x5db34a), FROND_UNDER = new THREE.Color(0x3f8a3c), FROND_TIP = new THREE.Color(0x86c95a);
const COCO = new THREE.Color(0x7a5230);
const LEAVES = [new THREE.Color(0x6cc05a), new THREE.Color(0x58ad57), new THREE.Color(0x7fcb62)];
const BARK = new THREE.Color(0x8a5a3c);

/** A palm h metres tall at (x, y, z). With b.lod, the whole palm goes to b.lod.near and a light one (~30 tris) to
 *  b.lod.far (the same random draws either way: the callers' streams don't shift). */
export function palm(B: Builder, x: number, y: number, z: number, h: number, rr: () => number) {
  const WU = WHITE_UV, T3 = [WU, WU, WU], b = B.lod?.near ?? B;
  const lean = rr() * Math.PI * 2, lx = Math.cos(lean), lz = Math.sin(lean), bend = h * (0.12 + rr() * 0.1);
  const at = (t: number) => [x + lx * bend * Math.pow(t, 1.7), y + h * t, z + lz * bend * Math.pow(t, 1.7)];
  // trunk: 6 sides, ringed (each band a shade apart), tapering (optimization 2026-12-21: 7×7 → 5×6, 2 coconuts, 8
  // fronds of 4 sections: 518 → ~350 tris a palm)
  const segs = 5, sides = 6;
  for (let s = 0; s < segs; s++) {
    const t0 = s / segs, t1 = (s + 1) / segs, c0 = at(t0), c1 = at(t1), r0 = 0.27 - t0 * 0.11, r1 = 0.27 - t1 * 0.11;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2, am = (a0 + a1) / 2;
      const P = (c: number[], r: number, a: number) => [c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r];
      b.quad([P(c0, r0, a0), P(c0, r0, a1), P(c1, r1, a1), P(c1, r1, a0)], [WU, WU, WU, WU], [Math.cos(am), 0, Math.sin(am)], s % 2 ? TRUNK : TRUNK_D);
    }
  }
  const top = at(1);
  // coconuts
  for (let k = 0; k < 2; k++) {
    const a = (k / 2) * Math.PI * 2 + rr();
    blob(b, top[0] + Math.cos(a) * 0.3, top[1] - 0.35, top[2] + Math.sin(a) * 0.3, 0.2, COCO, 0);
  }
  // fronds: 8 of them, each a folded strip of 4 sections arching out and drooping
  const n = 8;
  for (let f = 0; f < n; f++) {
    const a = (f / n) * Math.PI * 2 + rr() * 0.35, dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx;
    const L = 2.8 + rr() * 1.2, lift = 0.5 + rr() * 0.5, droop = 1.5 + rr() * 0.8;
    const sec: { m: number[]; l: number[]; r: number[] }[] = [];
    const N = 4;
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      const cx = top[0] + dx * L * s, cz = top[2] + dz * L * s;
      const cy = top[1] + lift * Math.sin(Math.PI * s * 0.7) - droop * s * s;
      const w = 0.62 * Math.sin(Math.PI * Math.min(1, s * 0.9 + 0.08)) + 0.05;
      const fold = w * 0.35; // (the frond's spine stands up: a V in section, it reads as a leaf from any angle)
      sec.push({ m: [cx, cy + fold * 0.5, cz], l: [cx + sx * w, cy - fold, cz + sz * w], r: [cx - sx * w, cy - fold, cz - sz * w] });
    }
    for (let i = 0; i < N; i++) {
      const p = sec[i], q = sec[i + 1], tip = i >= N - 2 ? FROND_TIP : FROND;
      for (const side of ['l', 'r'] as const) {
        b.tri([p.m, p[side], q[side]], T3, [0, 1, 0], tip);
        b.tri([p.m, q[side], q.m], T3, [0, 1, 0], tip);
        b.tri([p.m, p[side], q[side]], T3, [0, -1, 0], FROND_UNDER);
        b.tri([p.m, q[side], q.m], T3, [0, -1, 0], FROND_UNDER);
      }
    }
    if (B.lod) {
      // light: a 3-sided trunk in two bends, 6 fronds of one folded section each, both faces
      const f = B.lod.far, mid = at(0.5);
      for (const [c0, c1, r0, r1] of [[at(0), mid, 0.3, 0.24], [mid, top, 0.24, 0.18]] as [number[], number[], number, number][])
        for (let i = 0; i < 3; i++) {
          const a0 = (i / 3) * Math.PI * 2, a1 = ((i + 1) / 3) * Math.PI * 2, am = (a0 + a1) / 2;
          const P = (c: number[], r: number, a: number) => [c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r];
          f.quad([P(c0, r0, a0), P(c0, r0, a1), P(c1, r1, a1), P(c1, r1, a0)], [WU, WU, WU, WU], [Math.cos(am), 0, Math.sin(am)], TRUNK);
        }
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + lean, dx = Math.cos(a), dz = Math.sin(a), L = 3.4;
        const tip = [top[0] + dx * L, top[1] - 1.2, top[2] + dz * L], m = [top[0] + dx * L * 0.5, top[1] + 0.35, top[2] + dz * L * 0.5];
        const l = [m[0] - dz * 0.6, m[1] - 0.25, m[2] + dx * 0.6], r = [m[0] + dz * 0.6, m[1] - 0.25, m[2] - dx * 0.6];
        f.tri([top, l, tip], T3, [0, 1, 0], FROND);
        f.tri([top, tip, r], T3, [0, 1, 0], FROND);
        f.tri([top, l, tip], T3, [0, -1, 0], FROND_UNDER);
        f.tri([top, tip, r], T3, [0, -1, 0], FROND_UNDER);
      }
    }
  }
}

/** A round tree: a short trunk and a crown of 3–4 faceted blobs. s scales it (1 ≈ 5 m tall); `leaf` overrides the
 *  crown's colour (jacarandas). */
export function roundTree(B: Builder, x: number, y: number, z: number, s: number, rr: () => number, leaf?: THREE.Color) {
  const WU = WHITE_UV, b = B.lod?.near ?? B;
  const h = 2.2 * s, r0 = 0.2 * s;
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2, a1 = ((i + 1) / 6) * Math.PI * 2, am = (a0 + a1) / 2;
    const P = (r: number, a: number, yy: number) => [x + Math.cos(a) * r, yy, z + Math.sin(a) * r];
    b.quad([P(r0, a0, y), P(r0, a1, y), P(r0 * 0.7, a1, y + h), P(r0 * 0.7, a0, y + h)], [WU, WU, WU, WU], [Math.cos(am), 0, Math.sin(am)], BARK);
  }
  const c0 = LEAVES[Math.floor(rr() * LEAVES.length)], c = leaf ?? c0;
  const k = 3 + Math.floor(rr() * 2);
  blob(b, x, y + h + 1.0 * s, z, 1.45 * s, c, 1);
  for (let i = 0; i < k; i++) {
    const a = (i / k) * Math.PI * 2 + rr();
    blob(b, x + Math.cos(a) * 0.9 * s, y + h + (0.4 + rr() * 0.8) * s, z + Math.sin(a) * 0.9 * s, (0.85 + rr() * 0.35) * s, c, 1);
  }
  if (B.lod) {
    // light (~26 tris against ~340): a 3-sided trunk and one faceted ball the size of the whole crown
    const f = B.lod.far;
    for (let i = 0; i < 3; i++) {
      const a0 = (i / 3) * Math.PI * 2, a1 = ((i + 1) / 3) * Math.PI * 2, am = (a0 + a1) / 2;
      const P = (r: number, a: number, yy: number) => [x + Math.cos(a) * r, yy, z + Math.sin(a) * r];
      f.quad([P(r0 * 1.2, a0, y), P(r0 * 1.2, a1, y), P(r0, a1, y + h), P(r0, a0, y + h)], [WU, WU, WU, WU], [Math.cos(am), 0, Math.sin(am)], BARK);
    }
    blob(f, x, y + h + 0.9 * s, z, 1.85 * s, c, 0);
  }
}

/** A faceted ball (icosahedron), lighter on top: three soft steps like the rest of the world. */
function blob(b: Builder, x: number, y: number, z: number, r: number, c: THREE.Color, detail: number) {
  const WU = WHITE_UV, T3 = [WU, WU, WU];
  const g = new THREE.IcosahedronGeometry(r, detail); // (non-indexed already: toNonIndexed() only warned, ~1,900 times a load)
  const p = g.attributes.position;
  const hi = c.clone().lerp(new THREE.Color(0xffffff), 0.18), lo = c.clone().multiplyScalar(0.8);
  for (let i = 0; i < p.count; i += 3) {
    const A = [p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z], B = [p.getX(i + 1) + x, p.getY(i + 1) + y, p.getZ(i + 1) + z], C = [p.getX(i + 2) + x, p.getY(i + 2) + y, p.getZ(i + 2) + z];
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    (nx /= l), (ny /= l), (nz /= l);
    // (outward: the centre is (x, y, z))
    const mx = (A[0] + B[0] + C[0]) / 3 - x, my = (A[1] + B[1] + C[1]) / 3 - y, mz = (A[2] + B[2] + C[2]) / 3 - z;
    if (nx * mx + ny * my + nz * mz < 0) (nx = -nx), (ny = -ny), (nz = -nz);
    b.tri([A, B, C], T3, [nx, ny, nz], ny > 0.45 ? hi : ny < -0.3 ? lo : c);
  }
  g.dispose();
}
