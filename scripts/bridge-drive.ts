// Bridge drive test (2026-12-20, user: "entrando y saliendo de puentes, en ambos sentidos, lento y a máxima"): a bot
// drives the van onto every deck from the street it joins, across, and off again (piers: in from the street to
// near their far end and back out), both ways, at 14 and 30 m/s. Reports per run the worst vertical jolt (change of
// vertical speed in one step), air time, time with a wheel off the ground, and STUCK / OFF / FLIP.
// `node scripts/bridge-drive.ts [name filter]`. (The cargo is no physics body: loaded or not drives the same.)
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const L = await import('../src/sim/level.ts');
const { CarSim } = await import('../src/sim/car.ts');
const { DEFAULT_TUNING } = await import('../src/sim/tuning.ts');
const world = new RAPIER.World({ x: 0, y: -DEFAULT_TUNING.gravity, z: 0 });
world.timestep = 1 / 60;
const props = L.buildLevel(world);
const filter = process.argv[2];
const DT = 1 / 60;
type P = { x: number; z: number };

/** The lane w/4 right of travel along pts, run on straight past both ends while still on a road (≤ 35 m). */
function path(pts: P[], w: number, extendA: boolean, extendB: boolean): P[] {
  const off = Math.min(w / 4, 3);
  const lane = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: p.x - ((b.z - a.z) / l) * off, z: p.z + ((b.x - a.x) / l) * off };
  });
  const ext = (p: P, q: P) => {
    const l = Math.hypot(p.x - q.x, p.z - q.z) || 1, dx = (p.x - q.x) / l, dz = (p.z - q.z) / l, out: P[] = [];
    for (let s = 2; s <= 35; s += 2) {
      const e = { x: p.x + dx * s, z: p.z + dz * s };
      if (!L.nearRoad(e.x, e.z, -1)) break;
      out.push(e);
    }
    return out;
  };
  const n = lane.length;
  const before = extendA ? ext(lane[0], lane[Math.min(3, n - 1)]).reverse() : [];
  const after = extendB ? ext(lane[n - 1], lane[Math.max(0, n - 4)]) : [];
  return [...before, ...lane, ...after];
}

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

let bad = 0;
for (const r of L.ROADS) {
  if (!r.deck || (filter && !r.name.includes(filter))) continue;
  const pts = r.dense;
  // piers: from the street to 85 % out and back (their far end is closed)
  const isPier = !!r.deck.wood;
  const ways: { name: string; lane: P[] }[] = isPier
    ? [
        { name: 'entra', lane: path(pts.slice(0, Math.floor(pts.length * 0.85)), r.w, true, false) },
        { name: 'sale', lane: path(pts.slice(0, Math.floor(pts.length * 0.85)).reverse(), r.w, false, true) },
      ]
    : [
        { name: 'ida', lane: path(pts, r.w, true, true) },
        { name: 'vuelta', lane: path(pts.slice().reverse(), r.w, true, true) },
      ];
  for (const w of ways)
    for (const v of [14, 30]) {
      const res = drive(w.lane, v);
      // (an arched bridge may lift the van a moment at 30 m/s; a jolt over 3 m/s in one step is a step or a lip)
      const warn = res.jolt > 3 || res.air > 0.35 || res.flags.size;
      if (warn) bad++;
      console.log(
        `${warn ? '✗' : '✓'} ${r.name.padEnd(24)} ${w.name.padEnd(6)} ${String(v).padStart(2)} m/s  sacudida ${res.jolt.toFixed(1).padStart(4)} m/s @${res.joltAt.x.toFixed(0)},${res.joltAt.z.toFixed(0)}  aire ${res.air.toFixed(2)} s${res.air > 0.2 ? ` @${res.airAt.x.toFixed(0)},${res.airAt.z.toFixed(0)}` : ''}  rueda suelta ${res.lift.toFixed(2)} s  ${[...res.flags].join(' ')}`,
      );
    }
}
console.log('runs with problems', bad);
