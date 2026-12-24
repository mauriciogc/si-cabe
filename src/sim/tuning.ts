// All car handling parameters. Tweaked live in dev.html, verified in lab.html.

export interface CarTuning {
  gravity: number;
  mass: number;
  comHeight: number; // center of mass offset (negative = lower, more stable)
  inertiaScale: number; // >1 makes the car harder to spin/flip

  // suspension
  wheelRadius: number;
  restLength: number;
  stiffness: number;
  compression: number;
  relaxation: number;
  maxTravel: number;

  // drive
  engineForce: number; // total, split across 4 wheels
  reverseForce: number;
  brakeForce: number; // reverse engine force used as brake
  topSpeed: number; // m/s
  reverseTopSpeed: number;
  coastDrag: number; // m/s^2 decel when no throttle
  brakeAssist: number; // extra m/s^2 decel when braking against motion (arcade stopping power)

  // steering
  steerLow: number; // max wheel angle at low speed (rad)
  steerHigh: number; // max wheel angle at high speed
  steerFadeSpeed: number; // speed at which steerHigh is reached
  steerRate: number; // how fast the wheel follows input (1/s)

  // grip
  frictionSlip: number;
  sideStiffness: number;
  handbrakeSideStiffness: number;

  // arcade assists
  yawRate: number; // target turn rate at full steer (rad/s)
  yawAssist: number; // how strongly yaw is pulled to target (1/s), 0 = pure physics
  handbrakeYawBoost: number;
  gripAssist: number; // kills sideways slide when grounded (1/s)
  handbrakeGrip: number; // gripAssist while handbraking
  downforce: number; // N per m/s when grounded

  // slopes (user, 2026-12-18): speed barely changes on hills, neither up nor down
  slopeUp: number; // fraction of gravity's uphill pull cancelled while driving up (1 = hills feel flat)
  slopeDown: number; // fraction of gravity's downhill push cancelled while rolling down (1 = no gain)
  slopeMaxSpeed: number; // downhill speed cap, × topSpeed
  hillHold: number; // 0..1: stopped with no throttle on a slope, this much of the roll-back is held (La Serrana)

  // air
  airUpright: number; // self-levelling in the air
  airYaw: number; // steering in the air (rad/s)
  jumpLift: number; // multiplies vertical speed at take-off (1 = physical)
  fallGravity: number; // gravity multiplier while falling (1 = physical)
}

export const DEFAULT_TUNING: CarTuning = {
  gravity: 22,
  mass: 1000,
  comHeight: -0.45,
  inertiaScale: 1.6,

  wheelRadius: 0.42,
  restLength: 0.32,
  stiffness: 50,
  compression: 3.2,
  relaxation: 3.6,
  maxTravel: 0.3,

  engineForce: 16000,
  reverseForce: 9000,
  brakeForce: 26000,
  topSpeed: 35,
  reverseTopSpeed: 10,
  coastDrag: 3,
  brakeAssist: 28,

  steerLow: 0.62,
  steerHigh: 0.2,
  steerFadeSpeed: 22,
  steerRate: 9,

  frictionSlip: 3.2,
  sideStiffness: 1.0,
  handbrakeSideStiffness: 0.35,

  yawRate: 2.6,
  yawAssist: 7,
  handbrakeYawBoost: 1.45,
  gripAssist: 5,
  handbrakeGrip: 0.6,
  downforce: 120,

  slopeUp: 0.95,
  slopeDown: 0.9,
  slopeMaxSpeed: 1.1,
  hillHold: 0,

  airUpright: 3.5,
  airYaw: 2.0,
  jumpLift: 1.4,
  fallGravity: 2.0,
};

const KEY = 'jalon.tuning.v1';

export function loadTuning(): CarTuning {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (raw) return { ...DEFAULT_TUNING, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_TUNING };
}

export function saveTuning(t: CarTuning): void {
  localStorage.setItem(KEY, JSON.stringify(t));
}

export function clearTuning(): void {
  localStorage.removeItem(KEY);
}
