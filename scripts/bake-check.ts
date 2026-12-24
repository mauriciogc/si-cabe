// Checks that the baked level equals the live one: node scripts/bake-check.ts (bakes to a temp file, then loads the
// level twice in child processes, live and from the bake, and compares a fingerprint of everything it exports).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const mode = process.argv[2];
if (mode === 'live' || mode === 'baked') {
  if (mode === 'baked') {
    const { decodeBake } = await import('../src/sim/bake.ts');
    const b = readFileSync(process.argv[3]);
    (globalThis as { __LEVEL_BAKE__?: unknown }).__LEVEL_BAKE__ = decodeBake(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  }
  const t0 = performance.now();
  const L = await import('../src/sim/level.ts');
  const ms = performance.now() - t0;
  const h = createHash('sha1');
  for (const [k, v] of Object.entries(L).sort()) {
    if (typeof v === 'function') continue;
    h.update(k);
    h.update(ArrayBuffer.isView(v) ? new Uint8Array((v as Uint8Array).buffer, (v as Uint8Array).byteOffset, (v as Uint8Array).byteLength) : JSON.stringify(v, (_k, x) => (x instanceof Map ? [...x] : x)) ?? '');
  }
  for (let i = 0; i < 2000; i++) {
    const x = Math.sin(i * 12.9898) * 1500, z = Math.cos(i * 78.233) * 1500;
    h.update(`${L.landDist(x, z)},${L.groundY(x, z)},${L.surfaceY(x, z)},${JSON.stringify(L.nearestMass(x, z))}`);
  }
  console.log(JSON.stringify({ fp: h.digest('hex'), ms: Math.round(ms) }));
} else {
  const bin = join(tmpdir(), 'jalon-bake-check.bin');
  const self = new URL(import.meta.url).pathname, bake = new URL('./bake.ts', import.meta.url).pathname;
  console.log(execFileSync('node', [bake, bin], { encoding: 'utf8' }).trim());
  const live = JSON.parse(execFileSync('node', [self, 'live'], { encoding: 'utf8' }));
  const baked = JSON.parse(execFileSync('node', [self, 'baked', bin], { encoding: 'utf8' }));
  console.log(`live ${live.ms} ms · baked ${baked.ms} ms · ${live.fp === baked.fp ? 'IDENTICAL' : 'DIFFERENT'}`);
  if (live.fp !== baked.fp) process.exit(1);
}
