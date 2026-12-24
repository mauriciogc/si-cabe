// Road markings planned on the final geometry (map audit stage 4, 2026-12-20; pure: drawn by town.ts, checked by
// audit.ts). One outline per crossing (its asphalt fan, `fanRim`) is the exclusion zone of that crossing: no lane
// line, arrow or other crossing's zebra inside it. Zebras go only between two places to walk and keep apart; arrows
// stay inside their own lane's asphalt; lane lines follow the street's curve and break at every crossing outline,
// zebra and other road.
import { ROAD_GRAPH, FENCES, WALLS, BRIDGE_JOINS, sidewalkOf, kerbRadius, nearRoad, landDist, groundY, surfaceY, type RoadDef, type P2 } from './level.ts';

/** One asphalt fan over a crossing (2026-12-20): the street ribbons end square and left the ground's paving showing
 * in notches at the corners. It reaches past every mouth as far as the other streets' sidewalks and corners go, and
 * lies a hair under the ribbons (the sidewalks, raised, cover whatever it spills over at the corners). */
export function inPolygon(p: P2, poly: P2[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) c = !c;
  }
  return c;
}

/** The outline of a crossing's asphalt fan (its rim points, round the node), or null where it gets none. */
const rimCache = new Map<number, { a: number; p: P2 }[] | null>();
export function fanRim(ni: number): { a: number; p: P2 }[] | null {
  let r = rimCache.get(ni);
  if (r === undefined) rimCache.set(ni, (r = fenceClip(ni, rawRim(ni))));
  return r;
}
/** The fan stops at the fences (2026-12-20): at a highway crossing (la Sierra × la vuelta de el Mirador, by el
 * Túnel's east mouth) its straight chords between two mouths ~30 m out cut the outer corner beyond the fence's
 * rounded V and left ragged asphalt with grass showing between. Each chord is walked every 2 m and every point is
 * pulled back along its ray from the node to 0.3 m inside the first fence/rail it crosses. */
function fenceClip(ni: number, rim: { a: number; p: P2 }[] | null): { a: number; p: P2 }[] | null {
  if (!rim) return rim;
  const node = ROAD_GRAPH.nodes[ni];
  let far = 0;
  for (const q of rim) far = Math.max(far, Math.hypot(q.p.x - node.x, q.p.z - node.z));
  const segs: [P2, P2][] = [];
  for (const w of WALLS) {
    if (w.kind !== 'fence' && w.kind !== 'rail') continue;
    for (let k = 0; k + 1 < w.pts.length; k++) {
      const a = w.pts[k], b = w.pts[k + 1];
      if (Math.min(a.x, b.x) > node.x + far || Math.max(a.x, b.x) < node.x - far || Math.min(a.z, b.z) > node.z + far || Math.max(a.z, b.z) < node.z - far) continue;
      segs.push([a, b]);
    }
  }
  if (!segs.length) return rim;
  const clip = (p: P2): P2 => {
    const dx = p.x - node.x, dz = p.z - node.z;
    let t = 1;
    for (const [a, b] of segs) {
      const ex = b.x - a.x, ez = b.z - a.z, den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-9) continue;
      const u = ((a.x - node.x) * ez - (a.z - node.z) * ex) / den, v = ((a.x - node.x) * dz - (a.z - node.z) * dx) / den;
      if (u > 0 && u < t && v >= 0 && v <= 1) t = u;
    }
    if (t >= 1) return p;
    const l = Math.hypot(dx, dz) || 1, tt = Math.max(0, t - 0.3 / l);
    return { x: node.x + dx * tt, z: node.z + dz * tt };
  };
  const out: { a: number; p: P2 }[] = [];
  let cut = false;
  for (let k = 0; k < rim.length; k++) {
    const a = rim[k].p, b = rim[(k + 1) % rim.length].p, n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2));
    for (let i = 0; i < n; i++) {
      const q = { x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n }, p = clip(q);
      if (p !== q) cut = true;
      out.push({ a: Math.atan2(p.z - node.z, p.x - node.x), p });
    }
  }
  // (unchanged where nothing was cut: keep the plain outline)
  return cut ? out : rim;
}
function rawRim(ni: number): { a: number; p: P2 }[] | null {
  const node = ROAD_GRAPH.nodes[ni];
  // (el paseo del Parque's sand mouth is no part of a crossing: its own rounded mouth meets the ring's asphalt edge)
  const all = ROAD_GRAPH.adj[ni].map((k) => ROAD_GRAPH.edges[k]).filter((e) => e.r.floor !== 'park');
  if (all.length < 2 || all.some((e) => e.r.deck || (e.r.kind !== 'town' && e.r.kind !== 'loop' && e.r.kind !== 'highway'))) return null;
  if (all.length === 2) {
    // a bend between two streets (an L corner): only where it really turns, the inside of the corner is a curb arc now
    const dir = (e: (typeof all)[0]) => {
      const pts = e.a === ni ? e.pts : e.pts.slice().reverse(), q = pts[Math.min(3, pts.length - 1)];
      const l = Math.hypot(q.x - node.x, q.z - node.z) || 1;
      return { x: (q.x - node.x) / l, z: (q.z - node.z) / l };
    };
    const d0 = dir(all[0]), d1 = dir(all[1]);
    if (d0.x * d1.x + d0.z * d1.z < -0.8) return null; // (about straight on)
  }
  let reach = 0;
  // (out past the rounded kerb of the corners: the asphalt fills up to the curb arc, map audit stage 2)
  for (const e of all) reach = Math.max(reach, e.r.w / 2 + sidewalkOf(e.r) + 5, e.r.w / 2 + kerbRadius(e.r) + 2);
  const rim: { a: number; p: P2 }[] = [];
  for (const e of all) {
    const pts = e.a === ni ? e.pts : e.pts.slice().reverse();
    const d = Math.min(reach, e.len * 0.5);
    // the point d along the edge and its direction
    let acc = 0, q: P2 = pts[pts.length - 1], fx = 0, fz = 1;
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      (fx = (b.x - a.x) / l), (fz = (b.z - a.z) / l);
      if (acc + l >= d) {
        q = { x: a.x + fx * (d - acc), z: a.z + fz * (d - acc) };
        break;
      }
      acc += l;
    }
    const hw = e.r.w / 2;
    for (const s of [-1, 1]) {
      const p = { x: q.x - fz * hw * s, z: q.z + fx * hw * s };
      rim.push({ a: Math.atan2(p.z - node.z, p.x - node.x), p });
    }
  }
  rim.sort((p, q) => p.a - q.a);
  return rim;
}

/** The point d m along pts and the way on there. */
function alongPts(pts: P2[], d: number): { p: P2; fx: number; fz: number } | null {
  let acc = 0;
  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k], b = pts[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
    if (acc + l >= d) {
      const t = (d - acc) / (l || 1);
      return { p: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, fx: (b.x - a.x) / (l || 1), fz: (b.z - a.z) / (l || 1) };
    }
    acc += l;
  }
  return null;
}
type GEdge = (typeof ROAD_GRAPH.edges)[number];
/** How far up street e from crossing ni it's clear of the crossing's other roads (more at a slant): the crossing's
 *  edge on that street, where its zebra goes (zebras of a diagonal street crossed the loop's own and ran together
 *  into white blobs, user 2026-12-19). */
export function mouthDist(ni: number, e: GEdge): number {
  const node = ROAD_GRAPH.nodes[ni], all = ROAD_GRAPH.adj[ni].map((k) => ROAD_GRAPH.edges[k]);
  const out = (o: GEdge) => {
    const pts = o.a === ni ? o.pts : o.pts.slice().reverse();
    const q = alongPts(pts, Math.min(6, o.len * 0.5)) ?? { p: pts[pts.length - 1] };
    const l = Math.hypot(q.p.x - node.x, q.p.z - node.z) || 1;
    return { x: (q.p.x - node.x) / l, z: (q.p.z - node.z) / l };
  };
  let wide = 0;
  for (const o of all) wide = Math.max(wide, o.r.w);
  const f = out(e);
  let d0 = wide / 2 + 1.2;
  for (const o of all) {
    if (o.r === e.r) continue;
    const g = out(o), sin = Math.abs(f.x * g.z - f.z * g.x);
    d0 = Math.max(d0, (o.r.w / 2 + 1.4) / Math.max(0.45, sin));
  }
  return d0;
}

// ---- the crossing outlines, in a grid for quick lookups
interface Outline { ni: number; poly: P2[]; x0: number; z0: number; x1: number; z1: number }
let OUTLINES: Outline[] | null = null;
const OCELL = 40;
let OGRID: Map<number, Outline[]> | null = null;
const okey = (i: number, j: number) => i * 100000 + j;
/** Every crossing's outline: its fan, or (no fan: decks, paths, rings) a circle as wide as its widest road. */
export function junctionOutlines(): Outline[] {
  if (OUTLINES) return OUTLINES;
  OUTLINES = [];
  OGRID = new Map();
  ROAD_GRAPH.nodes.forEach((n, ni) => {
    const adj = ROAD_GRAPH.adj[ni];
    if (adj.length < 3) {
      // (a bend: its fan if it gets one; a plain run-on point gets no outline)
      const rim = adj.length === 2 ? fanRim(ni) : null;
      if (!rim) return;
      const poly = rim.map(({ p }) => p);
      const xs = poly.map((p) => p.x), zs = poly.map((p) => p.z);
      const o: Outline = { ni, poly, x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs) };
      OUTLINES!.push(o);
      for (let i = Math.floor(o.x0 / OCELL); i <= Math.floor(o.x1 / OCELL); i++)
        for (let j = Math.floor(o.z0 / OCELL); j <= Math.floor(o.z1 / OCELL); j++) (OGRID!.get(okey(i, j)) ?? OGRID!.set(okey(i, j), []).get(okey(i, j))!).push(o);
      return;
    }
    // the crossing itself: out each street to where it's clear of the others (where its zebra goes)
    let poly: P2[];
    if (adj.length >= 3) {
      const rim: { a: number; p: P2 }[] = [];
      for (const k of adj) {
        const e = ROAD_GRAPH.edges[k], pts = e.a === ni ? e.pts : e.pts.slice().reverse();
        const q = alongPts(pts, Math.min(mouthDist(ni, e), e.len * 0.5));
        if (!q) continue;
        for (const sd of [-1, 1]) {
          const p = { x: q.p.x - q.fz * (e.r.w / 2) * sd, z: q.p.z + q.fx * (e.r.w / 2) * sd };
          rim.push({ a: Math.atan2(p.z - n.z, p.x - n.x), p });
        }
      }
      rim.sort((p, q) => p.a - q.a);
      poly = rim.map(({ p }) => p);
    } else {
      let w = 0;
      for (const k of adj) w = Math.max(w, ROAD_GRAPH.edges[k].r.w);
      const R = w / 2 + 1.5;
      poly = Array.from({ length: 16 }, (_, i) => ({ x: n.x + Math.cos((i / 16) * Math.PI * 2) * R, z: n.z + Math.sin((i / 16) * Math.PI * 2) * R }));
    }
    const xs = poly.map((p) => p.x), zs = poly.map((p) => p.z);
    const o: Outline = { ni, poly, x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs) };
    OUTLINES!.push(o);
    for (let i = Math.floor(o.x0 / OCELL); i <= Math.floor(o.x1 / OCELL); i++)
      for (let j = Math.floor(o.z0 / OCELL); j <= Math.floor(o.z1 / OCELL); j++) (OGRID!.get(okey(i, j)) ?? OGRID!.set(okey(i, j), []).get(okey(i, j))!).push(o);
  });
  return OUTLINES;
}
/** The crossing whose outline holds p (but `except`), or -1. */
export function junctionAt(p: P2, except = -1): number {
  junctionOutlines();
  for (const o of OGRID!.get(okey(Math.floor(p.x / OCELL), Math.floor(p.z / OCELL))) ?? [])
    if (o.ni !== except && p.x >= o.x0 && p.x <= o.x1 && p.z >= o.z0 && p.z <= o.z1 && inPolygon(p, o.poly)) return o.ni;
  return -1;
}
export const inJunction = (p: P2, except = -1) => junctionAt(p, except) >= 0;
/** p is on no other ground road than r. */
export function onlyRoad(p: P2, r: RoadDef): boolean {
  return !nearRoad(p.x, p.z, 0.3, r, true) || (r.deck != null && !nearRoad(p.x, p.z, 0.3, r));
}
/** Is there a fence within d of p? */
function fenceNear(p: P2, d: number): boolean {
  for (const f of FENCES) {
    if (Math.abs(f.a.x - p.x) > 8 || Math.abs(f.a.z - p.z) > 8) continue;
    const dx = f.b.x - f.a.x, dz = f.b.z - f.a.z, L = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((p.x - f.a.x) * dx + (p.z - f.a.z) * dz) / L));
    if (Math.hypot(p.x - f.a.x - dx * t, p.z - f.a.z - dz * t) < d) return true;
  }
  return false;
}
/** A zebra at p across road r (f its way along): both its ends reach somewhere to walk, and it stays out of the other
 *  crossings' outlines. */
/** The zebras left out and why (the dev audit view draws them). */
export const ZEBRA_SKIPS: { p: P2; fx: number; fz: number; hw: number; why: 'mar' | 'calle' | 'barrera' | 'cruce' }[] = [];
function zebraFits(p: P2, fx: number, fz: number, hw: number, r: RoadDef, ni: number): boolean {
  const nx = -fz, nz = fx;
  const skip = (why: (typeof ZEBRA_SKIPS)[number]['why']) => (ZEBRA_SKIPS.push({ p, fx, fz, hw, why }), false);
  for (const s of [-1, 1]) {
    // the kerb end: just past the asphalt
    const q = { x: p.x + nx * s * (hw + Math.min(1.2, sidewalkOf(r))), z: p.z + nz * s * (hw + Math.min(1.2, sidewalkOf(r))) };
    if (landDist(q.x, q.z) < 0.5) return skip('mar');
    if (nearRoad(q.x, q.z, 0, r, true)) return skip('calle');
    if (fenceNear(q, 1.0)) return skip('barrera');
  }
  for (const t of [-1.5, 1.5])
    for (const x of [-hw + 0.6, 0, hw - 0.6]) if (inJunction({ x: p.x + fx * t + nx * x, z: p.z + fz * t + nz * x }, ni)) return skip('cruce');
  return true;
}

/** May a lane line be painted from dense[i] to dense[i + 1] of road r at offset o (across)? Not in a crossing's
 *  outline, a zebra (with 1 m clear), nor on another road. */
export function laneLineOK(r: RoadDef, i: number, o: number): boolean {
  const a = r.dense[i], b = r.dense[i + 1];
  if (!a || !b) return false;
  const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
  const plan = markPlan();
  for (const t of [0, 0.5, 1]) {
    const q = { x: a.x + (b.x - a.x) * t + nx * o, z: a.z + (b.z - a.z) * t + nz * o };
    if (inJunction(q) || !onlyRoad(q, r)) return false;
    if (onZebra(plan.zebras, q, 1)) return false;
  }
  return true;
}
/** Do two zebras' footprints (3 m along their street, its width across) come within `pad` of each other? */
export function zebrasOverlap(a: Mark, b: Mark, pad = 0): boolean {
  if (Math.abs(a.p.x - b.p.x) > 30 || Math.abs(a.p.z - b.p.z) > 30) return false;
  // separating axis test between two rectangles
  const corners = (m: Mark) => [-1, 1].flatMap((t) => [-1, 1].map((s) => ({ x: m.p.x + m.fx * 1.5 * t - m.fz * m.hw * s, z: m.p.z + m.fz * 1.5 * t + m.fx * m.hw * s })));
  const ca = corners(a), cb = corners(b);
  for (const m of [a, b])
    for (const ax of [{ x: m.fx, z: m.fz }, { x: -m.fz, z: m.fx }]) {
      const pa = ca.map((c) => c.x * ax.x + c.z * ax.z), pb = cb.map((c) => c.x * ax.x + c.z * ax.z);
      if (Math.max(...pa) + pad < Math.min(...pb) || Math.max(...pb) + pad < Math.min(...pa)) return false;
    }
  return true;
}
let ZGRID: Map<number, Mark[]> | null = null;
function onZebra(zs: Mark[], q: P2, pad: number): boolean {
  if (!ZGRID) {
    ZGRID = new Map();
    for (const z of zs)
      for (let i = Math.floor((z.p.x - 20) / OCELL); i <= Math.floor((z.p.x + 20) / OCELL); i++)
        for (let j = Math.floor((z.p.z - 20) / OCELL); j <= Math.floor((z.p.z + 20) / OCELL); j++) (ZGRID.get(okey(i, j)) ?? ZGRID.set(okey(i, j), []).get(okey(i, j))!).push(z);
  }
  for (const z of ZGRID.get(okey(Math.floor(q.x / OCELL), Math.floor(q.z / OCELL))) ?? []) {
    const dx = q.x - z.p.x, dz = q.z - z.p.z;
    if (Math.abs(dx) > 30 || Math.abs(dz) > 30) continue;
    if (Math.abs(dx * z.fx + dz * z.fz) < 1.5 + pad && Math.abs(-dx * z.fz + dz * z.fx) < z.hw + pad) return true;
  }
  return false;
}

/** Zebra crossings at every crossing's mouths and a lane arrow before them (user 2026-12-19: the corners looked bare;
 *  the arrows are just paint). Planned for the whole map at once (`markPlan`) so marks of neighbouring crossings can
 *  be kept apart: a zebra that would overlap another one is dropped, an arrow that would land on a zebra too (user
 *  2026-12-20: an arrow painted over a zebra, two zebras crossing at a slanted corner). */
export type Mark = { ni: number; p: P2; fx: number; fz: number; hw: number; deck: boolean; r: RoadDef };
let MARK_PLAN: { zebras: Mark[]; arrows: Mark[] } | null = null;
export function markPlan(): { zebras: Mark[]; arrows: Mark[] } {
  if (MARK_PLAN) return MARK_PLAN;
  const zebras: Mark[] = [], arrows: Mark[] = [];
  // (the loops are closed rings too: they got no marks, and their lane lines just stopped at a crossing, user
  // 2026-12-19; the glorietas and retornos still get none on their ring)
  // (bridges too, at both ends: user 2026-12-20 "en los puentes pon cebra al entrar y salir")
  const ground = (r: RoadDef) => !r.floor && (r.kind === 'bridge' || (!r.deck && (r.kind === 'town' || r.kind === 'loop') && (!r.closed || r.kind === 'loop')));
  /** The point `d` m along the edge from this node, and the direction away from it. */
  const along = (pts: P2[], d: number) => {
    let acc = 0;
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      if (acc + l >= d) {
        const t = (d - acc) / (l || 1);
        return { p: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, fx: (b.x - a.x) / (l || 1), fz: (b.z - a.z) / (l || 1) };
      }
      acc += l;
    }
    return null;
  };
  ROAD_GRAPH.nodes.forEach((node, ni) => {
    const all = ROAD_GRAPH.adj[ni].map((k) => ROAD_GRAPH.edges[k]);
    const es = all.filter((e) => ground(e.r));
    if (all.length < 3 || !es.length) return;
    let wide = 0;
    for (const e of all) wide = Math.max(wide, e.r.w);
    /** The direction an edge leaves the node in (over its first ~6 m). */
    const out = (e: (typeof es)[number]) => {
      const pts = e.a === ni ? e.pts : e.pts.slice().reverse();
      const q = along(pts, Math.min(6, e.len * 0.5)) ?? { p: pts[pts.length - 1] };
      const l = Math.hypot(q.p.x - node.x, q.p.z - node.z) || 1;
      return { x: (q.p.x - node.x) / l, z: (q.p.z - node.z) / l };
    };
    for (const e of es) {
      const pts = e.a === ni ? e.pts : e.pts.slice().reverse();
      const hw = e.r.w / 2;
      // clear of every other road at this crossing, more so when it comes in at a slant (zebras of a diagonal street
      // crossed the loop's own and ran together into white blobs, user 2026-12-19)
      const d0 = mouthDist(ni, e);
      // a short stretch between two crossings gets none (both ends drew theirs on it: doubled zebras)
      if (e.len < 2 * d0 + 6) continue;
      // (stage 6) on a bridge: past its rounded corners, between the rails
      let zd = d0 + 1.6;
      if (e.r.deck)
        for (const j of BRIDGE_JOINS) {
          if (j.deck !== e.r || Math.hypot(j.tr.x - node.x, j.tr.z - node.z) > 60) continue;
          let acc = 0, best = Infinity, at = 0;
          for (let k = 0; k + 1 < pts.length && acc < 80; k++) {
            const a = pts[k], b = pts[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
            const t = Math.max(0, Math.min(1, ((j.tr.x - a.x) * (b.x - a.x) + (j.tr.z - a.z) * (b.z - a.z)) / (l * l)));
            const d = Math.hypot(a.x + (b.x - a.x) * t - j.tr.x, a.z + (b.z - a.z) * t - j.tr.z);
            if (d < best) (best = d), (at = acc + l * t);
            acc += l;
          }
          if (best < e.r.w) zd = Math.max(zd, at + 2.5);
        }
      if (e.len < zd + d0 + 4) continue;
      const z = along(pts, zd);
      if (!z) continue;
      // (map audit stage 4) only between two places to walk: each end on a sidewalk, a plaza or a park, not the sea,
      // another road or against a fence; and not spilling into another crossing's outline
      // (the arrow below goes in all the same)
      if (e.r.deck || zebraFits(z.p, z.fx, z.fz, hw, e.r, ni)) zebras.push({ ni, p: z.p, fx: z.fx, fz: z.fz, hw, deck: !!e.r.deck, r: e.r });
      // an arrow in the lane coming toward the crossing (driving on the right), 12 m before it
      if (e.len < d0 + 26) continue;
      const a = along(pts, d0 + 14);
      if (!a) continue;
      const fx = -a.fx, fz = -a.fz; // toward the node; its right side (local +x = right of f)
      for (const lo of e.r.w > 15 ? [hw * 0.75, hw * 0.25] : [hw / 2]) arrows.push({ ni, p: { x: a.p.x + -fz * lo, z: a.p.z + fx * lo }, fx, fz, hw, deck: !!e.r.deck, r: e.r });
    }
  });
  // keep zebras apart: the first one wins
  const keptZ: Mark[] = [];
  // (map audit stage 4: their footprints with 0.5 m between, at any angle; the old rule let two of one crossing at a
  // slant through)
  for (const z of zebras) if (!keptZ.some((k) => zebrasOverlap(k, z, 0.5))) keptZ.push(z);
  // arrows off every zebra (a zebra is 3 m deep and the street's width across) and off each other
  const keptA: Mark[] = [];
  for (const a of arrows) {
    const onZebra = keptZ.some((z) => {
      const dx = a.p.x - z.p.x, dz = a.p.z - z.p.z, along = Math.abs(dx * z.fx + dz * z.fz), across = Math.abs(-dx * z.fz + dz * z.fx);
      return along < 5 && across < z.hw + 2;
    });
    // (map audit stage 4) inside its own asphalt, off every crossing outline and every other road
    const ok = [-2.2, 0, 2.0].every((t) =>
      [-0.7, 0.7].every((x) => {
        const q = { x: a.p.x + a.fx * t - a.fz * x, z: a.p.z + a.fz * t + a.fx * x };
        return !inJunction(q) && onlyRoad(q, a.r);
      }));
    if (ok && !onZebra && !keptA.some((k) => Math.hypot(k.p.x - a.p.x, k.p.z - a.p.z) < 4)) keptA.push(a);
  }
  return (MARK_PLAN = { zebras: keptZ, arrows: keptA });
}
/** The bridge zebras (their decks' dashes stop there). */
export function deckZebraNear(x: number, z: number, r: number): boolean {
  return markPlan().zebras.some((m) => m.deck && Math.abs(m.p.x - x) < r && Math.abs(m.p.z - z) < r && Math.hypot(m.p.x - x, m.p.z - z) < r);
}

/** The painted height of a mark's point (local x across its street, y along it), drawn by town.ts and checked by
 *  scripts/zebra-check.ts. A bridge's zebra (`acrossHW` = its half-width) is level across like the deck's asphalt, which
 *  lies at the highest ground across it (following the ground point by point it sank under that asphalt and showed cut,
 *  el Puente del Mirador 2026-12-20). */
export function markY(m: Mark, x: number, y: number, acrossHW = 0): number {
  const at = (wx: number, wz: number) => Math.max(groundY(wx, wz), surfaceY(wx, wz));
  const wx = m.p.x + -m.fz * x + m.fx * y, wz = m.p.z + m.fx * x + m.fz * y;
  let h = at(wx, wz);
  if (acrossHW) for (const t of [-1, -0.5, 0, 0.5, 1]) h = Math.max(h, at(m.p.x - m.fz * t * acrossHW + m.fx * y, m.p.z + m.fx * t * acrossHW + m.fz * y) + 0.08);
  return h + 0.18;
}
