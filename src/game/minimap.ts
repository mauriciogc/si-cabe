// GPS minimap (bottom right): the map turns with the van (heading up), the way to the current stop drawn over the streets.
// The whole map is painted once into an offscreen canvas; each frame only crops/rotates it and draws the live bits.
import { MAP_HALF, ROADS, BLOCKS, MASSES, SPOTS, landDist, route, type P2, type ZoneRect } from '../sim/level.ts';

const S = 0.75; // offscreen pixels per metre
const SIZE = 210; // drawing units across (the canvas follows its CSS size, ui.css: 16rem)
const VIEW_R = 170; // metres from the centre to the edge at rest
const VIEW_R_FAST = 260; // ... at full speed
const GPS_WAY_MAX = 200; // metres along the streets under which the GPS draws the way

export interface MapInfo {
  /** where the GPS line goes (null: nothing to guide to) */
  target: P2 | null;
  /** where the dot goes: the customer's curb / the drop-off zone itself (the target is the street point in front,
   *  which off the streets (el Estadio's grounds, beaches, piers) can be up to 100 m from the place) */
  mark: P2 | null;
  /** drop-off zone to highlight */
  zone: ZoneRect | null;
  color: string;
  /** customers waiting while choosing */
  offers: { x: number; z: number; color: string }[];
}

export class Minimap {
  readonly el: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private base: HTMLCanvasElement;
  private dpr = Math.min(2, devicePixelRatio || 1);
  private way: P2[] = [];
  private wayT = 0;
  private wayKey = '';
  private viewR = VIEW_R;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('canvas');
    this.el.className = 'minimap';
    this.el.width = this.el.height = SIZE * this.dpr;
    parent.appendChild(this.el);
    this.ctx = this.el.getContext('2d')!;
    this.base = paintBase();
  }

  update(dt: number, car: { x: number; z: number; yaw: number; speed: number }, info: MapInfo): void {
    // (sharp at any screen size: the canvas takes its on-screen size in device pixels)
    const px0 = Math.round(this.el.clientWidth * Math.min(2, devicePixelRatio || 1));
    if (px0 > 0 && this.el.width !== px0) {
      this.el.width = this.el.height = px0;
      this.dpr = px0 / SIZE;
    }
    // the GPS way, refreshed a few times a second
    this.wayT -= dt;
    const key = info.target ? `${info.target.x.toFixed(0)},${info.target.z.toFixed(0)}` : '';
    if (key !== this.wayKey || this.wayT <= 0) {
      this.wayKey = key;
      this.wayT = 0.4;
      // the way is only drawn in the last 200 m (user: knowing how to get there is the game; a future perk may show it)
      const w = info.target ? route({ x: car.x, z: car.z }, info.target, false) : null;
      this.way = w && w.dist < GPS_WAY_MAX ? w.points : [];
      // a zone off the streets (el Estadio's grounds, plazas, paseos: up to 100 m from its road) is the end of the line,
      // not the curb where the road ends (user 2026-12-21: the line ended on an edge, the curtain stood in the middle)
      const m = info.mark, end = this.way[this.way.length - 1];
      if (m && end && Math.hypot(m.x - end.x, m.z - end.z) > 2) this.way = [...this.way, { x: m.x, z: m.z }];
    }
    const want = VIEW_R + (VIEW_R_FAST - VIEW_R) * Math.min(1, Math.abs(car.speed) / 30);
    this.viewR += (want - this.viewR) * (1 - Math.exp(-1.5 * dt));

    const ctx = this.ctx, px = SIZE * this.dpr, c = px / 2;
    const zoom = c / this.viewR; // screen px per metre
    // heading up: world -> screen  sx = d·right, sy = -d·fwd   (right = (-cos yaw, sin yaw), fwd = (sin yaw, cos yaw))
    const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw), rx = -fz, rz = fx;
    const toScreen = (x: number, z: number): [number, number] => {
      const dx = x - car.x, dz = z - car.z;
      return [c + (dx * rx + dz * rz) * zoom, c - (dx * fx + dz * fz) * zoom];
    };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, px, px);
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, c - 2 * this.dpr, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#9fd3ea';
    ctx.fillRect(0, 0, px, px);
    // base map: canvas pixel (u, v) is world (MAP_HALF - u/S, MAP_HALF - v/S)
    const A00 = rx * zoom, A01 = rz * zoom, A10 = -fx * zoom, A11 = -fz * zoom;
    const ox = MAP_HALF - car.x, oz = MAP_HALF - car.z;
    ctx.setTransform(-A00 / S, -A10 / S, -A01 / S, -A11 / S, c + A00 * ox + A01 * oz, c + A10 * ox + A11 * oz);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.base, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // the drop-off zone
    if (info.zone) {
      const z = info.zone;
      const ax = Math.cos(z.yaw), az = -Math.sin(z.yaw), bx = Math.sin(z.yaw), bz = Math.cos(z.yaw);
      ctx.beginPath();
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const [sx, sy] = toScreen(z.x + (ax * z.w * i + bx * z.d * j) / 2, z.z + (az * z.w * i + bz * z.d * j) / 2);
        ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fillStyle = info.color;
      ctx.globalAlpha = 0.55;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // GPS line
    if (this.way.length > 1) {
      ctx.beginPath();
      for (const p of this.way) ctx.lineTo(...toScreen(p.x, p.z));
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.strokeStyle = '#3a2f2a'; // (ink edge: the sun yellow on a white edge barely showed)
      ctx.lineWidth = 9 * this.dpr;
      ctx.stroke();
      ctx.strokeStyle = info.color;
      ctx.lineWidth = 5.5 * this.dpr;
      ctx.stroke();
    }
    // waiting customers
    for (const o of info.offers) this.dot(...this.clampEdge(toScreen(o.x, o.z), c), o.color, 7);
    // the place (2026-12-23, user: el Estadio's centre, beaches and piers showed their dot on the street in front),
    // pinned to the rim when it's off the map
    const mk = info.mark ?? info.target;
    if (mk) {
      const [sx, sy] = this.clampEdge(toScreen(mk.x, mk.z), c);
      this.dot(sx, sy, info.color, 8);
    }
    ctx.restore();
    // the van: a chevron pointing up
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const m = SIZE / 2;
    ctx.beginPath();
    ctx.moveTo(m, m - 10);
    ctx.lineTo(m + 7, m + 7);
    ctx.lineTo(m, m + 3);
    ctx.lineTo(m - 7, m + 7);
    ctx.closePath();
    ctx.fillStyle = '#f56b60';
    ctx.strokeStyle = '#3a2f2a';
    ctx.lineWidth = 2.5;
    ctx.fill();
    ctx.stroke();
    // rim + north tick
    ctx.beginPath();
    ctx.arc(m, m, m - 6, 0, Math.PI * 2);
    ctx.strokeStyle = '#0e4f56'; // the HUD plates' deep teal (ui.css --plate)
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.font = "800 11px 'Barlow Condensed', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const nx = m + rz * (m - 6), ny = m - fz * (m - 6); // world north (0, 1) on screen, on the rim
    ctx.fillStyle = '#f9c23c';
    ctx.fillText('N', nx, ny);
  }

  private clampEdge([x, y]: [number, number], c: number): [number, number] {
    // (inside the rim: the 12 px teal rim is drawn over the map, so a dot pinned under it was half hidden; user 2026-12-23)
    const dx = x - c, dy = y - c, d = Math.hypot(dx, dy), max = c - 23 * this.dpr;
    return d > max ? [c + (dx / d) * max, c + (dy / d) * max] : [x, y];
  }

  private dot(x: number, y: number, color: string, r: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.arc(x, y, r * this.dpr, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5 * this.dpr;
    ctx.stroke();
  }
}

/** Land, blocks, roads and zones, painted once (also used by the dev page's zone map). */
export const MAP_PX_PER_M = S;
let baseCache: HTMLCanvasElement | null = null;
export function paintBase(): HTMLCanvasElement {
  if (baseCache) return baseCache;
  const n = Math.round(MAP_HALF * 2 * S);
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d')!;
  const U = (x: number) => (MAP_HALF - x) * S, V = (z: number) => (MAP_HALF - z) * S;
  // land from the signed distance, sampled coarse and scaled up smooth
  const step = 4; // metres per sample
  const m = Math.round((MAP_HALF * 2) / step);
  const small = document.createElement('canvas');
  small.width = small.height = m;
  const sg = small.getContext('2d')!;
  const img = sg.createImageData(m, m);
  for (let v = 0; v < m; v++)
    for (let u = 0; u < m; u++) {
      const L = landDist(MAP_HALF - (u + 0.5) * step, MAP_HALF - (v + 0.5) * step);
      const i = (v * m + u) * 4;
      if (L > 0) (img.data[i] = 238), (img.data[i + 1] = 228), (img.data[i + 2] = 206), (img.data[i + 3] = 255);
      else if (L > -10) (img.data[i] = 186), (img.data[i + 1] = 224), (img.data[i + 2] = 238), (img.data[i + 3] = 255);
    }
  sg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true;
  g.drawImage(small, 0, 0, n, n);
  // blocks: the towns' masses (courtyards cut out), then the odd buildings
  g.fillStyle = '#d3c9bb';
  for (const m of MASSES) {
    g.beginPath();
    for (const l of m.loops) {
      l.forEach((p, i) => (i ? g.lineTo(U(p.x), V(p.z)) : g.moveTo(U(p.x), V(p.z))));
      g.closePath();
    }
    g.fill('evenodd');
  }
  for (const b of BLOCKS) {
    if (b.look === 'hidden') continue;
    g.save();
    g.translate(U(b.x), V(b.z));
    g.rotate(-(b.yaw ?? 0)); // canvas u = -x, v = -z
    g.fillRect((-b.w / 2) * S, (-b.d / 2) * S, b.w * S, b.d * S);
    g.restore();
  }
  // roads: outline then fill, wide ones on top
  const sorted = [...ROADS].sort((a, b) => a.w - b.w);
  g.lineJoin = g.lineCap = 'round';
  for (const pass of [0, 1])
    for (const r of sorted) {
      g.beginPath();
      for (const p of r.dense) g.lineTo(U(p.x), V(p.z));
      if (r.closed) g.closePath();
      const hw = r.kind === 'highway' ? 1.25 : 1;
      g.lineWidth = (r.w * hw + (pass ? 0 : 4)) * S;
      g.strokeStyle = pass
        ? r.kind === 'highway' ? '#ffd88a' : r.kind === 'bridge' ? '#f4efe6' : r.kind === 'loop' ? '#ffffff' : '#fbf8f2'
        : '#a89c8c';
      g.stroke();
    }
  // zones: little squares so you can read where the places are
  g.fillStyle = 'rgba(120, 104, 90, 0.35)';
  for (const s of SPOTS) g.fillRect(U(s.zone.x) - 3, V(s.zone.z) - 3, 6, 6);
  baseCache = cv;
  return cv;
}
