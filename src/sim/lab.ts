// Headless handling tests. Runs in the browser (lab.html) and in node (npm run lab).
import RAPIER from '@dimforge/rapier3d-compat';
import { CarSim, CHIQUITA_GEO, type CarInput, type VanGeo } from './car.ts';
import type { CarTuning } from './tuning.ts';
import { buildLevel, armLamps, wallSlide, wallOf, type DynamicProp, SPAWN, SPOTS, MAP_HALF, route, isTerrain } from './level.ts';
import { bumpMesh, BUMP_SIZES, type BumpPlan } from './bumps.ts';
import { Doll, BEAR_DOLL, LAMP_DOLL, SOFA_DOLL, CAKE_DOLL, BOWL_DOLL, FRIDGE_DOLL, type DollTuning } from './doll.ts';
import { settle, nextRide, spotDist, baseFare, Ride, MIN_RIDE, STOP_RADIUS, TIME, timeLimit, moodAt, type Mood } from './ride.ts';
import { SHIFT } from './shift.ts';

export const DT = 1 / 60;
/** (distance, seconds) of each bot delivery in the last run, for calibrating time limits. */
export let lastBotTimes: [number, number][] = [];

export interface LabResult {
  name: string;
  value: string;
  target: string;
  pass: boolean;
  note?: string;
}

function flatWorld(tuning: CarTuning, bump?: BumpPlan, geo: VanGeo = CHIQUITA_GEO): { world: RAPIER.World; car: CarSim } {
  const world = new RAPIER.World({ x: 0, y: -tuning.gravity, z: 0 });
  world.timestep = DT;
  const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.cuboid(2000, 1, 2000).setTranslation(0, -1, 0).setFriction(0.9), fixed);
  if (bump) {
    const t = bumpMesh(bump, () => 0);
    world.createCollider(RAPIER.ColliderDesc.trimesh(t.pos, t.idx, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.9), fixed);
  }
  const car = new CarSim(world, tuning, { x: 0, y: 1.2, z: 0 }, 0, geo);
  // settle on the suspension
  for (let i = 0; i < 60; i++) step(world, car, { throttle: 0, steer: 0, handbrake: false });
  return { world, car };
}

/** props of the world being stepped (lamps get freed as the van comes close, like in the game) */
const worldProps = new WeakMap<RAPIER.World, DynamicProp[]>();
function step(world: RAPIER.World, car: CarSim, input: CarInput) {
  car.update(input, DT);
  const props = worldProps.get(world);
  if (props) {
    const p = car.position();
    armLamps(props, p.x, p.z);
  }
  const vBefore = car.body.linvel();
  world.step();
  wallSlide(world, car.body, vBefore);
}

function yawOf(car: CarSim): number {
  const f = car.forward();
  return Math.atan2(f.x, f.z);
}

function angDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function reachSpeed(world: RAPIER.World, car: CarSim, target: number, maxT = 10) {
  for (let t = 0; t < maxT && car.speed() < target; t += DT) step(world, car, { throttle: 1, steer: 0, handbrake: false });
  // hold it roughly
  for (let i = 0; i < 20; i++) step(world, car, { throttle: car.speed() < target ? 1 : 0, steer: 0, handbrake: false });
}

/** Measure turning radius at a given entry speed, holding that speed. */
function turnTest(tuning: CarTuning, speed: number, geo?: VanGeo) {
  const { world, car } = flatWorld(tuning, undefined, geo);
  reachSpeed(world, car, speed);
  let minUp = 1;
  const pts: { x: number; z: number }[] = [];
  let yawTotal = 0;
  let prevYaw = yawOf(car);
  for (let t = 0; t < 4; t += DT) {
    step(world, car, { throttle: car.speed() < speed ? 1 : 0, steer: 1, handbrake: false });
    if (t > 1) {
      const p = car.position();
      pts.push({ x: p.x, z: p.z });
      const y = yawOf(car);
      yawTotal += angDiff(y, prevYaw);
      prevYaw = y;
    } else prevYaw = yawOf(car);
    minUp = Math.min(minUp, car.up().y);
  }
  // radius from mean distance to centroid
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cz = pts.reduce((s, p) => s + p.z, 0) / pts.length;
  let r = pts.reduce((s, p) => s + Math.hypot(p.x - cx, p.z - cz), 0) / pts.length;
  // if less than a full circle the centroid method underestimates; use arc length / angle instead
  let arc = 0;
  for (let i = 1; i < pts.length; i++) arc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  if (Math.abs(yawTotal) < Math.PI * 2 && Math.abs(yawTotal) > 0.01) r = arc / Math.abs(yawTotal);
  return { radius: r, minUp, turnedRight: yawTotal < 0, unflips: car.unflips };
}

/** The vans side by side (docs/camionetas.md): the handling numbers behind the garage's bars, on flat ground. */
export interface VanMeasure {
  top: number; // km/h after 12 s at full throttle
  to100: number; // s from standstill to 100 km/h (Infinity: never)
  brake100: number; // m from 100 km/h to a stop
  r8: number; // turn radius at 8 m/s (m)
  r16: number; // turn radius at 16 m/s (m)
  yaw16: number; // turn rate at full steer, 16 m/s (deg/s)
  hb: number; // degrees turned in the first second of a handbrake turn from 30 m/s
  lat: number; // the slide's peak sideways speed in it (m/s)
  slide: number; // seconds of it job.ts would pay as a drift (car.slip > 0.3)
  slalomFlips: number; // flips in 20 s of full-throttle slalom
  minUp: number; // its lowest up.y in that slalom (lean)
  shove: number; // m/s the van takes from a 6 000 N·s side shove (traffic pushes)
}

export function measureVan(tuning: CarTuning, geo: VanGeo): VanMeasure {
  const drive = (th: number, steer = 0, hb = false): CarInput => ({ throttle: th, steer, handbrake: hb });
  // straight line: 0–100, top speed, braking from 100
  const a = flatWorld(tuning, undefined, geo);
  let to100 = Infinity, t = 0;
  for (; t < 12; t += DT) {
    step(a.world, a.car, drive(1));
    if (to100 === Infinity && a.car.speed() * 3.6 >= 100) to100 = t;
  }
  const top = a.car.speed() * 3.6;
  const b = flatWorld(tuning, undefined, geo);
  reachSpeed(b.world, b.car, 100 / 3.6, 15);
  while (b.car.speed() > 100 / 3.6) step(b.world, b.car, drive(0));
  const p0 = b.car.position();
  for (let k = 0; k < 600 && b.car.speed() > 0.3; k++) step(b.world, b.car, drive(-1));
  const p1 = b.car.position();
  const brake100 = b.car.speed() < 100 / 3.6 - 1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z) : NaN;
  // turning
  const r8 = turnTest(tuning, 8, geo).radius, r16 = turnTest(tuning, 16, geo).radius;
  // handbrake drift from 30 m/s (108 km/h): 1.5 s of handbrake + full steer at full throttle, then 1 s easing off
  const d = flatWorld(tuning, undefined, geo);
  reachSpeed(d.world, d.car, 30, 15);
  const y0 = yawOf(d.car);
  let hb = 0, slide = 0, lat = 0;
  for (let k = 0; k < 150; k++) {
    step(d.world, d.car, drive(1, k < 90 ? 1 : 0.4, k < 90));
    if (k === 59) hb = Math.abs(angDiff(yawOf(d.car), y0)) * (180 / Math.PI);
    lat = Math.max(lat, Math.abs(d.car.lateralSpeed()));
    if (d.car.grounded >= 2 && d.car.speed() > 8 && d.car.slip > 0.3) slide += DT; // (what job.ts pays as a drift)
  }
  // yaw rate at 16 m/s
  const y = flatWorld(tuning, undefined, geo);
  reachSpeed(y.world, y.car, 16);
  for (let k = 0; k < 60; k++) step(y.world, y.car, drive(y.car.speed() < 16 ? 1 : 0, 1));
  const yaw16 = Math.abs(y.car.body.angvel().y) * (180 / Math.PI);
  // slalom
  const s = flatWorld(tuning, undefined, geo);
  let minUp = 1;
  for (let k = 0; k * DT < 20; k++) {
    const tt = k * DT;
    step(s.world, s.car, drive(1, tt > 2 ? (Math.floor(tt / 0.7) % 2 === 0 ? 1 : -1) : 0));
    minUp = Math.min(minUp, s.car.up().y);
  }
  // a side shove (a traffic car's push): the sideways speed it leaves
  const h = flatWorld(tuning, undefined, geo);
  h.car.body.applyImpulse({ x: 6000, y: 0, z: 0 }, true);
  step(h.world, h.car, drive(0));
  const shove = Math.abs(h.car.body.linvel().x);
  return { top, to100, brake100, r8, r16, yaw16, hb, lat, slide, slalomFlips: s.car.unflips, minUp, shove };
}

export function runLab(tuning: CarTuning): LabResult[] {
  const out: LabResult[] = [];

  // 1. acceleration
  {
    const { world, car } = flatWorld(tuning);
    let t20 = -1;
    let t = 0;
    for (; t < 8; t += DT) {
      step(world, car, { throttle: 1, steer: 0, handbrake: false });
      if (t20 < 0 && car.speed() >= 20) t20 = t;
    }
    const top = car.speed();
    out.push({ name: '0→20 m/s', value: t20 < 0 ? 'nunca' : `${t20.toFixed(2)} s`, target: '1.2 – 3.0 s', pass: t20 > 1.2 && t20 < 3.0 });
    out.push({
      name: 'Velocidad máx (8 s)',
      value: `${top.toFixed(1)} m/s (${(top * 3.6).toFixed(0)} km/h)`,
      target: `≈ ${tuning.topSpeed} m/s`,
      pass: top > tuning.topSpeed * 0.85 && top < tuning.topSpeed * 1.1,
    });
    // braking
    const p0 = car.position();
    let tStop = 0;
    while (car.speed() > 0.5 && tStop < 6) {
      step(world, car, { throttle: -1, steer: 0, handbrake: false });
      tStop += DT;
    }
    const p1 = car.position();
    const dist = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    out.push({ name: 'Frenado desde máx', value: `${dist.toFixed(1)} m`, target: '< 16 m', pass: dist < 16 });
  }

  // 2. turning
  for (const [sp, maxR] of [
    [8, 6.5],
    [16, 11],
    [24, 18],
    [32, 26],
  ] as const) {
    const r = turnTest(tuning, sp);
    out.push({
      name: `Radio de giro a ${sp} m/s`,
      value: `${r.radius.toFixed(1)} m`,
      target: `< ${maxR} m, sin volcar`,
      pass: r.radius < maxR && r.minUp > 0.5 && r.turnedRight && r.unflips === 0,
      note: `inclinación mín up.y=${r.minUp.toFixed(2)}${r.turnedRight ? '' : ' ¡giró al revés!'}`,
    });
  }

  // 3. handbrake turn
  {
    const { world, car } = flatWorld(tuning);
    reachSpeed(world, car, 18);
    const y0 = yawOf(car);
    let minUp = 1;
    for (let t = 0; t < 1.0; t += DT) {
      step(world, car, { throttle: 0.4, steer: 1, handbrake: true });
      minUp = Math.min(minUp, car.up().y);
    }
    const deg = Math.abs(angDiff(yawOf(car), y0)) * (180 / Math.PI);
    out.push({
      name: 'Freno de mano 1 s a 18 m/s',
      value: `${deg.toFixed(0)}°`,
      target: '90° – 200°, sin volcar',
      pass: deg > 90 && deg < 200 && minUp > 0.5,
      note: `up.y mín=${minUp.toFixed(2)}`,
    });
  }

  // 4. slalom at full throttle
  {
    const { world, car } = flatWorld(tuning);
    let minUp = 1;
    for (let t = 0; t < 20; t += DT) {
      const s = Math.floor(t / 0.7) % 2 === 0 ? 1 : -1;
      step(world, car, { throttle: 1, steer: t > 2 ? s : 0, handbrake: false });
      minUp = Math.min(minUp, car.up().y);
    }
    out.push({
      name: 'Slalom 20 s a fondo',
      value: `${car.unflips} volteadas`,
      target: '0 volteadas',
      pass: car.unflips === 0 && minUp > 0.4,
      note: `up.y mín=${minUp.toFixed(2)}`,
    });
  }

  // 5. a jump bump in the asphalt (the medium one) at full throttle
  {
    const S = BUMP_SIZES.mediana;
    const bump: BumpPlan = { id: 'lab', name: '', size: 'mediana', x: 0, z: 90, yaw: 0, w: 12, h: S.h, angle: S.angle, status: 'aprobada', note: '' };
    const { world, car } = flatWorld(tuning, bump);
    let maxY = 0;
    let air = 0;
    let landedUp = 1;
    let launched = false;
    for (let t = 0; t < 7; t += DT) {
      step(world, car, { throttle: 1, steer: 0, handbrake: false });
      const p = car.position();
      maxY = Math.max(maxY, p.y);
      if (car.grounded === 0 && p.z > 85) {
        launched = true;
        air += DT;
      }
      if (launched && car.grounded >= 3) {
        landedUp = Math.min(landedUp, car.up().y);
      }
    }
    out.push({
      name: 'Loma mediana a fondo',
      value: `${air.toFixed(2)} s en aire, ${maxY.toFixed(1)} m alto`,
      target: '0.4 – 1.5 s aire, cae derecho',
      pass: air > 0.4 && air < 1.5 && car.unflips === 0 && landedUp > 0.7,
      note: `up.y al aterrizar=${landedUp.toFixed(2)}`,
    });
  }

  // 6. wall crash
  {
    const world = new RAPIER.World({ x: 0, y: -tuning.gravity, z: 0 });
    world.timestep = DT;
    const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(RAPIER.ColliderDesc.cuboid(500, 1, 500).setTranslation(0, -1, 0), fixed);
    world.createCollider(RAPIER.ColliderDesc.cuboid(20, 2, 1).setTranslation(0, 2, 60).setRestitution(0.2), fixed);
    const car = new CarSim(world, tuning, { x: 0, y: 1.2, z: 0 }, 0.3);
    let recovered = false;
    for (let t = 0; t < 8; t += DT) {
      step(world, car, { throttle: t < 4 ? 1 : 0, steer: 0, handbrake: false });
      if (t > 6 && car.up().y > 0.8) recovered = true;
    }
    out.push({ name: 'Choque de frente contra muro', value: recovered ? 'queda derecho' : 'volteado', target: 'derecho en < 6 s', pass: recovered, note: `${car.unflips} auto-enderezadas` });
  }

  // 7. hills: full throttle 8 s on a long 12° slope, up and down; speed should barely differ from flat
  {
    const onSlope = (deg: number) => {
      const th = (-deg * Math.PI) / 180; // + deg = uphill along +Z
      const world = new RAPIER.World({ x: 0, y: -tuning.gravity, z: 0 });
      world.timestep = DT;
      const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(50, 1, 2000)
          .setTranslation(0, -Math.cos(th), -Math.sin(th))
          .setRotation({ x: Math.sin(th / 2), y: 0, z: 0, w: Math.cos(th / 2) })
          .setFriction(0.9),
        fixed,
      );
      const car = new CarSim(world, tuning, { x: 0, y: 1.2, z: 0 }, 0);
      for (let i = 0; i < 60; i++) step(world, car, { throttle: 0, steer: 0, handbrake: false });
      for (let t = 0; t < 8; t += DT) step(world, car, { throttle: 1, steer: 0, handbrake: false });
      return car.speed();
    };
    const flat = onSlope(0), up = onSlope(12), down = onSlope(-12);
    out.push({
      name: 'Cuesta 12° a fondo 8 s',
      value: `plano ${flat.toFixed(1)} · subiendo ${up.toFixed(1)} · bajando ${down.toFixed(1)} m/s`,
      target: 'subiendo ≥ 92% del plano, bajando ≤ 112%',
      pass: up >= flat * 0.92 && down <= flat * 1.12,
    });
  }

  // 7. random driving in the real yard (fuzz)
  {
    let flips = 0;
    let nan = 0;
    let escapes = 0;
    const runs = 13;
    for (let r = 0; r < runs; r++) {
      const world = new RAPIER.World({ x: 0, y: -tuning.gravity, z: 0 });
      world.timestep = DT;
      worldProps.set(world, buildLevel(world));
      // start at the places all over the city (hills, the mirador, the pier, the beach)
      const sp = SPOTS[r % SPOTS.length];
      const car = new CarSim(world, tuning, { x: sp.x, y: sp.y + 1.3, z: sp.z }, SPAWN.yaw + r);
      let seed = 1234 + r * 777;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      let input: CarInput = { throttle: 1, steer: 0, handbrake: false };
      for (let t = 0; t < 30; t += DT) {
        if (rnd() < 0.03) input = { throttle: rnd() < 0.8 ? 1 : -1, steer: rnd() * 2 - 1, handbrake: rnd() < 0.1 };
        step(world, car, input);
        const p = car.position();
        if (!Number.isFinite(p.x + p.y + p.z)) {
          nan++;
          break;
        }
        if (Math.abs(p.x) > MAP_HALF + 1 || Math.abs(p.z) > MAP_HALF + 1 || p.y < -30) {
          escapes++;
          break;
        }
      }
      flips += car.unflips;
    }
    out.push({
      name: `Manejo aleatorio en la ciudad (${runs}×30 s)`,
      value: `${flips} volteadas, ${escapes} fugas, ${nan} NaN`,
      target: '≤ 3 volteadas, 0 fugas',
      pass: flips <= 3 && escapes === 0 && nan === 0,
    });
  }

  // 8. cargo tied in the bed during wild driving, per item
  for (const [itemName, dollT, lo, hi] of [
    ['Oso amarrado', BEAR_DOLL, 6, 30],
    ['Lámpara amarrada', LAMP_DOLL, 10, 45],
    ['Sofá amarrado', SOFA_DOLL, 4, 30],
    ['Pastel amarrado', CAKE_DOLL, 8, 40],
    ['Pecera amarrada', BOWL_DOLL, 3, 25],
    ['Refri amarrado', FRIDGE_DOLL, 3, 25],
  ] as [string, DollTuning, number, number][]) {
    let maxRope = 0;
    let tiltSum = 0;
    let tiltMax = 0;
    let samples = 0;
    let bad = 0;
    for (let r = 0; r < 6; r++) {
      const world = new RAPIER.World({ x: 0, y: -tuning.gravity, z: 0 });
      world.timestep = DT;
      worldProps.set(world, buildLevel(world));
      const car = new CarSim(world, tuning, SPAWN.pos, SPAWN.yaw + r);
      const doll = new Doll(dollT);
      doll.reset(car.cargoAnchor(), car.up());
      let seed = 99 + r * 31;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      let input: CarInput = { throttle: 1, steer: 0, handbrake: false };
      for (let t = 0; t < 30; t += DT) {
        if (rnd() < 0.03) input = { throttle: rnd() < 0.8 ? 1 : -1, steer: rnd() * 2 - 1, handbrake: rnd() < 0.15 };
        step(world, car, input);
        const a = car.cargoAnchor();
        const up = car.up();
        doll.step(a, up, DT);
        const h = doll.hip;
        if (!Number.isFinite(h.x + h.y + h.z + doll.head.x + doll.head.y + doll.head.z)) {
          bad++;
          break;
        }
        maxRope = Math.max(maxRope, Math.hypot(h.x - a.x, h.y - a.y, h.z - a.z));
        const tl = doll.tilt(up) * (180 / Math.PI);
        tiltSum += tl;
        tiltMax = Math.max(tiltMax, tl);
        samples++;
      }
    }
    const mean = tiltSum / Math.max(1, samples);
    out.push({
      name: `${itemName} en la caja (6×30 s caóticos)`,
      value: `inclinación media ${mean.toFixed(0)}°, máx ${tiltMax.toFixed(0)}°`,
      target: `media ${lo}°–${hi}° (se bambolea), nunca se suelta`,
      pass: bad === 0 && maxRope <= dollT.rope + 0.02 && mean > lo && mean < hi,
      note: `cuerda máx ${maxRope.toFixed(2)} m de ${dollT.rope} · ${bad} NaN`,
    });
  }

  // 9. fares and ride picking
  {
    let minD = Infinity;
    let maxD = 0;
    for (const a of SPOTS) for (const b of SPOTS) if (a !== b) {
      const d = spotDist(a, b);
      minD = Math.min(minD, d);
      maxD = Math.max(maxD, d);
    }
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let shortRides = 0;
    for (let i = 0; i < 500; i++) if (nextRide(0, 0, rnd).dist <= MIN_RIDE) shortRides++;
    const best = settle(300, 6, 30); // early with stunts
    const worst = settle(300, 40, 0); // late, no tips
    // fare thirds: the pickup colours (job.ts TIERS) cut here
    const fares: number[] = [];
    for (const a of SPOTS) for (const b of SPOTS) if (a !== b && spotDist(a, b) > MIN_RIDE) fares.push(baseFare(spotDist(a, b)));
    fares.sort((p, q) => p - q);
    const third = (k: number) => fares[Math.floor((fares.length * k) / 3)];
    out.push({
      name: 'Pagos',
      value: `300 m: temprano+acrobacias $${best.total} · tarde $${worst.total}`,
      target: `temprano+acrobacias ≥ 3× tarde; viajes > ${MIN_RIDE} m`,
      pass: best.total >= worst.total * 3 && shortRides === 0 && best.mood === 'early' && worst.mood === 'late',
      note: `distancias ${minD.toFixed(0)}–${maxD.toFixed(0)} m · ${shortRides} viajes cortos de 500 · tercios de tarifa $${third(1)} / $${third(2)}`,
    });
  }

  // 10. time limits vs a naive driving bot (straight at the target, no stunts)
  {
    const tally: Record<Mood | 'bail', number> = { early: 0, ontime: 0, late: 0, bail: 0 };
    const botTimes: [number, number][] = [];
    SPOTS.forEach((from, fi) =>
      SPOTS.forEach((to, ti) => {
        // LAB_ONLY="from>to;from>to" reruns just those rides (debugging stuck ones); otherwise a fixed sample of ~60
        // pairs (the big map has ~120 zones: all pairs would take hours)
        const only = typeof process !== 'undefined' ? process.env?.LAB_ONLY : undefined;
        if (from === to || spotDist(from, to) <= MIN_RIDE) return;
        if (only ? !only.split(';').includes(`${from.name}>${to.name}`) : (fi * 7 + ti * 3) % 233 !== 0) return;
        const world = new RAPIER.World({ x: 0, y: -tuning.gravity, z: 0 });
        world.timestep = DT;
        worldProps.set(world, buildLevel(world));
        // the bot follows the streets: waypoints at the crossings of the shortest route
        const way = route(from, to).points.slice(1);
        let wi = 0;
        const yaw = Math.atan2(way[0].x - from.x, way[0].z - from.z);
        const car = new CarSim(world, tuning, { x: from.x, y: from.y + 1.3, z: from.z }, yaw);
        const ride = new Ride(from, to, 'bot');
        ride.state = 'riding';
        let stuck = 0;
        let reverse = 0;
        let result: Mood | 'bail' | null = null;
        for (let t = 0; t < 240 && !result; t += DT) {
          const p = car.position();
          const f = car.forward();
          // next waypoint once close to this crossing
          while (wi < way.length - 1 && Math.hypot(way[wi].x - p.x, way[wi].z - p.z) < 7) wi++;
          const wp = way[wi];
          const last = wi === way.length - 1;
          const dx = wp.x - p.x, dz = wp.z - p.z;
          const dist = Math.hypot(dx, dz);
          // how hard the turn at this crossing is (slow down before sharp ones)
          // (curves are many short pieces: judge the bend over the next ~20 m of road)
          let turn = 0;
          if (!last) {
            let k = wi, acc = 0;
            while (k < way.length - 1 && acc < 20) {
              acc += Math.hypot(way[k + 1].x - way[k].x, way[k + 1].z - way[k].z);
              k++;
            }
            const nx = way[k].x - wp.x, nz = way[k].z - wp.z;
            turn = Math.abs(Math.atan2(dx * nz - dz * nx, dx * nx + dz * nz));
          }
          // angle to target in car frame (+ = right)
          const ang = Math.atan2(f.x * dz - f.z * dx, f.x * dx + f.z * dz);
          const sp = car.speed();
          let input: CarInput;
          if (reverse > 0) {
            reverse -= DT;
            input = { throttle: -1, steer: -Math.sign(ang || 1), handbrake: false };
          } else {
            const wantSlow =
              (last ? dist < 26 && sp > 10 + dist * 0.25 : turn > 0.6 && dist < 30 && sp > 13 + dist * 0.5) ||
              (Math.abs(ang) > 1.2 && sp > 9); // target behind: slow down instead of orbiting it
            const stopNow = last && dist < STOP_RADIUS * 0.7;
            // feelers: three rays ahead, steer toward the open side when something blocks the way
            const feel = (deg: number) => {
              const a = (deg * Math.PI) / 180;
              const fx = f.x * Math.cos(a) + f.z * Math.sin(a) * -1;
              const fz = f.z * Math.cos(a) + f.x * Math.sin(a);
              const len = Math.hypot(fx, fz) || 1;
              const ray = new RAPIER.Ray({ x: p.x, y: p.y + 0.2, z: p.z }, { x: fx / len, y: 0, z: fz / len });
              const hit = world.castRay(ray, 16, true, undefined, undefined, undefined, car.body, (c) => (c.parent()?.isFixed() ?? false) && !isTerrain(c));
              return hit ? hit.timeOfImpact : 16;
            };
            // only dodge what is really in the way (a prop, a lamp post, the side of a ramp): corner houses seen
            // while turning into a street must not override the route
            const range = Math.min(dist, 5 + Math.abs(sp) * 0.3);
            let steer = Math.max(-1, Math.min(1, ang * 2));
            if (Math.abs(ang) < 0.35 && feel(0) < range) steer = feel(28) > feel(-28) ? 1 : -1; // not mid-turn
            input = { throttle: stopNow || wantSlow ? -1 : 1, steer, handbrake: false };
            if (stopNow && sp < 1) input.throttle = 0;
          }
          step(world, car, input);
          if (only && typeof process !== 'undefined' && process.env?.LAB_TRACE && Math.round(t / DT) % 30 === 0 && (process.env.LAB_TRACE === "all" || wi > way.length - 80))
            console.log('trace', t.toFixed(1), 'wi', wi, 'p', p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1), 'sp', sp.toFixed(1), 'in', input.throttle, input.steer.toFixed(2), 'f', f.x.toFixed(2), f.z.toFixed(2), 'rev', reverse.toFixed(1));
          // stuck = pushing but not moving (speed jitters when wedged against something, so judge by position)
          const q = car.position();
          stuck = Math.hypot(q.x - p.x, q.z - p.z) < 1.2 * DT && dist > STOP_RADIUS ? stuck + DT : 0;
          if (stuck > 1.5) {
            reverse = 1;
            stuck = 0;
          }
          for (const e of ride.update({ x: p.x, z: p.z, speed: car.speed(), airborne: car.grounded === 0 }, DT)) {
            if (e === 'drop-start') {
              result = ride.fare!.mood;
              botTimes.push([ride.dist, ride.time]);
            }
            if (e === 'bail') result = 'bail';
          }
        }
        if ((result ?? 'bail') === 'bail' && typeof process !== 'undefined' && process.env?.LAB_DEBUG) {
          const p = car.position();
          const touching: string[] = [];
          for (let ci = 0; ci < car.body.numColliders(); ci++)
            world.contactPairsWith(car.body.collider(ci), (o) => {
              const t = o.translation();
              const w = wallOf(o);
              let ws = '';
              if (w) {
                let bd = 1e9, bi = 0;
                for (let i = 0; i + 1 < w.pts.length; i++) { const d = Math.hypot(w.pts[i].x - p.x, w.pts[i].z - p.z); if (d < bd) { bd = d; bi = i; } }
                ws = `[${w.kind} n${w.pts.length} i${bi} d${bd.toFixed(1)} y${w.ys[bi].toFixed(1)} h${w.h} @${w.pts[bi].x.toFixed(1)},${w.pts[bi].z.toFixed(1)}]`;
              }
              touching.push(`${o.shape.type}${o.parent()?.isFixed() ? 'F' : 'D'}@${t.x.toFixed(0)},${t.y.toFixed(1)},${t.z.toFixed(0)}${ws}`);
            });
          console.log('STUCK', from.name, '→', to.name, 'at', p.x.toFixed(0), p.y.toFixed(0), p.z.toFixed(0), 'up', (()=>{const q=car.body.rotation();return (1-2*(q.x*q.x+q.z*q.z)).toFixed(2)})(), 'v', JSON.stringify(car.body.linvel()), 'wp', wi, '/', way.length, way[wi], 'touching', touching.join(' '));
        }
        tally[result ?? 'bail']++;
      }),
    );
    lastBotTimes = botTimes;
    const stuck = tally.bail;
    // The bot drives a near-perfect straight line at full speed. Real players are slower:
    // judge the limits for three driver profiles derived from the bot's times.
    const profile = (k: number) => {
      const m: Record<Mood | 'bail', number> = { early: 0, ontime: 0, late: 0, bail: 0 };
      for (const [d, t] of botTimes) {
        const time = t * k;
        const lim = timeLimit(d);
        m[time > lim + TIME.lateGrace ? 'bail' : moodAt(time, lim)]++;
      }
      const n = botTimes.length || 1;
      return { e: Math.round((m.early / n) * 100), o: Math.round((m.ontime / n) * 100), l: Math.round((m.late / n) * 100), b: Math.round((m.bail / n) * 100) };
    };
    const pro = profile(1), normal = profile(1.6), sloppy = profile(2.5);
    const fmt = (p: { e: number; o: number; l: number; b: number }) => `${p.e}/${p.o}/${p.l}/${p.b}`;
    out.push({
      name: 'Tiempos límite (temprano/a tiempo/tarde/se bajan %)',
      value: `pro ${fmt(pro)} · normal ${fmt(normal)} · torpe ${fmt(sloppy)}`,
      target: 'pro casi siempre temprano; normal a tiempo; torpe tarde sin bajarse tanto',
      pass: pro.e >= 60 && normal.e + normal.o >= 80 && normal.e <= 35 && sloppy.l + sloppy.b >= 50 && sloppy.b <= 25 && stuck <= botTimes.length * 0.1,
      note: `${botTimes.length} viajes del bot (${stuck} atorado) · pro = tiempo del bot, normal ×1.6, torpe ×2.5`,
    });
  }

  // 11. shift goals: simulate whole shifts for the three driver profiles from the bot's real times
  {
    // fit bot time = a + b·dist (start-up + cruising)
    const bt = lastBotTimes;
    const n = bt.length || 1;
    const md = bt.reduce((s, [d]) => s + d, 0) / n;
    const mt = bt.reduce((s, [, t]) => s + t, 0) / n;
    const b = bt.reduce((s, [d, t]) => s + (d - md) * (t - mt), 0) / (bt.reduce((s, [d]) => s + (d - md) ** 2, 0) || 1);
    const a = mt - b * md;
    const driveT = (d: number) => a + b * d;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const OVERHEAD = 1.25 + 1.05 + 1.6; // boarding + drop + next offers
    const shiftOf = (k: number, tipsPerRide: number) => {
      let total = 0;
      const RUNS = 300;
      for (let r = 0; r < RUNS; r++) {
        let x = SPAWN.pos.x, z = SPAWN.pos.z;
        let t = 0;
        let earned = 0;
        for (;;) {
          // four offers, the player takes any of them (random: they pick by colour, not by maths)
          const offers: Ride[] = [];
          for (let i = 0; i < 60 && offers.length < 4; i++) {
            const o = nextRide(x, z, rnd);
            if (!offers.some((q) => q.from === o.from)) offers.push(o);
          }
          const o = offers[Math.floor(rnd() * offers.length)];
          t += k * driveT(Math.hypot(o.from.x - x, o.from.z - z));
          if (t >= SHIFT.length) break; // time ran out while choosing
          const rideT = k * driveT(o.dist);
          t += rideT + OVERHEAD;
          if (rideT <= o.limit + TIME.lateGrace) earned += settle(o.dist, rideT, tipsPerRide).total;
          x = o.to.x;
          z = o.to.z;
          if (t >= SHIFT.length) break; // that was the last delivery
        }
        total += earned;
      }
      return Math.round(total / RUNS);
    };
    const sloppy = shiftOf(2.5, 2), normal = shiftOf(1.6, 6), pro = shiftOf(1.15, 14), proNoTips = shiftOf(1.15, 0);
    const [s1, s2, s3] = SHIFT.stars;
    out.push({
      name: `Turno de ${SHIFT.length} s (metas ★$${s1} ★★$${s2} ★★★$${s3})`,
      value: `torpe $${sloppy} · normal $${normal} · pro $${pro} (sin acrobacias $${proNoTips})`,
      target: 'torpe ★ · normal ★★ · pro con acrobacias ★★★, sin acrobacias no tan fácil',
      pass: sloppy >= s1 && sloppy < s2 && normal >= s2 && normal < s3 && pro >= s3 && proNoTips < s3,
      note: `bot: ${a.toFixed(1)} s + ${(b * 100).toFixed(1)} s/100 m · pro ×1.15, normal ×1.6, torpe ×2.5`,
    });
  }

  return out;
}
