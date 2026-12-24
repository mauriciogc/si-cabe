// Dev check: what is around a point (roads, walls, blocks, props) — for debugging where the lab bot got stuck.
export {};
const L = await import('../src/sim/level.ts');
for (const arg of process.argv.slice(2)) {
  const [x, z] = arg.split(',').map(Number);
  console.log(`== ${x},${z} ground ${L.groundY(x, z).toFixed(1)} land ${L.landDist(x, z).toFixed(0)} onRoad ${L.nearRoad(x, z, 0)}`);
  for (const r of L.ROADS) {
    let best = 1e9;
    for (const p of r.dense) best = Math.min(best, Math.hypot(p.x - x, p.z - z));
    if (best < 20) console.log(`  road ${r.name} (${r.kind}, w${r.w}) ${best.toFixed(1)} m`);
  }
  for (const w of L.WALLS) {
    let best = 1e9;
    for (const p of w.pts) best = Math.min(best, Math.hypot(p.x - x, p.z - z));
    if (best < 8) console.log(`  wall ${w.kind} ${best.toFixed(1)} m (${w.pts.length} pts)`);
  }
  for (const b of L.BLOCKS) if (Math.hypot(b.x - x, b.z - z) < 14) console.log(`  block ${b.look} ${b.x.toFixed(0)},${b.z.toFixed(0)} ${b.w.toFixed(0)}x${b.d.toFixed(0)}`);
  for (const p of L.PROPS) if (Math.hypot(p.x - x, p.z - z) < 8) console.log(`  prop ${p.kind} ${Math.hypot(p.x - x, p.z - z).toFixed(1)} m`);
  for (const s of L.SPOTS) if (Math.hypot(s.x - x, s.z - z) < 25) console.log(`  zone ${s.name}`);
}
