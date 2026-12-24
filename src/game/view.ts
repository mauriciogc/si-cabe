// Stage 1 visuals: clean toy-like greybox. Real art comes in stage 3.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { buildTown, SHADOW_LAYER } from './town.ts';
import { buildSky } from './sky.ts';
import { knockParts } from './knock-props.ts';
import { KIT_NEAR } from './facade-kit.ts';
import { PROP_SIZE, lightState, type DynamicProp } from '../sim/level.ts';

export const PALETTE = {
  sky: 0xf6e7d2,
  ground: 0xe9d9bf,
  groundLine: 0xdcc8a8,
  wall: 0xf2efe8,
  carBody: 0xff6b5a,
  carCabin: 0xfff4e6,
  tire: 0x2c2a33,
  hub: 0xf6f1e7,
};

export function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap; // (PCF + radius scattered its samples: grainy walls)
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}

export function createScene(): { scene: THREE.Scene; sun: THREE.DirectionalLight } {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.sky);
  scene.fog = new THREE.Fog(PALETTE.sky, 70, 190);

  scene.add(new THREE.HemisphereLight(0xfff3e0, 0xc9a98a, 1.5));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
  sun.position.set(-30, 50, -20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = 38;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 120 });
  // (-0.0004 / 0.03 left shadow acne all over the sunlit walls: the 'grainy' look, 2026-12-20)
  sun.shadow.bias = -0.0015;
  sun.shadow.normalBias = 0.04;
  sun.shadow.camera.layers.enable(SHADOW_LAYER); // (the town tiles' shadow chunks, town.ts)
  scene.add(sun, sun.target);
  return { scene, sun };
}

const mat = (color: number, rough = 0.6) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });

export function buildLevelView(scene: THREE.Scene, props: DynamicProp[]): (dt: number, cam?: THREE.Vector3) => void {
  const town = buildTown(scene);
  const sky = buildSky(scene);

  // dynamic props
  const coneGeo = new THREE.ConeGeometry(PROP_SIZE.cone.r, PROP_SIZE.cone.h, 16);
  // (rounded boxes with 1 bevel segment: 108 tris, normals still smooth for the ink hull; with 2 a bench was 900 tris,
  // 2026-12-22 audit: ~130k tris a frame at Plaza Marea with its hulls and shadows)
  const crateGeo = new RoundedBoxGeometry(1, 1, 1, 1, 0.08);
  const barrelGeo = new THREE.CylinderGeometry(PROP_SIZE.barrel.r, PROP_SIZE.barrel.r, PROP_SIZE.barrel.h, 20);
  const coneMat = mat(0xff8a3d, 0.5);
  const crateMat = mat(0xd9a066, 0.8);
  const barrelMat = mat(0x5aa6c8, 0.4);
  // street lamp: a pole and its light (knocked over when hit)
  const L = PROP_SIZE.lamp;
  const poleGeo = new THREE.CylinderGeometry(L.r * 0.7, L.r, L.h, 8);
  const headGeo = new THREE.SphereGeometry(0.34, 10, 8).translate(0, L.h / 2 + 0.2, 0);
  const poleMat = mat(0x3a3a48, 0.5);
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff1c8, roughness: 0.4, emissive: 0xffc27a, emissiveIntensity: 0.5 });
  // traffic light (semáforo): a pole, a yellow box at the top facing the traffic, three lamps that cycle
  const TL = PROP_SIZE.light;
  const tlPole = new THREE.CylinderGeometry(TL.r * 0.8, TL.r, TL.h, 8);
  const tlBox = new RoundedBoxGeometry(0.5, 1.4, 0.42, 1, 0.08).translate(0, TL.h / 2 - 0.55, 0.12);
  const tlBulb = new THREE.SphereGeometry(0.15, 10, 8);
  const tlBoxMat = mat(0xf2c14e, 0.5);
  const bulbOff = mat(0x3a3430, 0.6);
  const bulbOn = {
    red: new THREE.MeshStandardMaterial({ color: 0xff4a3d, emissive: 0xff3a2a, emissiveIntensity: 1.2, roughness: 0.3 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xffb02e, emissive: 0xffa020, emissiveIntensity: 1.2, roughness: 0.3 }),
    green: new THREE.MeshStandardMaterial({ color: 0x4ee07a, emissive: 0x2fd060, emissiveIntensity: 1.2, roughness: 0.3 }),
  };
  // Drawn instanced (2026-12-20, perf: ~1100 props were ~2–6 meshes each, the biggest share of the draw calls): one
  // InstancedMesh per part (pole, head, box, each bulb colour lit / dark, cone, crate, barrel), refilled every frame
  // with the props within PROP_FAR of the camera. Lights' bulbs: a lit and a dark copy, the unused one scaled to 0.
  type Part = { mesh: THREE.InstancedMesh; local: THREE.Matrix4; n: number; ns: number; palette?: THREE.Color[]; shift?: number };
  const partsByKind = new Map<string, Part[]>();
  const count = (k: string) => props.filter((p) => p.def.kind === k).length;
  const mk = (geo: THREE.BufferGeometry, m: THREE.Material, cap: number, local = new THREE.Matrix4()): Part => {
    const mesh = new THREE.InstancedMesh(geo, m, Math.max(1, cap));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.userData.ink = true;
    scene.add(mesh);
    const part: Part = { mesh, local, n: 0, ns: 0 };
    // the shadow pass draws only the first ns instances (those near the sun's box, filled first); the hull reads count
    mesh.onBeforeShadow = () => { mesh.count = part.ns; };
    mesh.onAfterShadow = () => { mesh.count = part.n; };
    return part;
  };
  const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
  const lanterns = props.filter((p) => p.def.kind === 'lamp' && p.def.style === 'lantern').length;
  partsByKind.set('lamp', [mk(poleGeo, poleMat, count('lamp') - lanterns), mk(headGeo, headMat, count('lamp') - lanterns)]);
  // the piers' lantern (2026-12-21, user: "faroles más bonitos"): a fluted teal post on an ivory base, a gold ring, a
  // curved T-arm with two hexagonal glass lanterns under teal caps, a gold finial
  if (lanterns) {
    const h = L.h, top = h / 2;
    const post = mergeGeometries([
      new THREE.CylinderGeometry(0.1, 0.14, h - 0.6, 8).translate(0, 0.3, 0),
      new THREE.CylinderGeometry(0.06, 0.06, 1.6, 6).rotateZ(Math.PI / 2).translate(0, top - 0.55, 0),
      new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6).translate(-0.78, top - 0.8, 0),
      new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6).translate(0.78, top - 0.8, 0),
    ].map((g) => g.toNonIndexed()));
    const base = mergeGeometries([
      new THREE.CylinderGeometry(0.28, 0.34, 0.6, 8).translate(0, -top + 0.3, 0),
      new THREE.CylinderGeometry(0.2, 0.2, 0.12, 8).translate(0, -top + 0.66, 0),
    ].map((g) => g.toNonIndexed()));
    const gold = mergeGeometries([
      new THREE.TorusGeometry(0.15, 0.04, 4, 10).rotateX(Math.PI / 2).translate(0, -top + 1.6, 0),
      new THREE.SphereGeometry(0.12, 8, 6).translate(0, top - 0.3, 0),
      new THREE.ConeGeometry(0.05, 0.4, 6).translate(0, top, 0),
    ].map((g) => g.toNonIndexed()));
    const caps = mergeGeometries([-0.78, 0.78].map((x) => new THREE.ConeGeometry(0.3, 0.32, 6).translate(x, top - 0.9, 0).toNonIndexed()));
    const glass = mergeGeometries([-0.78, 0.78].map((x) => new THREE.CylinderGeometry(0.2, 0.15, 0.5, 6).translate(x, top - 1.3, 0).toNonIndexed()));
    partsByKind.set('lantern', [
      mk(post, mat(0x1f8f8e, 0.5), lanterns),
      mk(base, mat(0xfbf1dc, 0.6), lanterns),
      mk(gold, mat(0xf2c14e, 0.4), lanterns),
      mk(caps, mat(0x2bb3b1, 0.5), lanterns),
      mk(glass, headMat, lanterns),
    ]);
  }
  partsByKind.set('cone', [mk(coneGeo, coneMat, count('cone'))]);
  partsByKind.set('crate', [mk(crateGeo, crateMat, count('crate'))]);
  partsByKind.set('barrel', [mk(barrelGeo, barrelMat, count('barrel'))]);
  // street furniture (2026-12-20): a bench (wood slats on iron legs), a bin, a bollard
  {
    const B = PROP_SIZE.bench, h = B.h, hw = B.w / 2, hd = B.d / 2;
    const slats = mergeGeometries([
      new RoundedBoxGeometry(B.w, 0.08, 0.2, 1, 0.03).translate(0, -h / 2 + 0.45, 0.16),
      new RoundedBoxGeometry(B.w, 0.08, 0.2, 1, 0.03).translate(0, -h / 2 + 0.45, -0.06),
      new RoundedBoxGeometry(B.w, 0.18, 0.06, 1, 0.02).translate(0, -h / 2 + 0.72, -hd + 0.06).rotateX(-0.12),
    ].map((g) => g.toNonIndexed()));
    const legs = mergeGeometries([-hw + 0.15, hw - 0.15].flatMap((x) => [
      new THREE.BoxGeometry(0.07, 0.45, B.d * 0.8).translate(x, -h / 2 + 0.22, 0.02),
      new THREE.BoxGeometry(0.07, 0.42, 0.07).translate(x, -h / 2 + 0.62, -hd + 0.06),
    ]).map((g) => g.toNonIndexed()));
    const nb = count('bench');
    partsByKind.set('bench', [mk(slats, mat(0xc98a4b, 0.8), nb), mk(legs, mat(0x2e3a59, 0.5), nb)]);
    const I = PROP_SIZE.bin, nbin = count('bin');
    partsByKind.set('bin', [
      mk(new THREE.CylinderGeometry(I.r, I.r * 0.85, I.h, 12), mat(0x2f7a5a, 0.6), nbin),
      mk(new THREE.CylinderGeometry(I.r * 1.08, I.r * 1.08, 0.08, 12).translate(0, I.h / 2, 0), mat(0x2e3a59, 0.5), nbin),
    ]);
    const O = PROP_SIZE.bollard, nbo = count('bollard');
    partsByKind.set('bollard', [
      mk(new THREE.CylinderGeometry(O.r, O.r * 1.1, O.h, 10), mat(0x3a3a48, 0.5), nbo),
      mk(new THREE.CylinderGeometry(O.r * 1.04, O.r * 1.04, 0.14, 10).translate(0, O.h / 2 - 0.16, 0), mat(0xf6efe2, 0.5), nbo),
    ]);
  }
  // the knockable dress (knock-props.ts): one InstancedMesh per part, palette parts coloured per instance
  for (const [kind, parts] of Object.entries(knockParts())) {
    const n = count(kind);
    if (!n) continue;
    partsByKind.set(kind, parts.map((kp) => {
      const p = mk(kp.geo, mat(kp.palette ? 0xffffff : kp.color, 0.7), n);
      if (kp.palette) {
        p.palette = kp.palette.map((c) => new THREE.Color(c));
        p.shift = kp.shift ?? 0;
        p.mesh.setColorAt(0, p.palette[0]); // (allocates instanceColor before the first compile)
      }
      return p;
    }));
  }
  const nl = count('light');
  partsByKind.set('light', [mk(tlPole, poleMat, nl), mk(tlBox, tlBoxMat, nl)]);
  const COLS = ['red', 'amber', 'green'] as const;
  const bulbAt = COLS.map((_c, k) => at(0, TL.h / 2 - 0.1 - k * 0.45, 0.34));
  const lit = COLS.map((c, k) => mk(tlBulb, bulbOn[c], nl, bulbAt[k]));
  const dark = COLS.map((_c, k) => mk(tlBulb, bulbOff, nl, bulbAt[k]));
  const all = [...[...partsByKind.values()].flat(), ...lit, ...dark];
  const PROP_FAR = 200; // (2026-12-21: 260 → 200, the fog starts at 230; props + their hulls were ~15 % of the tris)
  const M = new THREE.Matrix4(), W = new THREE.Matrix4(), Z = new THREE.Matrix4().makeScale(0, 0, 0), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let clock = 0;

  // (optimization 2026-12-21: asking Rapier for ~2000 props' pose every frame (WASM round trips + garbage) cost ~1 ms:
  // only props within LIVE m of the camera are read live (the van, and so anything knocked, is always near it); the
  // rest reuse the pose cached when last read. Parts with no instance this frame aren't drawn (nor their hull/shadow).)
  const LIVE = 70;
  const pose = new Float32Array(props.length * 7), seen = new Uint8Array(props.length);
  // (2026-12-22 audit: every prop within PROP_FAR went into the shadow pass, 15–85k tris, while the sun's box is ±38 m:
  // now the props near the box are drawn first and the shadow pass stops after them, see mk's onBeforeShadow)
  const sun = scene.children.find((o): o is THREE.DirectionalLight => (o as THREE.DirectionalLight).isDirectionalLight && o.castShadow);
  const SHADOW_R = (sun?.shadow.camera.right ?? 38) + 8;
  // (phase 8, 2026-12-23: props are drawn to PROP_FAR but inked only to PROP_INK, like the tiles' ink (KIT_NEAR): the
  // ones near the sun's box go first, then the inked ones, then the rest; the hull draws the first `userData.inkN`)
  const PROP_INK = KIT_NEAR;
  const drawn = new Int32Array(props.length), inked = new Int32Array(props.length), rest = new Int32Array(props.length);
  return (dt: number, cam?: THREE.Vector3) => {
    town(dt, cam);
    if (cam) sky(dt, cam);
    clock += dt;
    for (const p of all) p.n = 0;
    let nd = 0, nk = 0, nr = 0;
    const fx = sun?.target.position.x ?? 0, fz = sun?.target.position.z ?? 0;
    for (let i = 0; i < props.length; i++) {
      const o = i * 7;
      let near = !cam || !seen[i];
      if (!near) {
        const dx = Math.abs(pose[o] - cam!.x), dz = Math.abs(pose[o + 2] - cam!.z);
        if (dx > PROP_FAR + 20 || dz > PROP_FAR + 20) continue; // far ones cost for nothing
        near = dx < LIVE && dz < LIVE;
      }
      if (near) {
        const b = props[i].body, t = b.translation(), r = b.rotation();
        pose[o] = t.x, pose[o + 1] = t.y, pose[o + 2] = t.z, pose[o + 3] = r.x, pose[o + 4] = r.y, pose[o + 5] = r.z, pose[o + 6] = r.w;
        seen[i] = 1;
      }
      if (cam && (Math.abs(pose[o] - cam.x) > PROP_FAR || Math.abs(pose[o + 2] - cam.z) > PROP_FAR)) continue;
      if (!sun || (Math.abs(pose[o] - fx) < SHADOW_R && Math.abs(pose[o + 2] - fz) < SHADOW_R)) drawn[nd++] = i;
      else if (!cam || (Math.abs(pose[o] - cam.x) < PROP_INK && Math.abs(pose[o + 2] - cam.z) < PROP_INK)) inked[nk++] = i;
      else rest[nr++] = i;
    }
    const emit = (i: number) => {
      const o = i * 7;
      M.compose(v.set(pose[o], pose[o + 1], pose[o + 2]), q.set(pose[o + 3], pose[o + 4], pose[o + 5], pose[o + 6]), one);
      const kind = props[i].def.kind;
      for (const part of partsByKind.get(props[i].def.style ?? kind) ?? []) {
        if (part.palette) part.mesh.setColorAt(part.n, part.palette[(((Math.round(props[i].def.tint ?? i) + (part.shift ?? 0)) % part.palette.length) + part.palette.length) % part.palette.length]);
        part.mesh.setMatrixAt(part.n++, W.multiplyMatrices(M, part.local));
      }
      if (kind === 'light') {
        const st = lightState(clock, props[i].def.phase ?? 0);
        COLS.forEach((c, k) => {
          const on = c === st;
          lit[k].mesh.setMatrixAt(lit[k].n++, on ? W.multiplyMatrices(M, lit[k].local) : Z);
          dark[k].mesh.setMatrixAt(dark[k].n++, on ? Z : W.multiplyMatrices(M, dark[k].local));
        });
      }
    };
    for (let k = 0; k < nd; k++) emit(drawn[k]);
    for (const p of all) p.ns = p.n;
    for (let k = 0; k < nk; k++) emit(inked[k]);
    for (const p of all) p.mesh.userData.inkN = p.n;
    for (let k = 0; k < nr; k++) emit(rest[k]);
    for (const p of all) {
      p.mesh.count = p.n;
      p.mesh.visible = p.n > 0;
      if (!p.n) continue;
      p.mesh.instanceMatrix.clearUpdateRanges();
      p.mesh.instanceMatrix.addUpdateRange(0, p.n * 16);
      p.mesh.instanceMatrix.needsUpdate = true;
      if (p.palette && p.mesh.instanceColor) {
        p.mesh.instanceColor.clearUpdateRanges();
        p.mesh.instanceColor.addUpdateRange(0, p.n * 3);
        p.mesh.instanceColor.needsUpdate = true;
      }
    }
  };
}

export interface CarView {
  root: THREE.Group; // follows physics exactly
  body: THREE.Group; // springy visual offset (lean / squash)
  wheels: THREE.Group[];
  /** contact shadow under the van */
  blob: THREE.Mesh;
}

