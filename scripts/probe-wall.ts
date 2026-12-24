// Dev probe: from a point, cast horizontal rays all around at van height and list what they hit (kind of collider).
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const L = await import('../src/sim/level.ts');
const world = new RAPIER.World({ x: 0, y: -9.8, z: 0 });
L.buildLevel(world);
world.step();
for (const arg of process.argv.slice(2)) {
  const [x, z] = arg.split(',').map(Number);
  const y = L.surfaceY(x, z) + 0.8;
  console.log(`== ${x},${z} y ${y.toFixed(1)}`);
  for (let a = 0; a < 360; a += 15) {
    const dx = Math.sin((a * Math.PI) / 180), dz = Math.cos((a * Math.PI) / 180);
    const hit = world.castRay(new RAPIER.Ray({ x, y, z }, { x: dx, y: 0, z: dz }), 12, true, undefined, undefined, undefined, undefined, (c) => !L.isTerrain(c));
    if (!hit) continue;
    const c = hit.collider, w = L.wallOf(c);
    const kind = w ? w.kind : L.MASS_COLLIDERS.has(c) ? 'mass?' : L.DECK_COLLIDERS.has(c) ? 'deck' : c.shape.type === RAPIER.ShapeType.Cuboid ? 'box' : String(c.shape.type);
    let segD = '';
    if (w) { let b = 1e9; for (let i = 0; i + 1 < w.pts.length; i++) { const p = w.pts[i], q = w.pts[i + 1]; const ex = q.x - p.x, ez = q.z - p.z, l2 = ex * ex + ez * ez || 1; const t = Math.max(0, Math.min(1, ((x - p.x) * ex + (z - p.z) * ez) / l2)); b = Math.min(b, Math.hypot(x - p.x - ex * t, z - p.z - ez * t)); } segD = ` (wall line ${b.toFixed(2)} m)`; }
    console.log(`  ${a}° ${hit.timeOfImpact.toFixed(2)} m ${kind}${segD}`);
  }
}
