// node scripts/lab.ts [tuning.json]
import RAPIER from '@dimforge/rapier3d-compat';
import { readFileSync } from 'node:fs';
import { runLab } from '../src/sim/lab.ts';
import { DEFAULT_TUNING } from '../src/sim/tuning.ts';

await RAPIER.init();
const override = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : {};
const t0 = performance.now();
const results = runLab({ ...DEFAULT_TUNING, ...override });
for (const r of results) {
  console.log(`${r.pass ? 'OK  ' : 'FAIL'} ${r.name.padEnd(34)} ${r.value.padEnd(32)} (${r.target})${r.note ? '  ' + r.note : ''}`);
}
console.log(`\n${results.filter((r) => r.pass).length}/${results.length} ok in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
