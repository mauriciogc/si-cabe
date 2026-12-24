// Dev check (2026-12-19, user: "revisa las calles... hay muchas muy mal hechas"): a bot drives the van along every
// road's right-hand lane (pure pursuit, ~14 m/s, slower on rings) and reports where it gets stuck, leaves the asphalt,
// gets thrown in the air or jolted (a step, a hole, a wall across the lane). Rings are driven a whole lap.
// `node scripts/drive-check.ts [name filter]` · env VAN=larga (any VanId: its tuning + layout)
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const L = await import('../src/sim/level.ts');
const { CarSim } = await import('../src/sim/car.ts');
const { DEFAULT_TUNING } = await import('../src/sim/tuning.ts');
const { VANS, vanTuning } = await import('../src/sim/vans.ts');
const VAN = process.env.VAN as keyof typeof VANS | undefined;
const TUNING = VAN ? vanTuning(VAN) : DEFAULT_TUNING, GEO = VAN ? VANS[VAN].geo : undefined;
const world = new RAPIER.World({ x: 0, y: -DEFAULT_TUNING.gravity, z: 0 });
world.timestep = 1 / 60;
const props = L.buildLevel(world);
const filter = process.argv[2];
const DT = 1 / 60;
let nBad = 0;
for (const r of L.ROADS) {
  if (filter && !r.name.includes(filter)) continue;
  const src = r.dense;
  if (src.length < 6) continue;
  // the lane line: right of travel, w/4 off the centre (rings one way: the centre)
  const off = r.closed ? 0 : Math.min(r.w / 4, 3);
  const lane = src.map((p, i) => {
    const a = src[Math.max(0, i - 1)], b = src[Math.min(src.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: p.x - ((b.z - a.z) / l) * off, z: p.z + ((b.x - a.x) / l) * off };
  });
  const k0 = r.closed ? 0 : 3;
  const a = lane[k0], b = lane[k0 + 2];
  const yaw = Math.atan2(b.x - a.x, b.z - a.z);
  const car = new CarSim(world, TUNING, { x: a.x, y: L.surfaceY(a.x, a.z) + 1.0, z: a.z }, yaw, GEO);
  const vmax = r.closed && r.w <= 12 ? 9 : 14;
  car.body.setLinvel({ x: Math.sin(yaw) * vmax * 0.6, y: 0, z: Math.cos(yaw) * vmax * 0.6 }, true);
  let idx = k0, laps = 0, stuckT = 0, t = 0, vyPrev = 0;
  const issues: string[] = [];
  const note = (what: string, p: { x: number; z: number }) => {
    if (issues.length < 6 && !issues.some((s) => s.startsWith(what) && Math.abs(Number(s.split('@')[1]?.split(',')[0]) - p.x) < 15)) issues.push(`${what}@${p.x.toFixed(0)},${p.z.toFixed(0)}`);
  };
  const total = r.closed ? lane.length : lane.length - 3;
  let progressed = 0;
  while (t < 240) {
    t += DT;
    const p = car.position();
    // advance the target index past points already near
    while (progressed < total - 1) {
      const n = r.closed ? (idx + 1) % lane.length : Math.min(lane.length - 1, idx + 1);
      const q = lane[idx];
      if (Math.hypot(q.x - p.x, q.z - p.z) < 6) (idx = n), progressed++;
      else break;
    }
    if (progressed >= total - 1) break;
    const tgt = lane[r.closed ? (idx + 2) % lane.length : Math.min(lane.length - 1, idx + 2)];
    const f = car.forward();
    const dx = tgt.x - p.x, dz = tgt.z - p.z;
    const cross = f.z * dx - f.x * dz; // >0: target to the left (+x is left of +z forward? see car notes)
    const along = f.x * dx + f.z * dz;
    const ang = Math.atan2(cross, along);
    const speed = car.speed();
    const steer = Math.max(-1, Math.min(1, -ang * 2.2)); // steer + = right
    const thr = speed < vmax ? 1 : speed > vmax + 2 ? -0.4 : 0;
    car.update({ throttle: thr, steer, handbrake: false }, DT);
    L.armLamps(props, p.x, p.z);
    const vb = car.body.linvel();
    world.step();
    L.wallSlide(world, car.body, vb);
    const v = car.body.linvel();
    // checks
    if (Math.abs(car.speed()) < 1.2 && t > 2) stuckT += DT;
    else stuckT = 0;
    if (stuckT > 1.5) {
      note('STUCK', p);
      break;
    }
    const nr = L.nearRoad(p.x, p.z, 0.5);
    if (!nr && t > 1) note('OFF', p);
    if (car.grounded === 0 && car.airTime > 0.35) note('AIR', p);
    if (Math.abs(v.y - vyPrev) > 4.5 && t > 1) note('JOLT', p);
    vyPrev = v.y;
    if (car.up().y < 0.6) {
      note('FLIP', p);
      break;
    }
  }
  if (progressed < total - 1 && !issues.some((s) => s.startsWith('STUCK') || s.startsWith('FLIP'))) note('SLOW', car.position());
  if (issues.length) {
    nBad++;
    console.log(`${r.name} [${r.kind}${r.deck ? ' deck' : ''}${r.closed ? ' ring' : ''} w${r.w}] ${issues.join(' · ')}`);
  }
  world.removeRigidBody(car.body);
  laps;
}
console.log('roads with issues', nBad);
