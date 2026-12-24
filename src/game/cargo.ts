// The item being delivered, tied in the van bed. Which item it is (model, secondary motion,
// lines) comes from items.ts; riding motion is the Doll spring model: wobbles, never falls.
import * as THREE from 'three';
import { Doll } from '../sim/doll.ts';
import type { Vec3, VanGeo } from '../sim/car.ts';
import { Spring1 } from './passenger.ts';
import type { ItemDef, ItemRig } from './items.ts';
import { surfaceY } from '../sim/level.ts';
import { drawnGroundAt } from './passenger.ts';

export type CargoMode = 'waiting' | 'hop-on' | 'riding' | 'hop-off' | 'celebrate' | 'gone';

const mat = (c: number, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const v3 = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z);

export class Cargo {
  readonly group = new THREE.Group();
  readonly doll: Doll;
  readonly def: ItemDef;
  mode: CargoMode = 'waiting';
  modeT = 0;
  /** Where in the bed it rides, metres from the van's anchor (vans.ts `bedSpot`). */
  bed = { z: 0, y: 0 };
  hopDuration = 0.55;

  private rig: ItemRig;
  private spot = new THREE.Vector3();
  private hopFrom = new THREE.Vector3();
  private ropes: THREE.Mesh[] = [];
  private ropeMat = mat(0xd9b98c, 0.9);
  private ropeGrow = 0;
  private squash = new Spring1();
  private scene: THREE.Scene;
  private t = 0;
  private pop = 0;
  private impact = 0;
  private lastHeadV = new THREE.Vector3();
  private worldUp = new THREE.Vector3();

  constructor(scene: THREE.Scene, def: ItemDef) {
    this.scene = scene;
    this.def = def;
    this.doll = new Doll(def.doll);
    this.rig = def.build();
    this.rig.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    this.group.add(this.rig.root);
    scene.add(this.group);
  }

  get label(): string {
    return this.def.label;
  }

  setWaiting(x: number, z: number): void {
    this.mode = 'waiting';
    this.modeT = 0;
    this.spot.set(x, surfaceY(x, z), z);
    this.grounded = 0;
    this.pop = 0;
  }

  /** Stand on what is really drawn (the sidewalk is 0.24 m over the terrain surfaceY knows): probed once from
   *  afar and once up close while waiting (tiles may not be drawn yet far away), and once on drop-off. */
  private ground(): void {
    const y = drawnGroundAt(this.group.parent as THREE.Scene, this.spot.x, this.spot.z, this.footR, [this.group]);
    if (y !== null) this.spot.y = y;
  }
  private grounded = 0;
  private get footR(): number {
    return Math.max(0.45, this.def.r * 0.8);
  }

  hopOn(): void {
    this.mode = 'hop-on';
    this.modeT = 0;
    this.hopFrom.set(this.spot.x, this.spot.y + this.def.doll.standH, this.spot.z);
  }

  hopOff(x: number, z: number, delay = 0): void {
    this.mode = 'hop-off';
    this.modeT = -delay;
    this.hopFrom.copy(v3(this.doll.hip));
    this.spot.set(x, surfaceY(x, z), z);
    this.ground();
  }

  bump(strength: number, dir: THREE.Vector3): void {
    this.impact = Math.min(1, this.impact + 0.3 + strength);
    if (this.mode !== 'riding') return;
    const k = 5 + strength * 12;
    this.doll.kick({ x: dir.x * k, y: 2 + strength * 5, z: dir.z * k }, true);
  }

  /** `geo`: the van it rides in (its bed anchor and rope points). */
  update(dt: number, carRoot: THREE.Object3D, carVel: Vec3, airborne: boolean, geo: VanGeo): void {
    this.t += dt;
    this.modeT += dt;
    const D = this.def.doll;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(carRoot.quaternion);
    const carFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(carRoot.quaternion);
    const anchor = carRoot.localToWorld(new THREE.Vector3(geo.anchor.x, geo.anchor.y + this.bed.y, geo.anchor.z + this.bed.z));
    const sdt = Math.min(dt, 1 / 30);

    const hip = new THREE.Vector3();
    let yAxis = new THREE.Vector3(0, 1, 0);
    const facing = carFwd.clone().negate(); // items face back toward the camera
    let arms = 0.5;
    let squashTarget = 0;
    const sway = new THREE.Vector3();

    switch (this.mode) {
      case 'waiting': {
        this.pop = Math.min(1, this.pop + dt * 3);
        const dist = Math.hypot(this.spot.x - carRoot.position.x, this.spot.z - carRoot.position.z);
        if ((this.grounded < 1 && dist < 130) || (this.grounded < 2 && dist < 45)) {
          this.grounded = dist < 45 ? 2 : 1;
          this.ground();
        }
        hip.set(this.spot.x, this.spot.y + D.standH, this.spot.z);
        facing.set(0, 0, 1);
        squashTarget = Math.sin(this.t * 3) * 0.03; // breathing
        break;
      }
      case 'hop-on':
      case 'hop-off': {
        if (this.modeT < 0) {
          hip.copy(v3(this.doll.hip));
          yAxis = v3(this.doll.head).sub(hip).normalize();
          break;
        }
        const k = Math.min(1, this.modeT / this.hopDuration);
        const on = this.mode === 'hop-on';
        const end = on ? anchor.clone().addScaledVector(up, D.standH) : new THREE.Vector3(this.spot.x, this.spot.y + D.standH, this.spot.z);
        hip.lerpVectors(this.hopFrom, end, k);
        hip.y += Math.sin(k * Math.PI) * 3;
        const spin = k * Math.PI * 2; // tumbles through the air
        const dir = end.clone().sub(this.hopFrom).setY(0).normalize();
        yAxis = new THREE.Vector3(0, Math.cos(spin), 0).addScaledVector(dir, -Math.sin(spin)).normalize();
        arms = 2.4;
        if (k >= 1) {
          this.modeT = 0;
          this.impact = 0.6;
          if (on) {
            this.mode = 'riding';
            this.doll.place(hip, hip.clone().addScaledVector(up, D.neck), carVel, anchor);
            this.doll.kick({ x: 0, y: -4, z: 0 }); // plop!
            this.squash.v -= 4;
            this.ropeGrow = 0;
          } else {
            this.mode = 'celebrate';
            this.squash.v -= 3;
          }
        }
        break;
      }
      case 'riding': {
        this.doll.step(anchor, up, dt, carFwd);
        hip.copy(v3(this.doll.hip));
        yAxis = v3(this.doll.head).sub(hip).normalize();
        // squash by how much the base is pressed into the bed
        const d = hip.clone().sub(anchor).dot(up);
        squashTarget = THREE.MathUtils.clamp((D.standH - d) / Math.max(D.standH, 0.2), -0.4, 0.8) * 0.45;
        const hv = v3(this.doll.headV).sub(v3(carVel));
        const acc = hv.clone().sub(this.lastHeadV).length() / Math.max(dt, 1e-3);
        this.lastHeadV.copy(hv);
        arms = 0.5 + Math.min(1.8, acc * 0.02 + hv.length() * 0.3);
        if (airborne) arms = 2.6;
        sway.copy(hv);
        // road buzz: a small drawn shake, stronger with speed (the doll's physics is untouched)
        if (!airborne) {
          const sp = Math.min(1, Math.hypot(carVel.x, carVel.z) / 20);
          hip.addScaledVector(up, (0.003 + sp * 0.011) * (Math.sin(this.t * 71) + 0.5 * Math.sin(this.t * 113)));
        }
        break;
      }
      case 'celebrate': {
        const k = this.modeT;
        hip.set(this.spot.x, this.spot.y + D.standH + Math.abs(Math.sin(k * 7)) * 0.4 * Math.max(0, 1 - k / 1.4), this.spot.z);
        facing.set(Math.sin(-k * 5), 0, Math.cos(-k * 5));
        arms = 2.4;
        if (k > 1.3) this.pop = Math.max(0, this.pop - dt * 4);
        if (k > 1.6) this.mode = 'gone';
        break;
      }
      case 'gone':
        this.group.visible = false;
        for (const r of this.ropes) r.visible = false;
        return;
    }
    this.group.visible = true;

    let zAxis = facing.clone().addScaledVector(yAxis, -facing.dot(yAxis));
    if (zAxis.lengthSq() < 1e-4) zAxis = carFwd.clone().negate();
    zAxis.normalize();
    const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis);
    this.group.position.copy(hip);
    this.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
    this.group.scale.setScalar(this.pop);

    this.squash.step(squashTarget, 140, 7, sdt);
    this.impact = Math.max(0, this.impact - dt * 1.5);
    // sway in item space
    const inv = this.group.quaternion.clone().invert();
    this.rig.update({
      dt,
      t: this.t,
      squash: THREE.MathUtils.clamp(this.squash.x, -0.35, 0.5),
      arms,
      impact: this.impact,
      sway: sway.applyQuaternion(inv),
      up: this.worldUp.set(0, 1, 0).applyQuaternion(inv),
    });

    this.updateRopes(carRoot, geo);
  }

  private updateRopes(carRoot: THREE.Object3D, geo: VanGeo): void {
    if (this.mode !== 'riding') {
      for (const r of this.ropes) r.visible = false;
      return;
    }
    this.ropeGrow = Math.min(1, this.ropeGrow + 1 / 18);
    // rope tie points on the bed walls (car space)
    [1, -1].forEach((side, i) => {
      const a = carRoot.localToWorld(new THREE.Vector3(side * geo.cleat.x, geo.cleat.y, geo.anchor.z + this.bed.z));
      // tie around the item's waist, on its own side
      const local = this.group.worldToLocal(a.clone());
      const waist = this.group.localToWorld(new THREE.Vector3(Math.sign(local.x) * this.def.rope.x, this.def.rope.y, 0));
      const b = a.clone().lerp(waist, this.ropeGrow);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      mid.y -= 0.1;
      let r = this.ropes[i];
      if (!r) {
        r = new THREE.Mesh(new THREE.BufferGeometry(), this.ropeMat);
        r.castShadow = true;
        this.scene.add(r);
        this.ropes[i] = r;
      }
      r.geometry.dispose();
      r.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 8, 0.045, 5, false);
      r.visible = true;
    });
  }

  dispose(): void {
    this.scene.remove(this.group);
    for (const r of this.ropes) {
      this.scene.remove(r);
      r.geometry.dispose();
    }
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }
}
