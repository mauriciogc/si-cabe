// Dev page: World Review (2026-12-20, user's "World Polish Pass"). Walks every point of interest of the map (landmarks,
// glorietas, parks, bridge and pier ends, el Túnel's mouths, a few streets per town) and shows each one from the
// driving camera (the van parked on the road before it, facing it) and from the air. Previous / next, the frame's draw
// calls / triangles / ms, and a capture saved by the dev server into .review/<set>/ (to compare after a change).
// `window.review` drives it from scripts (scripts/review-shots.ts: every place, headless, into PNGs).
import type { Game } from './game/game.ts';
import { townLoader } from './game/town.ts';
import { DEPOT, ROADS, BLOCKS, MONUMENTS, LANDMARKS, COVERS, SPOTS, surfaceY, nearRoad, type P2, type RoadDef } from './sim/level.ts';

export interface Poi { name: string; x: number; z: number; y?: number; /** air view distance */ span?: number; /** drive view: the road to stand on */ road?: RoadDef; from?: P2 }
export type ReviewMode = 'drive' | 'air' | 'low';

/** Every place to look at, in a fixed order (the captures' file names number them). */
export function reviewPois(): Poi[] {
  const out: Poi[] = [];
  const L = LANDMARKS;
  const sal = ROADS.find((r) => r.name === 'la Salida');
  out.push({ name: 'la Salida (arco)', x: L.salida.c.x, z: L.salida.c.z, span: 70 });
  out.push({ name: 'la Salida (casa de inicio)', x: DEPOT.c.x, z: DEPOT.c.z, span: 70 });
  if (sal) out.push({ name: 'la Salida (entrada al pueblo)', x: sal.dense[0].x, z: sal.dense[0].z, span: 90 });
  const mall = BLOCKS.find((b) => b.look === 'mall');
  if (mall) {
    const cv = COVERS.find((c) => c.kind === 'mall')!;
    out.push({ name: 'Plaza Marea (exterior)', x: mall.x, z: mall.z, span: 170 });
    out.push({ name: 'Plaza Marea (entrada este)', x: cv.pts[0].x, z: cv.pts[0].z, span: 60 });
    out.push({ name: 'Plaza Marea (entrada oeste)', x: cv.pts[cv.pts.length - 1].x, z: cv.pts[cv.pts.length - 1].z, span: 60 });
  }
  const st = L.stadium;
  out.push({ name: 'Estadio (cancha)', x: st.c.x, z: st.c.z, span: 210 });
  st.gates.forEach((g, i) => out.push({ name: `Estadio (puerta ${i ? 'este' : 'oeste'})`, x: st.c.x + Math.cos(g) * (st.r + 9), z: st.c.z + Math.sin(g) * (st.r + 9), span: 60 }));
  out.push({ name: 'el Faro', x: L.faro.c.x, z: L.faro.c.z, span: 90 });
  out.push({ name: 'el Mirador', x: L.mirador.c.x, z: L.mirador.c.z, span: 100 });
  for (const cv of COVERS.filter((c) => c.kind === 'tunnel')) {
    out.push({ name: 'Túnel Marea (boca oeste)', x: cv.pts[0].x, z: cv.pts[0].z, span: 70 });
    out.push({ name: 'Túnel Marea (boca este)', x: cv.pts[cv.pts.length - 1].x, z: cv.pts[cv.pts.length - 1].z, span: 70 });
    const m = cv.pts[cv.pts.length >> 1];
    out.push({ name: 'Túnel Marea (por fuera)', x: m.x, z: m.z, span: 160 });
  }
  for (const r of ROADS.filter((r) => r.kind === 'bridge' || r.kind === 'pier')) {
    const a = r.dense[0], b = r.dense[r.dense.length - 1];
    out.push({ name: `${r.name} (inicio)`, x: a.x, z: a.z, span: 60, road: r });
    out.push({ name: `${r.name} (final)`, x: b.x, z: b.z, span: 60, road: r });
  }
  for (const r of ROADS.filter((r) => /^el Parque|^la vuelta del Parque|Lago|la Loma/.test(r.name) && r.closed)) {
    const c = r.dense.reduce((s, p) => ({ x: s.x + p.x / r.dense.length, z: s.z + p.z / r.dense.length }), { x: 0, z: 0 });
    out.push({ name: r.name, x: c.x, z: c.z, span: 160 });
  }
  for (const m of MONUMENTS) out.push({ name: `${m.island} · ${m.theme}`, x: m.c.x, z: m.c.z, span: Math.max(50, m.r * 3.4) });
  for (const r of ROADS.filter((r) => r.kind === 'loop')) {
    const p = r.dense[Math.floor(r.dense.length * 0.3)];
    out.push({ name: r.name, x: p.x, z: p.z, span: 120 });
  }
  // a few delivery places (the civic ones and the plazas)
  for (const s of SPOTS.filter((s) => !s.biz || /Hospital|Escuela|Iglesia|Mercado|Puerto|Muelle/.test(s.name)).slice(0, 14)) out.push({ name: `zona: ${s.name}`, x: s.zone.x, z: s.zone.z, span: 60 });
  return out;
}

/** The road point to park the van on, ~d m before (x, z), and the heading toward it. */
function approach(p: Poi, d = 32): { x: number; z: number; yaw: number } {
  let best: { x: number; z: number; yaw: number } | null = null, bs = Infinity;
  for (const r of p.road ? [p.road] : ROADS) {
    if (r.kind === 'pier' && !p.road) continue;
    const pts = r.dense;
    for (let i = 0; i < pts.length; i += 2) {
      const q = pts[i], dd = Math.hypot(q.x - p.x, q.z - p.z);
      if (dd < 8 || dd > 90) continue;
      // prefer ~d m away, on a road whose heading there points at the place
      const n = pts[Math.min(pts.length - 1, i + 1)], m = pts[Math.max(0, i - 1)];
      const tx = n.x - m.x, tz = n.z - m.z, tl = Math.hypot(tx, tz) || 1;
      const along = Math.abs((tx * (p.x - q.x) + tz * (p.z - q.z)) / (tl * dd));
      const s = Math.abs(dd - d) + (1 - along) * 40;
      if (s < bs) (bs = s), (best = { x: q.x, z: q.z, yaw: Math.atan2(p.x - q.x, p.z - q.z) });
    }
  }
  return best ?? { x: p.x, z: p.z - d, yaw: 0 };
}

export function installReview(
  game: Game,
  view: { fly: (cx: number, cy: number, cz: number, tx: number, ty: number, tz: number) => void; land: () => void },
): void {
  const pois = reviewPois();
  let cur = 0, mode: ReviewMode = 'drive';
  const box = document.createElement('div');
  box.style.cssText =
    'position:fixed;left:12px;bottom:60px;z-index:30;width:380px;background:rgba(20,18,30,.92);color:#f4efe6;font:12px/1.45 ui-monospace,Menlo,monospace;border-radius:10px;padding:10px 12px;display:none';
  document.body.appendChild(box);
  let stats = '';
  const render = () => {
    const p = pois[cur];
    box.innerHTML =
      `<b>World Review</b> <span style="opacity:.6">${cur + 1}/${pois.length}</span><div style="margin:4px 0">${p.name}</div>` +
      `<div style="opacity:.7">${p.x.toFixed(0)}, ${p.z.toFixed(0)} · ${stats}</div>` +
      `<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button data-a="prev">◀</button><button data-a="next">▶</button>` +
      `<button data-a="drive" ${mode === 'drive' ? 'style="font-weight:bold"' : ''}>camioneta</button><button data-a="low" ${mode === 'low' ? 'style="font-weight:bold"' : ''}>bajo</button><button data-a="air" ${mode === 'air' ? 'style="font-weight:bold"' : ''}>aérea</button><button data-a="shot">📷 captura</button></div>` +
      `<div style="opacity:.55;margin-top:4px">[ ] anterior/siguiente · V cambia vista · K captura · J cierra</div>`;
  };
  const go = async (i: number, m: ReviewMode = mode) => {
    cur = (i + pois.length) % pois.length;
    mode = m;
    const p = pois[cur];
    townLoader.flushNear(p.x, p.z, 420);
    const y = p.y ?? surfaceY(p.x, p.z);
    if (m === 'drive') {
      view.land();
      const a = approach(p);
      game.placeCar({ x: a.x, y: surfaceY(a.x, a.z) + 1.5, z: a.z }, a.yaw);
    } else {
      const s = p.span ?? 80, h = m === 'air' ? s * 0.75 : Math.max(8, s * 0.14);
      const back = m === 'air' ? s * 0.8 : s * 0.55, a = 0.6 + (cur % 4) * 0.35; // (each place from its own side)
      view.fly(p.x - Math.sin(a) * back, y + h, p.z - Math.cos(a) * back, p.x, y + (m === 'low' ? 3 : 0), p.z);
    }
    render();
    await frames(30);
    measure();
  };
  const frames = (n: number) => new Promise<void>((res) => {
    const f = () => (--n <= 0 ? res() : requestAnimationFrame(f));
    requestAnimationFrame(f);
  });
  const measure = () => {
    const i = game.renderer.info.render;
    stats = `${i.calls} calls · ${(i.triangles / 1000).toFixed(0)}k tris`;
    render();
  };
  const capture = (): string => {
    game.looks.render(0);
    return game.renderer.domElement.toDataURL('image/png');
  };
  const shot = async (set = 'manual') => {
    const p = pois[cur];
    const name = `${String(cur).padStart(3, '0')}-${mode}-${p.name}`.replace(/[^\wáéíóúñÁÉÍÓÚÑ·() -]/g, '_');
    await fetch('/__review', { method: 'POST', body: JSON.stringify({ set, name, png: capture(), stats }) });
  };
  box.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).dataset.a;
    if (a === 'prev') go(cur - 1);
    else if (a === 'next') go(cur + 1);
    else if (a === 'drive' || a === 'air' || a === 'low') go(cur, a);
    else if (a === 'shot') shot();
  });
  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement)?.closest?.('.lil-gui')) return;
    if (e.code === 'KeyJ') {
      const on = box.style.display === 'none';
      box.style.display = on ? 'block' : 'none';
      if (on) go(cur);
      return;
    }
    if (box.style.display === 'none') return;
    if (e.code === 'BracketLeft') go(cur - 1);
    else if (e.code === 'BracketRight') go(cur + 1);
    else if (e.code === 'KeyV') go(cur, mode === 'drive' ? 'low' : mode === 'low' ? 'air' : 'drive');
    else if (e.code === 'KeyK') shot();
  });
  (window as unknown as { review: unknown }).review = {
    list: () => pois.map((p, i) => `${i} ${p.name}`),
    go: (i: number, m: ReviewMode) => go(i, m),
    find: (s: string) => pois.findIndex((p) => p.name.includes(s)),
    /** look at any point: adds it as a place (at the end) and goes there */
    at: (x: number, z: number, m: ReviewMode = 'low', name = `punto ${Math.round(x)},${Math.round(z)}`, span = 60) => {
      pois.push({ name, x, z, span });
      return go(pois.length - 1, m);
    },
    stats: () => stats,
    /** fly the camera to (cx, cy, cz) looking at (tx, ty, tz) (scripted shots of one facade) */
    look: async (cx: number, cy: number, cz: number, tx: number, ty: number, tz: number) => {
      townLoader.flushNear(tx, tz, 420);
      view.fly(cx, cy, cz, tx, ty, tz);
      await frames(20);
    },
    pending: () => townLoader.pending(),
    nearRoad,
    open: () => ((box.style.display = 'block'), go(cur)),
  };
}
