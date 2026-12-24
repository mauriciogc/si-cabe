// The vans' handling side by side (docs/camionetas.md): flat-ground numbers per van vs La Chiquita (lab.ts
// measureVan), to check that the garage's bars match real differences.
//   node scripts/van-lab.ts
import RAPIER from '@dimforge/rapier3d-compat';
import { measureVan } from '../src/sim/lab.ts';
import { VANS, VAN_IDS, vanTuning } from '../src/sim/vans.ts';

await RAPIER.init();
const rows = VAN_IDS.map((id) => ({ id, m: measureVan(vanTuning(id), VANS[id].geo) }));
const base = rows[0].m;
const f = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const rel = (v: number, b: number) => (Number.isFinite(v) && Number.isFinite(b) && b ? ` (${(v / b).toFixed(2)})` : '');
console.log('van         top km/h      0–100 s      freno 100 m   radio 8 · 16 m      giro16 °/s   mano 1s °   derrape m/s · s     slalom      empujón m/s');
for (const { id, m } of rows) {
  console.log(
    VANS[id].name.padEnd(12) +
      `${f(m.top, 0)}${rel(m.top, base.top)}`.padEnd(14) +
      `${f(m.to100, 2)}${rel(m.to100, base.to100)}`.padEnd(13) +
      `${f(m.brake100)}${rel(m.brake100, base.brake100)}`.padEnd(14) +
      `${f(m.r8)} · ${f(m.r16)}${rel(m.r16, base.r16)}`.padEnd(20) +
      `${f(m.yaw16, 0)}${rel(m.yaw16, base.yaw16)}`.padEnd(13) +
      `${f(m.hb, 0)}`.padEnd(12) +
      `${f(m.lat)} · ${f(m.slide, 2)}`.padEnd(17) +
      `${m.slalomFlips} up ${f(m.minUp, 2)}`.padEnd(12) +
      `${f(m.shove, 2)}`,
  );
}
