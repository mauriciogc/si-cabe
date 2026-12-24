// "Wobble doll" passenger tied to the car roof: two point masses (hip, head) on springs.
// Pure math, independent of Rapier, so it can never fall off or disturb the car's handling.
import type { Vec3 } from './car.ts';

export interface DollTuning {
  standH: number; // hip height above the roof anchor
  neck: number; // hip→head distance (rigid)
  hipK: number; // hip spring to its rest spot (per unit mass)
  hipDamp: number;
  headK: number; // upright restoring spring on the head (low = floppy)
  headDamp: number;
  rope: number; // max distance of the hip from the anchor
  gravity: number;
}

export const DEFAULT_DOLL: DollTuning = {
  standH: 0.45,
  neck: 0.85,
  hipK: 260,
  hipDamp: 9,
  headK: 95,
  headDamp: 3.5,
  rope: 0.75,
  gravity: 22,
};

/** Giant teddy bear in the van bed: a bit taller and softer. */
export const BEAR_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.42, neck: 0.95, headK: 80, headDamp: 3.2 };

/** Floor lamp: heavy base, tall thin pole, loose top: whips like an inverted pendulum. */
export const LAMP_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.12, neck: 2.0, hipK: 420, hipDamp: 16, headK: 26, headDamp: 1.3, rope: 0.35 };

/** Sofa: way wider than the bed, sitting on top of the bed walls; heavy, slow, big rocking. */
export const SOFA_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.7, neck: 0.9, hipK: 300, hipDamp: 10, headK: 130, headDamp: 5, rope: 0.95 };

/** Wedding cake, three tiers: soft and tall, leans a lot in the curves (like jelly), then rights itself. */
export const CAKE_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.3, neck: 1.0, hipK: 320, hipDamp: 13, headK: 52, headDamp: 2.4, rope: 0.4 };

/** Giant fishbowl: low and fairly stiff; the show is the water inside. */
export const BOWL_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.35, neck: 0.7, hipK: 300, hipDamp: 12, headK: 120, headDamp: 4.5, rope: 0.45 };

/** Retro fridge: tall and heavy, rocks slowly; the door does the rest. */
export const FRIDGE_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.55, neck: 1.0, hipK: 340, hipDamp: 12, headK: 150, headDamp: 5.5, rope: 0.5 };

/** Old TV on legs: squat and fairly stiff; the antennas do the waving. */
export const TV_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.42, neck: 0.75, hipK: 320, hipDamp: 12, headK: 125, headDamp: 4.8, rope: 0.45 };

/** A stack of moving boxes: tall, a bit loose, sways like a tower of cardboard. */
export const BOXES_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.4, neck: 1.0, hipK: 300, hipDamp: 11, headK: 75, headDamp: 3, rope: 0.45 };

/** Giant potted plant: heavy pot, tall soft top. */
export const PLANT_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.3, neck: 1.3, hipK: 360, hipDamp: 14, headK: 60, headDamp: 2.6, rope: 0.4 };

/** Washing machine: a squat heavy cube; the spin cycle shakes it, not the doll. */
export const WASHER_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.45, neck: 0.8, hipK: 380, hipDamp: 14, headK: 170, headDamp: 6, rope: 0.4 };

/** Chest of drawers: tall and heavy, rocks slowly while its drawers slide. */
export const DRESSER_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.5, neck: 1.0, hipK: 350, hipDamp: 12, headK: 135, headDamp: 5, rope: 0.45 };

/** Popsicle cart: light on its two wheels, bouncy. */
export const CART_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.42, neck: 0.85, hipK: 280, hipDamp: 9, headK: 90, headDamp: 3.2, rope: 0.5 };

/** Upright piano: the heaviest thing in town; barely rocks, but when it does it takes its time. */
export const PIANO_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.62, neck: 0.85, hipK: 400, hipDamp: 15, headK: 175, headDamp: 6.5, rope: 0.35 };

/** Crate of watermelons: low and stiff; the show is the melons rolling inside. */
export const MELON_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.3, neck: 0.6, hipK: 360, hipDamp: 13, headK: 160, headDamp: 5.5, rope: 0.4 };

/** Jukebox: tall and heavy, rocks slowly like the fridge. */
export const JUKEBOX_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.55, neck: 0.95, hipK: 340, hipDamp: 12, headK: 140, headDamp: 5, rope: 0.45 };

/** Inflatable unicorn: weighs nothing, bounces and flops about. */
export const UNICORN_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.38, neck: 1.0, hipK: 200, hipDamp: 5.5, headK: 42, headDamp: 1.7, rope: 0.65 };

/** Gumball machine: a thin stand under a heavy glass globe: top-heavy, whips a bit like the lamp (but stiffer). */
export const GUMBALL_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.18, neck: 1.25, hipK: 380, hipDamp: 14, headK: 60, headDamp: 2.5, rope: 0.35 };

/** Clawfoot bathtub full of water: low, heavy; the water and the duck do the moving. */
export const TUB_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.36, neck: 0.6, hipK: 380, hipDamp: 14, headK: 165, headDamp: 6, rope: 0.4 };

/** Marble statue on its plinth: heavy and stiff, a slow tall sway. */
export const STATUE_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.4, neck: 1.2, hipK: 420, hipDamp: 16, headK: 105, headDamp: 4, rope: 0.35 };

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a: Vec3, b: Vec3, s = 1): Vec3 => ({ x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s });
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: Vec3) => Math.sqrt(dot(a, a));

export class Doll {
  hip: Vec3 = { x: 0, y: 0, z: 0 };
  head: Vec3 = { x: 0, y: 0, z: 0 };
  hipV: Vec3 = { x: 0, y: 0, z: 0 };
  headV: Vec3 = { x: 0, y: 0, z: 0 };
  tuning: DollTuning;
  /** The van's hold on the load (vans.ts `cargoHold`): × the sway sideways and fore-aft (1 = untouched; the springs
   *  along that axis get stiffer by 1/x, their damping by 1/√x, so the swing shrinks to about x of itself). */
  hold = { side: 1, fore: 1 };
  private lastAnchor: Vec3 | null = null;

  constructor(tuning: DollTuning = DEFAULT_DOLL) {
    this.tuning = tuning;
  }

  /** Snap to the rest pose on the roof. */
  reset(anchor: Vec3, up: Vec3, vel: Vec3 = { x: 0, y: 0, z: 0 }): void {
    const t = this.tuning;
    this.hip = add(anchor, up, t.standH);
    this.head = add(this.hip, up, t.neck);
    this.hipV = { ...vel };
    this.headV = { ...vel };
    this.lastAnchor = { ...anchor };
  }

  /** Start from an arbitrary pose (e.g. end of the boarding hop). */
  place(hip: Vec3, head: Vec3, vel: Vec3, anchor: Vec3): void {
    this.hip = { ...hip };
    this.head = { ...head };
    this.hipV = { ...vel };
    this.headV = { ...vel };
    this.lastAnchor = { ...anchor };
  }

  kick(v: Vec3, headOnly = false): void {
    this.headV = add(this.headV, v);
    if (!headOnly) this.hipV = add(this.hipV, v, 0.5);
  }

  /** Tilt of the doll away from the roof's up axis, radians. */
  tilt(up: Vec3): number {
    const d = sub(this.head, this.hip);
    return Math.acos(Math.max(-1, Math.min(1, dot(d, up) / (len(d) || 1))));
  }

  /** `fwd`: the van's forward (only read when `hold` isn't 1). */
  step(anchor: Vec3, up: Vec3, dt: number, fwd?: Vec3): void {
    if (!(dt > 0)) return; // paused / frozen frames: the anchor velocity below would be 0/0
    const t = this.tuning;
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    // a teleport (car reset) would fling the springs to NaN: just snap back to the rest pose
    if (this.lastAnchor && len(sub(anchor, this.lastAnchor)) > 5) {
      this.reset(anchor, up);
      return;
    }
    const last = this.lastAnchor ?? anchor;
    // the hold's extra spring along the van's right / forward axes (k, d added to the plain K, D)
    const held = fwd && (this.hold.side !== 1 || this.hold.fore !== 1);
    let axes: { a: Vec3; k: number; d: number }[] = [];
    if (held) {
      const f = add(fwd, up, -dot(fwd, up)), fl = len(f) || 1;
      const fn = { x: f.x / fl, y: f.y / fl, z: f.z / fl };
      const rn = { x: up.y * fn.z - up.z * fn.y, y: up.z * fn.x - up.x * fn.z, z: up.x * fn.y - up.y * fn.x };
      axes = [
        { a: rn, k: 1 / this.hold.side - 1, d: 1 / Math.sqrt(this.hold.side) - 1 },
        { a: fn, k: 1 / this.hold.fore - 1, d: 1 / Math.sqrt(this.hold.fore) - 1 },
      ];
    }
    /** acceleration of a spring (x offset, v relative velocity, K, D) with the hold's extra along its axes */
    const spring = (x: Vec3, v: Vec3, K: number, D: number): Vec3 => {
      let o = { x: x.x * K - v.x * D, y: x.y * K - v.y * D, z: x.z * K - v.z * D };
      for (const e of axes) o = add(o, e.a, dot(x, e.a) * K * e.k - dot(v, e.a) * D * e.d);
      return o;
    };
    for (let i = 0; i < n; i++) {
      // anchor moves linearly through the substeps
      const a = add(last, sub(anchor, last), (i + 1) / n);
      const aVel = { x: (anchor.x - last.x) / dt, y: (anchor.y - last.y) / dt, z: (anchor.z - last.z) / dt };

      // hip: stiff spring to its rest spot, damped relative to the car
      const hipRest = add(a, up, t.standH);
      const hx = sub(hipRest, this.hip);
      const hv = sub(this.hipV, aVel);
      const ha = spring(hx, hv, t.hipK, t.hipDamp);
      this.hipV.x += ha.x * h;
      this.hipV.y += (ha.y - t.gravity) * h;
      this.hipV.z += ha.z * h;

      // head: soft upright spring (this is the wobble)
      const headRest = add(this.hip, up, t.neck);
      const kx = sub(headRest, this.head);
      const kv = sub(this.headV, this.hipV);
      const ka = spring(kx, kv, t.headK, t.headDamp);
      this.headV.x += ka.x * h;
      this.headV.y += (ka.y - t.gravity) * h;
      this.headV.z += ka.z * h;

      this.hip = add(this.hip, this.hipV, h);
      this.head = add(this.head, this.headV, h);

      // rope: hip stays within reach of the anchor
      const ro = sub(this.hip, a);
      const rl = len(ro);
      if (rl > t.rope) {
        const nrm = { x: ro.x / rl, y: ro.y / rl, z: ro.z / rl };
        this.hip = add(a, nrm, t.rope);
        const out = dot(sub(this.hipV, aVel), nrm);
        if (out > 0) this.hipV = add(this.hipV, nrm, -out);
      }
      // both points stay above the roof plane
      for (const [p, v, min] of [
        ['hip', 'hipV', 0.12],
        ['head', 'headV', 0.35],
      ] as const) {
        const d = dot(sub(this[p], a), up) - min;
        if (d < 0) {
          this[p] = add(this[p], up, -d);
          const vn = dot(sub(this[v], aVel), up);
          if (vn < 0) this[v] = add(this[v], up, -vn * 1.3); // little bounce
        }
      }
      // rigid neck
      const nk = sub(this.head, this.hip);
      const nl = len(nk) || 1;
      const nn = { x: nk.x / nl, y: nk.y / nl, z: nk.z / nl };
      this.head = add(this.hip, nn, t.neck);
      const rv = dot(sub(this.headV, this.hipV), nn);
      this.headV = add(this.headV, nn, -rv);
    }
    this.lastAnchor = { ...anchor };
  }
}

/** Christmas tree in a bucket: heavy foot, tall soft top (its tiers sway on their own on top of this). */
export const XMAS_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.28, neck: 1.4, hipK: 360, hipDamp: 14, headK: 50, headDamp: 2.2, rope: 0.4 };

/** Arcade cabinet: tall and heavy like the jukebox, a touch stiffer. */
export const ARCADE_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.55, neck: 1.0, hipK: 350, hipDamp: 12, headK: 145, headDamp: 5, rope: 0.45 };

/** Giant cactus in a clay pot: heavy pot, tall and fairly stiff (the arms do the waving). */
export const CACTUS_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.3, neck: 1.25, hipK: 360, hipDamp: 14, headK: 70, headDamp: 3, rope: 0.4 };

/** Motorcycle, lengthwise: low and heavy, fairly stiff (the handlebar and mirrors do the moving). */
export const MOTO_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.45, neck: 0.8, hipK: 360, hipDamp: 12, headK: 140, headDamp: 5, rope: 0.45 };

/** Claw machine: tall and heavy like the arcade; the claw inside swings on its own. */
export const CLAW_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.55, neck: 1.0, hipK: 350, hipDamp: 12, headK: 140, headDamp: 5, rope: 0.45 };

/** The big star piñata: weighs nothing, bouncy (it hops and its streamers fly on their own). */
export const PINATA_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.35, neck: 0.85, hipK: 240, hipDamp: 7, headK: 70, headDamp: 2.4, rope: 0.6 };

/** Rolled rug, lengthwise: low and stiff (its tail past the tailgate does the flopping). */
export const RUG_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.22, neck: 0.6, hipK: 380, hipDamp: 14, headK: 160, headDamp: 6, rope: 0.4 };

/** Popcorn machine on its cart: medium, a bit top-heavy (the glass box and roof). */
export const POPCORN_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.4, neck: 1.0, hipK: 320, hipDamp: 11, headK: 100, headDamp: 4, rope: 0.45 };

/** Double bed, lengthwise: big and heavy like the sofa, rocks slowly. */
export const BED_DOLL: DollTuning = { ...DEFAULT_DOLL, standH: 0.55, neck: 0.9, hipK: 300, hipDamp: 10, headK: 130, headDamp: 5, rope: 0.8 };

