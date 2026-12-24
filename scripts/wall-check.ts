// Dev check: drive into a fence or rail at several angles; a graze should keep most of the speed (blocks: mass-check.ts).
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const L = await import('../src/sim/level.ts');
const { CarSim } = await import('../src/sim/car.ts');
const { DEFAULT_TUNING } = await import('../src/sim/tuning.ts');
const world = new RAPIER.World({ x: 0, y: -DEFAULT_TUNING.gravity, z: 0 });
world.timestep = 1 / 60;
const props = L.buildLevel(world);
const walls = L.WALLS.filter((w) => w.kind === (process.argv[2] ?? 'fence') && w.pts.length > 40);
for (const w of walls.slice(0, 3)) {
  const a = w.pts[10], b = w.pts[30];
  const dir = Math.atan2(b.x - a.x, b.z - a.z);
  const l = Math.hypot(b.x - a.x, b.z - a.z);
  let nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
  if (!L.nearRoad(a.x + nx * 5, a.z + nz * 5, 0)) (nx = -nx), (nz = -nz); // n points to the street
  const out: string[] = [];
  for (const ang of [10, 25, 45, 80]) {
    const sx = a.x + nx * 5, sz = a.z + nz * 5;
    // heading: along the wall, turned `ang` toward it (toward -n)
    const s = Math.sin(dir + 0.1) * -nx + Math.cos(dir + 0.1) * -nz > Math.sin(dir - 0.1) * -nx + Math.cos(dir - 0.1) * -nz ? 1 : -1;
    const yaw = dir + (s * ang * Math.PI) / 180;
    const car = new CarSim(world, DEFAULT_TUNING, { x: sx, y: L.surfaceY(sx, sz) + 1.2, z: sz }, yaw);
    car.body.setLinvel({ x: Math.sin(yaw) * 20, y: 0, z: Math.cos(yaw) * 20 }, true);
    let minV = 99;
    let hit = '';
    for (let i = 0; i < 90; i++) {
      car.update({ throttle: 1, steer: 0, handbrake: false }, 1 / 60);
      const cp = car.position();
      L.armLamps(props, cp.x, cp.z);
      const vb = car.body.linvel();
      world.step();
      L.wallSlide(world, car.body, vb);
      minV = Math.min(minV, Math.abs(car.speed()));
      if (Math.abs(car.speed()) < 3 && !hit) {
        const chassis = car.body.collider(0);
        world.contactPairsWith(chassis, (o) => {
          const pos = o.translation();
          hit = `${['ball', 'cuboid', 'capsule', 'segment', 'polyline', 'triangle', 'trimesh', 'heightfield'][o.shape.type] ?? o.shape.type}@${pos.x.toFixed(0)},${pos.z.toFixed(0)}`;
        });
      }
    }
    const q = car.position();
    const side = (q.x - a.x) * nx + (q.z - a.z) * nz; // > 0 = still on the street side
    out.push(`${ang}°: min ${minV.toFixed(1)} end ${car.speed().toFixed(1)} side ${side.toFixed(1)} ${hit}`);
    world.removeRigidBody(car.body);
  }
  console.log(w.kind, out.join(' · '));
}
