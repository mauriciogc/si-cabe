// The beaches' moving foam (2026-12-22): one ribbon per beach laid along its real waterline (where the sand meets
// WATER_Y, ~6 m out from the shore's control line), drawn by one shader: a breaker line rolling in from ~13 m out,
// the swash running up the wet sand and sliding back, a darker band of wet sand behind it. Flat cream with crisp
// edges like the rest of the cartoon; one draw call per beach, no textures.
import * as THREE from 'three';
import { BEACHES, WATER_Y, groundY } from '../sim/level.ts';

const STEP = 1.5; // m between ribbon columns along the shore
/** Offsets across the ribbon from the waterline (m, + = out to sea). */
const ACROSS = [-5.5, -4.5, -3.5, -2.6, -1.8, -1.1, -0.5, 0, 0.6, 1.4, 2.6, 4.2, 6.5, 9.5, 13, 15];
const LIFT = 0.06;

const VERT = /* glsl */ `
attribute vec3 aFoam; // along (m), across (m, + = sea), end fade
varying vec3 vFoam;
#include <fog_pars_vertex>
void main() {
  vFoam = aFoam;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uFoam;
uniform vec3 uWet;
varying vec3 vFoam;
#include <fog_pars_fragment>
// crisp band edge, antialiased over a pixel
float edge(float x) { float w = fwidth(x) + 0.02; return smoothstep(-w, w, x); }
void main() {
  float s = vFoam.x, d = vFoam.y;
  float t = uTime;
  // the waves don't all arrive at once: the phase drifts along the shore
  float ph = fract(t / 7.0 + s * 0.0023 + 0.08 * sin(s * 0.011));
  float wob = 0.55 * sin(s * 0.19 + t * 0.35) + 0.35 * sin(s * 0.071 - t * 0.21 + 1.3) + 0.18 * sin(s * 0.53 + 2.0);
  // the swash: up the sand fast (ease-out), back slowly (ease-in); e = its front (d, - = up the sand)
  const float RUN = 4.6;
  float up = ph < 0.3 ? 1.0 - pow(1.0 - ph / 0.3, 2.2) : 1.0 - pow((ph - 0.3) / 0.7, 1.6);
  float reach = RUN * (0.75 + 0.25 * sin(s * 0.043 + floor(t / 7.0 + s * 0.0023) * 2.1));
  float e = 0.8 - (reach + 0.8) * up + wob * 0.35 * up;
  float onSheet = edge(d - e) * (1.0 - edge(d - 2.2 - wob * 0.4));
  float lace = edge(d - e) * (1.0 - edge(d - e - mix(0.35, 0.95, up)));
  float sheetA = mix(0.3, 0.72, up);
  float a = max(onSheet * sheetA, lace * mix(0.7, 1.0, up));
  // the breaker rolling in over the last cycle: from 13 m out to the waterline, thicker and brighter as it comes
  float bq = ph;
  float bd = 1.0 + 12.0 * (1.0 - bq) + wob * 0.6;
  float bw = mix(0.35, 1.6, bq * bq);
  float gaps = edge(sin(s * 0.27 + 0.6 * sin(s * 0.05)) + 1.2 - 1.2 * (1.0 - bq));
  float br = edge(d - bd) * (1.0 - edge(d - bd - bw)) * gaps * smoothstep(0.0, 0.25, bq);
  // and the one behind it, fainter, further out
  float bd2 = bd + 7.0;
  float br2 = edge(d - bd2) * (1.0 - edge(d - bd2 - 0.45)) * edge(sin(s * 0.21 + 1.7) - 0.1) * 0.6;
  a = max(a, max(br, br2) * (1.0 - smoothstep(12.0, 15.0, d)));
  // wet sand: from the highest reach down to the water, a darker sheen (under the foam)
  float wet = edge(d + RUN + 0.2 - wob * 0.25) * (1.0 - edge(d - 0.2));
  vec3 col = uFoam;
  float wa = wet * 0.22 * (1.0 - a);
  float outA = (a + wa) * vFoam.z;
  if (outA < 0.004) discard;
  col = (uFoam * a + uWet * wa) / max(a + wa, 1e-4);
  gl_FragColor = vec4(col, outA);
  #include <fog_fragment>
}`;

function segDist(p: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2): number {
  const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / (ab.lengthSq() || 1)));
  return p.distanceTo(a.clone().addScaledVector(ab, t));
}

/** The foam of every beach, ready for town.ts's `moving` list. */
export function shoreFoam(): { root: THREE.Object3D; update: (t: number) => void; x: number; z: number }[] {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uFoam: { value: new THREE.Color(0xfbfaf2) }, uWet: { value: new THREE.Color(0x8a6a3c) } }]),
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  const out: ReturnType<typeof shoreFoam> = [];
  for (const bd of BEACHES) {
    const curve = new THREE.CatmullRomCurve3(bd.shore.map((p) => new THREE.Vector3(p.x, 0, p.z)), false, 'centripetal');
    const n = Math.ceil(curve.getLength() / STEP);
    const pts = curve.getSpacedPoints(n);
    // the waterline: out along the normal (north = sea) to where the sand dips under WATER_Y
    const cols: { x: number; z: number; nx: number; nz: number; o: number }[] = [];
    for (let i = 0; i <= n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)];
      const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl;
      let o = NaN;
      for (let k = -8; k <= 24; k += 0.25)
        if (groundY(pts[i].x + nx * k, pts[i].z + nz * k) < WATER_Y) { o = k; break; }
      cols.push({ x: pts[i].x, z: pts[i].z, nx, nz, o });
    }
    // smooth the found offsets (the height field's cells make them step)
    const os = cols.map((_, i) => {
      let sum = 0, w = 0;
      for (let k = -4; k <= 4; k++) {
        const c = cols[i + k];
        if (c && !Number.isNaN(c.o)) (sum += c.o), w++;
      }
      return w ? sum / w : NaN;
    });
    // keep the longest run clear of the rock jetties at its ends
    const groynes = bd.groynes.map(([a, b]) => [new THREE.Vector2(a.x, a.z), new THREE.Vector2(b.x, b.z)] as const);
    const ok = cols.map((c, i) => {
      if (Number.isNaN(os[i])) return false;
      const w = new THREE.Vector2(c.x + c.nx * os[i], c.z + c.nz * os[i]);
      return groynes.every(([a, b]) => segDist(w, a, b) > 7);
    });
    let best = [0, -1], run = -1;
    for (let i = 0; i <= cols.length; i++) {
      if (i < cols.length && ok[i]) { if (run < 0) run = i; continue; }
      if (run >= 0 && i - 1 - run > best[1] - best[0]) best = [run, i - 1];
      run = -1;
    }
    const [i0, i1] = best;
    if (i1 - i0 < 4) continue;
    const pos: number[] = [], foam: number[] = [], idx: number[] = [];
    const len = (i1 - i0) * STEP, R = ACROSS.length;
    for (let i = i0; i <= i1; i++) {
      const c = cols[i], s = (i - i0) * STEP;
      const fade = Math.min(1, s / 12, (len - s) / 12);
      for (const off of ACROSS) {
        const k = os[i] + off, x = c.x + c.nx * k, z = c.z + c.nz * k;
        pos.push(x, Math.max(groundY(x, z) + LIFT, WATER_Y + 0.03), z);
        foam.push(s, off, fade);
      }
      if (i > i0) {
        const b0 = (i - 1 - i0) * R, b1 = (i - i0) * R;
        for (let r = 0; r + 1 < R; r++) idx.push(b0 + r, b0 + r + 1, b1 + r, b0 + r + 1, b1 + r + 1, b1 + r);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aFoam', new THREE.Float32BufferAttribute(foam, 3));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3; // (after the see-through sea, renderOrder 2)
    mesh.userData.noLooks = true;
    mesh.frustumCulled = true;
    const m = cols[(i0 + i1) >> 1];
    out.push({ root: mesh, x: m.x, z: m.z, update: (t) => (mat.uniforms.uTime.value = t % 7000) });
  }
  return out;
}
