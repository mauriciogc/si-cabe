// Arcade car on top of Rapier's ray-cast vehicle controller.
// Pure simulation: no rendering, so the lab can run it headless.
import RAPIER from '@dimforge/rapier3d-compat';
import type { CarTuning } from './tuning.ts';

export interface CarInput {
  throttle: number; // -1..1, negative = brake / reverse
  steer: number; // -1..1, positive = right
  handbrake: boolean;
}

export const NO_INPUT: CarInput = { throttle: 0, steer: 0, handbrake: false };

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** A van's physical layout (car forward is +Z, up is +Y, right is -X). Each van (sim/vans.ts) has its own; the
 * wheel radius and suspension live in its CarTuning. */
export interface VanGeo {
  /** chassis box half extents */
  chassis: { hx: number; hy: number; hz: number };
  /** the cab on top of the chassis, front half: collision shape only, no mass */
  cab: { hx: number; hy: number; hz: number; z: number };
  /** where cargo is tied: middle of the open bed floor */
  anchor: Vec3;
  /** passenger seat inside the cab (right side, the player drives on the left) */
  seat: Vec3;
  /** the rope tie points on the bed walls' tops: (±x, y) at the anchor's z */
  cleat: { x: number; y: number };
  /** wheel mounts: ±x, front / rear z, y */
  wheelX: number;
  wheelZF: number;
  wheelZR: number;
  wheelY: number;
}

/** La Chiquita's layout (the approved original). */
export const CHIQUITA_GEO: VanGeo = {
  chassis: { hx: 0.95, hy: 0.38, hz: 1.75 },
  cab: { hx: 0.86, hy: 0.46, hz: 0.78, z: 0.8 },
  anchor: { x: 0, y: 0.38, z: -0.9 },
  seat: { x: -0.36, y: 0.5, z: 0.7 },
  cleat: { x: 0.89, y: 0.74 },
  wheelX: 0.86,
  wheelZF: 1.2,
  wheelZR: -1.15,
  wheelY: -0.12,
};

export function qRotate(q: { x: number; y: number; z: number; w: number }, v: Vec3): Vec3 {
  // v' = q * v * q^-1
  const ix = q.w * v.x + q.y * v.z - q.z * v.y;
  const iy = q.w * v.y + q.z * v.x - q.x * v.z;
  const iz = q.w * v.z + q.x * v.y - q.y * v.x;
  const iw = -q.x * v.x - q.y * v.y - q.z * v.z;
  return {
    x: ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
    y: iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
    z: iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x,
  };
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class CarSim {
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly vehicle: RAPIER.DynamicRayCastVehicleController;
  tuning: CarTuning;
  readonly geo: VanGeo;

  steerAngle = 0; // current front wheel angle (rad, + = left, Rapier convention)
  grounded = 0; // wheels in contact
  airTime = 0; // seconds since all wheels left the ground
  lastAirTime = 0; // duration of the last completed jump
  landingSpeed = 0; // downward speed at the moment of the last landing
  flippedTime = 0;
  braking = false; // pressing against the motion while grounded (for skid fx)
  unflips = 0; // auto-recoveries, counted for the lab
  slip = 0; // 0..1 sideways slide amount, for skid fx

  private world: RAPIER.World;
  private spawn: { pos: Vec3; yaw: number };

  constructor(world: RAPIER.World, tuning: CarTuning, pos: Vec3, yaw = 0, geo: VanGeo = CHIQUITA_GEO) {
    this.world = world;
    this.tuning = tuning;
    this.geo = geo;
    this.spawn = { pos: { ...pos }, yaw };

    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y, pos.z)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
      .setLinearDamping(0.05)
      .setAngularDamping(0.6)
      .setCanSleep(false)
      .setCcdEnabled(true);
    this.body = world.createRigidBody(desc);

    const c = geo.chassis, cab = geo.cab;
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(c.hx, c.hy, c.hz)
        .setFriction(0.25)
        .setRestitution(0.15)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(2000),
      this.body,
    );
    // delivery van cab (front half): collision shape only, no mass
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(cab.hx, cab.hy, cab.hz)
        .setTranslation(0, c.hy + cab.hy, cab.z)
        .setDensity(0)
        .setFriction(0.25),
      this.body,
    );

    this.vehicle = world.createVehicleController(this.body);
    this.vehicle.indexUpAxis = 1;
    this.vehicle.setIndexForwardAxis = 2;

    const wheels: [number, number][] = [
      [geo.wheelX, geo.wheelZF], // 0 front left
      [-geo.wheelX, geo.wheelZF], // 1 front right
      [geo.wheelX, geo.wheelZR], // 2 rear left
      [-geo.wheelX, geo.wheelZR], // 3 rear right
    ];
    for (const [x, z] of wheels) {
      this.vehicle.addWheel(
        { x, y: geo.wheelY, z },
        { x: 0, y: -1, z: 0 },
        { x: -1, y: 0, z: 0 },
        tuning.restLength,
        tuning.wheelRadius,
      );
    }
    this.applyTuning(tuning);
  }

  applyTuning(t: CarTuning): void {
    this.tuning = t;
    this.world.gravity = { x: 0, y: -t.gravity, z: 0 };
    const c = this.geo.chassis;
    const w = c.hx * 2, h = c.hy * 2, l = c.hz * 2;
    const k = (t.mass / 12) * t.inertiaScale;
    this.collider.setMassProperties(
      t.mass,
      { x: 0, y: t.comHeight, z: 0.05 },
      { x: k * (h * h + l * l), y: k * (w * w + l * l), z: k * (w * w + h * h) },
      { x: 0, y: 0, z: 0, w: 1 },
    );
    for (let i = 0; i < 4; i++) {
      const v = this.vehicle;
      v.setWheelRadius(i, t.wheelRadius);
      v.setWheelSuspensionRestLength(i, t.restLength);
      v.setWheelSuspensionStiffness(i, t.stiffness);
      v.setWheelSuspensionCompression(i, t.compression);
      v.setWheelSuspensionRelaxation(i, t.relaxation);
      v.setWheelMaxSuspensionTravel(i, t.maxTravel);
      v.setWheelMaxSuspensionForce(i, 1e6);
      v.setWheelFrictionSlip(i, t.frictionSlip);
      v.setWheelSideFrictionStiffness(i, t.sideStiffness);
    }
  }

  // ---- state helpers -------------------------------------------------------

  position(): Vec3 {
    return this.body.translation();
  }
  rotation() {
    return this.body.rotation();
  }
  forward(): Vec3 {
    return qRotate(this.body.rotation(), { x: 0, y: 0, z: 1 });
  }
  up(): Vec3 {
    return qRotate(this.body.rotation(), { x: 0, y: 1, z: 0 });
  }
  right(): Vec3 {
    return qRotate(this.body.rotation(), { x: -1, y: 0, z: 0 });
  }
  /** Where the cargo is tied, in world space. */
  cargoAnchor(): Vec3 {
    const p = this.body.translation();
    const o = qRotate(this.body.rotation(), this.geo.anchor);
    return { x: p.x + o.x, y: p.y + o.y, z: p.z + o.z };
  }

  /** Signed forward speed (m/s). */
  speed(): number {
    const v = this.body.linvel();
    const f = this.forward();
    return v.x * f.x + v.y * f.y + v.z * f.z;
  }
  lateralSpeed(): number {
    const v = this.body.linvel();
    const r = this.right();
    return v.x * r.x + v.y * r.y + v.z * r.z;
  }

  reset(pos?: Vec3, yaw?: number): void {
    const p = pos ?? this.spawn.pos;
    const y = yaw ?? this.spawn.yaw;
    this.body.setTranslation(p, true);
    this.body.setRotation({ x: 0, y: Math.sin(y / 2), z: 0, w: Math.cos(y / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steerAngle = 0;
    this.airTime = 0;
    this.flippedTime = 0;
  }

  /** Put the car back on its wheels where it is, keeping its heading. */
  unflip(): void {
    const p = this.position();
    const f = this.forward();
    const yaw = Math.atan2(f.x, f.z);
    this.reset({ x: p.x, y: p.y + 1.6, z: p.z }, yaw);
  }

  // ---- step ----------------------------------------------------------------

  /** Call once per fixed step, before world.step(). */
  /** This step's multipliers from the vans' abilities and the sand (game/abilities.ts); the tuning is never changed. */
  boost = { top: 1, accel: 1, brake: 1, steer: 1 };

  /** An instant push along the heading (La Trompo's turbo). */
  push(dv: number): void {
    const lv = this.body.linvel(), f = this.forward();
    this.body.setLinvel({ x: lv.x + f.x * dv, y: lv.y + f.y * dv, z: lv.z + f.z * dv }, true);
  }

  update(input: CarInput, dt: number): void {
    const t = this.tuning;
    const top = t.topSpeed * this.boost.top;
    const v = this.vehicle;
    const speed = this.speed();
    const absSpeed = Math.abs(speed);
    // Rapier forces persist between steps: clear last step's downforce
    this.body.resetForces(true);

    // steering: wheel angle fades with speed, follows input smoothly
    const maxSteer = lerp(t.steerLow, t.steerHigh, clamp(absSpeed / t.steerFadeSpeed, 0, 1));
    const target = -input.steer * maxSteer;
    this.steerAngle += (target - this.steerAngle) * (1 - Math.exp(-t.steerRate * dt));
    v.setWheelSteering(0, this.steerAngle);
    v.setWheelSteering(1, this.steerAngle);

    // drive / brake / reverse
    let force = 0;
    const thr = input.throttle;
    if (thr > 0) {
      if (speed < -1) force = t.brakeForce * this.boost.brake * thr;
      else if (speed < top) force = t.engineForce * this.boost.accel * thr * (1 - 0.5 * (speed / top) ** 2);
    } else if (thr < 0) {
      if (speed > 1) force = t.brakeForce * this.boost.brake * thr;
      else if (speed > -t.reverseTopSpeed) force = t.reverseForce * thr;
    }
    for (let i = 0; i < 4; i++) v.setWheelEngineForce(i, force / 4);

    // handbrake: lock rear wheels and loosen their side grip
    const hb = input.handbrake;
    const rearSide = hb ? t.handbrakeSideStiffness : t.sideStiffness;
    v.setWheelSideFrictionStiffness(2, rearSide);
    v.setWheelSideFrictionStiffness(3, rearSide);
    v.setWheelBrake(2, hb ? 40 : 0);
    v.setWheelBrake(3, hb ? 40 : 0);
    v.setWheelBrake(0, 0);
    v.setWheelBrake(1, 0);

    v.updateVehicle(dt, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);

    let grounded = 0;
    for (let i = 0; i < 4; i++) if (v.wheelIsInContact(i)) grounded++;
    this.grounded = grounded;

    const lv = this.body.linvel();
    const av = this.body.angvel();
    const up = this.up();
    const fwd = this.forward();
    const right = this.right();

    if (grounded >= 2) {
      if (this.airTime > 0) {
        this.lastAirTime = this.airTime;
      }
      if (this.airTime > 0) this.landingSpeed = Math.max(0, -lv.y);
      this.airTime = 0;

      // yaw assist: pull turn rate toward a target proportional to steer
      const dir = speed >= 0 ? 1 : -1;
      const speedFactor = clamp(absSpeed / 5, 0, 1);
      const boost = hb ? t.handbrakeYawBoost : 1;
      const desiredYaw = -input.steer * t.yawRate * speedFactor * dir * boost;
      const a = 1 - Math.exp(-t.yawAssist * this.boost.steer * dt);
      // yaw around the car's up axis
      const curYaw = av.x * up.x + av.y * up.y + av.z * up.z;
      const dYaw = (desiredYaw - curYaw) * a;
      av.x += up.x * dYaw;
      av.y += up.y * dYaw;
      av.z += up.z * dYaw;

      // grip assist: bleed sideways velocity
      const lat = lv.x * right.x + lv.y * right.y + lv.z * right.z;
      const g = 1 - Math.exp(-(hb ? t.handbrakeGrip : t.gripAssist) * dt);
      lv.x -= right.x * lat * g;
      lv.y -= right.y * lat * g;
      lv.z -= right.z * lat * g;
      this.slip = clamp(Math.abs(lat) / 8, 0, 1);

      // arcade brake: pressing against the direction of motion bites hard
      this.braking = (thr < 0 && speed > 1) || (thr > 0 && speed < -1);
      if (this.braking) {
        const d = Math.min(absSpeed, t.brakeAssist * Math.abs(thr) * dt) * Math.sign(speed);
        lv.x -= fwd.x * d;
        lv.y -= fwd.y * d;
        lv.z -= fwd.z * d;
      }

      // slopes: speed barely changes on hills (up: gravity's pull mostly cancelled; down: its push mostly cancelled)
      const slope = fwd.y; // sine of the climb along the heading
      if (speed > 2 && slope > 0.02 && thr > 0) {
        const d = t.gravity * slope * t.slopeUp * dt;
        lv.x += fwd.x * d;
        lv.y += fwd.y * d;
        lv.z += fwd.z * d;
      } else if (speed > 2 && slope < -0.02) {
        const cap = t.topSpeed * t.slopeMaxSpeed;
        const d = -t.gravity * -slope * t.slopeDown * dt - (speed > cap ? Math.min(speed - cap, 8 * dt) : 0);
        lv.x += fwd.x * d;
        lv.y += fwd.y * d;
        lv.z += fwd.z * d;
      }

      // coast drag
      if (input.throttle === 0 && absSpeed > 0.05) {
        const d = Math.min(absSpeed, t.coastDrag * dt) * Math.sign(speed);
        lv.x -= fwd.x * d;
        lv.y -= fwd.y * d;
        lv.z -= fwd.z * d;
      }
      // hill hold (La Serrana): stopped on a slope with the pedals off, she doesn't roll back
      if (t.hillHold > 0 && input.throttle === 0 && absSpeed < 2 && Math.abs(fwd.y) > 0.02) {
        const h = Math.min(1, t.hillHold * 12 * dt) * speed;
        lv.x -= fwd.x * h;
        lv.y -= fwd.y * h;
        lv.z -= fwd.z * h;
      }
      this.body.setLinvel(lv, true);
      this.body.setAngvel(av, true);

      // downforce keeps it planted at speed
      const df = t.downforce * absSpeed;
      this.body.addForce({ x: -up.x * df, y: -up.y * df, z: -up.z * df }, true);
    } else {
      if (grounded === 0) {
        // take-off: pop a bit higher than physics would
        if (this.airTime === 0 && lv.y > 2) lv.y *= t.jumpLift;
        // fall faster than we rise: floaty apex, snappy landing
        if (lv.y < 0 && t.fallGravity > 1) {
          const extra = t.gravity * (t.fallGravity - 1) * t.mass;
          this.body.addForce({ x: 0, y: -extra, z: 0 }, true);
        }
        this.airTime += dt;
      }
      this.slip = 0;
      // self-level: spin around (up x worldUp) = (-up.z, 0, up.x), and allow some air steering
      const k = t.airUpright * dt;
      av.x += -up.z * k;
      av.z += up.x * k;
      av.y += -input.steer * t.airYaw * dt;
      // gentle damping of tumbling
      av.x *= 1 - 0.8 * dt;
      av.z *= 1 - 0.8 * dt;
      this.body.setAngvel(av, true);
      this.body.setLinvel(lv, true);
    }

    // auto-unflip when stuck upside down
    if (up.y < 0.25 && absSpeed < 2) {
      this.flippedTime += dt;
      if (this.flippedTime > 1.2) {
        this.unflips++;
        this.unflip();
      }
    } else {
      this.flippedTime = 0;
    }
  }

  /** Wheel visual transforms in chassis space. */
  wheelVisual(i: number): { x: number; y: number; z: number; steer: number; spin: number; contact: boolean } {
    const v = this.vehicle;
    const cp = v.wheelChassisConnectionPointCs(i)!;
    const len = v.wheelSuspensionLength(i) ?? this.tuning.restLength;
    return {
      x: cp.x,
      y: cp.y - len,
      z: cp.z,
      steer: v.wheelSteering(i) ?? 0,
      spin: v.wheelRotation(i) ?? 0,
      contact: v.wheelIsInContact(i),
    };
  }

  dispose(): void {
    this.world.removeVehicleController(this.vehicle);
    this.world.removeRigidBody(this.body);
  }
}
