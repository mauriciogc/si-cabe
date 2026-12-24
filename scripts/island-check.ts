// Dev check: drive straight at every glorieta/retorno island from four sides: nobody gets onto it.
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const L = await import('../src/sim/level.ts');
const { CarSim } = await import('../src/sim/car.ts');
const { DEFAULT_TUNING } = await import('../src/sim/tuning.ts');
const world = new RAPIER.World({ x: 0, y: -DEFAULT_TUNING.gravity, z: 0 }); world.timestep = 1 / 60;
const props = L.buildLevel(world);
for (const isl of L.ISLANDS) {
  let inside = 0;
  for (const a of [0, 1.3, 2.6, 4]) {
    const sx = isl.c.x + Math.cos(a) * (isl.r + 12), sz = isl.c.z + Math.sin(a) * (isl.r + 12);
    const dx = -Math.cos(a), dz = -Math.sin(a);
    const car = new CarSim(world, DEFAULT_TUNING, { x: sx, y: L.surfaceY(sx, sz) + 1, z: sz }, Math.atan2(dx, dz));
    car.body.setLinvel({ x: dx * 18, y: 0, z: dz * 18 }, true);
    for (let i = 0; i < 120; i++) { car.update({ throttle: 1, steer: 0, handbrake: false }, 1 / 60); const vb = car.body.linvel(); world.step(); L.wallSlide(world, car.body, vb); const p = car.position(); if (Math.hypot(p.x - isl.c.x, p.z - isl.c.z) < isl.r - 1) inside++; }
    world.removeRigidBody(car.body);
  }
  console.log(isl.name, 'r', isl.r.toFixed(1), inside ? 'GOT IN' : 'blocked');
}
