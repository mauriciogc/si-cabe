// Zebra check: `node scripts/zebra-check.ts [n]` takes every zebra (and lane arrow) of the plan town.ts draws
// (src/sim/marks.ts `markPlan`, heights from `markY`) and compares each stripe corner's painted height with the real
// drivable surface under it (the colliders, cast near the mark's own road height like the map audit). Lists marks
// painted > 0.25 m over the surface (floating: the van drives under them) or under it (buried), worst first.
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const L = await import('../src/sim/level.ts');
const M = await import('../src/sim/marks.ts');
const A = await import('../src/sim/audit.ts');
const world = new RAPIER.World({ x: 0, y: -9.8, z: 0 });
L.buildLevel(world);
world.step();
const cast = A.physicsCast(world, RAPIER);
const show = Number(process.argv[2] ?? 25);
/** the mark's own road's height at (x, z) (nearest centre-line point) */
const ownY = (r: import('../src/sim/level.ts').RoadDef, x: number, z: number) => {
  let best = Infinity, y = 0;
  for (let k = 0; k + 1 < r.dense.length; k++) {
    const a = r.dense[k], b = r.dense[k + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
    const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    if (d < best) (best = d), (y = r.prof[k] + (r.prof[k + 1] - r.prof[k]) * t);
  }
  return y;
};
const PAINT = 0.18; // (marks are painted this far over their surface on purpose)
type Bad = { kind: string; x: number; z: number; road: string; deck: boolean; over: number; under: number };
const bad: Bad[] = [];
let n = 0, corners = 0, misses = 0;
const check = (kind: string, m: (typeof plan.zebras)[number], pts: [number, number][], across: number) => {
  n++;
  let over = -Infinity, under = Infinity;
  for (const [x, y] of pts) {
    const wx = m.p.x - m.fz * x + m.fx * y, wz = m.p.z + m.fx * x + m.fz * y;
    const h = M.markY(m, x, y, across) - PAINT;
    const s = cast(wx, wz, ownY(m.r, wx, wz));
    corners++;
    if (s === null) { misses++; continue; }
    over = Math.max(over, h - s), under = Math.min(under, h - s);
  }
  if (over > 0.25 || under < -0.12) bad.push({ kind, x: m.p.x, z: m.p.z, road: m.r.name, deck: m.deck, over, under });
};
const plan = M.markPlan();
for (const z of plan.zebras) {
  const pts: [number, number][] = [];
  for (let x = -z.hw + 0.9; x <= z.hw - 0.6; x += 1.2) for (let y = -1.5; y < 1.51; y += 0.5) pts.push([x - 0.3, y], [x + 0.3, y]);
  check('cebra', z, pts, z.deck ? z.hw : 0);
}
for (const a of plan.arrows) check('flecha', a, [[-0.16, -2.2], [0.16, 0.6], [0.65, 0.6], [0, 2.0], [-0.65, 0.6]], 0);
bad.sort((a, b) => Math.max(b.over, -b.under) - Math.max(a.over, -a.under));
const fl = bad.filter((b) => b.over > 0.25), bu = bad.filter((b) => b.over <= 0.25);
console.log(`${plan.zebras.length} cebras · ${plan.arrows.length} flechas · ${corners} esquinas (${misses} sin suelo)`);
console.log(`flotando > 0.25 m: ${fl.length} (cebras ${fl.filter((b) => b.kind === 'cebra').length}) · enterradas: ${bu.length}`);
for (const b of bad.slice(0, show))
  console.log(`${b.over > 0.25 ? 'FLOTA ' : 'ENTERR'} ${b.kind.padEnd(6)} ${b.x.toFixed(0).padStart(6)},${b.z.toFixed(0).padStart(6)}  +${b.over.toFixed(2)} / ${b.under.toFixed(2)} m  ${b.deck ? '[puente] ' : ''}${b.road}`);
