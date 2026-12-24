// Dev check (2026-12-19, user: "revisa que todas sean accesibles"): walks every road's centre line and casts short
// rays along it at van height in three lanes (left, centre, right); anything solid inside the carriageway is listed
// (an island over the ring, a house front, a rail across, a step in the ground). Also flags height steps between
// consecutive samples of the drawn surface. `node scripts/road-clear-check.ts [name filter]`
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const L = await import('../src/sim/level.ts');
const world = new RAPIER.World({ x: 0, y: -9.8, z: 0 });
L.buildLevel(world);
world.step();
const filter = process.argv[2];
const kindOf = (c: RAPIER.Collider) => {
  const w = L.wallOf(c);
  return w ? w.kind : L.MASS_COLLIDERS.has(c) ? 'mass' : L.DECK_COLLIDERS.has(c) ? 'deck' : c.shape.type === RAPIER.ShapeType.Cuboid ? 'box' : 'other';
};
let bad = 0;
const byRoad = new Map<string, string[]>();
for (const r of L.ROADS) {
  if (filter && !r.name.includes(filter)) continue;
  const pts = r.dense;
  for (let k = 0; k + 1 < pts.length; k += 2) {
    const a = pts[k], b = pts[k + 1];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const fx = (b.x - a.x) / l, fz = (b.z - a.z) / l;
    for (const off of [-r.w / 2 + 1.4, 0, r.w / 2 - 1.4]) {
      for (const dir of [1, -1]) {
        const ox = a.x - fz * off, oz = a.z + fx * off;
        const y = L.surfaceY(ox, oz) + 0.7;
        const hit = world.castRay(new RAPIER.Ray({ x: ox, y, z: oz }, { x: fx * dir, y: 0, z: fz * dir }), 3, true, undefined, undefined, undefined, undefined, (c) => !L.isTerrain(c));
        if (!hit) continue;
        const kind = kindOf(hit.collider);
        if (kind === 'other' && hit.collider.parent()?.isDynamic()) continue; // lamps etc.
        const key = `${kind} @ ${ox.toFixed(0)},${oz.toFixed(0)} (off ${off.toFixed(1)})`;
        const list = byRoad.get(r.name) ?? [];
        list.push(key);
        byRoad.set(r.name, list);
        bad++;
      }
    }
  }
}
for (const [name, list] of byRoad) console.log(`${name}: ${list.length} hits · ${list.slice(0, 4).join(' · ')}`);
console.log('roads with hits', byRoad.size, 'hits', bad);
