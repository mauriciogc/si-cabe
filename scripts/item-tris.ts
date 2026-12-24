// Triangles and meshes per item (the cargo's budget): node scripts/item-tris.ts [id…]
import * as THREE from 'three';

// a do-nothing canvas for the items that paint a texture (no DOM in node)
const noop: any = new Proxy(() => noop, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 10 }) : noop), set: () => true });
(globalThis as any).document = { createElement: () => ({ width: 0, height: 0, getContext: () => noop, style: {} }) };
const { ITEMS } = await import('../src/game/items.ts');

const only = process.argv.slice(2);
for (const d of ITEMS) {
  if (only.length && !only.includes(d.id)) continue;
  const rig = d.build();
  let tris = 0, meshes = 0;
  rig.root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    meshes++;
    const g = o.geometry as THREE.BufferGeometry;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  console.log(`${d.id.padEnd(9)} ${String(Math.round(tris)).padStart(6)} tris  ${String(meshes).padStart(3)} meshes`);
}
