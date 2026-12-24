// Dev check (2026-12-20, user's sketch: el Estadio crossed straight from el Muelle del Estadio's street to the city):
// a bot drives calle del usuario 401 → the west gate → across the pitch → the east gate → calle el Centro A10.0·4, both
// ways, at 10 and 18 m/s, and reports where it hits something (a speed drop), leaves the ground or gets stuck.
// `node scripts/stadium-cross.ts`
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const L = await import('../src/sim/level.ts');
const { CarSim } = await import('../src/sim/car.ts');
const { DEFAULT_TUNING } = await import('../src/sim/tuning.ts');
const world = new RAPIER.World({ x: 0, y: -DEFAULT_TUNING.gravity, z: 0 });
world.timestep = 1 / 60;
const props = L.buildLevel(world);
const S = L.LANDMARKS.stadium;
const at = (a: number, d: number) => ({ x: S.c.x + Math.cos(a) * d, z: S.c.z + Math.sin(a) * d });
const [W, E] = S.gates;
const path = [{ x: 630, z: 31 }, { x: 560, z: 31 }, at(W, S.ring), at(W, S.r + 20), at(W, S.r - 6), S.c, at(E, S.r - 6), at(E, S.r + 20), at(E, S.ring), { x: 280, z: 49.5 }];
const DT = 1 / 60;
let bad = 0;
for (const back of [false, true])
  for (const vmax of [10, 18]) {
    const pts = back ? [...path].reverse() : path;
    const a = pts[0], b = pts[1], yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const car = new CarSim(world, DEFAULT_TUNING, { x: a.x, y: L.surfaceY(a.x, a.z) + 1, z: a.z }, yaw);
    let i = 1, t = 0, stuck = 0, prevV = 0;
    const issues: string[] = [];
    while (t < 120 && i < pts.length) {
      t += DT;
      const p = car.position();
      if (Math.hypot(pts[i].x - p.x, pts[i].z - p.z) < 7) i++;
      if (i >= pts.length) break;
      const f = car.forward(), dx = pts[i].x - p.x, dz = pts[i].z - p.z;
      const ang = Math.atan2(f.z * dx - f.x * dz, f.x * dx + f.z * dz);
      const sp = car.speed();
      car.update({ throttle: sp < vmax ? 1 : sp > vmax + 2 ? -0.4 : 0, steer: Math.max(-1, Math.min(1, -ang * 2.2)), handbrake: false }, DT);
      L.armLamps(props, p.x, p.z);
      const vb = car.body.linvel();
      world.step();
      L.wallSlide(world, car.body, vb);
      const v = Math.hypot(car.body.linvel().x, car.body.linvel().z);
      if (t > 2 && prevV - v > 3) issues.push(`HIT@${p.x.toFixed(0)},${p.z.toFixed(0)} ${prevV.toFixed(1)}→${v.toFixed(1)}`);
      if (car.grounded === 0 && car.airTime > 0.35 && !issues.some((s) => s.startsWith('AIR'))) issues.push(`AIR@${p.x.toFixed(0)},${p.z.toFixed(0)}`);
      prevV = v;
      stuck = Math.abs(sp) < 1 && t > 2 ? stuck + DT : 0;
      if (stuck > 2) {
        issues.push(`STUCK@${p.x.toFixed(0)},${p.z.toFixed(0)}`);
        break;
      }
    }
    if (i < pts.length && !issues.some((s) => s.startsWith('STUCK'))) issues.push(`DIDN'T ARRIVE (point ${i}/${pts.length})`);
    bad += issues.length;
    console.log(`${back ? 'este→oeste' : 'oeste→este'} ${vmax} m/s: ${issues.length ? issues.slice(0, 5).join(' · ') : 'ok'} (${t.toFixed(1)} s)`);
    world.removeRigidBody(car.body);
  }
process.exit(bad ? 1 : 0);
