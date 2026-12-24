// Bump check (2026-12-23): drives the real van (CarSim) over every jump bump in level.ts' BUMPS (src/sim/bump-list.ts), both ways, at a
// few speeds, and reports the hop: air time, distance, landing speed, upright or not, crashed or not; next to the dev
// tool's ballistic guess. FLAT=1 = each size on a flat plane instead (to calibrate the guess: bumps.ts LEAVE_KEEP).
// node scripts/bump-check.ts [id,id…]   env VAN=<VanId>, KMH=60,90,120, FLAT=1, AS=<size> (try the listed ids at another
// size without touching bump-list.ts: no rebake while the game runs)
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const { CarSim } = await import('../src/sim/car.ts');
const { DEFAULT_TUNING } = await import('../src/sim/tuning.ts');
const { VANS, vanTuning } = await import('../src/sim/vans.ts');
const B = await import('../src/sim/bumps.ts');
type Plan = import('../src/sim/bumps.ts').BumpPlan;

const VAN = process.env.VAN as keyof typeof VANS | undefined;
const TUNING = VAN ? vanTuning(VAN) : DEFAULT_TUNING, GEO = VAN ? VANS[VAN].geo : undefined;
const KMH = (process.env.KMH ?? '60,90,120').split(',').map(Number);
const FLAT = !!process.env.FLAT;
const only = process.argv[2]?.split(',');

const world = new RAPIER.World({ x: 0, y: -TUNING.gravity, z: 0 });
world.timestep = 1 / 60;
let groundY: (x: number, z: number) => number = () => 0;
let after: (body: RAPIER.RigidBody, vb: RAPIER.Vector) => void = () => {};
let plan: Plan[];
if (FLAT) {
  const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.cuboid(3000, 1, 3000).setTranslation(0, -1, 0).setFriction(0.9), fixed);
  plan = (['chica', 'mediana', 'grande'] as const).map((size, i) => ({ id: size, name: '', size, x: i * 400, z: 200, yaw: 0, w: 13, h: B.BUMP_SIZES[size].h, angle: B.BUMP_SIZES[size].angle, status: 'propuesta', note: '' }));
  for (const b of plan) {
    const t = B.bumpMesh(b, () => 0);
    world.createCollider(RAPIER.ColliderDesc.trimesh(t.pos, t.idx, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.9), fixed);
  }
} else {
  const AS = process.env.AS as Plan['size'] | undefined;
  if (AS) {
    const { BUMP_LIST } = await import('../src/sim/bump-list.ts');
    for (const b of BUMP_LIST) if (!only || only.includes(b.id)) Object.assign(b, { size: AS, h: B.BUMP_SIZES[AS].h, angle: B.BUMP_SIZES[AS].angle });
  }
  const L = await import('../src/sim/level.ts');
  const props = L.buildLevel(world);
  groundY = L.streetY;
  after = (body, vb) => {
    const p = body.translation();
    L.armLamps(props, p.x, p.z);
    L.wallSlide(world, body, vb);
  };
  plan = L.BUMPS.filter((b) => !only || only.includes(b.id)); // (buildLevel made them solid)
}

for (const b of plan) {
  console.log(`== ${b.id} ${b.name || ''} (${b.size}: ${b.h} m, ${b.angle}°, ${(B.bumpHalf(b) * 2).toFixed(1)} m)`);
  for (const dir of [1, -1] as const) {
    const fx = Math.sin(b.yaw) * dir, fz = Math.cos(b.yaw) * dir, yaw = Math.atan2(fx, fz);
    for (const kmh of KMH) {
      const target = kmh / 3.6, back = 40;
      const sx = b.x - fx * back, sz = b.z - fz * back;
      const car = new CarSim(world, TUNING, { x: sx, y: groundY(sx, sz) + 1.0, z: sz }, yaw, GEO);
      car.body.setLinvel({ x: fx * target, y: 0, z: fz * target }, true);
      let leave: { x: number; z: number; v: number } | null = null, land: { x: number; z: number; fall: number; t: number } | null = null;
      let peak = 0, since = 0, minUp = 1, v04 = 0;
      for (let i = 0; i < 60 * 8; i++) {
        const p = car.position(), lv = car.body.linvel(), hv = Math.hypot(lv.x, lv.z);
        const s = (p.x - b.x) * fx + (p.z - b.z) * fz, l = (p.x - b.x) * fz - (p.z - b.z) * fx;
        const q = car.body.rotation(), hx = 2 * (q.x * q.z + q.w * q.y), hz = 1 - 2 * (q.x * q.x + q.y * q.y);
        const ax = b.x + fx * (s + 15), az = b.z + fz * (s + 15);
        const err = Math.atan2(hx * (az - p.z) - hz * (ax - p.x), hx * (ax - p.x) + hz * (az - p.z));
        car.update({ throttle: car.speed() < target - 0.3 && !leave ? 1 : 0, steer: Math.max(-1, Math.min(1, err * 2.5)), handbrake: false }, 1 / 60);
        const vb = car.body.linvel();
        world.step();
        after(car.body, vb);
        void l;
        if (!leave && s > -3 && car.airTime > 0.05) leave = { x: p.x, z: p.z, v: hv };
        if (leave) peak = Math.max(peak, car.airTime);
        if (leave && !land && car.grounded >= 2 && peak > 0.05) land = { x: p.x, z: p.z, fall: car.landingSpeed, t: peak };
        if (land) {
          since += 1 / 60;
          minUp = Math.min(minUp, car.up().y);
          if (since > 0.4 && !v04) v04 = hv;
          if (since > 1.2) break;
        }
        if (!leave && s > B.bumpHalf(b) + 10) break;
      }
      const guess = B.bumpFlight(b, groundY, dir, kmh, TUNING);
      const way = dir > 0 ? 'ida' : 'vuelta';
      if (!leave || !land) console.log(`  ${way} ${kmh} km/h: no despega (guess ${guess.dist.toFixed(0)} m, ${guess.air.toFixed(2)} s)`);
      else {
        const dist = Math.hypot(land.x - leave.x, land.z - leave.z);
        const what = car.up().y < 0.4 ? 'VOLCÓ' : v04 < leave.v * 0.45 ? 'CHOCA' : minUp < 0.75 ? 'casi vuelca' : 'bien';
        console.log(`  ${way} ${kmh} km/h (al dejarla ${(leave.v * 3.6).toFixed(0)}): vuela ${dist.toFixed(0)} m, ${land.t.toFixed(2)} s, cae a ${land.fall.toFixed(1)} m/s → ${what} (guess ${guess.dist.toFixed(0)} m, ${guess.air.toFixed(2)} s)`);
      }
      world.removeRigidBody(car.body);
    }
  }
}
