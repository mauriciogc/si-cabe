// Traffic check: runs the cars around a still van for a while (no camera: they may spawn anywhere around it) and
// reports jumps, sharp heading snaps, cars stuck for long and cars overlapping.
// node scripts/traffic-check.ts [seconds=240] [x,z]
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
await RAPIER.init();
const { Traffic } = await import('../src/game/traffic.ts');
type Car = { x: number; z: number; fx: number; fz: number; hx: number; hz: number };
/** Do two cars' footprints (their collider boxes, as oriented rectangles) overlap? (separating axis test) */
const boxesOverlap = (A: Car, B: Car) => {
  for (const [ax, az] of [[A.fx, A.fz], [-A.fz, A.fx], [B.fx, B.fz], [-B.fz, B.fx]]) {
    const r = (C: Car) => C.hz * Math.abs(C.fx * ax + C.fz * az) + C.hx * Math.abs(-C.fz * ax + C.fx * az);
    if (Math.abs((B.x - A.x) * ax + (B.z - A.z) * az) > r(A) + r(B)) return false;
  }
  return true;
};
const { SPAWN } = await import('../src/sim/level.ts');
const secs = +(process.argv[2] ?? 240);
const at = process.argv[3]?.split(',').map(Number) ?? [SPAWN.pos.x, SPAWN.pos.z];
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
const van = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at[0], -50, at[1]));
world.createCollider(RAPIER.ColliderDesc.cuboid(1, 1, 2), van);
const t = new Traffic(new THREE.Scene(), world);
const DT = 1 / 60;
const prev = new Map<number, { x: number; z: number; fx: number; fz: number; still: number }>();
let jumps = 0, snaps = 0, overlaps = 0, maxSnap = 0;
const stuck = new Set<number>(), seen = new Set<number>(), notes: string[] = [], stuckNotes: string[] = [];
const hist = new Map<number, string[]>(); let traced = 0;
for (let i = 0; i < secs * 60; i++) {
  t.step(DT, van);
  world.step();
  const cars = t.all.filter((c) => !c.free);
  for (const c of cars) { const h = hist.get(c.id) ?? []; h.push(`${(i/60).toFixed(2)} id${c.id} e${c.p.e}→${c.p.ne} s${c.s.toFixed(1)}/${c.p.len.toFixed(1)} conn${c.p.conn.toFixed(1)} v${c.v.toFixed(1)} lock${c.lock} f${c.fx.toFixed(2)},${c.fz.toFixed(2)} @${c.x.toFixed(1)},${c.z.toFixed(1)}`); if (h.length > 200) h.shift(); hist.set(c.id, h); }
  for (const c of cars) {
    seen.add(c.id);
    const p = prev.get(c.id);
    if (p) {
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d > c.v * DT * 1.5 + 0.3) {
        jumps++;
        if (notes.length < 12) notes.push(`jump ${d.toFixed(2)} m @${c.x.toFixed(0)},${c.z.toFixed(0)} e${c.p.e}`);
      }
      const a = Math.acos(Math.max(-1, Math.min(1, c.fx * p.fx + c.fz * p.fz)));
      maxSnap = Math.max(maxSnap, a);
      if (a > 0.12) {
        snaps++;
        if (notes.length < 8 && a > 0.2) notes.push(`snap ${((a * 180) / Math.PI).toFixed(0)}° @${c.x.toFixed(0)},${c.z.toFixed(0)} s ${c.s.toFixed(1)}/${c.p.len.toFixed(1)} conn ${c.p.conn.toFixed(1)} v ${c.v.toFixed(1)}`);
      }
      p.still = c.v < 0.3 ? p.still + DT : 0;
      if (p.still > 20 && !stuck.has(c.id)) {
        stuck.add(c.id);
        if (stuckNotes.length < 12) stuckNotes.push(`stuck @${c.x.toFixed(0)},${c.z.toFixed(0)} node ${c.p.node} junction ${c.p.junction} lock ${c.lock} wait ${c.wait.toFixed(1)}`);
      }
      Object.assign(p, { x: c.x, z: c.z, fx: c.fx, fz: c.fz });
    } else prev.set(c.id, { x: c.x, z: c.z, fx: c.fx, fz: c.fz, still: 0 });
  }
  if (i % 30 === 0)
    for (let a = 0; a < cars.length; a++)
      for (let b = a + 1; b < cars.length; b++) {
        const A = cars[a], B = cars[b];
        if (Math.abs(A.body.translation().y - B.body.translation().y) < 2 && boxesOverlap(A, B)) {
          overlaps++;
          if (process.env.TRACE && traced++ === 0) { const ha = hist.get(A.id)!, hb = hist.get(B.id)!; for (let k = Math.max(0, ha.length - 120); k < ha.length; k += 6) console.log(ha[k], ' | ', hb[k - ha.length + hb.length] ?? ''); }
          if (stuckNotes.length < 12) stuckNotes.push(`overlap @${A.x.toFixed(0)},${A.z.toFixed(0)} e${A.p.e}→${A.p.ne} s ${A.s.toFixed(0)}/${A.p.conn.toFixed(0)} · e${B.p.e}→${B.p.ne} s ${B.s.toFixed(0)}/${B.p.conn.toFixed(0)} dy ${(A.body.translation().y - B.body.translation().y).toFixed(1)} heads ${(A.fx * B.fx + A.fz * B.fz).toFixed(2)} d ${Math.hypot(A.x - B.x, A.z - B.z).toFixed(1)} ${A.kind}/${B.kind}`);
        }
      }
}
const live = t.all.filter((c) => !c.free);
console.log(`${secs} s · cars now ${live.length} · seen ${seen.size} · jumps ${jumps} · heading snaps >7° ${snaps} (max ${((maxSnap * 180) / Math.PI).toFixed(1)}°) · stuck >20 s ${stuck.size} · overlaps ${overlaps}`);
console.log(`moving now ${live.filter((c) => c.v > 1).length}, mean speed ${(live.reduce((a, c) => a + c.v, 0) / Math.max(1, live.length)).toFixed(1)} m/s`);
for (const n of [...notes, ...stuckNotes]) console.log('  ' + n);
