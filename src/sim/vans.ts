// The unlockable vans (docs/camionetas.md, first pass 2026-12-22): La Chiquita plus La Chispa, La Centella, La Trompo
// and La Roca; then "las trabajadoras" (docs/camionetas-2.md): La Carguera, La Ligera, La Larga, La Serrana. One controller (car.ts) for all: each van = its layout (VanGeo: chassis, cab, wheel mounts, bed anchor,
// seat) + a CarTuning derived from La Chiquita's by the spec's multipliers (proportions only; hers is never touched)
// + its view (game/van-model.ts) + a small camera tweak. The cargo wobble (doll.ts) is the same in the first five;
// las trabajadoras each hold it their own way (`cargoHold`, user 2026-12-22).
import { CHIQUITA_GEO, type VanGeo } from './car.ts';
import { DEFAULT_TUNING, type CarTuning } from './tuning.ts';

import type { ItemProps } from './item-props.ts';

export type VanId = 'chiquita' | 'chispa' | 'centella' | 'trompo' | 'roca' | 'carguera' | 'ligera' | 'larga' | 'serrana';
export const VAN_IDS: VanId[] = ['chiquita', 'chispa', 'centella', 'trompo', 'roca', 'carguera', 'ligera', 'larga', 'serrana'];

/** Every van's top speed + 10 km/h over its multiplier (user 2026-12-22: "para que no afecte tanto la velocidad"
 *  with the new weight penalty; speed is the fun part). Added here so the approved DEFAULT_TUNING stays as it was. */
export const TOP_BONUS = 10 / 3.6;

/** The spec's table: × La Chiquita's tuning. Calibrated in the lab (scripts/van-lab.ts) so the garage's bars match
 * measured differences: La Centella's steer 0.85 → 1.0 (her long wheelbase turned her wider than La Roca, whose bar is lower), the rear
 * grip when drifting 0.90 → 0.62 (La Centella) and 0.65 → 0.50 (La Trompo): see docs/historial.md 2026-12-22. */
export interface VanMult {
  top: number; // topSpeed
  accel: number; // engine force per kg
  brake: number; // brake force per kg + brakeAssist
  steer: number; // wheel angle + target yaw rate
  mass: number;
  grip: number; // frictionSlip + gripAssist
  driftGrip: number; // the rear's grip with the handbrake on (low = slides more)
  /** × the handbrake's extra yaw (lab calibration, not in the spec's table: La Chispa's quick steering made her slide
   * more than La Chiquita with any rear grip; with less of it she pivots on the handbrake without sliding) */
  hbYaw: number;
  /** × the body's visual lean and pitch (game.ts; "balanceo de carrocería") */
  lean: number;
  /** × slopeDown: how much of the downhill push is cancelled ("freno motor en bajadas", capped at 1) */
  engBrake: number;
}

export interface VanDef {
  id: VanId;
  name: string;
  geo: VanGeo;
  mult: VanMult;
  /** its own wheels/suspension (over the derived tuning) */
  wheels?: Partial<Pick<CarTuning, 'wheelRadius' | 'restLength' | 'maxTravel'>>;
  /** added to the chase camera (metres) */
  cam: { dist: number; height: number; lookHeight: number };
}

const ONE: VanMult = { top: 1, accel: 1, brake: 1, steer: 1, mass: 1, grip: 1, driftGrip: 1, hbYaw: 1, lean: 1, engBrake: 1 };

export const VANS: Record<VanId, VanDef> = {
  chiquita: { id: 'chiquita', name: 'La Chiquita', geo: CHIQUITA_GEO, mult: ONE, cam: { dist: 0, height: 0, lookHeight: 0 } },
  // short and tall: round cab, a stubby bed (the cargo sticks out of it: "¡sí cabe!"), short wheelbase
  chispa: {
    id: 'chispa',
    name: 'La Chispa',
    geo: {
      chassis: { hx: 0.9, hy: 0.38, hz: 1.5 },
      cab: { hx: 0.84, hy: 0.58, hz: 0.82, z: 0.5 },
      anchor: { x: 0, y: 0.38, z: -0.9 },
      seat: { x: -0.34, y: 0.52, z: 0.42 },
      cleat: { x: 0.84, y: 0.74 },
      wheelX: 0.8,
      wheelZF: 0.88,
      wheelZR: -0.88,
      wheelY: -0.12,
    },
    mult: { top: 0.9, accel: 1.75, brake: 1.15, steer: 1.25, mass: 0.8, grip: 1.1, driftGrip: 1.15, hbYaw: 0.25, lean: 1, engBrake: 1 },
    wheels: { wheelRadius: 0.4 },
    cam: { dist: -0.4, height: 0.1, lookHeight: 0.1 },
  },
  // low and long: a long bed, small wide wheels, the cab set back
  centella: {
    id: 'centella',
    name: 'La Centella',
    geo: {
      chassis: { hx: 0.98, hy: 0.32, hz: 2.05 },
      cab: { hx: 0.88, hy: 0.38, hz: 0.78, z: 0.92 },
      anchor: { x: 0, y: 0.3, z: -1.0 },
      seat: { x: -0.37, y: 0.4, z: 0.84 },
      cleat: { x: 0.92, y: 0.62 },
      wheelX: 0.9,
      wheelZF: 1.42,
      wheelZR: -1.42,
      wheelY: -0.1,
    },
    mult: { top: 1.35, accel: 0.65, brake: 0.71, steer: 1.0, mass: 1.05, grip: 0.95, driftGrip: 0.62, hbYaw: 1, lean: 1, engBrake: 1 },
    wheels: { wheelRadius: 0.38, restLength: 0.26 },
    cam: { dist: 0.6, height: -0.15, lookHeight: -0.1 },
  },
  // the drifter: La Chiquita's size, a bit wider and lower, flared fenders
  trompo: {
    id: 'trompo',
    name: 'La Trompo',
    geo: {
      chassis: { hx: 0.97, hy: 0.36, hz: 1.75 },
      cab: { hx: 0.87, hy: 0.44, hz: 0.78, z: 0.8 },
      anchor: { x: 0, y: 0.36, z: -0.92 },
      seat: { x: -0.36, y: 0.48, z: 0.7 },
      cleat: { x: 0.91, y: 0.7 },
      wheelX: 0.9,
      wheelZF: 1.2,
      wheelZR: -1.15,
      wheelY: -0.12,
    },
    mult: { top: 1.1, accel: 0.9, brake: 1.67, steer: 1.15, mass: 0.9, grip: 1.05, driftGrip: 0.5, hbYaw: 1, lean: 1, engBrake: 1 },
    cam: { dist: 0, height: 0, lookHeight: 0 },
  },
  // the off-roader: tall, big tyres, long travel, a roll bar behind the cab
  roca: {
    id: 'roca',
    name: 'La Roca',
    geo: {
      chassis: { hx: 1.0, hy: 0.4, hz: 1.85 },
      cab: { hx: 0.9, hy: 0.48, hz: 0.8, z: 0.8 },
      anchor: { x: 0, y: 0.4, z: -0.95 },
      seat: { x: -0.37, y: 0.52, z: 0.7 },
      cleat: { x: 0.94, y: 0.78 },
      wheelX: 0.94,
      wheelZF: 1.12,
      wheelZR: -1.1,
      wheelY: -0.1,
    },
    mult: { top: 0.9, accel: 0.83, brake: 1.15, steer: 0.8, mass: 1.35, grip: 1.2, driftGrip: 1.3, hbYaw: 1, lean: 1, engBrake: 1 },
    wheels: { wheelRadius: 0.52, restLength: 0.4, maxTravel: 0.36 },
    cam: { dist: 0.3, height: 0.35, lookHeight: 0.25 },
  },
  // ---- las trabajadoras (docs/camionetas-2.md; proportions from the spec, Chiquita = 100 %) ----
  // a stake-bed truck: 120 % long, 110 % wide, a 135 % bed, two rear axles on show (one physical pair between them)
  carguera: {
    id: 'carguera',
    name: 'La Carguera',
    geo: {
      chassis: { hx: 1.04, hy: 0.4, hz: 2.1 },
      cab: { hx: 0.95, hy: 0.5, hz: 0.82, z: 1.24 },
      anchor: { x: 0, y: 0.4, z: -0.84 },
      seat: { x: -0.4, y: 0.54, z: 1.12 },
      cleat: { x: 0.98, y: 0.76 },
      wheelX: 0.94,
      wheelZF: 1.52,
      wheelZR: -1.15,
      wheelY: -0.12,
    },
    mult: { top: 0.85, accel: 0.69, brake: 1.25, steer: 0.75, mass: 1.45, grip: 1.15, driftGrip: 1.2, hbYaw: 1, lean: 0.75, engBrake: 1.1 },
    wheels: { wheelRadius: 0.44 },
    cam: { dist: 0.9, height: 0.3, lookHeight: 0.2 },
  },
  // a kei truck: small, narrow cab over the front wheels, a flat face, small wheels
  ligera: {
    id: 'ligera',
    name: 'La Ligera',
    geo: {
      chassis: { hx: 0.86, hy: 0.34, hz: 1.54 },
      cab: { hx: 0.78, hy: 0.46, hz: 0.62, z: 0.84 },
      anchor: { x: 0, y: 0.34, z: -0.7 },
      seat: { x: -0.32, y: 0.46, z: 0.78 },
      cleat: { x: 0.81, y: 0.64 },
      wheelX: 0.76,
      wheelZF: 1.02,
      wheelZR: -1.0,
      wheelY: -0.12,
    },
    // (lab 2026-12-22: the spec's drift grip 0.95 made her slide more than La Trompo, 9.6 vs 8.1 m/s; like La Chispa,
    // a lighter handbrake yaw and more rear grip: 6.0)
    mult: { top: 1.05, accel: 1.21, brake: 1.0, steer: 1.25, mass: 0.75, grip: 0.95, driftGrip: 1.3, hbYaw: 0.5, lean: 1.25, engBrake: 0.9 },
    wheels: { wheelRadius: 0.36 },
    cam: { dist: -0.3, height: -0.05, lookHeight: 0 },
  },
  // the long-bed pickup: 135 % long, a 165 % bed, 130 % wheelbase, a long hood
  larga: {
    id: 'larga',
    name: 'La Larga',
    geo: {
      chassis: { hx: 1.0, hy: 0.38, hz: 2.36 },
      cab: { hx: 0.88, hy: 0.46, hz: 0.72, z: 1.24 },
      anchor: { x: 0, y: 0.38, z: -0.92 },
      seat: { x: -0.38, y: 0.5, z: 1.2 },
      cleat: { x: 0.94, y: 0.72 },
      wheelX: 0.9,
      wheelZF: 1.62,
      wheelZR: -1.43,
      wheelY: -0.12,
    },
    mult: { top: 1.1, accel: 0.83, brake: 1.15, steer: 0.72, mass: 1.2, grip: 1.1, driftGrip: 1.0, hbYaw: 1, lean: 0.85, engBrake: 1 },
    cam: { dist: 1.2, height: 0.25, lookHeight: 0.1 },
  },
  // the mountain one: 110 % long, big tyres, 140 % ground clearance, long travel
  serrana: {
    id: 'serrana',
    name: 'La Serrana',
    geo: {
      chassis: { hx: 1.03, hy: 0.4, hz: 1.92 },
      cab: { hx: 0.92, hy: 0.5, hz: 0.82, z: 0.86 },
      anchor: { x: 0, y: 0.44, z: -0.95 },
      seat: { x: -0.38, y: 0.54, z: 0.74 },
      cleat: { x: 0.965, y: 0.8 },
      wheelX: 0.94,
      wheelZF: 1.24,
      wheelZR: -1.2,
      wheelY: -0.1,
    },
    mult: { top: 1.0, accel: 1.14, brake: 1.36, steer: 0.95, mass: 1.25, grip: 1.15, driftGrip: 1.25, hbYaw: 1, lean: 1.1, engBrake: 1.4 },
    wheels: { wheelRadius: 0.5, restLength: 0.38, maxTravel: 0.34 },
    cam: { dist: 0.4, height: 0.3, lookHeight: 0.2 },
  },
};

/** How a van holds its load (user 2026-12-22): × the doll's sway sideways (`side`) and fore-aft (`fore`), by the
 *  item. 1 = as in La Chiquita (the first five never change it). La Carguera: her stakes keep compact things from
 *  sliding sideways; La Larga: long/bulky furniture sways less and slides less when braking; La Serrana: the load moves
 *  less with the slope's changes (fore-aft); La Ligera the other way round: a restless little bed. */
export function cargoHold(id: VanId, p: ItemProps): { side: number; fore: number } {
  if (id === 'carguera') return p.volume <= 6 ? { side: 0.65, fore: 1 } : { side: 1, fore: 1 };
  if (id === 'larga') return p.volume >= 8 ? { side: 0.5, fore: 0.7 } : { side: 1, fore: 1 };
  if (id === 'serrana') return { side: 1, fore: 0.75 };
  if (id === 'ligera') return { side: 1.25, fore: 1.25 };
  return { side: 1, fore: 1 };
}

/** A van's tuning from La Chiquita's (`base`, the approved DEFAULT_TUNING or the dev panel's live copy). */
export function vanTuning(id: VanId, base: CarTuning = DEFAULT_TUNING): CarTuning {
  const d = VANS[id], m = d.mult;
  if (id === 'chiquita') return { ...base, topSpeed: base.topSpeed + TOP_BONUS };
  // forces scale with the mass so the multipliers are about what you feel (accelerations), not newtons
  return {
    ...base,
    ...d.wheels,
    mass: base.mass * m.mass,
    engineForce: base.engineForce * m.accel * m.mass,
    reverseForce: base.reverseForce * m.mass,
    brakeForce: base.brakeForce * m.brake * m.mass,
    brakeAssist: base.brakeAssist * m.brake,
    topSpeed: base.topSpeed * m.top + TOP_BONUS,
    steerLow: base.steerLow * m.steer,
    steerHigh: base.steerHigh * m.steer,
    yawRate: base.yawRate * m.steer,
    frictionSlip: base.frictionSlip * m.grip,
    gripAssist: base.gripAssist * m.grip,
    handbrakeSideStiffness: base.handbrakeSideStiffness * m.driftGrip,
    handbrakeGrip: base.handbrakeGrip * m.driftGrip,
    handbrakeYawBoost: 1 + (base.handbrakeYawBoost - 1) * m.hbYaw,
    downforce: base.downforce * m.mass,
    slopeDown: Math.min(1, base.slopeDown * m.engBrake),
    // La Roca's Todo terreno and La Serrana's Fuerza serrana: keep their pull up hills (gravity's drag fully
    // cancelled); La Serrana also holds still when stopped on one
    ...(id === 'roca' ? { slopeUp: 1 } : {}),
    ...(id === 'serrana' ? { slopeUp: 1, hillHold: 1 } : {}),
  };
}

/** Where an item rides in the bed: `z` metres from the anchor along it (+ = toward the cab), `y` up. La Larga's long
 *  bed places them (spec): tall heavy things stand by the cab, the piano over the rear axle, the light ones by the
 *  tailgate. La Carguera's stakes would cut through the sofa (wider than any bed): it rides tied on top of them. */
export function bedSpot(id: VanId, item: string): { z: number; y: number } {
  if (id === 'carguera' && item === 'sofa') return { z: 0, y: 0.46 };
  if (id !== 'larga') return { z: 0, y: 0 };
  const g = VANS.larga.geo;
  if (item === 'piano') return { z: g.wheelZR - g.anchor.z + 0.1, y: 0 };
  if (['fridge', 'washer', 'jukebox', 'dresser', 'statue', 'arcade', 'claw', 'popcorn'].includes(item)) return { z: 0.6, y: 0 };
  if (['bear', 'unicorn', 'cart', 'boxes', 'pinata', 'xmas'].includes(item)) return { z: -0.6, y: 0 };
  return { z: 0, y: 0 };
}
