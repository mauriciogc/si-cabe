// Dev check: the knockable dress (carts, tables, pots, coolers; 2026-12-21): drive straight into some of each at 12 m/s
// and see that the prop moves and the van keeps going (a fixed one would stop it dead). `node scripts/knock-check.ts [n per kind]`
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const L = await import('../src/sim/level.ts');
const { CarSim } = await import('../src/sim/car.ts');
const { DEFAULT_TUNING } = await import('../src/sim/tuning.ts');
const world = new RAPIER.World({ x: 0, y: -DEFAULT_TUNING.gravity, z: 0 });
world.timestep = 1 / 60;
const props = L.buildLevel(world);
const N = Number(process.argv[2] ?? 6);
const kinds = ['cart', 'table', 'pot', 'cooler'] as const;
console.log('count', Object.fromEntries(kinds.map((k) => [k, props.filter((p) => p.def.kind === k).length])));
// a few frames with nothing near: none of them should move on its own (all fixed until armed)
for (let i = 0; i < 60; i++) world.step();
const drift = props.filter((p) => (kinds as readonly string[]).includes(p.def.kind)).filter((p) => { const t = p.body.translation(); return Math.hypot(t.x - p.def.x, t.z - p.def.z) > 0.05; }).length;
console.log('moved by themselves:', drift);
for (const kind of kinds) {
  const list = props.filter((p) => p.def.kind === kind);
  const res: string[] = [];
  for (let t = 0; t < Math.min(N, list.length); t++) {
    const p = list[Math.floor((t * list.length) / Math.min(N, list.length))];
    const p0 = p.body.translation();
    // come from the clearest of 8 directions (the run-up 9 m long, no solid within)
    let best: { yaw: number; sx: number; sz: number } | null = null;
    for (let k = 0; k < 8 && !best; k++) {
      const a = (k / 8) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
      const sx = p0.x - dx * 9, sz = p0.z - dz * 9;
      const ray = new RAPIER.Ray({ x: sx, y: L.surfaceY(sx, sz) + 0.8, z: sz }, { x: dx, y: 0, z: dz });
      const hit = world.castRay(ray, 9, true, undefined, undefined, undefined, undefined, (c) => !L.isTerrain(c));
      if (hit && hit.collider.parent()?.handle === p.body.handle && Math.abs(L.surfaceY(sx, sz) - L.surfaceY(p0.x, p0.z)) < 1) best = { yaw: a, sx, sz };
    }
    if (!best) { res.push('no-way'); continue; }
    const car = new CarSim(world, DEFAULT_TUNING, { x: best.sx, y: L.surfaceY(best.sx, best.sz) + 1.2, z: best.sz }, best.yaw);
    car.body.setLinvel({ x: Math.sin(best.yaw) * 12, y: 0, z: Math.cos(best.yaw) * 12 }, true);
    for (let i = 0; i < 70; i++) {
      car.update({ throttle: 1, steer: 0, handbrake: false }, 1 / 60);
      const cp = car.position();
      L.armLamps(props, cp.x, cp.z);
      const vb = car.body.linvel();
      world.step();
      L.wallSlide(world, car.body, vb);
    }
    const p1 = p.body.translation();
    const cp = car.position(), dbg = process.env.DBG ? ` [${p0.x.toFixed(0)},${p0.z.toFixed(0)} fixed ${p.body.isFixed()} van at ${Math.hypot(cp.x - p0.x, cp.z - p0.z).toFixed(1)} m]` : "";
    res.push(`moved ${Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1)} m, van ${Math.abs(car.speed()).toFixed(1)} m/s${dbg}`);
    world.removeRigidBody(car.body);
  }
  console.log(kind, res.join(' · '));
}
