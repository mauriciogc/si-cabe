// el Lago de los Patos' family (2026-12-22, user's brief): two white ducks and three yellow ducklings following one of
// them, swimming slow loops round the two ponds (sim/park.ts `swims`), bobbing, now and then dipping their heads.
// One instanced mesh (5 instances, the ducklings tinted yellow by their instance colour), no physics, no AI.
import * as THREE from 'three';
import { Builder } from './facade-kit.ts';
import { Kit } from './landmarks.ts';
import { PARK } from '../sim/level.ts';

export function ducks(kitMat: THREE.Material, groundY: (x: number, z: number) => number) {
  // one duck, facing +z: a round body, a raised tail, a head on a short neck, an orange bill, black eyes (~70 tris)
  const b = new Builder(), k = new Kit(b, 0, 0, 0, 0);
  k.ball(0xffffff, 0.3, 0, 0.12, 0, 1, 0.62, 1.35);
  k.geo(new THREE.ConeGeometry(0.14, 0.3, 4).rotateX(-Math.PI / 2 - 0.6), 0xffffff, 0, 0.2, -0.38);
  k.ball(0xffffff, 0.15, 0, 0.42, 0.26);
  k.geo(new THREE.ConeGeometry(0.06, 0.2, 4).rotateX(Math.PI / 2), 0xff9a2e, 0, 0.4, 0.44, 0, 0, 0, 1.3, 0.6, 1);
  for (const e of [-1, 1]) k.ball(0x1d1a1c, 0.03, e * 0.11, 0.46, 0.33);
  const mesh = new THREE.InstancedMesh(b.geo()!, kitMat, 5);
  mesh.userData.ink = true;
  const cols = [0xffffff, 0xffffff, 0xffd84a, 0xffd84a, 0xffd84a];
  cols.forEach((c, i) => mesh.setColorAt(i, new THREE.Color(c)));
  mesh.frustumCulled = false;
  const L = PARK.lake.swims, y0 = groundY(L[0].c.x, L[0].c.z) + 0.14;
  // who swims where: the mother on the west pond with her three ducklings behind her, the father on the east pond
  const who = [
    { pond: 0, lag: 0, s: 1, speed: 0.045 }, { pond: 1, lag: 0, s: 1, speed: -0.05 },
    { pond: 0, lag: 0.07, s: 0.55, speed: 0.045 }, { pond: 0, lag: 0.12, s: 0.55, speed: 0.045 }, { pond: 0, lag: 0.17, s: 0.55, speed: 0.045 },
  ];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const update = (t: number) => {
    for (let i = 0; i < 5; i++) {
      const w = who[i], P = L[w.pond], a = t * w.speed * Math.PI * 2 * 0.25 - w.lag * Math.PI * 2;
      // a loop with a wobble so it isn't a perfect ellipse
      const wob = 1 + 0.12 * Math.sin(a * 3 + w.pond);
      const x = P.c.x + Math.cos(a) * P.a * wob, z = P.c.z + Math.sin(a) * P.b * wob;
      const dx = -Math.sin(a) * P.a * Math.sign(w.speed), dz = Math.cos(a) * P.b * Math.sign(w.speed);
      // the adults dip their heads now and then (a tilt forward for a second every ~9 s)
      const dip = i < 2 ? Math.max(0, Math.sin(t * 0.7 + i * 2.1) - 0.93) * 6 : 0;
      e.set(dip * 0.5 + Math.sin(t * 2.3 + i) * 0.04, Math.atan2(dx, dz), Math.sin(t * 1.7 + i * 1.3) * 0.05, 'YXZ');
      q.setFromEuler(e);
      v.set(x, y0 + Math.sin(t * 2 + i * 0.9) * 0.025, z);
      sc.setScalar(w.s * 1.15);
      m4.compose(v, q, sc);
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { root: mesh as THREE.Object3D, update, x: L[0].c.x, z: L[0].c.z };
}
