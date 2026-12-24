// el Parque de las Jacarandas (2026-12-22, user's brief + two pictures): the inside of el Barrio del Lago's ring park,
// laid out in six areas joined by grass and footpaths: el Lago de los Patos (two ponds, a wooden footbridge over the
// neck, a little landing), el Paseo de las Jacarandas with the ice-cream cart, la Plaza del Kiosco in the middle, los
// Juegos (slide tower, swings, sandbox), el Picnic, and el paseo del Parque: a sand way the van drives across from the
// ring's west side to its east side, curving under the kiosk. Pure layout (no three.js): level.ts turns it into the
// road, colliders, zones and props; src/game/park-dress.ts draws it. Positions follow the brief's normalised picture
// coordinates: X 0 → 1 west → east on screen (the world's +x is west), Y 0 → 1 north → south.
export type P2 = { x: number; z: number };

export interface ParkPad {
  name: string;
  /** on the way's centre line (the route point) and the way's unit normal toward the pad */
  at: P2; n: P2; t: P2;
  /** the thing it's named after (the label floats over it) */
  mark: P2;
}
export interface ParkPiece { kind: string; x: number; z: number; yaw: number; s?: number; v?: number }
export interface ParkTree { x: number; z: number; h: number; color: number }
export interface Park {
  c: P2; A: number; B: number;
  /** the ring road's width (m) */
  ringW: number;
  /** inside the ring, `inset` m in from the ring road's centre line */
  inside(x: number, z: number, inset?: number): boolean;
  /** the sand way across (el paseo del Parque, el paseo de la Loma), ring centre line to ring centre line, every ~2 m */
  way: P2[];
  wayHW: number;
  /** the point `s` m along the way and its unit tangent */
  wayAt(s: number): { p: P2; t: P2 };
  /** half width of the way's drawn sand `s` m along it on one side (+1 left of travel, -1 right): pads and mouths bulge */
  wayWidth(s: number, side: 1 | -1): number;
  /** where along the way (m) it crosses the ring's asphalt edge, in and out (its sand starts and ends there) */
  wayIn: [number, number];
  /** on the way's drawn sand (pads and mouths included), at least `margin` m in from its edge? */
  onWay(x: number, z: number, margin?: number): boolean;
  /** distance to the way's centre line */
  wayDist(x: number, z: number): number;
  foot: { pts: P2[]; w: number }[];
  plaza: { c: P2; half: number; cut: number; outline: P2[] };
  kiosk: P2;
  /** the kiosk block's footprint and height (m) */
  kioskSize: { w: number; h: number };
  play: { c: P2; outline: P2[] };
  pads: ParkPad[];
  trees: ParkTree[];
  /** baked dress: shrubs, flower beds, rocks, petals, play and picnic pieces */
  dress: ParkPiece[];
  /** knockable street props: benches, bins, lamps */
  props: { kind: 'bench' | 'bin' | 'lamp'; x: number; z: number; yaw: number; lantern?: boolean }[];
  /** solid boxes for the drawn things the van must not drive through (hidden blocks) */
  solids: { x: number; z: number; w: number; d: number; h: number; yaw: number }[];
  /** on its grass (not the way, the plaza, a pad): the van is slowed a little there */
  onGrass(x: number, z: number): boolean;
}
/** el Parque de las Jacarandas: the big one, with its lake, picnic and ice-cream cart. */
export interface LakePark extends Park {
  lake: {
    /** signed distance to the shore (m, negative in the water) */
    sd(x: number, z: number): number;
    shore: P2[]; mid: P2[][]; deep: P2[][];
    /** the invisible rail round it (out past the stones) and the stones' line */
    rail: P2[]; stones: P2[];
    /** the bridge over the neck: where its stone footings are (the neck's edges + 3.2 m) */
    bridge: [P2, P2];
    /** its drivable deck (user 2026-12-22: "que sí pueda pasar el carro"): end to end along z with the ramps, half
     *  width, rise mid-span; the deck's height over the ground line between its ends: `bridgeLift` */
    deck: { a: P2; b: P2; hw: number; rise: number };
    /** the landing: where it leaves the shore and its heading out over the water */
    landing: { x: number; z: number; yaw: number };
    /** the ducks' two swimming loops (one per pond) */
    swims: { c: P2; a: number; b: number }[];
  };
  picnic: { c: P2 };
  cart: { x: number; z: number; yaw: number };
}

/** Jacaranda leaf colours (brief: lavanda 40 %, lila 30 %, violeta 20 %, rosa lavanda 10 %). */
export const JACA_LEAVES = [0xbd8de1, 0xbd8de1, 0xbd8de1, 0xbd8de1, 0xcfa0eb, 0xcfa0eb, 0xcfa0eb, 0xa978ce, 0xa978ce, 0xe3b7ef];
/** A park tree's colour meaning "green, any of the usual leaves" (town.ts picks). */
export const PARK_GREEN = 0x10;

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function segD(p: P2, a: P2, b: P2): number {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}
function polyD(p: P2, pts: P2[]): number {
  let d = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    if (Math.abs(a.x - p.x) > d + 6 && Math.abs(b.x - p.x) > d + 6) continue;
    d = Math.min(d, segD(p, a, b));
  }
  return d;
}
/** Centripetal Catmull-Rom through the points, every ~`step` m (ends kept). */
function curve(ctrl: P2[], step = 2, closed = false): P2[] {
  const P = closed ? [ctrl[ctrl.length - 1], ...ctrl, ctrl[0], ctrl[1]] : [ctrl[0], ...ctrl, ctrl[ctrl.length - 1]];
  const out: P2[] = [];
  for (let i = 1; i + 2 < P.length; i++) {
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    const n = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) });
    }
  }
  out.push(closed ? { ...out[0] } : { ...ctrl[ctrl.length - 1] });
  return out;
}

/** Marching squares: the closed loops where f = 0 over the box, longest first, each as a closed line every ~1 m. */
function contours(f: (x: number, z: number) => number, x0: number, z0: number, x1: number, z1: number, h: number): P2[][] {
  const nx = Math.ceil((x1 - x0) / h), nz = Math.ceil((z1 - z0) / h);
  const v: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) v.push(f(x0 + i * h, z0 + j * h));
  const at = (i: number, j: number) => v[j * (nx + 1) + i];
  const pt = new Map<string, P2>();
  const edge = (i: number, j: number, horiz: boolean): string => {
    const k = `${horiz ? 'h' : 'v'}${i},${j}`;
    if (!pt.has(k)) {
      const a = at(i, j), b = horiz ? at(i + 1, j) : at(i, j + 1), t = a / (a - b);
      pt.set(k, horiz ? { x: x0 + (i + t) * h, z: z0 + j * h } : { x: x0 + i * h, z: z0 + (j + t) * h });
    }
    return k;
  };
  const link = new Map<string, string[]>();
  const seg = (a: string, b: string) => {
    (link.get(a) ?? link.set(a, []).get(a)!).push(b);
    (link.get(b) ?? link.set(b, []).get(b)!).push(a);
  };
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const a = at(i, j) < 0, b = at(i + 1, j) < 0, c = at(i + 1, j + 1) < 0, d = at(i, j + 1) < 0;
      const code = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
      if (code === 0 || code === 15) continue;
      const S = () => edge(i, j, true), E = () => edge(i + 1, j, false), N = () => edge(i, j + 1, true), W = () => edge(i, j, false);
      switch (code) {
        case 1: case 14: seg(W(), S()); break;
        case 2: case 13: seg(S(), E()); break;
        case 3: case 12: seg(W(), E()); break;
        case 4: case 11: seg(E(), N()); break;
        case 6: case 9: seg(S(), N()); break;
        case 7: case 8: seg(W(), N()); break;
        case 5: seg(W(), N()), seg(S(), E()); break;
        case 10: seg(W(), S()), seg(E(), N()); break;
      }
    }
  const loops: P2[][] = [];
  const seen = new Set<string>();
  for (const start of link.keys()) {
    if (seen.has(start)) continue;
    const loop: P2[] = [];
    let prev = '', cur = start;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      loop.push(pt.get(cur)!);
      const nb = link.get(cur)!.find((k) => k !== prev && !seen.has(k)) ?? '';
      prev = cur;
      cur = nb;
    }
    if (loop.length < 8) continue;
    const out: P2[] = [];
    for (let i = 0; i < loop.length; i++) if (!out.length || Math.hypot(loop[i].x - out[out.length - 1].x, loop[i].z - out[out.length - 1].z) > 0.9) out.push(loop[i]);
    out.push({ ...out[0] });
    loops.push(out);
  }
  return loops.sort((a, b) => b.length - a.length);
}

/** A lay-by's length along the way and its depth out from the way's side; the mouths' kerb-return radius. */
const PAD_LEN = 12, PAD_D = 6, MOUTH_R = 4;
/** A park's sand way across its ring (from a point on the ring's centre line to another, through `ctrl`) and its
 *  lay-by places: the centre line every ~2 m and lookups along it; once its pads are known (`withPads`), its drawn
 *  width with the pads' bulges and the mouths' kerb returns. */
function wayKit(inside: Park['inside'], ringW: number, ctrl: P2[], wayHW: number) {
  const way = curve(ctrl, 2);
  const wayDist = (x: number, z: number) => polyD({ x, z }, way);
  const cum = [0];
  for (let i = 1; i < way.length; i++) cum.push(cum[i - 1] + Math.hypot(way[i].x - way[i - 1].x, way[i].z - way[i - 1].z));
  const wayLen = cum[cum.length - 1];
  const tanAt = (i: number) => {
    const a = way[Math.max(0, i - 1)], b = way[Math.min(way.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: (b.x - a.x) / l, z: (b.z - a.z) / l };
  };
  const nearestWay = (q: P2) => {
    let bi = 0, bd = Infinity;
    way.forEach((w, i) => { const d = Math.hypot(w.x - q.x, w.z - q.z); if (d < bd) (bd = d), (bi = i); });
    return bi;
  };
  /** a place: a lay-by on the side of the way facing the thing it's named after, by the way's point nearest `near` */
  const pad = (name: string, near: P2, mark: P2): ParkPad => {
    const i = nearestWay(near), at = way[i], t = tanAt(i);
    let n = { x: -t.z, z: t.x };
    if ((mark.x - at.x) * n.x + (mark.z - at.z) * n.z < 0) n = { x: -n.x, z: -n.z };
    return { name, at, n, t, mark };
  };
  const wayAt = (s: number) => {
    let i = 0;
    while (i < way.length - 2 && cum[i + 1] < s) i++;
    const a = way[i], b = way[i + 1], l = cum[i + 1] - cum[i] || 1, f = Math.max(0, Math.min(1, (s - cum[i]) / l));
    return { p: { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f }, t: { x: (b.x - a.x) / l, z: (b.z - a.z) / l } };
  };
  const cross = (from: number, to: number) => {
    // bisect along the way for the ring's asphalt edge
    let lo = from, hi = to;
    for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2, q = wayAt(m).p; if (inside(q.x, q.z, ringW / 2)) hi = m; else lo = m; }
    return hi;
  };
  const s0 = cross(0, wayLen / 2), s1 = cross(wayLen, wayLen / 2);
  const withPads = (pads: ParkPad[]) => {
    const padOf = (sAt: number, side: 1 | -1) => {
      // how far the sand bulges out on this side `sAt` m along (a smooth bump PAD_LEN long, ends ramped over 10 m)
      let o = 0;
      const t = wayAt(sAt).t, nL = { x: -t.z, z: t.x };
      for (const pd of pads) {
        if ((pd.n.x * nL.x + pd.n.z * nL.z) * side < 0) continue;
        const k = way.indexOf(pd.at), s = Math.abs(sAt - cum[k]);
        const f = s < PAD_LEN / 2 ? 1 : s < PAD_LEN / 2 + 10 ? 0.5 + 0.5 * Math.cos(((s - PAD_LEN / 2) / 10) * Math.PI) : 0;
        o = Math.max(o, f * PAD_D);
      }
      return o;
    };
    // the mouths: kerb returns (quarter circles MOUTH_R m) from the ring's asphalt edge into the way's sides
    const wayWidth = (s: number, side: 1 | -1) => {
      const e = Math.min(s - s0, s1 - s);
      const mouth = e < MOUTH_R ? MOUTH_R - Math.sqrt(MOUTH_R * MOUTH_R - (MOUTH_R - Math.max(0, e)) ** 2) : 0;
      return wayHW + Math.max(mouth, padOf(s, side));
    };
    const onWay = (x: number, z: number, margin = 0) => {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < way.length; i++) { const d = Math.hypot(way[i].x - x, way[i].z - z); if (d < bd) (bd = d), (bi = i); }
      if (bd > wayHW + PAD_D + 6) return false;
      const sAt = cum[bi];
      if (sAt < s0 || sAt > s1) return false;
      const { p: q, t } = wayAt(sAt), lat = (x - q.x) * -t.z + (z - q.z) * t.x;
      return Math.abs(lat) < wayWidth(sAt, lat >= 0 ? 1 : -1) - margin;
    };
    const padRect = (pd: ParkPad) => ({ x: pd.at.x + pd.n.x * (wayHW + PAD_D / 2 - 0.5), z: pd.at.z + pd.n.z * (wayHW + PAD_D / 2 - 0.5) });
    const onPad = (x: number, z: number, m: number) => pads.some((pd) => {
      const q = padRect(pd), dx = x - q.x, dz = z - q.z;
      return Math.abs(dx * pd.t.x + dz * pd.t.z) < PAD_LEN / 2 + 10 + m && Math.abs(dx * pd.n.x + dz * pd.n.z) < PAD_D / 2 + m;
    });
    return { wayWidth, onWay, onPad };
  };
  return { way, wayHW, wayDist, wayAt, wayIn: [s0, s1] as [number, number], pad, withPads };
}

/** A kiosk plaza: a square `half` m across its middle with its corners cut `cut` m, and a test for being on it. */
function plazaShape(k: P2, half: number, cut: number) {
  const outline: P2[] = [];
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
    // (counter-clockwise from the north-west corner, each corner as two points)
    const cx = k.x + sx * half, cz = k.z + sz * half;
    if (sx === sz) outline.push({ x: cx, z: cz - sz * cut }, { x: cx - sx * cut, z: cz });
    else outline.push({ x: cx - sx * cut, z: cz }, { x: cx, z: cz - sz * cut });
  }
  const inPlaza = (x: number, z: number, m = 0) => Math.abs(x - k.x) < half + m && Math.abs(z - k.z) < half + m && Math.abs(x - k.x) + Math.abs(z - k.z) < 2 * half - cut + m * 1.4;
  return { outline, inPlaza };
}

/** Calls fn every `every` m along the line (first after `start`), with the point, the left normal and the tangent. */
function along(pts: P2[], every: number, fn: (q: P2, n: P2, t: P2, k: number) => void, start = every / 2) {
  let acc = -start, k = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    acc += l;
    if (acc < every) continue;
    acc = 0;
    fn(b, { x: -(b.z - a.z) / l, z: (b.x - a.x) / l }, { x: (b.x - a.x) / l, z: (b.z - a.z) / l }, k++);
  }
}

/** Lays out the park inside a superellipse ring road (centre line half sizes ringA × ringB, power p, road width w). */
export function makePark(c: P2, ringA: number, ringB: number, p: number, ringW: number): LakePark {
  const inset0 = ringW / 2 + 2; // (the ring's asphalt edge + its kerb)
  const A = ringA - inset0, B = ringB - inset0;
  const inside = (x: number, z: number, inset = 0) => {
    const a = ringA - inset, b = ringB - inset;
    return a > 0 && b > 0 && Math.abs((x - c.x) / a) ** p + Math.abs((z - c.z) / b) ** p < 1;
  };
  /** brief's picture coordinates (0–1) → world */
  const N = (X: number, Y: number): P2 => ({ x: c.x + A * (1 - 2 * X), z: c.z + B * (1 - 2 * Y) });

  // ---- el paseo del Parque: the van's way across (the brief's nine points), ring to ring ----
  const wayCtrl = [
    { x: c.x + ringA, z: N(0, 0.51).z }, N(0.12, 0.49), N(0.25, 0.57), N(0.37, 0.69), N(0.5, 0.75), N(0.65, 0.69), N(0.8, 0.55), N(0.9, 0.49), { x: c.x - ringA, z: N(1, 0.51).z },
  ];
  const W = wayKit(inside, ringW, wayCtrl, 3.5), { way, wayHW, wayDist, wayAt, pad } = W;

  // ---- el Lago de los Patos: two ponds joined by a narrow neck (top left) ----
  const L1 = { c: N(0.165, 0.27), a: 22.5, b: 16 }, L2 = { c: N(0.335, 0.29), a: 19.5, b: 14 };
  const ell = (e: typeof L1, x: number, z: number) => (Math.hypot((x - e.c.x) / e.a, (z - e.c.z) / e.b) - 1) * Math.min(e.a, e.b);
  const smin = (a: number, b: number, k: number) => { const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k)); return b * (1 - h) + a * h - k * h * (1 - h); };
  const sd = (x: number, z: number) => smin(ell(L1, x, z), ell(L2, x, z), 5) + 0.9 * Math.sin(x / 6.3 + z / 9.1) + 0.6 * Math.sin(z / 4.7 - x / 8.3);
  const lx0 = L2.c.x - L2.a - 10, lx1 = L1.c.x + L1.a + 10, lz0 = Math.min(L1.c.z - L1.b, L2.c.z - L2.b) - 10, lz1 = Math.max(L1.c.z + L1.b, L2.c.z + L2.b) + 10;
  const lakes = (k: number) => contours((x, z) => sd(x, z) - k, Math.min(lx0, lx1), lz0, Math.max(lx0, lx1), lz1, 0.8);
  const lake = (k: number) => lakes(k)[0];
  // the neck: the narrowest crossing between the ponds, north-south
  const neckX = (L1.c.x + L2.c.x) / 2;
  let nz0 = (L1.c.z + L2.c.z) / 2, nz1 = nz0;
  while (sd(neckX, nz0 - 0.5) < 0) nz0 -= 0.5;
  while (sd(neckX, nz1 + 0.5) < 0) nz1 += 0.5;
  const bridge: [P2, P2] = [{ x: neckX, z: nz0 - 3.2 }, { x: neckX, z: nz1 + 3.2 }];
  const deck = { a: { x: neckX, z: nz0 - 7 }, b: { x: neckX, z: nz1 + 7 }, hw: 2.4, rise: 0.85 };
  // the landing: off the west pond's north-west shore, out toward its middle
  const la = 2.4;
  let ld = 0;
  const ldir = { x: Math.cos(la), z: Math.sin(la) };
  while (sd(L1.c.x + ldir.x * ld, L1.c.z + ldir.z * ld) < 0) ld += 0.25;
  const landing = { x: L1.c.x + ldir.x * (ld - 0.3), z: L1.c.z + ldir.z * (ld - 0.3), yaw: Math.atan2(-ldir.x, -ldir.z) };

  // ---- la Plaza del Kiosco: a square with its corners cut, the kiosk in its middle ----
  const kiosk = N(0.5, 0.5);
  const half = 16, cut = 6, { outline: plazaOutline, inPlaza } = plazaShape(kiosk, half, cut);

  // ---- los Juegos (bottom left) and el Picnic (bottom right) ----
  const playC = N(0.21, 0.79);
  const play = { c: playC, outline: Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * Math.PI * 2, r = 1 + 0.08 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5);
    return { x: playC.x + Math.cos(a) * 17 * r, z: playC.z + Math.sin(a) * 11.5 * r };
  }) };
  play.outline.push({ ...play.outline[0] });
  const picnic = { c: N(0.78, 0.79) };
  const cart = { ...N(0.79, 0.37), yaw: 0 };

  // ---- the five places on the way (brief §11): a lay-by on the side of the thing they're named after ----
  const pads: ParkPad[] = [
    pad('el Lago', { x: neckX + 4, z: c.z }, { x: neckX, z: (nz0 + nz1) / 2 }),
    pad('los Juegos', N(0.33, 0.66), playC),
    pad('el Kiosco del Parque', { x: kiosk.x, z: c.z - B }, kiosk),
    pad('el Picnic', N(0.69, 0.66), picnic.c),
    pad('los Helados', N(0.8, 0.53), cart),
  ];
  cart.yaw = Math.atan2(pads[4].at.x - cart.x, pads[4].at.z - cart.z);
  const { wayWidth, onWay, onPad } = W.withPads(pads);

  // ---- footpaths (1.6–2.2 m, cream): small loops joining every area, never a star out of the middle ----
  const P = (pts: [number, number][], w = 2, closed = false) => ({ pts: curve(pts.map(([X, Y]) => N(X, Y)), 2, closed), w });
  const toN = (q: P2): [number, number] => [(1 - (q.x - c.x) / A) / 2, (1 - (q.z - c.z) / B) / 2];
  const foot = [
    // the loop round the whole lake, 4.5 m off its shore (its own shape, smoothed): never on the water (user
    // 2026-12-22: walkers on the lake looked wrong); it runs over the bridge's ramp ends, not over the bridge
    { pts: curve(lakes(4.5)[0].filter((_, i) => i % 4 === 0), 2, true), w: 2 },
    // north access (the street that comes in from the coast) down to the plaza, wavy
    P([[0.5, 0.005], [0.485, 0.14], [0.515, 0.27], [0.5, 0.385]], 2.2),
    // south access up across the way to the plaza (and the kiosk's pad)
    P([[0.5, 0.995], [0.515, 0.88], [0.5, 0.79], [0.5, 0.7], [0.5, 0.615]], 2.2),
    // plaza → lake (to the bridge's south end)
    P([[0.44, 0.43], [0.4, 0.4], [0.36, 0.45], [0.3, 0.47], toN({ x: deck.a.x - 2, z: deck.a.z - 1 })], 1.8),
    // lake → playground, across the way
    P([toN({ x: L1.c.x - 6, z: L1.c.z - L1.b - 5 }), [0.16, 0.5], [0.13, 0.6], [0.14, 0.69], [0.17, 0.66]], 1.8),
    // the playground's loop
    P([[0.21, 0.645], [0.29, 0.69], [0.31, 0.8], [0.25, 0.91], [0.14, 0.92], [0.1, 0.8], [0.13, 0.68]], 1.8, true),
    // plaza → el Paseo de las Jacarandas, and the paseo's sinuous loop through the grove
    P([[0.56, 0.43], [0.61, 0.38], [0.64, 0.3], [0.67, 0.22]], 1.8),
    P([[0.67, 0.22], [0.72, 0.13], [0.8, 0.12], [0.87, 0.18], [0.92, 0.27], [0.88, 0.36], [0.8, 0.4], [0.73, 0.36], [0.7, 0.28], [0.67, 0.22]], 2.2, true),
    // jacarandas → picnic, across the way
    P([[0.88, 0.36], [0.9, 0.43], [0.92, 0.56], [0.88, 0.66], [0.84, 0.7]], 1.8),
    // the picnic's loop (open grass inside), touching the way at its north
    P([[0.7, 0.68], [0.8, 0.66], [0.89, 0.7], [0.93, 0.82], [0.86, 0.92], [0.74, 0.93], [0.66, 0.86], [0.66, 0.75]], 1.8, true),
  ];
  const footDist = (x: number, z: number) => {
    let d = Infinity;
    for (const f of foot) d = Math.min(d, polyD({ x, z }, f.pts) - f.w / 2);
    return d;
  };
  const inPlay = (x: number, z: number, m = 0) => Math.hypot((x - playC.x) / (17 + m), (z - playC.z) / (11.5 + m)) < 1.1;

  // ---- trees (brief §10): groups of 3–5, denser toward the ring, thin by the way, none on the entries, the pads, the
  // plaza, the play sand or the picnic's open middle; the grove of jacarandas both sides of its paseo ----
  const r = rng(4242);
  const trees: ParkTree[] = [];
  const entries = [way[0], way[way.length - 1]];
  const clear = (x: number, z: number) =>
    inside(x, z, inset0 + 5.5) && wayDist(x, z) > wayHW + 5 && footDist(x, z) > 2.2 && sd(x, z) > 4.5 && !inPlaza(x, z, 4) && !inPlay(x, z, 3) &&
    Math.hypot(x - picnic.c.x, z - picnic.c.z) > 15 && !onPad(x, z, 5) && entries.every((e) => Math.hypot(e.x - x, e.z - z) > 26) &&
    Math.hypot(x - cart.x, z - cart.z) > 6 && !(Math.abs(x - neckX) < 7 && z > deck.a.z - 8 && z < deck.b.z + 8) && trees.every((t) => Math.hypot(t.x - x, t.z - z) > 4.2);
  const size = () => { const u = r(); return u < 0.2 ? 3.3 + r() * 0.6 : u < 0.7 ? 4.4 + r() * 1.1 : 6.2 + r() * 1.3; };
  // the grove: along the paseo's loop every ~10 m, alternating sides, 1–3 trees 5–9 m off it
  const paseo = foot[8].pts;
  let side = 1, run = 0;
  for (let i = 1; i < paseo.length && trees.filter((t) => t.color !== PARK_GREEN).length < 22; i++) {
    run += Math.hypot(paseo[i].x - paseo[i - 1].x, paseo[i].z - paseo[i - 1].z);
    if (run < 9) continue;
    run = 0;
    side = -side as 1 | -1;
    const a = paseo[i - 1], b = paseo[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
    const k = 1 + Math.floor(r() * 3);
    for (let j = 0; j < k; j++) {
      const o = 5 + r() * 4 + j * 3.2, x = b.x + nx * side * o + (r() - 0.5) * 3, z = b.z + nz * side * o + (r() - 0.5) * 3;
      if (clear(x, z)) trees.push({ x, z, h: size(), color: JACA_LEAVES[Math.floor(r() * JACA_LEAVES.length)] });
    }
  }
  // green groups: cluster centres on a jittered 17 m grid, kept by how near the ring they are (dense edges, open middle)
  const centres: { x: number; z: number; w: number }[] = [];
  for (let gx = -A; gx <= A; gx += 14)
    for (let gz = -B; gz <= B; gz += 14) {
      const x = c.x + gx + (r() - 0.5) * 9, z = c.z + gz + (r() - 0.5) * 9;
      if (!inside(x, z, inset0 + 6)) continue;
      const edge = 1 - Math.max(Math.abs(x - c.x) / A, Math.abs(z - c.z) / B); // 0 at the edge → 1 in the middle
      const grove = (x - c.x) / A < -0.25 && (z - c.z) / B > 0.15; // (the jacaranda corner has its own)
      if (grove) continue;
      centres.push({ x, z, w: (1 - edge) * 1.6 + r() * 0.6 - (wayDist(x, z) < 16 ? 0.7 : 0) });
    }
  centres.sort((a, b) => b.w - a.w);
  let greens = 0;
  for (const ce of centres) {
    if (greens >= 90) break;
    const k = 3 + Math.floor(r() * 3);
    for (let j = 0; j < k && greens < 90; j++) {
      const a = r() * Math.PI * 2, o = j === 0 ? 0 : 3.8 + r() * 3, x = ce.x + Math.cos(a) * o, z = ce.z + Math.sin(a) * o;
      if (clear(x, z)) trees.push({ x, z, h: size(), color: PARK_GREEN }), greens++;
    }
  }
  // shade: two at the playground's edge, three round the picnic (one big, someone reads under it), two by the plaza
  const shade = (x: number, z: number, h: number, color = PARK_GREEN) => { if (wayDist(x, z) > wayHW + 4 && sd(x, z) > 4) trees.push({ x, z, h, color }); };
  shade(playC.x + 15, playC.z + 9, 5.6), shade(playC.x - 18, playC.z - 4, 6, JACA_LEAVES[4]);
  shade(picnic.c.x + 17, picnic.c.z + 4, 7), shade(picnic.c.x - 15, picnic.c.z - 8, 5.2), shade(picnic.c.x - 3, picnic.c.z - 16, 4.6, JACA_LEAVES[0]);
  shade(kiosk.x + half + 7, kiosk.z + half - 2, 6.4, JACA_LEAVES[1]), shade(kiosk.x - half - 7, kiosk.z - half + 3, 6.8, JACA_LEAVES[0]);
  // the empty lawns get small tabachín groups (el Parque de la Loma's trees): any clear spot with no tree within 17 m
  // seeds 2–4, spots taken in shuffled order (own seed, so the layout above keeps its draws)
  const rt = rng(4343);
  const spots: P2[] = [];
  for (let gx = -A; gx <= A; gx += 10)
    for (let gz = -B; gz <= B; gz += 10) spots.push({ x: c.x + gx + (rt() - 0.5) * 6, z: c.z + gz + (rt() - 0.5) * 6 });
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(rt() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
  let tabas = 0;
  for (const { x: x0, z: z0 } of spots) {
    if (tabas >= 50) break;
    if (!clear(x0, z0) || trees.some((t) => Math.hypot(t.x - x0, t.z - z0) < 15)) continue;
    for (let j = 0, k = 2 + Math.floor(rt() * 3); j < k && tabas < 50; j++) {
      const a = rt() * Math.PI * 2, o = j === 0 ? 0 : 4.4 + rt() * 2.5, x = x0 + Math.cos(a) * o, z = z0 + Math.sin(a) * o;
      const u = rt(), h = u < 0.3 ? 3.4 + rt() * 0.6 : 4.4 + rt() * 1.4;
      if (clear(x, z)) trees.push({ x, z, h, color: TABA_LEAVES[Math.floor(rt() * TABA_LEAVES.length)] }), tabas++;
    }
  }

  // ---- dress and props ----
  const dress: ParkPiece[] = [];
  const props: Park['props'] = [];
  const solids: Park['solids'] = [];
  const free = (x: number, z: number, m: number) => wayDist(x, z) > wayHW + 1.5 + m && sd(x, z) > m && !inPlaza(x, z, -1) && !onPad(x, z, m) && footDist(x, z) > 0.4 &&
    !(Math.abs(x - neckX) < deck.hw + 2 && z > deck.a.z - 3 && z < deck.b.z + 3);
  const face = (from: P2, to: P2) => Math.atan2(to.x - from.x, to.z - from.z);
  // the plaza: six benches facing the kiosk, four lanterns at the cut corners' inner ends, four planters on the corners
  for (const [sx, sz] of [[1, 0], [-1, 0], [0.55, 1], [-0.55, 1], [0.55, -1], [-0.55, -1]] as const) {
    const q = { x: kiosk.x + sx * (half - 2.2) * (sz === 0 ? 1 : 1), z: kiosk.z + sz * (half - 2.2) };
    if (sz === 0) q.z += 3.5;
    props.push({ kind: 'bench', ...q, yaw: face(q, kiosk) });
  }
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
    const q = { x: kiosk.x + sx * (half - cut / 2 - 1.2), z: kiosk.z + sz * (half - cut / 2 - 1.2) };
    dress.push({ kind: 'planter', ...q, yaw: Math.PI / 4 });
    solids.push({ ...q, w: 3, d: 3, h: 0.9, yaw: Math.PI / 4 });
    const l = { x: kiosk.x + sx * (half - 1), z: kiosk.z + sz * (half - cut - 1.5) };
    props.push({ kind: 'lamp', ...l, yaw: 0, lantern: true });
  }
  // along the footpaths: a lamp every ~34 m (dark classic posts), a bench every ~30 m facing out (to the trees, the
  // water), a bin by every third bench
  let benches = 0, bins = 0, lamps = 0;
  foot.forEach((f, fi) => {
    along(f.pts, 34, (q, n, _t, k) => {
      const s = k % 2 ? 1 : -1, x = q.x + n.x * s * (f.w / 2 + 0.7), z = q.z + n.z * s * (f.w / 2 + 0.7);
      if (lamps < 12 && free(x, z, 2.5) && !inPlay(x, z) && !props.some((p) => Math.hypot(p.x - x, p.z - z) < 8)) props.push({ kind: 'lamp', x, z, yaw: 0 }), lamps++;
    }, 10 + fi * 3);
    along(f.pts, 30, (q, n, t, k) => {
      const s = (k + fi) % 2 ? 1 : -1, x = q.x + n.x * s * (f.w / 2 + 1.1), z = q.z + n.z * s * (f.w / 2 + 1.1);
      if (benches >= 9 || !free(x, z, 1.5) || inPlay(x, z) || props.some((p) => Math.hypot(p.x - x, p.z - z) < 5) || trees.some((tr) => Math.hypot(tr.x - x, tr.z - z) < 2.6)) return;
      props.push({ kind: 'bench', x, z, yaw: Math.atan2(n.x * s, n.z * s) });
      benches++;
      if (benches % 2 === 0 && bins < 7) props.push({ kind: 'bin', x: x + t.x * 1.8, z: z + t.z * 1.8, yaw: 0 }), bins++;
    }, 16 + fi * 5);
  });
  // the playground: the slide tower, the swings, the sandbox, a seesaw, a ball; two benches and a bin for the parents
  const pyaw = 0.25;
  const pl = (lx: number, lz: number) => ({ x: playC.x + lx * Math.cos(pyaw) + lz * Math.sin(pyaw), z: playC.z - lx * Math.sin(pyaw) + lz * Math.cos(pyaw) });
  const tower = pl(7, 1), swings = pl(-6, 2.5), sand = pl(1, -5.5), seesaw = pl(-8, -5), ball = pl(2.5, 4);
  dress.push({ kind: 'slide', ...tower, yaw: pyaw }, { kind: 'swings', ...swings, yaw: pyaw }, { kind: 'sandbox', ...sand, yaw: pyaw + 0.1 }, { kind: 'seesaw', ...seesaw, yaw: pyaw + 0.6 }, { kind: 'ball', ...ball, yaw: 0 });
  solids.push({ ...tower, w: 2.6, d: 2.6, h: 3.2, yaw: pyaw }, { ...pl(-6 - 2.6, 2.5), w: 0.6, d: 2.2, h: 2.6, yaw: pyaw }, { ...pl(-6 + 2.6, 2.5), w: 0.6, d: 2.2, h: 2.6, yaw: pyaw }, { ...seesaw, w: 3.6, d: 0.6, h: 0.8, yaw: pyaw + 0.6 });
  for (const [lx, lz] of [[-2, 12.6], [12, 9.4]] as const) {
    const q = pl(lx, lz);
    props.push({ kind: 'bench', ...q, yaw: face(q, playC) });
  }
  props.push({ kind: 'bin', ...pl(-14, 6.5), yaw: 0 });
  // el Picnic: three tables, three cloths on the grass (one with a basket, a bottle, fruit), a frisbee, a sleeping dog
  const pc = picnic.c;
  const pq = (lx: number, lz: number) => ({ x: pc.x + lx, z: pc.z + lz });
  for (const [lx, lz, yw] of [[-8, 5, 0.3], [6, 7, -0.2], [9, -6, 0.9]] as const) {
    const q = pq(lx, lz);
    dress.push({ kind: 'picnicTable', ...q, yaw: yw });
    solids.push({ ...q, w: 2.4, d: 2.0, h: 0.85, yaw: yw });
  }
  dress.push({ kind: 'cloth', ...pq(-3, -4), yaw: 0.4, v: 0 }, { kind: 'cloth', ...pq(-11, -5), yaw: -0.3, v: 1 }, { kind: 'cloth', ...pq(2, 1), yaw: 1.2, v: 0, s: 0.8 });
  dress.push({ kind: 'frisbee', ...pq(-6, 1.5), yaw: 0 }, { kind: 'dog', ...pq(-1.2, -6.2), yaw: 2.2 });
  // the ice-cream cart (its vendor and cooler are part of it), solid
  dress.push({ kind: 'icecream', x: cart.x, z: cart.z, yaw: cart.yaw });
  solids.push({ x: cart.x, z: cart.z, w: 2.8, d: 1.6, h: 1.4, yaw: cart.yaw });
  props.push({ kind: 'bench', x: cart.x + 4.5, z: cart.z + 2, yaw: face({ x: cart.x + 4.5, z: cart.z + 2 }, cart) });
  props.push({ kind: 'bin', x: cart.x - 3, z: cart.z - 1.4, yaw: 0 });
  // the lake: its landing (with a bench on it, drawn), the bridge; reeds and lilies; two benches facing the water
  dress.push({ kind: 'landing', ...landing });
  for (const a of [0.4, 1.3, 2.9, 3.9, 4.6, 5.5]) {
    for (const e of [L1, L2]) {
      let o = 0;
      const dx = Math.cos(a + (e === L2 ? 0.7 : 0)), dz = Math.sin(a + (e === L2 ? 0.7 : 0));
      while (sd(e.c.x + dx * o, e.c.z + dz * o) < -0.6) o += 0.25;
      dress.push({ kind: 'reeds', x: e.c.x + dx * o, z: e.c.z + dz * o, yaw: a });
    }
  }
  for (let i = 0; i < 14; i++) {
    const e = i % 2 ? L1 : L2, a = r() * Math.PI * 2, o = 0.35 + r() * 0.45;
    const x = e.c.x + Math.cos(a) * e.a * o, z = e.c.z + Math.sin(a) * e.b * o;
    if (sd(x, z) < -1.5) dress.push({ kind: 'lily', x, z, yaw: r() * 6.28, s: 0.7 + r() * 0.6 });
  }
  for (const a of [-1.2, -2.0]) {
    const e = a < -1.6 ? L1 : L2, x = e.c.x + Math.cos(a) * (e.a + 2.6), z = e.c.z + Math.sin(a) * (e.b + 2.6);
    if (free(x, z, 1)) props.push({ kind: 'bench', x, z, yaw: face({ x, z }, e.c) });
  }
  // shrubs (low, along the way's edges between it and the play sand, by the plaza's entrances, at tree feet), flower
  // beds (pink and coral, under the jacarandas and by benches), rocks (in twos and threes near the water and the
  // groves), petals under the jacarandas
  let shrubs = 0, beds = 0, rocks = 0;
  along(way, 7, (q, n, _t, k) => {
    for (const s of [1, -1]) {
      const x = q.x + n.x * s * (wayHW + 5 + (k % 3)), z = q.z + n.z * s * (wayHW + 5 + (k % 3));
      const nearPlay = inPlay(x, z, 9), nearPlaza = inPlaza(x, z, 9);
      if (shrubs < 32 && (nearPlay || (nearPlaza && k % 2 === 0) || r() < 0.12) && free(x, z, 2) && !inPlay(x, z, 1) && trees.every((t) => Math.hypot(t.x - x, t.z - z) > 2.5)) dress.push({ kind: 'shrub', x, z, yaw: r() * 6.28, s: 0.8 + r() * 0.5 }), shrubs++;
    }
  });
  for (const t of trees) {
    const jac = t.color !== PARK_GREEN;
    if (jac) dress.push({ kind: 'petals', x: t.x + (r() - 0.5) * 2, z: t.z + (r() - 0.5) * 2, yaw: r() * 6.28, s: t.h / 5, v: t.color });
    const a = r() * 6.28, x = t.x + Math.cos(a) * 2.2, z = t.z + Math.sin(a) * 2.2;
    if (!free(x, z, 1.2) || inPlay(x, z, 1)) continue;
    if (jac && beds < 22 && r() < 0.75) dress.push({ kind: 'flowers', x, z, yaw: a, v: beds++ });
    else if (!jac && shrubs < 32 && r() < 0.3) dress.push({ kind: 'shrub', x, z, yaw: a, s: 0.7 + r() * 0.4 }), shrubs++;
    else if (rocks < 26 && r() < 0.16) dress.push({ kind: 'rock', x, z, yaw: a, s: 0.6 + r() * 0.6 }), rocks++;
  }
  for (const pr of props) {
    if (pr.kind !== 'bench' || beds >= 24) continue;
    const x = pr.x - Math.sin(pr.yaw) * 1.2 + Math.cos(pr.yaw) * 1.6, z = pr.z - Math.cos(pr.yaw) * 1.2 - Math.sin(pr.yaw) * 1.6;
    if (free(x, z, 0.5) && !inPlaza(x, z, 1)) dress.push({ kind: 'flowers', x, z, yaw: pr.yaw, v: beds++ });
  }
  for (let i = 0; rocks < 26 && i < 60; i++) {
    const e = i % 2 ? L1 : L2, a = r() * Math.PI * 2, x = e.c.x + Math.cos(a) * (e.a + 3 + r() * 3), z = e.c.z + Math.sin(a) * (e.b + 3 + r() * 3);
    if (free(x, z, 1) && footDist(x, z) > 1.2 && sd(x, z) > 2.2) {
      const k = 1 + Math.floor(r() * 3);
      for (let j = 0; j < k && rocks < 26; j++) dress.push({ kind: 'rock', x: x + (r() - 0.5) * 1.6, z: z + (r() - 0.5) * 1.6, yaw: r() * 6.28, s: 0.5 + r() * 0.7 }), rocks++;
    }
  }

  const shore = lake(0), mid = lakes(-1.1), deep = lakes(-3.6);
  const onGrass = (x: number, z: number) => inside(x, z, ringW / 2 + 0.5) && wayDist(x, z) > wayHW + 0.5 && !inPlaza(x, z) && !onPad(x, z, 0) && !inPlay(x, z);
  return {
    c, A, B, ringW, inside, way, wayHW, wayAt, wayWidth, wayIn: W.wayIn, onWay, wayDist, foot,
    lake: {
      sd, shore, mid, deep, rail: lake(1.3), stones: lake(0.35), bridge, deck, landing,
      swims: [{ c: L1.c, a: L1.a * 0.5, b: L1.b * 0.45 }, { c: L2.c, a: L2.a * 0.5, b: L2.b * 0.45 }],
    },
    plaza: { c: kiosk, half, cut, outline: plazaOutline }, kiosk, kioskSize: { w: 12, h: 5.2 }, play, picnic, cart, pads, trees, dress, props, solids, onGrass,
  };
}

/** The lake bridge's deck height over the straight ground line between its ends, at t (0 → 1 from `a` to `b`): flat
 *  at the ends (it meets the grass with no lip), a smooth arch `rise` high mid-span (~7° at its steepest). */
export function bridgeLift(t: number, rise: number): number {
  return 0.03 + rise * Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) ** 2;
}

/** Tabachín (flamboyant) leaf colours: el Parque de la Loma's grove, its answer to the jacarandas. */
export const TABA_LEAVES = [0xf0643c, 0xf0643c, 0xf47a3a, 0xf47a3a, 0xe8553c, 0xf89a4a];

/** el Parque de la Loma (2026-12-22, user: "lo mismo pero pequeño, sin lago", after el Parque de las Jacarandas): the
 *  wooded top of los Residenciales' loma inside its elliptic ring (centre-line half sizes ringA × ringB). el paseo de
 *  la Loma crosses it from the ring's west side (no street meets the ring there) to its east-south-east, between
 *  the two streets there, passing south of la Plaza del Kiosco; los Columpios south-west of the way, el puesto de
 *  elotes and a picnic table east of the plaza, a grove of tabachines north-west, tree groups and open lawn round
 *  the rest. Three places on the way. Same picture coordinates as makePark (X west → east, Y north → south). */
export function makeLomaPark(c: P2, ringA: number, ringB: number, ringW: number): Park {
  const inset0 = ringW / 2 + 2, A = ringA - inset0, B = ringB - inset0;
  const inside = (x: number, z: number, inset = 0) => {
    const a = ringA - inset, b = ringB - inset;
    return a > 0 && b > 0 && ((x - c.x) / a) ** 2 + ((z - c.z) / b) ** 2 < 1;
  };
  const N = (X: number, Y: number): P2 => ({ x: c.x + A * (1 - 2 * X), z: c.z + B * (1 - 2 * Y) });
  /** a point on the ring's centre line (the ring road is `ellipse` in level.ts: x by cos, z by sin) */
  const R = (t: number): P2 => ({ x: c.x + Math.cos(t) * ringA, z: c.z + Math.sin(t) * ringB });

  // ---- el paseo de la Loma ----
  const W = wayKit(inside, ringW, [R(0), N(0.1, 0.52), N(0.27, 0.62), N(0.47, 0.7), N(0.68, 0.72), N(0.86, 0.7), R(Math.PI + 0.35)], 3.5);
  const { way, wayHW, wayDist, wayAt, pad } = W;

  // ---- la Plaza del Kiosco, los Columpios, el puesto de elotes, the picnic table ----
  const kiosk = N(0.5, 0.4), half = 11, cut = 4, { outline: plazaOutline, inPlaza } = plazaShape(kiosk, half, cut);
  const playC = N(0.24, 0.78), PRX = 8, PRZ = 6;
  const play = { c: playC, outline: Array.from({ length: 30 }, (_, i) => {
    const a = (i / 30) * Math.PI * 2, r = 1 + 0.07 * Math.sin(a * 3 + 2) + 0.04 * Math.sin(a * 5);
    return { x: playC.x + Math.cos(a) * PRX * r, z: playC.z + Math.sin(a) * PRZ * r };
  }) };
  play.outline.push({ ...play.outline[0] });
  const inPlay = (x: number, z: number, m = 0) => Math.hypot((x - playC.x) / (PRX + m), (z - playC.z) / (PRZ + m)) < 1.1;
  const cart = { ...N(0.8, 0.56), yaw: 0 };
  const table = N(0.7, 0.47);

  const pads: ParkPad[] = [
    pad('los Columpios', N(0.22, 0.58), playC),
    pad('el Kiosco de la Loma', { x: kiosk.x, z: c.z - B }, kiosk),
    pad('los Elotes', N(0.8, 0.71), cart),
  ];
  cart.yaw = Math.atan2(pads[2].at.x - cart.x, pads[2].at.z - cart.z);
  const { wayWidth, onWay, onPad } = W.withPads(pads);

  // ---- footpaths: the two ways in from the streets that meet the ring north and south, the grove's loop, the
  // playground's loop, the plaza to los Columpios and to the lawn and the elotes ----
  const P = (pts: [number, number][], w = 2, closed = false) => ({ pts: curve(pts.map(([X, Y]) => N(X, Y)), 2, closed), w });
  const foot = [
    P([[0.4, 0.02], [0.43, 0.12], [0.47, 0.2], [0.48, 0.28]], 2.2),
    P([[0.35, 0.97], [0.4, 0.88], [0.45, 0.76], [0.48, 0.64], [0.49, 0.52]], 2.2),
    P([[0.42, 0.3], [0.34, 0.19], [0.22, 0.16], [0.13, 0.26], [0.14, 0.4], [0.24, 0.45], [0.34, 0.41], [0.42, 0.3]], 2, true),
    P([[0.24, 0.685], [0.33, 0.72], [0.345, 0.8], [0.29, 0.875], [0.19, 0.875], [0.135, 0.8], [0.16, 0.72]], 1.6, true),
    P([[0.42, 0.48], [0.36, 0.55], [0.3, 0.63], [0.26, 0.685]], 1.8),
    P([[0.59, 0.36], [0.67, 0.3], [0.78, 0.29], [0.87, 0.37], [0.88, 0.48], [0.85, 0.55]], 1.8),
  ];
  const footDist = (x: number, z: number) => {
    let d = Infinity;
    for (const f of foot) d = Math.min(d, polyD({ x, z }, f.pts) - f.w / 2);
    return d;
  };

  // ---- trees: the tabachines both sides of the grove's loop, green groups round the rest (denser toward the ring),
  // none on the ways in, the pads, the plaza, the play sand, by the cart or the table ----
  const r = rng(1110);
  const trees: ParkTree[] = [];
  const entries = [way[0], way[way.length - 1]];
  const clear = (x: number, z: number) =>
    inside(x, z, inset0 + 4.5) && wayDist(x, z) > wayHW + 4.5 && footDist(x, z) > 2.2 && !inPlaza(x, z, 3.5) && !inPlay(x, z, 3) && !onPad(x, z, 4) &&
    entries.every((e) => Math.hypot(e.x - x, e.z - z) > 22) && Math.hypot(x - cart.x, z - cart.z) > 6 && Math.hypot(x - table.x, z - table.z) > 5 &&
    trees.every((t) => Math.hypot(t.x - x, t.z - z) > 4.2);
  const size = () => { const u = r(); return u < 0.25 ? 3.3 + r() * 0.6 : u < 0.75 ? 4.3 + r() * 1.1 : 5.8 + r() * 1.2; };
  const grove = foot[2].pts;
  let side = 1, run = 0;
  for (let i = 1; i < grove.length; i++) {
    run += Math.hypot(grove[i].x - grove[i - 1].x, grove[i].z - grove[i - 1].z);
    if (run < 8) continue;
    run = 0;
    side = -side;
    const a = grove[i - 1], b = grove[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
    for (let j = 0, k = 1 + Math.floor(r() * 2); j < k; j++) {
      const o = 4.5 + r() * 3 + j * 3.2, x = b.x + nx * side * o + (r() - 0.5) * 2, z = b.z + nz * side * o + (r() - 0.5) * 2;
      if (clear(x, z)) trees.push({ x, z, h: size(), color: TABA_LEAVES[Math.floor(r() * TABA_LEAVES.length)] });
    }
  }
  const centres: { x: number; z: number; w: number }[] = [];
  for (let gx = -A; gx <= A; gx += 13)
    for (let gz = -B; gz <= B; gz += 13) {
      const x = c.x + gx + (r() - 0.5) * 8, z = c.z + gz + (r() - 0.5) * 8;
      if (!inside(x, z, inset0 + 5) || ((x - c.x) / A > 0.2 && (z - c.z) / B > 0.1)) continue; // (the grove's corner has its own)
      const edge = Math.hypot((x - c.x) / A, (z - c.z) / B);
      centres.push({ x, z, w: edge * 1.6 + r() * 0.6 - (wayDist(x, z) < 12 ? 0.7 : 0) });
    }
  centres.sort((a, b) => b.w - a.w);
  let greens = 0;
  for (const ce of centres) {
    if (greens >= 26) break;
    for (let j = 0, k = 2 + Math.floor(r() * 3); j < k && greens < 26; j++) {
      const a = r() * Math.PI * 2, o = j === 0 ? 0 : 3.8 + r() * 2.5, x = ce.x + Math.cos(a) * o, z = ce.z + Math.sin(a) * o;
      if (clear(x, z)) trees.push({ x, z, h: size(), color: PARK_GREEN }), greens++;
    }
  }
  // shade: one over the play sand's edge, one by the picnic table, one by the plaza
  const shade = (x: number, z: number, h: number, color = PARK_GREEN) => { if (wayDist(x, z) > wayHW + 4 && footDist(x, z) > 1.5) trees.push({ x, z, h, color }); };
  shade(playC.x - PRX - 3, playC.z + 3, 5.4), shade(table.x - 4, table.z + 3.5, 6.2), shade(kiosk.x + half + 5, kiosk.z - half + 3, 6, TABA_LEAVES[0]);

  // ---- dress and props ----
  const dress: ParkPiece[] = [];
  const props: Park['props'] = [];
  const solids: Park['solids'] = [];
  const free = (x: number, z: number, m: number) => wayDist(x, z) > wayHW + 1.5 + m && !inPlaza(x, z, -1) && !onPad(x, z, m) && footDist(x, z) > 0.4 && inside(x, z, inset0 + 1);
  const face = (from: P2, to: P2) => Math.atan2(to.x - from.x, to.z - from.z);
  // the plaza: four benches facing the kiosk, four lanterns, four planters on the cut corners
  for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const q = { x: kiosk.x + sx * (half - 2) + (sz ? 3 : 0), z: kiosk.z + sz * (half - 2) + (sx ? 3 : 0) };
    props.push({ kind: 'bench', ...q, yaw: face(q, kiosk) });
  }
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
    const q = { x: kiosk.x + sx * (half - cut / 2 - 1.2), z: kiosk.z + sz * (half - cut / 2 - 1.2) };
    dress.push({ kind: 'planter', ...q, yaw: Math.PI / 4 });
    solids.push({ ...q, w: 3, d: 3, h: 0.9, yaw: Math.PI / 4 });
    props.push({ kind: 'lamp', x: kiosk.x + sx * (half - 1), z: kiosk.z + sz * (half - cut - 1.5), yaw: 0, lantern: true });
  }
  // along the footpaths: a lamp every ~30 m, a bench every ~26 m facing out, a bin by every other bench
  let benches = 0, bins = 0, lamps = 0;
  foot.forEach((f, fi) => {
    along(f.pts, 30, (q, n, _t, k) => {
      const s = k % 2 ? 1 : -1, x = q.x + n.x * s * (f.w / 2 + 0.7), z = q.z + n.z * s * (f.w / 2 + 0.7);
      if (lamps < 6 && free(x, z, 2.5) && !inPlay(x, z) && !props.some((p) => Math.hypot(p.x - x, p.z - z) < 8)) props.push({ kind: 'lamp', x, z, yaw: 0 }), lamps++;
    }, 8 + fi * 3);
    along(f.pts, 26, (q, n, t, k) => {
      const s = (k + fi) % 2 ? 1 : -1, x = q.x + n.x * s * (f.w / 2 + 1.1), z = q.z + n.z * s * (f.w / 2 + 1.1);
      if (benches >= 6 || !free(x, z, 1.5) || inPlay(x, z) || props.some((p) => Math.hypot(p.x - x, p.z - z) < 5) || trees.some((tr) => Math.hypot(tr.x - x, tr.z - z) < 2.6)) return;
      props.push({ kind: 'bench', x, z, yaw: Math.atan2(n.x * s, n.z * s) });
      benches++;
      if (benches % 2 === 0 && bins < 3) props.push({ kind: 'bin', x: x + t.x * 1.8, z: z + t.z * 1.8, yaw: 0 }), bins++;
    }, 12 + fi * 4);
  });
  // los Columpios: the slide tower, the swings, the sandbox, a ball; a bench for the parents
  const pyaw = -0.2;
  const pl = (lx: number, lz: number) => ({ x: playC.x + lx * Math.cos(pyaw) + lz * Math.sin(pyaw), z: playC.z - lx * Math.sin(pyaw) + lz * Math.cos(pyaw) });
  const tower = pl(-2.5, 1), swings = pl(3.4, 1.2), sand = pl(-0.5, -3), ball = pl(1, 3.2);
  dress.push({ kind: 'slide', ...tower, yaw: pyaw + Math.PI }, { kind: 'swings', ...swings, yaw: pyaw }, { kind: 'sandbox', ...sand, yaw: pyaw + 0.1 }, { kind: 'ball', ...ball, yaw: 0 });
  solids.push({ ...tower, w: 2.6, d: 2.6, h: 3.2, yaw: pyaw }, { ...pl(3.4 - 2.6, 1.2), w: 0.6, d: 2.2, h: 2.6, yaw: pyaw }, { ...pl(3.4 + 2.6, 1.2), w: 0.6, d: 2.2, h: 2.6, yaw: pyaw });
  { const q = pl(-1, 8.6); props.push({ kind: 'bench', ...q, yaw: face(q, playC) }); }
  props.push({ kind: 'bin', ...pl(9.5, -2), yaw: 0 });
  // el puesto de elotes (the ice-cream cart in its elote colours, its vendor and pot part of it), solid; a picnic table
  // and a cloth on the lawn by it
  dress.push({ kind: 'icecream', x: cart.x, z: cart.z, yaw: cart.yaw, v: 1 });
  solids.push({ x: cart.x, z: cart.z, w: 2.8, d: 1.6, h: 1.4, yaw: cart.yaw });
  props.push({ kind: 'bin', x: cart.x - 3, z: cart.z - 1.4, yaw: 0 });
  dress.push({ kind: 'picnicTable', ...table, yaw: 0.5 }, { kind: 'cloth', ...N(0.8, 0.43), yaw: -0.4, v: 1, s: 0.8 });
  solids.push({ ...table, w: 2.4, d: 2.0, h: 0.85, yaw: 0.5 });
  // shrubs along the way (thicker by the play sand and the plaza), flower beds and petals under the tabachines, a few
  // shrubs and rocks at the green trees' feet
  let shrubs = 0, beds = 0, rocks = 0;
  along(way, 7, (q, n, _t, k) => {
    for (const s of [1, -1]) {
      const x = q.x + n.x * s * (wayHW + 4.5 + (k % 3)), z = q.z + n.z * s * (wayHW + 4.5 + (k % 3));
      if (shrubs < 16 && (inPlay(x, z, 8) || (inPlaza(x, z, 8) && k % 2 === 0) || r() < 0.14) && free(x, z, 2) && !inPlay(x, z, 1) && trees.every((t) => Math.hypot(t.x - x, t.z - z) > 2.5)) dress.push({ kind: 'shrub', x, z, yaw: r() * 6.28, s: 0.8 + r() * 0.5 }), shrubs++;
    }
  });
  for (const t of trees) {
    const taba = t.color !== PARK_GREEN;
    if (taba) dress.push({ kind: 'petals', x: t.x + (r() - 0.5) * 2, z: t.z + (r() - 0.5) * 2, yaw: r() * 6.28, s: t.h / 5, v: t.color });
    const a = r() * 6.28, x = t.x + Math.cos(a) * 2.2, z = t.z + Math.sin(a) * 2.2;
    if (!free(x, z, 1.2) || inPlay(x, z, 1)) continue;
    if (taba && beds < 10 && r() < 0.7) dress.push({ kind: 'flowers', x, z, yaw: a, v: beds++ });
    else if (!taba && shrubs < 16 && r() < 0.3) dress.push({ kind: 'shrub', x, z, yaw: a, s: 0.7 + r() * 0.4 }), shrubs++;
    else if (rocks < 8 && r() < 0.2) dress.push({ kind: 'rock', x, z, yaw: a, s: 0.6 + r() * 0.6 }), rocks++;
  }

  const onGrass = (x: number, z: number) => inside(x, z, ringW / 2 + 0.5) && wayDist(x, z) > wayHW + 0.5 && !inPlaza(x, z) && !onPad(x, z, 0) && !inPlay(x, z);
  return {
    c, A, B, ringW, inside, way, wayHW, wayAt, wayWidth, wayIn: W.wayIn, onWay, wayDist, foot,
    plaza: { c: kiosk, half, cut, outline: plazaOutline }, kiosk, kioskSize: { w: 9, h: 4.6 }, play, pads, trees, dress, props, solids, onGrass,
  };
}
