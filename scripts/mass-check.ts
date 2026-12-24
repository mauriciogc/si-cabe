// Dev check: drive into the towns' block walls (MASSES) at 15/45/85° and 25 m/s: nobody ends up inside a block,
// a graze keeps its speed. `node scripts/mass-check.ts [n]`
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const L = await import('../src/sim/level.ts');
const { CarSim } = await import('../src/sim/car.ts');
const { DEFAULT_TUNING } = await import('../src/sim/tuning.ts');
const world = new RAPIER.World({ x: 0, y: -DEFAULT_TUNING.gravity, z: 0 });
world.timestep = 1 / 60;
const props = L.buildLevel(world);
const inside = (p: { x: number; z: number }, l: { x: number; z: number }[]) => {
  let c = false;
  for (let i = 0, j = l.length - 1; i < l.length; j = i++)
    if ((l[i].z > p.z) !== (l[j].z > p.z) && p.x < ((l[j].x - l[i].x) * (p.z - l[i].z)) / (l[j].z - l[i].z) + l[i].x) c = !c;
  return c;
};
const N = Number(process.argv[2] ?? 30);
let through = 0, runs = 0;
const keep: Record<number, number[]> = {};
for (let t = 0; t < N; t++) {
  const m = L.MASSES[(t * 37) % L.MASSES.length], l = m.loops[0];
  // the longest edge: drive at its middle
  let k = 0, best = 0;
  l.forEach((a, i) => { const b = l[(i + 1) % l.length], d = Math.hypot(b.x - a.x, b.z - a.z); if (d > best) (best = d), (k = i); });
  const a = l[k], b = l[(k + 1) % l.length], len = Math.hypot(b.x - a.x, b.z - a.z);
  const nx = (b.z - a.z) / len, nz = -(b.x - a.x) / len; // outward
  const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
  if (!L.nearRoad(mx + nx * (L.SIDEWALK + 1), mz + nz * (L.SIDEWALK + 1), 0)) continue;
  for (const ang of [15, 45, 85]) {
    const r = (ang * Math.PI) / 180;
    // heading: along the edge turned toward the wall (into -n)
    const dx = Math.cos(r) * (b.x - a.x) / len - Math.sin(r) * nx, dz = Math.cos(r) * (b.z - a.z) / len - Math.sin(r) * nz;
    const back = 6 / Math.max(0.3, Math.sin(r));
    const sx = mx + nx * 1.6 - dx * back, sz = mz + nz * 1.6 - dz * back;
    if (!L.nearRoad(sx, sz, 1)) continue; // (the run-up must start on a street, not inside the next block)
    const yaw = Math.atan2(dx, dz);
    const car = new CarSim(world, DEFAULT_TUNING, { x: sx, y: L.surfaceY(sx, sz) + 1.2, z: sz }, yaw);
    car.body.setLinvel({ x: dx * 25, y: 0, z: dz * 25 }, true);
    let bad = false;
    for (let i = 0; i < 70; i++) {
      car.update({ throttle: 1, steer: 0, handbrake: false }, 1 / 60);
      const cp = car.position();
      L.armLamps(props, cp.x, cp.z);
      const vb = car.body.linvel();
      world.step();
      L.wallSlide(world, car.body, vb);
      if (inside(car.position(), l)) bad = true;
    }
    runs++;
    if (bad) through++, console.log('THROUGH', ang, mx.toFixed(0), mz.toFixed(0));
    (keep[ang] ??= []).push(Math.abs(car.speed()));
    world.removeRigidBody(car.body);
  }
}
const avg = (v: number[]) => (v.reduce((s, x) => s + x, 0) / v.length).toFixed(1);
console.log(`runs ${runs} through ${through} · speed after 1.2 s: 15° ${avg(keep[15])} · 45° ${avg(keep[45])} · 85° ${avg(keep[85])} m/s`);
