// Dev check: what is round Estadio Bahía (zones, roads reaching the ring, ground heights on the esplanade).
export {};
const L = await import('../src/sim/level.ts');
const S = L.LANDMARKS.stadium, c = S.c;
console.log('c', c.x.toFixed(1), c.z.toFixed(1), 'r', S.r, 'ring', S.ring, 'y', S.y.toFixed(2), 'gates', S.gates);
for (const s of L.SPOTS) { const d = Math.hypot(s.zone.x - c.x, s.zone.z - c.z); if (d < 140) console.log('zone', s.name, s.ctx, 'd', d.toFixed(1), 'ang', Math.atan2(s.zone.z - c.z, s.zone.x - c.x).toFixed(2), s.zone.w, s.zone.d); }
for (const r of L.ROADS) { if (r.name === 'la vuelta del Estadio') continue; for (const p of [r.dense[0], r.dense[r.dense.length - 1]]) { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < 130) console.log('road end', r.name, 'w', r.w, 'd', d.toFixed(1), 'ang', Math.atan2(p.z - c.z, p.x - c.x).toFixed(2)); } }
const ring = L.ROADS.find((r) => r.name === 'la vuelta del Estadio')!;
let mn = 1e9, mx = 0; for (const p of ring.dense) { const d = Math.hypot(p.x - c.x, p.z - c.z); mn = Math.min(mn, d); mx = Math.max(mx, d); }
console.log('ring dense radius', mn.toFixed(1), mx.toFixed(1), 'w', ring.w);
for (let a = 0; a < 6.28; a += 0.5) { const row = [96, 100, 104, 108].map((d) => (L.groundY(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d) - S.y).toFixed(2)); console.log('a', a.toFixed(1), row.join(' ')); }
for (const p of L.PROPS) { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d > 90 && d < 112) console.log('prop', p.kind, d.toFixed(1)); }
for (const b of L.BLOCKS) { const d = Math.hypot(b.x - c.x, b.z - c.z); if (d > 99 && d < 125) console.log('block', b.look, d.toFixed(1)); }
const cnt: Record<string, number> = {}; for (const it of L.STADIUM_DRESS) cnt[it.kind] = (cnt[it.kind] ?? 0) + 1; console.log('dress', cnt);
console.log('rail runs', L.STADIUM_RAIL.map((r) => r.pts.length));
