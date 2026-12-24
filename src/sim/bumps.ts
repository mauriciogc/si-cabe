// Jump bumps in the asphalt (user 2026-12-23, after the side ramps were dropped: "rampas en el asfalto, como están en
// algunos lados, que medio se salta"): a smooth hump across the whole street, crossed both ways. Slow you just roll
// over it; fast the van leaves the crest. Three sizes (user: a mix): chica = a hop, mediana = a real jump at 110+, grande (2026-12-24, user: "un poco
// más altos que medianos, en calles amplias como los puentes o la carretera") only on 16 m roads (loops, la Sierra, bridges).
// The user places them with the dev tool (src/dev-bumps.ts, proposals in src/dev-bumps.json); built when they say.
// Shape (along the street, s from −half to +half): a rounded tent — parabolic crest, straight slopes at `angle`,
// parabolic feet tangent to the road (no lip). No three.js, runs in node.
import RAPIER from '@dimforge/rapier3d-compat';

export type BumpSize = 'chica' | 'mediana' | 'grande';
// (2026-12-23, built: longer crest and feet, the mediana a little lower, user: "la mediana se nota demasiado")
export const BUMP_SIZES: Record<BumpSize, { h: number; angle: number; crest: number; foot: number; kmh: number }> = {
  chica: { h: 0.6, angle: 7, crest: 2, foot: 2.5, kmh: 80 },
  mediana: { h: 1.1, angle: 11, crest: 2.5, foot: 3, kmh: 110 },
  grande: { h: 1.5, angle: 13, crest: 3, foot: 3.5, kmh: 120 },
};
/** Across, the hump eases down to nothing over this much before the road's edges (no wall at the kerb). */
export const BUMP_EDGE = 1.6;

export interface BumpPlan {
  id: string;
  name: string;
  size: BumpSize;
  /** the crest's middle, on the street */
  x: number;
  z: number;
  /** along the street */
  yaw: number;
  /** across: the street's width + 1 m */
  w: number;
  h: number;
  /** slope angle (degrees) */
  angle: number;
  status: 'propuesta' | 'aprobada';
  note: string;
}

const shape = (b: { h: number; angle: number; size: BumpSize }) => {
  const k = Math.tan((b.angle * Math.PI) / 180), c = BUMP_SIZES[b.size].crest, f = BUMP_SIZES[b.size].foot;
  const lin = Math.max(0, b.h / k - c / 2 - f / 2);
  return { k, c, f, lin, half: c + lin + f };
};
export const bumpHalf = (b: BumpPlan) => shape(b).half;

/** Height over the road at s along the street from the crest (0 off it). */
export function bumpY(b: BumpPlan, s: number): number {
  const { k, c, f, half } = shape(b), a = Math.abs(s);
  if (a >= half) return 0;
  if (a <= c) return b.h - (k / (2 * c)) * a * a;
  if (a >= half - f) return (k / (2 * f)) * (half - a) ** 2;
  return b.h - (k * c) / 2 - k * (a - c);
}

/** The road's half width under the bump (its `w` is the street's width + 1 m). */
const roadHalf = (b: BumpPlan) => b.w / 2 - 0.5;
const edgeK = (b: BumpPlan, l: number) => {
  const t = Math.max(0, Math.min(1, (roadHalf(b) - Math.abs(l)) / BUMP_EDGE));
  return t * t * (3 - 2 * t);
};
/** Height of the hump over the road at (x, z) (0 off it). */
export function bumpLiftAt(b: BumpPlan, x: number, z: number): number {
  const dx = x - b.x, dz = z - b.z, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
  const s = dx * fx + dz * fz, l = dx * fz - dz * fx;
  if (Math.abs(l) >= roadHalf(b)) return 0;
  return bumpY(b, s) * edgeK(b, l);
}
/** The along-street offsets the hump is sampled at: fine on the crest and feet, once on the straight slopes. */
function alongSamples(b: BumpPlan): number[] {
  const { c, f, half } = shape(b), out: number[] = [];
  const run = (a: number, z: number, step: number) => {
    const n = Math.max(1, Math.ceil((z - a) / step));
    for (let i = 0; i < n; i++) out.push(a + ((z - a) * i) / n);
  };
  run(-half, -half + f, 0.6), run(-half + f, -c, 99), run(-c, c, 0.5), run(c, half - f, 99), run(half - f, half, 0.6);
  out.push(half);
  return out;
}
/** The hump's surface in world space, wound up: a grid over the road (rows along it, columns across: every ~2 m in
 *  the middle, finer in the edge ease), each point at `ground(x, z)` + the hump. The collider takes the physics
 *  ground, the drawn piece the drawn asphalt's height. `norm` = also normals, tilted half as much as the surface's
 *  (toon light: the hump shows only a soft step, user: "liso sin nada"). */
export function bumpMesh(b: BumpPlan, ground: (x: number, z: number) => number, norm = false): { pos: Float32Array; idx: Uint32Array; nrm?: Float32Array } {
  const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), px = Math.cos(b.yaw), pz = -Math.sin(b.yaw), hw = roadHalf(b);
  const ss = alongSamples(b), ls: number[] = [];
  const mid = hw - BUMP_EDGE, nm = Math.max(1, Math.ceil((2 * mid) / 2.2));
  for (let k = 0; k < 4; k++) ls.push(-hw + (BUMP_EDGE * k) / 4);
  for (let k = 0; k <= nm; k++) ls.push(-mid + (2 * mid * k) / nm);
  for (let k = 3; k >= 0; k--) ls.push(hw - (BUMP_EDGE * k) / 4);
  const pos: number[] = [], idx: number[] = [], nrm: number[] = [];
  const lift = (l: number, s: number) => bumpY(b, s) * edgeK(b, l);
  for (const s of ss)
    for (const l of ls) {
      const x = b.x + fx * s + px * l, z = b.z + fz * s + pz * l;
      pos.push(x, ground(x, z) + lift(l, s), z);
      if (norm) {
        const e = 0.05, ds = (lift(l, s + e) - lift(l, s - e)) / (2 * e), dl = (lift(l + e, s) - lift(l - e, s)) / (2 * e);
        const gx = -(fx * ds + px * dl) * 0.5, gz = -(fz * ds + pz * dl) * 0.5, n = Math.hypot(gx, 1, gz);
        nrm.push(gx / n, 1 / n, gz / n);
      }
    }
  const C = ls.length;
  for (let i = 0; i + 1 < ss.length; i++)
    for (let k = 0; k + 1 < C; k++) {
      const a = i * C + k, bb = a + 1, c = a + C, d = c + 1;
      idx.push(a, c, bb, bb, c, d);
    }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx), nrm: norm ? new Float32Array(nrm) : undefined };
}

/** The van's air physics as car.ts flies it. */
export interface AirModel {
  gravity: number;
  fallGravity: number;
  jumpLift: number;
}

/** Measured with scripts/bump-check.ts FLAT=1 (2026-12-23): the van keeps 97 % of its speed up a bump, and the
 *  suspension soaks ~1 m/s of the slope's upward speed; leaving from the crest, the guess is then within ~2–3 m of
 *  the real hop (it was 5–7 m long without it). */
export const LEAVE_KEEP = 0.97;
export const SOAK = 1.0;

/**
 * Where a van crossing the bump along `dir` (+1 = along yaw, −1 = against) at `kmh` flies: it leaves the crest at the
 * slope's angle and falls ballistically onto `surface` (road + bump); `blocked`
 * (optional) = something solid between two points ends it.
 */
export function bumpFlight(
  b: BumpPlan,
  roadY: (x: number, z: number) => number,
  dir: 1 | -1,
  kmh: number,
  air: AirModel,
  blocked?: (a: { x: number; y: number; z: number }, c: { x: number; y: number; z: number }) => 'wall' | 'top' | null,
): { pts: { x: number; y: number; z: number }[]; air: number; dist: number; apex: number; end: { x: number; y: number; z: number }; hit: 'wall' | 'top' | null } {
  const { k } = shape(b);
  const fx = Math.sin(b.yaw) * dir, fz = Math.cos(b.yaw) * dir;
  const ang = Math.atan(k), v = (kmh / 3.6) * LEAVE_KEEP;
  // (it leaves over the crest, with the slope's upward speed less what the suspension soaks)
  let x = b.x, z = b.z, y = roadY(x, z) + b.h;
  let vy = Math.max(0, v * Math.sin(ang) - SOAK);
  if (vy > 2) vy *= air.jumpLift;
  const vh = v * Math.cos(ang);
  const along = (px: number, pz: number) => (px - b.x) * fx + (pz - b.z) * fz;
  const surface = (px: number, pz: number) => roadY(px, pz) + bumpY(b, along(px, pz));
  const pts = [{ x, y, z }];
  const dt = 1 / 60;
  let t = 0, apex = y, hit: 'wall' | 'top' | null = null;
  while (t < 6) {
    const g = air.gravity * (vy < 0 ? air.fallGravity : 1);
    const nx = x + fx * vh * dt, nz = z + fz * vh * dt, ny = y + vy * dt - 0.5 * g * dt * dt;
    vy -= g * dt;
    t += dt;
    const p = { x: nx, y: ny, z: nz };
    hit = blocked ? blocked(pts[pts.length - 1], p) : null;
    if (hit) {
      pts.push(p);
      break;
    }
    (x = nx), (z = nz), (y = ny);
    apex = Math.max(apex, y);
    const sy = surface(x, z);
    if (y <= sy) {
      pts.push({ x, y: sy, z });
      break;
    }
    pts.push(p);
  }
  const end = pts[pts.length - 1];
  return { pts, air: t, dist: Math.hypot(end.x - pts[0].x, end.z - pts[0].z), apex: apex - pts[0].y, end, hit };
}

/** A van-sized box swept between two flight points: 'wall' = it would crash into something there, 'top' = come down
 *  on top of something, null = clear. The ground and `skip` colliders (the bumps) are left out. */
export function vanSweep(world: RAPIER.World, yaw: number, skip: (c: RAPIER.Collider) => boolean) {
  const box = new RAPIER.Cuboid(0.95, 0.6, 2.1);
  const rot = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
  const isGround = (c: RAPIER.Collider) => c.shape.type === RAPIER.ShapeType.HeightField;
  return (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): 'wall' | 'top' | null => {
    const hit = world.castShape({ x: a.x, y: a.y + 0.8, z: a.z }, rot, { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, box, 0, 1, false, undefined, undefined, undefined, undefined, (c) => !isGround(c) && !skip(c));
    if (!hit) return null;
    return hit.normal1.y > 0.6 ? 'top' : 'wall';
  };
}
