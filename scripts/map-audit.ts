// Map audit: `node scripts/map-audit.ts [type] [--json]` builds the level with its colliders, walks every road,
// crossing, deck, fence and rail (src/sim/audit.ts) and prints a table plus the worst cases; writes
// .audit/latest.json (the dev page's "Auditoría" panel can load it, or run the same audit live).
import RAPIER from '@dimforge/rapier3d-compat';
import { mkdirSync, writeFileSync } from 'node:fs';
await RAPIER.init();
const t0 = performance.now();
const L = await import('../src/sim/level.ts');
const A = await import('../src/sim/audit.ts');
const tLevel = performance.now() - t0;
const world = new RAPIER.World({ x: 0, y: -9.8, z: 0 });
L.buildLevel(world);
world.step(); // (colliders into the query pipeline)
const rep = A.auditMap(A.physicsCast(world, RAPIER));
const only = process.argv.slice(2).find((a) => !a.startsWith('--'));
mkdirSync('.audit', { recursive: true });
writeFileSync('.audit/latest.json', JSON.stringify(rep));
console.log(`level ${(tLevel / 1000).toFixed(1)} s · audit ${(rep.stats.ms / 1000).toFixed(1)} s · ${rep.stats.samples} samples`);
console.log(`segmentos ${rep.stats.segments} · cruces ${rep.stats.crossings} · puentes/muelles ${rep.stats.decks} · barreras ${rep.stats.walls}`);
console.log('');
console.log('tipo'.padEnd(32) + 'rojo'.padStart(6) + 'amarillo'.padStart(10) + 'morado'.padStart(8) + 'azul'.padStart(6));
for (const s of A.summarize(rep)) console.log(s.label.padEnd(32) + String(s.error).padStart(6) + String(s.warn).padStart(10) + String(s.overlap).padStart(8) + String(s.transition).padStart(6));
console.log('');
const list = rep.issues.filter((i) => i.sev !== 'transition' && (!only || i.type === only));
for (const i of list.slice(0, only ? 60 : 30))
  console.log(`${i.sev === 'error' ? '🔴' : i.sev === 'warn' ? '🟡' : '🟣'} ${A.ISSUE_LABEL[i.type].padEnd(28)} ${i.x.toFixed(0).padStart(6)},${i.z.toFixed(0).padStart(6)}  ${i.msg}  ×${i.n}  [${i.roads.slice(0, 3).join(' · ')}]`);
