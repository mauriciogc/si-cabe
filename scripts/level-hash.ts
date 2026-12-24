// The level's source hash: every file the baked level depends on. vite.config.ts writes it into level.ts
// (`LEVEL_HASH`) and names the bake by it; scripts/bake.ts stores it in the bake. One list for both: when they
// differed (bump-list.ts in vite only, 2026-12-23) the browser threw every bake away and built the level live.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
export const LEVEL_SOURCES = [
  'src/sim/level.ts',
  'src/sim/edits.ts', // (the user's map edits)
  'src/sim/zone-edits.ts', // (zones removed / added by hand)
  'src/sim/zone-fixed.ts', // (the frozen street-side zones)
  'src/sim/park.ts', // (el Parque de las Jacarandas' layout: its way, trees and places are baked)
  'src/sim/bump-list.ts', // (the jump bumps: level.ts builds them)
].map((f) => resolve(root, f));

export const levelHash = (): string =>
  createHash('sha1').update(LEVEL_SOURCES.map((f) => readFileSync(f, 'utf8')).join('')).digest('hex').slice(0, 16);
