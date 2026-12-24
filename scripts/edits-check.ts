// Checks the user's map edits (src/sim/edits.ts) took: new streets connected at both ends, circles reached, red strokes cleared.
export {};
const L = await import('../src/sim/level.ts');
const { USER_EDITS } = await import('../src/sim/edits.ts');
const segD = (p: any, a: any, b: any) => { const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l)); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };
const touch = (r: any, p: any) => L.ROADS.some((o) => o !== r && o.dense.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 2.5));
let ring = 0; const bad: string[] = [];
for (const e of USER_EDITS) {
  if (e.kind === 'add') {
    const r = L.ROADS.find((r) => r.name === `calle del usuario ${e.n}`);
    if (!r) {
      // a later red stroke / ring over it took it out on purpose (sketches apply in order)
      const mid = e.pts[e.pts.length >> 1];
      const later = USER_EDITS.find((o) => o.n > e.n && (o.kind === 'remove' || o.kind === 'clear') && ('pts' in o ? o.pts.some(([x, z]) => e.pts.some(([a, b]) => Math.hypot(x - a, z - b) < 20)) : Math.hypot(o.c[0] - mid[0], o.c[1] - mid[1]) < o.r + 10));
      // or a later green line drew the same link again close by (13 → 264, 27 m west)
      const redrawn = USER_EDITS.find((o) => o.n > e.n && o.kind === 'add' && [e.pts[0], e.pts.at(-1)!].every(([a, b]) => o.pts.some(([x, z]) => Math.hypot(x - a, z - b) < 35)));
      if (!later && !redrawn) bad.push(`${e.n} add MISSING`);
      continue;
    }
    const ok = touch(r, r.pts[0]) && touch(r, r.pts[r.pts.length - 1]);
    if (!ok) bad.push(`${e.n} add loose end (${touch(r, r.pts[0])}, ${touch(r, r.pts.at(-1))})`);
  } else if (e.kind === 'circle') {
    const r = L.ROADS.filter((r) => r.name.startsWith('el retorno del usuario')).find((r) => r.pts.every((q) => Math.abs(Math.hypot(q.x - e.c[0], q.z - e.c[1]) - Math.max(10, Math.min(16, e.r))) < 1.5));
    if (!r) { bad.push(`${e.n} circle MISSING`); continue; }
    const n = L.ROADS.filter((o) => o !== r && !o.closed && [o.pts[0], o.pts.at(-1)!].some((p) => r.dense.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 2))).length;
    if (n < 1) bad.push(`${e.n} circle with no street`);
  } else if (e.kind === 'remove') {
    const line = e.pts.map(([x, z]) => ({ x, z }));
    // a street left only where it crosses the stroke (its end runs onto the crossing) is fine: count the length
    // running along it, and only flag one covering ≥ 40 % of the stroke (or 25 m)
    let sl = 0; for (let k = 0; k + 1 < line.length; k++) sl += Math.hypot(line[k + 1].x - line[k].x, line[k + 1].z - line[k].z);
    const left = L.ROADS.filter((r) => !r.closed && r.kind === 'town' && !r.name.includes('usuario')).filter((r) => { let len = 0; for (let i = 0; i + 1 < r.dense.length; i++) { const q = r.dense[i]; if (line.some((_, k) => k + 1 < line.length && segD(q, line[k], line[k + 1]) < r.w / 2 + 1)) len += Math.hypot(r.dense[i + 1].x - q.x, r.dense[i + 1].z - q.z); } return len >= Math.min(25, 0.4 * sl); }).map((r) => r.name);
    if (left.length) bad.push(`${e.n} remove still has: ${left.join(', ')}`);
  }
}
console.log(bad.length ? bad.join('\n') : 'all edits applied');
