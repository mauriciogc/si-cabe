// Dev check: drive into block walls / fences at several angles and speeds; print the peak contact force (the game
// calls it a crash above 6e4·…), the speed kept and whether the slide assist took over. `node scripts/crash-check.ts`
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const L = await import('../src/sim/level.ts');
const { CarSim } = await import('../src/sim/car.ts');
const { DEFAULT_TUNING } = await import('../src/sim/tuning.ts');
const world = new RAPIER.World({ x: 0, y: -DEFAULT_TUNING.gravity, z: 0 });
world.timestep = 1 / 60;
const props = L.buildLevel(world);
const events = new RAPIER.EventQueue(true);
const kind = (process.argv[2] ?? 'mass') as 'mass' | 'fence' | 'rail';
const walls = L.WALLS.filter((w) => w.kind === kind);
for (const ang of [10, 25, 45, 70, 90]) {
  let crashes = 0, runs = 0, kept = 0;
  for (let t = 0; t < 12; t++) {
    const w = walls[(t * 7919) % walls.length];
    let k = 0, best = 0;
    for (let i = 0; i + 1 < w.pts.length; i++) { const d = Math.hypot(w.pts[i + 1].x - w.pts[i].x, w.pts[i + 1].z - w.pts[i].z); if (d > best) (best = d), (k = i); }
    const a = w.pts[k], b = w.pts[k + 1], len = best;
    // the collider's front: the van side. mass walls are wound outward: front normal = (-dz, dx)·?  find the side that is on a road
    let nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    if (!L.nearRoad(mx + nx * 3, mz + nz * 3, 0)) (nx = -nx), (nz = -nz);
    if (!L.nearRoad(mx + nx * 3, mz + nz * 3, 0)) continue;
    const r = (ang * Math.PI) / 180;
    const dx = Math.cos(r) * (b.x - a.x) / len - Math.sin(r) * nx, dz = Math.cos(r) * (b.z - a.z) / len - Math.sin(r) * nz;
    const back = Math.min(30, 5 / Math.max(0.2, Math.sin(r)));
    const sx = mx + nx * 1.8 - dx * back, sz = mz + nz * 1.8 - dz * back;
    if (!L.nearRoad(sx, sz, 1)) continue;
    const car = new CarSim(world, DEFAULT_TUNING, { x: sx, y: L.surfaceY(sx, sz) + 1.0, z: sz }, Math.atan2(dx, dz));
    car.body.setLinvel({ x: dx * 20, y: 0, z: dz * 20 }, true);
    let peak = 0;
    for (let i = 0; i < 90; i++) {
      car.update({ throttle: 1, steer: 0, handbrake: false }, 1 / 60);
      const cp = car.position();
      L.armLamps(props, cp.x, cp.z);
      const vb = car.body.linvel();
      world.step(events);
      L.wallSlide(world, car.body, vb);
      events.drainContactForceEvents((e) => (peak = Math.max(peak, e.totalForceMagnitude())));
    }
    runs++;
    if ((peak - 6e4) / 9e5 > 0.05) crashes++;
    kept += Math.abs(car.speed());
    world.removeRigidBody(car.body);
  }
  console.log(`${kind} ${ang}°: runs ${runs} crashes ${crashes} speed after 1.5 s ${(kept / Math.max(1, runs)).toFixed(1)} m/s`);
}
