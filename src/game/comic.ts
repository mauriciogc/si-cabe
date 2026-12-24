// Effects for the "Caricatura 3D" style: soft dissolving dust and tyre smoke (one colour), a landing shock ring,
// and on crashes the van sheds a few bouncing hex nuts.
// Pure visuals: nothing here touches the simulation.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { surfaceY } from '../sim/level.ts';

/** A hex nut (with its hole), radius 1, centred. */
function nutGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    if (i === 0) s.moveTo(Math.cos(a), Math.sin(a));
    else s.lineTo(Math.cos(a), Math.sin(a));
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.45, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.55, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1, curveSegments: 10 });
  g.center();
  return g;
}

/** A bolt: hex head and a ridged shaft, about 2 long along Y, centred. */
function boltGeometry(): THREE.BufferGeometry {
  const head = new THREE.CylinderGeometry(0.75, 0.75, 0.45, 6).translate(0, 0.78, 0);
  const shaft = new THREE.CylinderGeometry(0.33, 0.33, 1.5, 10).translate(0, -0.2, 0);
  const parts: THREE.BufferGeometry[] = [head, shaft];
  for (let i = 0; i < 4; i++) parts.push(new THREE.TorusGeometry(0.33, 0.07, 4, 10).rotateX(Math.PI / 2).translate(0, -0.75 + i * 0.3, 0)); // thread
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()));
  return g;
}

interface Nut { mesh: THREE.Mesh; life: number; vel: THREE.Vector3; spin: THREE.Vector3; size: number }

/** Soft cel-lit clouds with no ink line (tyre smoke, ground dust): they swell as they rise and dissolve into
 * wisps (noise cut-out) instead of shrinking. Own toon material, so the looks sweep leaves them alone. */
const WHITE = new THREE.Color(0xffffff), TMP_C = new THREE.Color();
class Clouds {
  private mesh: THREE.InstancedMesh;
  private aLife: THREE.InstancedBufferAttribute;
  private life: Float32Array;
  private pos: Float32Array;
  private vel: Float32Array;
  private size: Float32Array;
  private span: Float32Array;
  private rise: Float32Array;
  private next = 0;
  private warm = 0; // frames left before an idle cloud mesh may hide (see update)
  private dummy = new THREE.Object3D();
  private count: number;
  private tints: Uint32Array; // per puff
  private drawnTint: Uint32Array; // per instance slot (the live puffs are packed in front every frame)

  constructor(parent: THREE.Object3D, color: number, shade: number, count: number) {
    this.count = count;
    this.tints = new Uint32Array(count).fill(0xffffff);
    this.drawnTint = new Uint32Array(count).fill(0xffffff);
    const geo = new THREE.SphereGeometry(0.5, 11, 8);
    this.aLife = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
    this.aLife.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aLife', this.aLife);
    const mat = new THREE.MeshToonMaterial({ color, emissive: shade, emissiveIntensity: 0.18 });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader =
        'attribute float aLife; varying float vLife; varying vec3 vDis;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n  vLife = aLife; vDis = position * 2.2 + instanceMatrix[3].xyz * 0.37;',
        );
      sh.fragmentShader =
        `varying float vLife; varying vec3 vDis;
        float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float vn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
        ` +
        sh.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          float dn = vn3(vDis) * .65 + vn3(vDis * 2.3) * .35;
          if (dn < pow(1. - vLife, 1.3) * 1.1 - .08) discard;`,
        );
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.warm = 10;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.life = new Float32Array(count);
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.size = new Float32Array(count);
    this.span = new Float32Array(count).fill(1);
    this.rise = new Float32Array(count);
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, this.dummy.matrix), this.mesh.setColorAt(i, WHITE);
    this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    parent.add(this.mesh);
  }

  /** tint: × the cloud's colour (La Trompo's charged drift smoke), white = as it is */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, span: number, rise: number, tint = 0xffffff): void {
    const i = this.next;
    this.next = (this.next + 1) % this.count;
    this.tints[i] = tint;
    this.life[i] = 1;
    this.mesh.visible = true;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.size[i] = size;
    this.span[i] = span;
    this.rise[i] = rise;
  }

  /** vx/vz: the van's velocity; the smoke keeps a bit of it so it trails as one plume, not dots. */
  trail(x: number, y: number, z: number, strength: number, vx: number, vz: number, tint = 0xffffff): void {
    this.emit(
      x + (Math.random() - 0.5) * 0.5, y, z + (Math.random() - 0.5) * 0.5,
      vx * 0.35 + (Math.random() - 0.5) * 1.6, 0.5 + Math.random() * 0.6, vz * 0.35 + (Math.random() - 0.5) * 1.6,
      0.9 + strength * 0.6 + Math.random() * 0.4, 0.8, 0.8, tint,
    );
  }

  update(dt: number): void {
    if (dt <= 0) return;
    if (!this.mesh.visible) return;
    // (phase 8, 2026-12-23: the live puffs are packed into the first instance slots and only those are drawn: all 200
    // went to the GPU while any one was alive, 31k tris a frame for a few puffs)
    const L = this.aLife.array as Float32Array;
    let live = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] = Math.max(0, this.life[i] - dt / this.span[i]);
      if (this.life[i] <= 0) continue;
      const j = i * 3;
      const drag = 1 - Math.min(1, 2.5 * dt);
      this.vel[j] *= drag;
      this.vel[j + 2] *= drag;
      this.vel[j + 1] = this.vel[j + 1] * drag + this.rise[i] * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] = Math.max(surfaceY(this.pos[j], this.pos[j + 2]) + 0.15, this.pos[j + 1] + this.vel[j + 1] * dt);
      this.pos[j + 2] += this.vel[j + 2] * dt;
      const age = 1 - this.life[i];
      // quick swell, then keeps growing slowly while it dissolves; a bit flattened at first (hugs the ground)
      const s = this.size[i] * 0.5 * (age < 0.08 ? 0.4 + (age / 0.08) * 0.6 : 1) * (0.7 + age * 1.1);
      this.dummy.position.set(this.pos[j], this.pos[j + 1], this.pos[j + 2]);
      this.dummy.scale.set(s, s * (0.7 + age * 0.3), s);
      this.dummy.updateMatrix();
      const k = live++;
      this.mesh.setMatrixAt(k, this.dummy.matrix);
      L[k] = this.life[i];
      if (this.drawnTint[k] !== this.tints[i]) {
        this.drawnTint[k] = this.tints[i];
        this.mesh.setColorAt(k, TMP_C.set(this.tints[i]));
        this.mesh.instanceColor!.needsUpdate = true;
      }
    }
    // (with no puff alive nothing is drawn nor uploaded; the first frames draw one zero-sized puff anyway, so its
    // shader compiles at the start and not on the first drift)
    this.mesh.count = live || (this.warm > 0 ? 1 : 0);
    this.mesh.instanceMatrix.clearUpdateRanges();
    this.mesh.instanceMatrix.addUpdateRange(0, this.mesh.count * 16);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.aLife.clearUpdateRanges();
    this.aLife.addUpdateRange(0, this.mesh.count);
    this.aLife.needsUpdate = true;
    if (!live && --this.warm <= 0) this.mesh.visible = false;
  }
}

const COIN_POOL = 40, COIN_LIFE = 1.3; // pool, seconds a coin lives

/** The payout coin's face (ui/icons.ts COIN): sun yellow with a darker gold ring and the ink edge. */
function coinFace(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#3a2f2a'; // the ink edge (an unlit coin gets no ink hull from the looks)
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#f9c23c';
  g.beginPath();
  g.arc(32, 32, 27, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#d99a1e';
  g.lineWidth = 8;
  g.beginPath();
  g.arc(32, 32, 20, 0, Math.PI * 2);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Comic {
  /** Nuts live here: the looks give everything under it the strong ink line. */
  readonly group = new THREE.Group();
  private dust: Clouds; // landings, crashes, wheelspin, tyre smoke: one colour for all of it
  private nuts: Nut[] = [];
  private rings: { mesh: THREE.Mesh; life: number; size: number }[] = [];
  /** Tip coins (user 2026-12-19: tips went unnoticed; like the crash nuts, coins jump off the van). */
  private coinsP: Nut[] = [];

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.dust = new Clouds(scene, 0xf7f1e8, 0x8d86b8, 200);
    const geos = [nutGeometry(), boltGeometry()];
    const mat = new THREE.MeshStandardMaterial({ color: 0xc3c8d4, roughness: 0.3 });
    const ringGeo = new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xfff3da, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
      mesh.visible = false;
      mesh.renderOrder = 2;
      scene.add(mesh);
      this.rings.push({ mesh, life: 0, size: 1 });
    }
    // the payout's coin (ui/icons.ts COIN) in 3D, small: sun-yellow faces with the darker gold ring, unlit so it stays
    // bright (the toon look darkened a lit one); its ink edge is painted on (dark rim and side)
    const coinGeo = new THREE.CylinderGeometry(1, 1, 0.24, 18).rotateX(Math.PI / 2);
    const coinMat = [new THREE.MeshBasicMaterial({ color: 0x3a2f2a }), ...Array(2).fill(new THREE.MeshBasicMaterial({ map: coinFace() }))];
    for (let i = 0; i < COIN_POOL; i++) {
      const mesh = new THREE.Mesh(coinGeo, coinMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.coinsP.push({ mesh, life: 0, vel: new THREE.Vector3(), spin: new THREE.Vector3(), size: 1 });
    }
    for (let i = 0; i < 18; i++) {
      const mesh = new THREE.Mesh(geos[i % 2], mat); // nuts and bolts, alternating
      mesh.visible = false;
      this.group.add(mesh);
      this.nuts.push({ mesh, life: 0, vel: new THREE.Vector3(), spin: new THREE.Vector3(), size: 1 });
    }
  }

  /** A puff of ground dust (wheelspin, small kicks). */
  kick(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, tint = 0xffffff): void {
    this.dust.emit(x, y, z, vx, vy, vz, size * 1.4, 0.8, 0.4, tint);
  }

  /** Tyre smoke while drifting or braking hard. */
  skid(x: number, y: number, z: number, strength: number, vx = 0, vz = 0, tint = 0xffffff): void {
    this.dust.trail(x, y, z, strength, vx, vz, tint);
  }

  /** Tight turn without a real slide: a thinner wisp than a drift. */
  scuff(x: number, y: number, z: number, vx = 0, vz = 0): void {
    this.dust.emit(
      x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4,
      vx * 0.35 + (Math.random() - 0.5), 0.4 + Math.random() * 0.4, vz * 0.35 + (Math.random() - 0.5),
      0.5 + Math.random() * 0.3, 0.6, 0.6,
    );
  }

  /** Comic dust explosion: a ring of fat puffs bursting out and a couple on top. */
  poof(x: number, y: number, z: number, s: number, ringR = 0.6): void {
    const n = Math.round(6 + s * 6);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const sp = 2.5 + s * 4 + Math.random() * 1.5;
      this.dust.emit(x + Math.cos(a) * ringR, y, z + Math.sin(a) * ringR, Math.cos(a) * sp, 0.6 + Math.random() * 1.5, Math.sin(a) * sp, 1 + s * 1 + Math.random() * 0.4, 0.7 + s * 0.3, 0.7);
    }
    for (let i = 0; i < 1 + s * 2; i++)
      this.dust.emit(x + (Math.random() - 0.5), y + 0.3, z + (Math.random() - 0.5), (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, 1.2 + s * 0.8, 0.8, 1);
  }

  /** Landing: a shock ring runs out across the ground under a dust poof. */
  landing(x: number, z: number, s: number): void {
    const gy = surfaceY(x, z);
    this.poof(x, gy + 0.3, z, s, 1.6);
    const r = this.rings.find((q) => q.life <= 0);
    if (!r || s < 0.15) return;
    r.life = 1;
    r.size = 3 + s * 5;
    r.mesh.position.set(x, gy + 0.08, z);
    r.mesh.visible = true;
  }

  /** Crash: a dust poof and a few hex nuts pop off the van and bounce away. */
  impact(x: number, y: number, z: number, s: number): void {
    this.poof(x, Math.max(0.3, y - 0.6), z, s * 0.7, 0.3);
    const n = Math.round(2 + s * 5);
    for (let i = 0, k = 0; i < this.nuts.length && k < n; i++) {
      const nt = this.nuts[i];
      if (nt.life > 0) continue;
      k++;
      const a = Math.random() * Math.PI * 2;
      const sp = 1.5 + Math.random() * 3 + s * 2;
      nt.life = 1;
      nt.size = 0.13 + Math.random() * 0.07;
      nt.vel.set(Math.cos(a) * sp, 4 + Math.random() * 3 + s * 2, Math.sin(a) * sp);
      nt.spin.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18);
      nt.mesh.position.set(x, y, z);
      nt.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      nt.mesh.visible = true;
    }
  }

  /** A tip (user 2026-12-21: like the crash nuts, but smaller, brighter and more of them): small coins burst off the
   *  van, tumble, bounce on the ground and wink out. (vx, vz) = van velocity. */
  coins(x: number, y: number, z: number, n: number, vx = 0, vz = 0): void {
    const m = n * 3;
    for (let i = 0, k = 0; i < this.coinsP.length && k < m; i++) {
      const c = this.coinsP[i];
      if (c.life > 0) continue;
      k++;
      const a = Math.random() * Math.PI * 2, sp = 1.2 + Math.random() * 2.4;
      c.life = 1;
      c.size = 0.1 + Math.random() * 0.03;
      c.vel.set(vx * 0.9 + Math.cos(a) * sp, 3.5 + Math.random() * 3, vz * 0.9 + Math.sin(a) * sp);
      c.spin.set((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20);
      c.mesh.position.set(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6);
      c.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      c.mesh.visible = true;
    }
  }

  update(dt: number): void {
    this.dust.update(dt);
    if (dt > 0)
      for (const c of this.coinsP) {
        if (c.life <= 0) continue;
        c.life -= dt / COIN_LIFE;
        c.vel.y -= 18 * dt;
        const p = c.mesh.position;
        p.addScaledVector(c.vel, dt);
        const floor = surfaceY(p.x, p.z) + c.size * 0.4;
        if (p.y < floor) {
          // a tinny bounce or two, then they skid flat
          p.y = floor;
          c.vel.y = Math.abs(c.vel.y) * 0.45;
          c.vel.x *= 0.6;
          c.vel.z *= 0.6;
          c.spin.multiplyScalar(0.6);
        }
        c.mesh.rotation.x += c.spin.x * dt;
        c.mesh.rotation.y += c.spin.y * dt;
        c.mesh.rotation.z += c.spin.z * dt;
        const age = 1 - c.life;
        const sc = age < 0.05 ? age / 0.05 : c.life < 0.2 ? c.life / 0.2 : 1;
        c.mesh.scale.setScalar(c.size * sc);
        if (c.life <= 0) c.mesh.visible = false;
      }
    if (dt > 0)
      for (const r of this.rings) {
        if (r.life <= 0) continue;
        r.life -= dt / 0.45;
        const age = 1 - r.life;
        r.mesh.scale.setScalar(r.size * (1 - (1 - age) ** 3)); // fast out, eases at the edge
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, r.life) * 0.9;
        if (r.life <= 0) r.mesh.visible = false;
      }
    if (dt > 0)
      for (const nt of this.nuts) {
        if (nt.life <= 0) continue;
        nt.life -= dt / 1.8;
        nt.vel.y -= 18 * dt;
        nt.mesh.position.addScaledVector(nt.vel, dt);
        const floor = surfaceY(nt.mesh.position.x, nt.mesh.position.z) + nt.size * 0.6;
        if (nt.mesh.position.y < floor) {
          // bounce with a little clatter: lose speed and spin each hit, then settle
          nt.mesh.position.y = floor;
          nt.vel.y = Math.abs(nt.vel.y) * 0.42;
          nt.vel.x *= 0.65;
          nt.vel.z *= 0.65;
          nt.spin.multiplyScalar(0.6);
          if (nt.vel.y < 0.8) {
            nt.vel.y = 0;
            nt.mesh.rotation.x += (Math.round(nt.mesh.rotation.x / Math.PI) * Math.PI + Math.PI / 2 - nt.mesh.rotation.x) * 0.3; // lie flat
          }
        }
        nt.mesh.rotation.x += nt.spin.x * dt;
        nt.mesh.rotation.y += nt.spin.y * dt;
        nt.mesh.rotation.z += nt.spin.z * dt;
        const age = 1 - nt.life;
        const sc = age < 0.06 ? age / 0.06 : nt.life < 0.2 ? nt.life / 0.2 : 1;
        nt.mesh.scale.setScalar(nt.size * sc);
        if (nt.life <= 0) nt.mesh.visible = false;
      }
  }
}
