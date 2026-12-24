// Map audit (2026-12-20, user: "una herramienta que recorra toda la red vial y detecte errores geométricos"): walks
// every road, crossing, deck, fence and rail of the generated level and reports what looks broken, with a type, a
// severity, where and which roads. Pure (no three.js): run by `node scripts/map-audit.ts` and by the dev page's
// "Auditoría" panel (which passes the game's own physics world so it checks the real colliders).
import type RAPIER from '@dimforge/rapier3d-compat';
import { markPlan, inJunction, onlyRoad, zebrasOverlap } from './marks.ts';
import { landDist } from './level.ts';
import { ROADS, ROAD_GRAPH, WALLS, MASSES, BARRIER_ENDS, groundY, deckY, deckSpan, wallOf, type RoadDef, type P2 } from './level.ts';

export type Severity = 'error' | 'warn' | 'overlap' | 'transition';
export type IssueType =
  | 'escalon' // a step in the drivable surface
  | 'quiebre' // a sharp change of slope
  | 'hueco' // no surface where a lane should be
  | 'cruce-altura' // roads meeting at a node at different heights
  | 'cruce-hueco' // a road's end that misses its node
  | 'eje' // a kink or degenerate piece in a road's centre line
  | 'ancho' // abrupt width change where one road runs on into another
  | 'terreno' // ground poking through a deck
  | 'colision' // the collider not where the drawn surface is
  | 'puente' // a deck's end not lined up with the road it joins
  | 'barrera-flota' // a fence/rail floating over the ground
  | 'barrera-enterrada'
  | 'barrera-invade' // a fence/rail standing on a lane
  | 'barrera-extremo' // a fence/rail that just stops (no end piece, nothing to meet)
  | 'manzana-invade' // a block's wall on the street
  | 'salida' // a way off the island: from a road to the sea with no barrier between
  | 'marca' // a road marking where it shouldn't be (zebra on a zebra, arrow off its asphalt or in a crossing)
  | 'transicion'; // (info) a deck's end: where road and bridge meet

export interface Issue {
  id: number;
  type: IssueType;
  sev: Severity;
  x: number;
  y: number;
  z: number;
  roads: string[];
  msg: string;
  /** the measured value (m, degrees…) */
  val: number;
  /** how many raw hits were merged into this one */
  n: number;
}

export interface AuditReport {
  issues: Issue[];
  stats: { segments: number; crossings: number; decks: number; walls: number; samples: number; ms: number };
}

export const ISSUE_LABEL: Record<IssueType, string> = {
  escalon: 'Escalón en la calzada',
  quiebre: 'Quiebre de pendiente',
  hueco: 'Hueco en la calzada',
  'cruce-altura': 'Cruce con desnivel',
  'cruce-hueco': 'Calle que no llega a su cruce',
  eje: 'Quiebre en el eje',
  ancho: 'Cambio de ancho brusco',
  terreno: 'Terreno atraviesa el puente',
  colision: 'Colisión ≠ superficie',
  puente: 'Puente desalineado',
  'barrera-flota': 'Barrera flotando',
  'barrera-enterrada': 'Barrera enterrada',
  'barrera-invade': 'Barrera sobre el carril',
  'barrera-extremo': 'Barrera sin remate',
  'manzana-invade': 'Manzana sobre la calle',
  marca: 'Marca mal puesta',
  salida: 'Salida al mar sin barrera',
  transicion: 'Unión calle–puente',
};

/** The drivable surface's height under (x, z) at about `near` (the collider when a world is given). */
type Cast = (x: number, z: number, near: number) => number | null;

export function physicsCast(world: RAPIER.World, R: typeof RAPIER): Cast {
  const one = (x: number, z: number, near: number) => {
    const hit = world.castRay(new R.Ray({ x, y: near + 1.5, z }, { x: 0, y: -1, z: 0 }), 4, true, undefined, undefined, undefined, undefined, (c) => !wallOf(c) && (c.parent()?.isFixed() ?? false) && !c.isSensor());
    return hit ? near + 1.5 - hit.timeOfImpact : null;
  };
  // (a ray exactly on a height-field grid line can slip through: the wheels never sit exactly there, so a miss is
  // only a hole if a ray a few millimetres off misses too)
  return (x, z, near) => one(x, z, near) ?? one(x + 0.013, z + 0.007, near);
}

/** Roads by 20 m cell, for "which road is here and at what height". */
function roadGrid() {
  const CELL = 20, g = new Map<number, [RoadDef, number][]>();
  for (const r of ROADS)
    for (let k = 0; k + 1 < r.dense.length; k++) {
      const a = r.dense[k], b = r.dense[k + 1], pad = r.w / 2 + 2;
      for (let i = Math.floor((Math.min(a.x, b.x) - pad) / CELL); i <= Math.floor((Math.max(a.x, b.x) + pad) / CELL); i++)
        for (let j = Math.floor((Math.min(a.z, b.z) - pad) / CELL); j <= Math.floor((Math.max(a.z, b.z) + pad) / CELL); j++) {
          const key = i * 100000 + j;
          let l = g.get(key);
          if (!l) g.set(key, (l = []));
          l.push([r, k]);
        }
    }
  /** roads whose asphalt covers (x, z) by more than `inside` m, with their height there */
  return (x: number, z: number, inside = 0): { r: RoadDef; y: number; d: number }[] => {
    const out: { r: RoadDef; y: number; d: number }[] = [];
    const l = g.get(Math.floor(x / CELL) * 100000 + Math.floor(z / CELL));
    if (!l) return out;
    for (const [r, k] of l) {
      const a = r.dense[k], b = r.dense[k + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
      // (per road its nearest centre-line point: its height across here)
      const prev = out.find((o) => o.r === r);
      const y = r.prof[k] + (r.prof[k + 1] - r.prof[k]) * t;
      if (!prev) out.push({ r, y, d });
      else if (d < prev.d) (prev.y = y), (prev.d = d);
    }
    return out.filter((o) => o.d < o.r.w / 2 - inside);
  };
}

const deg = (v: number) => (v * 180) / Math.PI;

export function auditMap(cast?: Cast): AuditReport {
  const t0 = performance.now();
  const raw: Omit<Issue, 'id' | 'n'>[] = [];
  const add = (type: IssueType, sev: Severity, x: number, y: number, z: number, roads: string[], msg: string, val: number) =>
    raw.push({ type, sev, x, y, z, roads, msg, val });
  const roadsAt = roadGrid();
  const surf = (x: number, z: number) => {
    const g = groundY(x, z), d = deckY(x, z);
    return d !== null && d > g ? d : g;
  };
  let samples = 0, segments = 0;

  // ---- 1. every lane, every metre: steps, kinks, holes, and (decks) the collider against the drawn slab
  for (const r of ROADS) {
    const pts = r.dense;
    segments += pts.length - 1;
    const lanes = r.w >= 7 ? [-r.w / 4, r.w / 4] : [0];
    for (const off of lanes) {
      let prev: number | null = null, prev2: number | null = null;
      let px = 0, pz = 0;
      for (let k = 0; k + 1 < pts.length; k++) {
        const a = pts[k], b = pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
        if (L < 1e-6) continue;
        const tx = (b.x - a.x) / L, tz = (b.z - a.z) / L, nx = -tz, nz = tx;
        const steps = Math.max(1, Math.round(L));
        for (let s = 0; s < steps; s++) {
          const t = s / steps;
          const x = a.x + (b.x - a.x) * t + nx * off, z = a.z + (b.z - a.z) * t + nz * off;
          const want = r.prof[k] + (r.prof[k + 1] - r.prof[k]) * t; // the road's own height here
          const y: number | null = cast ? cast(x, z, prev ?? want) : surf(x, z);
          samples++;
          if (y === null) {
            add('hueco', 'error', x, want, z, [r.name], 'sin superficie bajo el carril', 0);
            prev = prev2 = null;
            continue;
          }
          if (prev !== null && Math.hypot(x - px, z - pz) < 1.6) {
            const jump = y - prev;
            if (Math.abs(jump) > 0.22) add('escalon', Math.abs(jump) > 0.4 ? 'error' : 'warn', x, y, z, [r.name], `escalón de ${(jump * 100).toFixed(0)} cm`, Math.abs(jump));
            else if (prev2 !== null) {
              const d2 = y - 2 * prev + prev2;
              if (Math.abs(d2) > 0.12) add('quiebre', Math.abs(d2) > 0.2 ? 'error' : 'warn', x, y, z, [r.name], `cambio de pendiente de ${(d2 * 100).toFixed(0)} cm/m²`, Math.abs(d2));
            }
          }
          // a deck's slab where it is drawn: the collider must be right on it
          if (r.deck && deckSpan(r, k) && cast && Math.abs(y - want) > 0.12)
            add('colision', Math.abs(y - want) > 0.3 ? 'error' : 'warn', x, want, z, [r.name], `colisión ${((y - want) * 100).toFixed(0)} cm de la losa`, Math.abs(y - want));
          prev2 = prev;
          prev = y;
          (px = x), (pz = z);
        }
      }
    }
    // the centre line itself: kinks and degenerate pieces
    for (let k = 1; k + 1 < pts.length; k++) {
      const a = pts[k - 1], b = pts[k], c = pts[k + 1];
      const l1 = Math.hypot(b.x - a.x, b.z - a.z), l2 = Math.hypot(c.x - b.x, c.z - b.z);
      if (l1 < 0.05) {
        add('eje', 'warn', b.x, r.prof[k], b.z, [r.name], 'tramo degenerado (< 5 cm)', l1);
        continue;
      }
      if (l2 < 0.05) continue;
      const cos = ((b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z)) / (l1 * l2);
      const ang = deg(Math.acos(Math.max(-1, Math.min(1, cos))));
      if (ang > 35) add('eje', ang > 60 ? 'error' : 'warn', b.x, r.prof[k], b.z, [r.name], `quiebre de ${ang.toFixed(0)}° en el eje`, ang);
    }
  }

  // ---- 2. crossings: every road end reaches its node, at one height; a road running on into another keeps its width
  const G = ROAD_GRAPH;
  let crossings = 0;
  for (let ni = 0; ni < G.nodes.length; ni++) {
    const node = G.nodes[ni], es = G.adj[ni].map((k) => G.edges[k]);
    if (es.length >= 3) crossings++;
    const ends: { r: RoadDef; y: number; dx: number; dz: number }[] = [];
    for (const e of es) {
      const p = e.a === ni ? e.pts[0] : e.pts[e.pts.length - 1];
      const q = e.a === ni ? e.pts[Math.min(1, e.pts.length - 1)] : e.pts[Math.max(0, e.pts.length - 2)];
      const gap = Math.hypot(p.x - node.x, p.z - node.z);
      // the road's height at the node: its dense point nearest to it
      let best = Infinity, y = 0;
      for (let k = 0; k < e.r.dense.length; k++) {
        const d = Math.hypot(e.r.dense[k].x - node.x, e.r.dense[k].z - node.z);
        if (d < best) (best = d), (y = e.r.prof[k]);
      }
      if (gap > 1.5 || best > 3) add('cruce-hueco', 'error', node.x, y, node.z, [e.r.name], `el eje queda a ${Math.max(gap, best).toFixed(1)} m del cruce`, Math.max(gap, best));
      const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      ends.push({ r: e.r, y, dx: (q.x - p.x) / l, dz: (q.z - p.z) / l });
    }
    if (ends.length < 2) continue;
    const ys = ends.map((e) => e.y), spread = Math.max(...ys) - Math.min(...ys);
    const names = [...new Set(ends.map((e) => e.r.name))];
    if (spread > 0.2 && names.length > 1) add('cruce-altura', spread > 0.5 ? 'error' : 'warn', node.x, Math.max(...ys), node.z, names, `desnivel de ${(spread * 100).toFixed(0)} cm entre las calles`, spread);
    // a road running on into another (two different roads, nothing else here)
    if (ends.length === 2 && ends[0].r !== ends[1].r) {
      const [p, q] = ends;
      const turn = deg(Math.acos(Math.max(-1, Math.min(1, -(p.dx * q.dx + p.dz * q.dz)))));
      const dw = Math.abs(p.r.w - q.r.w);
      if (dw > 3) add('ancho', dw > 6 ? 'error' : 'warn', node.x, p.y, node.z, names, `el ancho salta ${dw.toFixed(0)} m (${p.r.w} → ${q.r.w})`, dw);
      // (an L corner between two streets is a corner, stage 2 rounds them; only sharp ones are reported here)
      if (turn > 120 && !p.r.closed && !q.r.closed) add('eje', 'warn', node.x, p.y, node.z, names, `esquina muy aguda (${(180 - turn).toFixed(0)}°)`, turn);
    }
  }

  // ---- 3. decks: ground through the slab, and their ends against the road they join
  const decks = ROADS.filter((r) => r.deck);
  for (const r of decks) {
    const pts = r.dense, hw = r.w / 2;
    for (let k = 0; k < pts.length; k++) {
      if (!deckSpan(r, k)) continue;
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      for (let o = -hw + 0.5; o <= hw - 0.5; o += 1) {
        const x = pts[k].x + nx * o, z = pts[k].z + nz * o, g = groundY(x, z);
        if (g > r.prof[k] - 0.05) add('terreno', 'error', x, g, z, [r.name], `el terreno sale ${((g - r.prof[k]) * 100 + 5).toFixed(0)} cm sobre la losa`, g - r.prof[k]);
      }
    }
    for (const end of [0, pts.length - 1]) {
      const p = pts[end], q = pts[end === 0 ? Math.min(4, pts.length - 1) : Math.max(0, pts.length - 5)];
      const l = Math.hypot(q.x - p.x, q.z - p.z) || 1, dx = (q.x - p.x) / l, dz = (q.z - p.z) / l;
      // the road it joins: the widest other road whose asphalt covers the deck's end
      const others = roadsAt(p.x, p.z, 0).filter((o) => o.r !== r && !o.r.deck);
      add('transicion', 'transition', p.x, r.prof[end], p.z, [r.name, ...others.map((o) => o.r.name)], others.length ? `une con ${others[0].r.name}` : 'extremo suelto', 0);
      if (!others.length) {
        if (!r.deck!.wood) add('puente', 'warn', p.x, r.prof[end], p.z, [r.name], 'el extremo del puente no toca ninguna calle', 0);
        continue;
      }
      const o = others.sort((a, b) => b.r.w - a.r.w)[0];
      const dy = Math.abs(o.y - r.prof[end]);
      if (dy > 0.15) add('puente', dy > 0.4 ? 'error' : 'warn', p.x, r.prof[end], p.z, [r.name, o.r.name], `desnivel de ${(dy * 100).toFixed(0)} cm con la calle`, dy);
      if (Math.abs(o.r.w - r.w) > 3) add('ancho', 'warn', p.x, r.prof[end], p.z, [r.name, o.r.name], `ancho ${r.w} m contra ${o.r.w} m de la calle`, Math.abs(o.r.w - r.w));
      // its direction against that road's (a bridge should leave a street along it, or square across it)
      let bk = 0, bd = Infinity;
      for (let k = 0; k < o.r.dense.length; k++) {
        const d = Math.hypot(o.r.dense[k].x - p.x, o.r.dense[k].z - p.z);
        if (d < bd) (bd = d), (bk = k);
      }
      const A = o.r.dense[Math.max(0, bk - 1)], B = o.r.dense[Math.min(o.r.dense.length - 1, bk + 1)], ol = Math.hypot(B.x - A.x, B.z - A.z) || 1;
      const c = Math.abs((dx * (B.x - A.x) + dz * (B.z - A.z)) / ol), ang = deg(Math.acos(Math.min(1, c)));
      if (ang > 20 && ang < 70) add('puente', 'warn', p.x, r.prof[end], p.z, [r.name, o.r.name], `sale en diagonal (${ang.toFixed(0)}°) de la calle`, ang);
    }
  }

  // ---- 4. fences and rails: on the ground, off the lanes, and ending against something
  const ends: { x: number; z: number; w: number }[] = [];
  const runs = WALLS.filter((w) => w.kind === 'fence' || w.kind === 'rail');
  runs.forEach((w, wi) => {
    const n = w.pts.length;
    if (n < 2) return;
    ends.push({ ...w.pts[0], w: wi }, { ...w.pts[n - 1], w: wi });
    for (let k = 0; k + 1 < n; k++) {
      if (!w.show[k]) continue;
      const a = w.pts[k], b = w.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
      for (let s = 0; s <= Math.max(1, Math.floor(L)); s++) {
        const t = s / Math.max(1, Math.floor(L));
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = w.ys[k] + (w.ys[k + 1] - w.ys[k]) * t;
        const under = surf(x, z);
        if (y - under > 0.35) add('barrera-flota', y - under > 0.8 ? 'error' : 'warn', x, y, z, [w.kind], `${((y - under) * 100).toFixed(0)} cm sobre el piso`, y - under);
        else if (under - y > 0.8) add('barrera-enterrada', 'warn', x, y, z, [w.kind], `${((under - y) * 100).toFixed(0)} cm bajo el piso`, under - y);
        // on a lane of a road at its height (not one passing under a bridge)
        const hit = roadsAt(x, z, 0.6).filter((o) => Math.abs(o.y - y) < 1.5);
        if (hit.length) add('barrera-invade', 'error', x, y, z, [w.kind, ...hit.map((o) => o.r.name)], `${(hit[0].r.w / 2 - hit[0].d).toFixed(1)} m dentro de la calzada`, hit[0].r.w / 2 - hit[0].d);
      }
    }
  });
  // a run's end with no other run (or block) within 1.5 m: it just stops
  for (const e of ends) {
    const met = ends.some((f) => f.w !== e.w && Math.hypot(f.x - e.x, f.z - e.z) < 1.5) ||
      runs.some((w, wi) => wi !== e.w && w.pts.some((p, k) => k + 1 < w.pts.length && segD(e, p, w.pts[k + 1]) < 1.5));
    if (met) continue;
    // its end piece (BARRIER_ENDS): there, and not out over a lane
    const t = BARRIER_ENDS.find((b) => Math.hypot(b.x - e.x, b.z - e.z) < 0.05);
    if (!t) add('barrera-extremo', 'warn', e.x, surf(e.x, e.z), e.z, [runs[e.w].kind], 'termina sin remate ni unión', 0);
    else {
      const tip = { x: t.x + t.dx * t.len, z: t.z + t.dz * t.len };
      const hit = roadsAt(tip.x, tip.z, 0.2).filter((o) => Math.abs(o.y - t.y) < 1.5);
      if (hit.length) add('barrera-invade', 'warn', tip.x, t.y, tip.z, [t.kind, ...hit.map((o) => o.r.name)], 'el remate cae sobre la calzada', 0);
    }
  }

  // ---- 5. blocks standing on a street
  for (const m of MASSES)
    for (const l of m.loops)
      for (const p of l) {
        const hit = roadsAt(p.x, p.z, 0.5).filter((o) => !o.r.deck && Math.abs(o.y - groundY(p.x, p.z)) < 1.5);
        if (hit.length) add('manzana-invade', 'error', p.x, groundY(p.x, p.z), p.z, hit.map((o) => o.r.name), `${(hit[0].r.w / 2 - hit[0].d).toFixed(1)} m dentro de la calle`, hit[0].r.w / 2 - hit[0].d);
      }

  // ---- 5b. no way off the island (user 2026-12-20): from each road out to the sides, the sea must lie behind a wall
  {
    const CELL = 20, grid = new Map<number, [P2, P2][]>();
    const key = (i: number, j: number) => i * 100000 + j;
    for (const w of WALLS)
      for (let k = 0; k + 1 < w.pts.length; k++) {
        const a = w.pts[k], b = w.pts[k + 1];
        for (let i = Math.floor(Math.min(a.x, b.x) / CELL); i <= Math.floor(Math.max(a.x, b.x) / CELL); i++)
          for (let j = Math.floor(Math.min(a.z, b.z) / CELL); j <= Math.floor(Math.max(a.z, b.z) / CELL); j++) (grid.get(key(i, j)) ?? grid.set(key(i, j), []).get(key(i, j))!).push([a, b]);
      }
    const crosses = (p: P2, q: P2) => {
      const seen = new Set<[P2, P2]>();
      for (let i = Math.floor(Math.min(p.x, q.x) / CELL); i <= Math.floor(Math.max(p.x, q.x) / CELL); i++)
        for (let j = Math.floor(Math.min(p.z, q.z) / CELL); j <= Math.floor(Math.max(p.z, q.z) / CELL); j++)
          for (const sg of grid.get(key(i, j)) ?? []) {
            if (seen.has(sg)) continue;
            seen.add(sg);
            const [a, b] = sg, rx = q.x - p.x, rz = q.z - p.z, sx = b.x - a.x, sz = b.z - a.z, den = rx * sz - rz * sx;
            if (Math.abs(den) < 1e-9) continue;
            const t = ((a.x - p.x) * sz - (a.z - p.z) * sx) / den, u = ((a.x - p.x) * rz - (a.z - p.z) * rx) / den;
            if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return true;
          }
      return false;
    };
    // the sea under a bridge is no exit: there you are on the deck (its rails keep you on it)
    const decks = ROADS.filter((r) => r.deck);
    const onDeck = (q: P2) => decks.some((d) => d.dense.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < d.w / 2 + 0.5));
    for (const r of ROADS) {
      if (r.deck) continue;
      const pts = r.dense;
      for (let k = 0; k + 1 < pts.length; k += 2) {
        const a = pts[k], b = pts[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
        for (const sd of [-1, 1]) {
          // out from the lane to 30 m: the first point in the sea
          let sea: P2 | null = null;
          for (let d = r.w / 2; d <= 30; d += 1.5) {
            const q = { x: a.x + nx * sd * d, z: a.z + nz * sd * d };
            if (landDist(q.x, q.z) < -1) {
              sea = q;
              break;
            }
          }
          if (sea && !crosses(a, sea) && !onDeck(sea)) add('salida', 'error', sea.x, groundY(sea.x, sea.z), sea.z, [r.name], 'se puede salir al mar', 0);
        }
      }
    }
  }

  // ---- 6. markings (marks.ts): zebras apart, arrows inside their own asphalt and out of the crossings
  const plan = markPlan();
  plan.zebras.forEach((z, i) => {
    for (let j = i + 1; j < plan.zebras.length; j++) {
      const o = plan.zebras[j];
      if (Math.abs(o.p.x - z.p.x) > 20 || Math.abs(o.p.z - z.p.z) > 20) continue;
if (zebrasOverlap(z, o)) add('marca', 'warn', z.p.x, groundY(z.p.x, z.p.z), z.p.z, [z.r.name, o.r.name], 'dos cebras encimadas', 0);
    }
  });
  for (const a of plan.arrows) {
    const bad = [-2.2, 0, 2.0].some((t) => {
      const q = { x: a.p.x + a.fx * t, z: a.p.z + a.fz * t };
      return inJunction(q) || !onlyRoad(q, a.r);
    });
    if (bad) add('marca', 'warn', a.p.x, groundY(a.p.x, a.p.z), a.p.z, [a.r.name], 'flecha fuera de su carril o en el cruce', 0);
  }

  // ---- merge hits of one kind within 8 m (keep the worst)
  const out: Issue[] = [];
  const CL = 8, grid = new Map<string, Issue[]>();
  const rank = { error: 3, overlap: 2, warn: 1, transition: 0 } as const;
  for (const h of raw) {
    const gx = Math.floor(h.x / CL), gz = Math.floor(h.z / CL);
    let into: Issue | null = null;
    for (let i = -1; i <= 1 && !into; i++)
      for (let j = -1; j <= 1 && !into; j++)
        for (const o of grid.get(`${h.type}:${gx + i}:${gz + j}`) ?? [])
          if (Math.hypot(o.x - h.x, o.z - h.z) < CL && Math.abs(o.y - h.y) < 3) {
            into = o;
            break;
          }
    if (into) {
      into.n++;
      for (const r of h.roads) if (!into.roads.includes(r)) into.roads.push(r);
      if (rank[h.sev] > rank[into.sev] || (h.sev === into.sev && h.val > into.val)) Object.assign(into, { sev: h.sev, val: h.val, msg: h.msg, x: h.x, y: h.y, z: h.z });
      continue;
    }
    const iss: Issue = { ...h, roads: [...h.roads], id: out.length, n: 1 };
    out.push(iss);
    const key = `${h.type}:${gx}:${gz}`;
    let l = grid.get(key);
    if (!l) grid.set(key, (l = []));
    l.push(iss);
  }
  out.sort((a, b) => rank[b.sev] - rank[a.sev] || b.val - a.val);
  out.forEach((o, i) => (o.id = i));
  return { issues: out, stats: { segments, crossings, decks: decks.length, walls: runs.length, samples, ms: Math.round(performance.now() - t0) } };
}

function segD(p: P2, a: P2, b: P2): number {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}

/** Counts per type and severity, for the report's table. */
export function summarize(rep: AuditReport): { type: IssueType; label: string; error: number; warn: number; overlap: number; transition: number }[] {
  const m = new Map<IssueType, { type: IssueType; label: string; error: number; warn: number; overlap: number; transition: number }>();
  for (const i of rep.issues) {
    let s = m.get(i.type);
    if (!s) m.set(i.type, (s = { type: i.type, label: ISSUE_LABEL[i.type], error: 0, warn: 0, overlap: 0, transition: 0 }));
    s[i.sev]++;
  }
  return [...m.values()].sort((a, b) => b.error - a.error || b.warn - a.warn);
}
