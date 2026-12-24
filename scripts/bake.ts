// Bakes the slow parts of the level (src/sim/bake.ts) into one file: node scripts/bake.ts <out.bin>
// vite.config.ts runs it (dev: whenever level.ts changes; build: into the bundle). Prints the source hash.
import { writeFileSync } from 'node:fs';
import type { BakeData } from '../src/sim/bake.ts';
import { levelHash } from './level-hash.ts';

const out = process.argv[2], want = process.argv[3];
if (!out) throw new Error('usage: node scripts/bake.ts <out.bin> [expected hash]');
// (the same hash vite.config.ts writes into level.ts: scripts/level-hash.ts)
const hash = levelHash();
if (want && want !== hash) throw new Error(`sources changed before the bake (${want} → ${hash}): not written`);
const rec: BakeData = { meta: { hash }, bins: {} };
(globalThis as { __LEVEL_BAKE_RECORD__?: BakeData }).__LEVEL_BAKE_RECORD__ = rec;
const t0 = performance.now();
await import('../src/sim/level.ts');
const { encodeBake } = await import('../src/sim/bake.ts');
// (a source saved while level.ts ran: the bake would carry a hash its content doesn't match, and vite would cache it)
if (levelHash() !== hash) throw new Error('sources changed during the bake: not written');
const bin = encodeBake(rec);
writeFileSync(out, bin);
console.log(`baked ${hash} ${(bin.length / 1e6).toFixed(1)} MB in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
