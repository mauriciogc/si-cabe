// Park check (2026-12-22, el Parque de las Jacarandas, el Parque de la Loma): a bot drives the van over the lake bridge,
// along el paseo del Parque and el paseo de la Loma, both ways, at 8 / 14 / 25 m/s (worst vertical jolt, air time,
// STUCK / FLIP), then straight at the west pond from the south: the lake's rail must stop it before the water.
// `node scripts/park-check.ts`
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const L = await import('../src/sim/level.ts');
const { CarSim } = await import('../src/sim/car.ts');
const { DEFAULT_TUNING } = await import('../src/sim/tuning.ts');
const world = new RAPIER.World({ x: 0, y: -DEFAULT_TUNING.gravity, z: 0 });
world.timestep = 1 / 60;
const props = L.buildLevel(world);
const DT = 1 / 60;
type P = { x: number; z: number };
function drive(lane: P[], vmax: number) {
  const a = lane[0], b = lane[2];
  const yaw = Math.atan2(b.x - a.x, b.z - a.z);
  const car = new CarSim(world, DEFAULT_TUNING, { x: a.x, y: L.surfaceY(a.x, a.z) + 1.0, z: a.z }, yaw);
  car.body.setLinvel({ x: Math.sin(yaw) * vmax * 0.8, y: 0, z: Math.cos(yaw) * vmax * 0.8 }, true);
  let idx = 0, t = 0, stuckT = 0, vyPrev = 0, air = 0, lift = 0, jolt = 0;
  let joltAt: P = a, airAt: P = a;
  const flags = new Set<string>();
  while (t < 60) {
    t += DT;
    const p = car.position();
    while (idx < lane.length - 1 && Math.hypot(lane[idx].x - p.x, lane[idx].z - p.z) < 6 + car.speed() * 0.15) idx++;
    if (idx >= lane.length - 1) break;
    const tgt = lane[Math.min(lane.length - 1, idx + 2)];
    const f = car.forward(), dx = tgt.x - p.x, dz = tgt.z - p.z;
    const ang = Math.atan2(f.z * dx - f.x * dz, f.x * dx + f.z * dz);
    const sp = car.speed();
    car.update({ throttle: sp < vmax ? 1 : sp > vmax + 2 ? -0.4 : 0, steer: Math.max(-1, Math.min(1, -ang * 2.2)), handbrake: false }, DT);
    L.armLamps(props, p.x, p.z);
    const vb = car.body.linvel();
    world.step();
    L.wallSlide(world, car.body, vb);
    const v = car.body.linvel();
    if (t > 0.6) {
      const j = Math.abs(v.y - vyPrev);
      if (j > jolt) (jolt = j), (joltAt = p);
      if (car.grounded === 0) {
        air += DT;
        if (air > 0.2) airAt = p;
      }
      if (car.grounded < 4) lift += DT;
      if (Math.abs(sp) < 1.2) stuckT += DT;
      else stuckT = 0;
      if (stuckT > 1.5) {
        flags.add(`STUCK@${p.x.toFixed(0)},${p.z.toFixed(0)}`);
        break;
      }
      if (car.up().y < 0.6) {
        flags.add(`FLIP@${p.x.toFixed(0)},${p.z.toFixed(0)}`);
        break;
      }
    }
    vyPrev = v.y;
  }
  world.removeRigidBody(car.body);
  return { jolt, joltAt, air, airAt, lift, flags, t };
}

const K = L.PARK.lake.deck;
const runs: [string, P[]][] = [];
const line = (a: P, b: P) => Array.from({ length: 31 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / 30, z: a.z + ((b.z - a.z) * i) / 30 }));
runs.push(['puente S→N', line({ x: K.a.x, z: K.a.z - 18 }, { x: K.b.x, z: K.b.z + 18 })]);
runs.push(['puente N→S', line({ x: K.b.x, z: K.b.z + 18 }, { x: K.a.x, z: K.a.z - 18 })]);
const way = L.PARK.way;
runs.push(['paseo O→E', way.slice(3, -3)]);
runs.push(['paseo E→O', way.slice(3, -3).reverse()]);
const loma = L.LOMA.way;
runs.push(['Loma O→E', loma.slice(3, -3)]);
runs.push(['Loma E→O', loma.slice(3, -3).reverse()]);
for (const [name, lane] of runs) for (const v of [8, 14, 25]) {
  const r = drive(lane, v);
  let ymax = -1e9;
  console.log(name, v, 'm/s', 't', r.t.toFixed(1), 'jolt', r.jolt.toFixed(2), 'air', r.air.toFixed(2), [...r.flags].join(' '));
}
// into the water: from the way straight north at the west pond, must be stopped by the rail before the water
const W = L.PARK.lake.swims[0].c;
const lane = line({ x: W.x, z: W.z - 40 }, { x: W.x, z: W.z + 5 });
const car = new CarSim(world, DEFAULT_TUNING, { x: lane[0].x, y: L.surfaceY(lane[0].x, lane[0].z) + 1, z: lane[0].z }, 0);
let minSd = 99;
for (let t = 0; t < 8; t += DT) { car.update({ throttle: 1, steer: 0, handbrake: false }, DT); const vb = car.body.linvel(); world.step(); L.wallSlide(world, car.body, vb); const p = car.position(); minSd = Math.min(minSd, L.PARK.lake.sd(p.x, p.z)); }
console.log('al lago: menor distancia a la orilla (centro de la camioneta)', minSd.toFixed(2), minSd > 0 ? 'OK, no entra' : 'ENTRÓ AL AGUA');
