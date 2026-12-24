import { readFileSync } from 'node:fs';
const L = await import('../src/sim/level.ts');
const S = JSON.parse(readFileSync('/private/tmp/claude-501/s/626672029342/scratchpad/sketch.json', 'utf8')).strokes;
const near = (x: number, z: number) => {
  let best = { d: Infinity, n: '' };
  for (const r of L.ROADS) for (const p of r.dense) { const d = Math.hypot(p.x - x, p.z - z); if (d < best.d) best = { d, n: r.name }; }
  return best.n + ' ' + best.d.toFixed(0);
};
S.forEach((s: any, i: number) => {
  const p = s.pts, a = p[0], b = p[p.length - 1];
  let len = 0; for (let k = 1; k < p.length; k++) len += Math.hypot(p[k].x - p[k - 1].x, p[k].z - p[k - 1].z);
  const closed = Math.hypot(a.x - b.x, a.z - b.z) < len * 0.25 && len > 15;
  const m = p[p.length >> 1];
  console.log(`${i + 1} ${s.kind} len ${len.toFixed(0)}${closed ? ' CIRCLE' : ''} | ${a.x.toFixed(0)},${a.z.toFixed(0)} [${near(a.x, a.z)}] → mid [${near(m.x, m.z)}] → ${b.x.toFixed(0)},${b.z.toFixed(0)} [${near(b.x, b.z)}]`);
});
