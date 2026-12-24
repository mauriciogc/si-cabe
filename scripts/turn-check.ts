// Map audit stage 5 (2026-12-20): the van turns at every town crossing, every way in to every way out, in its right
// lane, at three paces: 'normal' 8 m/s, 'rápido' 13 m/s, 'derrape' 16 m/s with a handbrake pull into the turn. A bot
// (pure pursuit) drives it; reported per run: a building / island / fence touched while turning (the user's "la
// esquina me empuja"), stuck, off the asphalt for > 1 s, flipped. The cargo is not a physics body (doll.ts): with or
// without it the van handles the same, so it isn't a separate case.
// `node scripts/turn-check.ts [every Nth crossing, default 1] [mode filter]`
// env: VAN=larga (any VanId: its tuning + layout), ROAD=glorieta (only crossings on a road whose name has it, any kind)
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const L = await import('../src/sim/level.ts');
const { CarSim } = await import('../src/sim/car.ts');
const { DEFAULT_TUNING } = await import('../src/sim/tuning.ts');
const { VANS, vanTuning } = await import('../src/sim/vans.ts');
const VAN = process.env.VAN as keyof typeof VANS | undefined;
const TUNING = VAN ? vanTuning(VAN) : DEFAULT_TUNING, GEO = VAN ? VANS[VAN].geo : undefined;
const ROAD = process.env.ROAD?.toLowerCase();
type P2 = { x: number; z: number };
const world = new RAPIER.World({ x: 0, y: -DEFAULT_TUNING.gravity, z: 0 });
world.timestep = 1 / 60;
const props = L.buildLevel(world);
const every = Number(process.argv[2] ?? 1) || 1;
const only = process.argv[3];
const DT = 1 / 60;
const MODES = [
  { name: 'normal', v: 8, drift: false },
  { name: 'rápido', v: 13, drift: false },
  { name: 'derrape', v: 16, drift: true },
].filter((m) => !only || m.name === only);

/** pts from the node out along the edge, d m of it. */
const outOf = (ni: number, e: (typeof L.ROAD_GRAPH.edges)[number], d: number): P2[] => {
  const pts = e.a === ni ? e.pts : e.pts.slice().reverse();
  const out: P2[] = [pts[0]];
  let acc = 0;
  for (let k = 1; k < pts.length && acc < d; k++) {
    acc += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z);
    out.push(pts[k]);
  }
  return out;
};
/** A line offset to the right of its own direction. */
const rightOf = (l: P2[], o: number): P2[] =>
  l.map((p, i) => {
    const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    // (car forward +z, right -x: the right of (dx, dz) is (-dz, dx)·-1 … here: right = (-(dz), dx) flipped)
    return { x: p.x - (b.z - a.z) / len * o, z: p.z + (b.x - a.x) / len * o };
  });
const resample = (l: P2[], step: number): P2[] => {
  const out: P2[] = [l[0]];
  let carry = 0;
  for (let k = 1; k < l.length; k++) {
    const a = l[k - 1], b = l[k], len = Math.hypot(b.x - a.x, b.z - a.z);
    let t = step - carry;
    while (t <= len) {
      out.push({ x: a.x + ((b.x - a.x) * t) / len, z: a.z + ((b.z - a.z) * t) / len });
      t += step;
    }
    carry = len - (t - step);
  }
  return out;
};

const tally: Record<string, Record<string, number>> = {};
const worst: string[] = [];
let runs = 0;
const crossings = L.ROAD_GRAPH.nodes
  .map((n, ni) => ({ n, ni, es: L.ROAD_GRAPH.adj[ni].map((k) => L.ROAD_GRAPH.edges[k]) }))
  .filter(({ es }) => es.length >= 3 && (ROAD ? es.some((e) => e.r.name.toLowerCase().includes(ROAD)) && es.every((e) => !e.r.deck) : es.every((e) => !e.r.deck && (e.r.kind === 'town' || e.r.kind === 'loop'))))
  .filter((_, i) => i % every === 0);
const t0 = Date.now();
for (const { n, ni, es } of crossings) {
  for (const ein of es)
    for (const eout of es) {
      if (ein === eout || ein.len < 34 || eout.len < 34) continue;
      // (one-way rings: the way round)
      const inL = outOf(ni, ein, 32).reverse(), outL = outOf(ni, eout, 32);
      const offIn = ein.r.closed && ein.r.w <= 12 ? 0 : Math.min(ein.r.w / 4, 3), offOut = eout.r.closed && eout.r.w <= 12 ? 0 : Math.min(eout.r.w / 4, 3);
      const path = resample([...rightOf(inL, offIn), ...rightOf(outL, offOut)], 1);
      // turn angle
      const a = inL[inL.length - 1], ai = inL[Math.max(0, inL.length - 4)], bo = outL[Math.min(3, outL.length - 1)];
      const h0 = Math.atan2(a.x - ai.x, a.z - ai.z), h1 = Math.atan2(bo.x - a.x, bo.z - a.z);
      let turn = h1 - h0;
      while (turn > Math.PI) turn -= 2 * Math.PI;
      while (turn < -Math.PI) turn += 2 * Math.PI;
      if (Math.abs(turn) > (160 * Math.PI) / 180) continue; // (a U-turn)
      const kind = Math.abs(turn) < 0.5 ? 'recto' : turn > 0 ? 'izquierda' : 'derecha';
      for (const m of MODES) {
        runs++;
        const p0 = path[0], p1 = path[3];
        const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
        const car = new CarSim(world, TUNING, { x: p0.x, y: L.surfaceY(p0.x, p0.z) + 1.0, z: p0.z }, yaw, GEO);
        car.body.setLinvel({ x: Math.sin(yaw) * m.v, y: 0, z: Math.cos(yaw) * m.v }, true);
        let idx = 0, t = 0, stuckT = 0, offT = 0, touchT = 0, touched = '';
        const issues = new Set<string>();
        while (t < 14 && idx < path.length - 4) {
          t += DT;
          const p = car.position();
          while (idx < path.length - 1 && Math.hypot(path[idx].x - p.x, path[idx].z - p.z) < 5) idx++;
          const tgt = path[Math.min(path.length - 1, idx + 1)];
          const f = car.forward();
          const dx = tgt.x - p.x, dz = tgt.z - p.z;
          const ang = Math.atan2(f.z * dx - f.x * dz, f.x * dx + f.z * dz);
          const speed = car.speed();
          const dn = Math.hypot(p.x - n.x, p.z - n.z);
          // into the turn: the bot slows for it like a driver would (normal / fast), the drift run keeps its speed
          const want = m.drift || kind === 'recto' ? m.v : dn < 22 ? Math.min(m.v, m.name === 'normal' ? 7 : 10) : m.v;
          const hb = m.drift && kind !== 'recto' && dn < 14 && dn > 4;
          const steer = Math.max(-1, Math.min(1, -ang * 2.2));
          const thr = speed < want ? 1 : speed > want + 1.5 ? -0.5 : 0;
          car.update({ throttle: thr, steer, handbrake: hb }, DT);
          L.armLamps(props, p.x, p.z);
          const vb = car.body.linvel();
          world.step();
          L.wallSlide(world, car.body, vb);
          // touching a wall (within 25 m of the node: the turn itself)
          if (dn < 25)
            for (let ci = 0; ci < car.body.numColliders(); ci++)
              world.contactPairsWith(car.body.collider(ci), (o) => {
                const w = L.wallOf(o);
                if (!w) return;
                let hit = false;
                world.contactPair(car.body.collider(ci), o, (man) => {
                  if (man.numContacts() > 0) hit = true;
                });
                if (hit) (touchT += DT), (touched = w.kind);
              });
          if (Math.abs(car.speed()) < 1 && t > 2) stuckT += DT;
          else stuckT = 0;
          if (stuckT > 1.5) {
            issues.add('ATASCO');
            break;
          }
          if (!L.nearRoad(p.x, p.z, 0.8)) offT += DT;
          if (offT > 1) issues.add('FUERA');
          if (car.up().y < 0.6) {
            issues.add('VOLCÓ');
            break;
          }
        }
        if (touchT > 0.05) issues.add(`TOCA-${touched === 'mass' ? 'CASA' : touched === 'island' ? 'ISLA' : touched.toUpperCase()}`);
        const key = `${m.name} ${kind}`;
        tally[key] ??= {};
        tally[key].runs = (tally[key].runs ?? 0) + 1;
        for (const i of issues) {
          tally[key][i] = (tally[key][i] ?? 0) + 1;
          if (worst.length < 400) worst.push(`${i.padEnd(10)} ${key.padEnd(18)} @${n.x.toFixed(0)},${n.z.toFixed(0)}  ${ein.r.name} → ${eout.r.name}`);
        }
        world.removeRigidBody(car.body);
      }
    }
}
console.log(`cruces ${crossings.length} · vueltas ${runs} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
for (const [k, v] of Object.entries(tally).sort()) {
  const { runs: r, ...rest } = v;
  console.log(`${k.padEnd(20)} ${String(r).padStart(4)}  ${Object.entries(rest).map(([i, c]) => `${i} ${c} (${((c / r) * 100).toFixed(0)}%)`).join(' · ') || 'limpio'}`);
}
const byType = new Map<string, string[]>();
for (const w of worst) {
  const t = w.split(' ')[0];
  (byType.get(t) ?? byType.set(t, []).get(t)!).push(w);
}
for (const [, l] of byType) for (const w of l.slice(0, Number(process.env.SHOW ?? 6))) console.log('  ' + w);
