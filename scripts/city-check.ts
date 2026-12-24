export {};
// Quick map stats (dev): roads, grades, zones, route lengths, connectivity. `--roads` lists every road.
const t0 = performance.now();
const L = await import('../src/sim/level.ts');
console.log('load', (performance.now() - t0).toFixed(0), 'ms', 'roads', L.ROADS.length, 'nodes', L.ROAD_GRAPH.nodes.length, 'edges', L.ROAD_GRAPH.edges.length,
  'blocks', L.BLOCKS.length, 'fences', L.FENCES.length, 'props', L.PROPS.length);
const verbose = process.argv.includes('--roads');
let worst: [number, string][] = [];
for (const r of L.ROADS) {
  let minL = Infinity, maxG = 0, len = 0;
  for (let i = 0; i < r.dense.length; i++) {
    const p = r.dense[i];
    minL = Math.min(minL, L.landDist(p.x, p.z));
    if (i > 0) {
      const d = Math.hypot(p.x - r.dense[i - 1].x, p.z - r.dense[i - 1].z);
      len += d;
      if (d > 0.3) maxG = Math.max(maxG, Math.abs(r.prof[i] - r.prof[i - 1]) / d);
    }
  }
  worst.push([maxG, r.name]);
  if (verbose || r.kind !== 'town') console.log(r.kind.padEnd(7), r.name.padEnd(30), 'len', len.toFixed(0).padStart(5), 'minLand', minL.toFixed(0).padStart(5), 'grade', maxG.toFixed(2), 'y', Math.min(...r.prof).toFixed(1), '..', Math.max(...r.prof).toFixed(1));
}
worst.sort((a, b) => b[0] - a[0]);
console.log('steepest', worst.slice(0, 6).map(([g, n]) => `${n} ${g.toFixed(2)}`).join(' · '));
console.log('zones', L.SPOTS.length, L.SPOTS.map((s) => s.name).join(', '));
// connectivity: components of the graph
const G = L.ROAD_GRAPH, comp = new Int32Array(G.nodes.length).fill(-1);
let nc = 0;
for (let i = 0; i < G.nodes.length; i++) {
  if (comp[i] >= 0) continue;
  const st = [i]; comp[i] = nc;
  while (st.length) { const u = st.pop()!; for (const ei of G.adj[u]) { const e = G.edges[ei]; const v = e.a === u ? e.b : e.a; if (comp[v] < 0) { comp[v] = nc; st.push(v); } } }
  nc++;
}
const sizes = Array.from({ length: nc }, (_, c) => comp.filter((x) => x === c).length).sort((a, b) => b - a);
console.log('components', nc, sizes.slice(0, 8).join(' '));
let mn = 1e9, mx = 0, unreachable = 0;
const t1 = performance.now();
for (const a of L.SPOTS) for (const b of L.SPOTS) if (a !== b) { const d = L.route(a, b).dist; if (!Number.isFinite(d)) unreachable++; else { mn = Math.min(mn, d); mx = Math.max(mx, d); } }
console.log('routes', mn.toFixed(0), mx.toFixed(0), 'unreachable', unreachable, 'in', (performance.now() - t1).toFixed(0), 'ms', 'spawn', JSON.stringify(L.SPAWN.pos));
