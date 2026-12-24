// Place titles (2026-12-20, user: "cuando atravieses por primera vez la torre principal aparezca brevemente, en la parte
// superior, un pequeño título de ubicación ... y aplicar ese mismo sistema a los lugares emblemáticos"): a sun-and-waves
// mark, the place's name and a short line under it, in and out in ~2.6 s. Each place waits a few minutes before it can
// show again, and two titles never come closer than 20 s. Costs nothing per frame but a few distance checks.
import { ROADS, COVERS, LANDMARKS, HOTEL, deckOnRoad, torreAt, type P2 } from '../sim/level.ts';
import { coralTowers } from './bridges.ts';

interface Place { name: string; sub: string; at: (x: number, z: number) => boolean }

const PLACE_WAIT = 240; // s before the same place shows again
const GAP = 20; // s between any two

const near = (pts: P2[], x: number, z: number, d: number) => pts.some((p) => Math.abs(p.x - x) < d && Math.abs(p.z - z) < d && Math.hypot(p.x - x, p.z - z) < d);
function inPoly(p: P2, poly: P2[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++)
    if (poly[i].z > p.z !== poly[j].z > p.z && p.x < ((poly[j].x - poly[i].x) * (p.z - poly[i].z)) / (poly[j].z - poly[i].z) + poly[i].x) c = !c;
  return c;
}

function places(): Place[] {
  const out: Place[] = [];
  const towers = coralTowers();
  if (towers.length) out.push({ name: 'Puente Coral', sub: 'Entre islas', at: (x, z) => near(towers, x, z, 12) });
  const tunnel = COVERS.find((c) => c.kind === 'tunnel');
  if (tunnel) {
    const pts = tunnel.pts.filter((_, i) => i % 3 === 0);
    out.push({ name: 'Túnel Marea', sub: 'Bajo la costa', at: (x, z) => near(pts, x, z, tunnel.hw) });
  }
  const F = LANDMARKS.faro, M = LANDMARKS.mirador, S = LANDMARKS.stadium;
  out.push({ name: 'El Faro', sub: 'Donde termina el camino', at: (x, z) => Math.hypot(x - F.c.x, z - F.c.z) < F.r + 8 });
  out.push({ name: 'El Mirador', sub: 'La isla a tus pies', at: (x, z) => Math.hypot(x - M.c.x, z - M.c.z) < M.r + 8 });
  out.push({ name: 'Estadio Bahía', sub: 'La casa de la afición', at: (x, z) => Math.hypot(x - S.c.x, z - S.c.z) < S.ring - 12 });
  // los Muelles: out on the boards of any pier past the coast road (not el mirador del Faro's deck)
  const piers = ROADS.filter((r) => r.deck?.wood && /Muelle/.test(r.name)).map((r) => ({ hw: r.w / 2, pts: r.dense.filter((_, k) => k % 2 === 0 && !deckOnRoad(r, k)) }));
  out.push({ name: 'Los Muelles', sub: 'Sobre el mar', at: (x, z) => piers.some((p) => near(p.pts, x, z, p.hw)) });
  const T = torreAt();
  if (T) out.push({ name: 'Torre de la Bahía', sub: 'La bahía entera desde arriba', at: (x, z) => Math.hypot(x - T.x, z - T.z) < 28 });
    if (HOTEL) { const H = HOTEL.pad; out.push({ name: 'Hotel Brisa', sub: 'Frente a los muelles', at: (x, z) => Math.hypot(x - H.x, z - H.z) < 16 }); }
  const park = ROADS.find((r) => r.name === 'la vuelta del Lago');
  if (park) out.push({ name: 'Parque de las Jacarandas', sub: 'El corazón verde', at: (x, z) => inPoly({ x, z }, park.pts) });
  return out;
}

export class PlaceTitles {
  private el: HTMLElement;
  private list = places();
  private last = new Map<Place, number>();
  private inside = new Set<Place>();
  private t = 0;
  private lastAny = -Infinity;
  private checkT = 0;
  constructor(hud: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'plate place';
    hud.appendChild(this.el);
  }
  /** Call every frame with the van's position (freeze: dt 0). */
  update(dt: number, x: number, z: number): void {
    this.t += dt;
    this.checkT -= dt;
    if (this.checkT > 0) return;
    this.checkT = 0.2;
    for (const p of this.list) {
      const on = p.at(x, z);
      // (only on the way in: standing inside a place never shows it again)
      if (on && !this.inside.has(p)) {
        this.inside.add(p);
        if (this.t - (this.last.get(p) ?? -Infinity) > PLACE_WAIT && this.t - this.lastAny > GAP) {
          this.last.set(p, this.t);
          this.lastAny = this.t;
          this.show(p);
        }
      } else if (!on) this.inside.delete(p);
    }
  }
  private show(p: Place): void {
    const el = this.el;
    el.innerHTML = `<svg viewBox="0 0 40 30" aria-hidden="true"><path d="M8 18a12 12 0 0 1 24 0z" fill="#ffc93d"/><g stroke="#ffc93d" stroke-width="2.4" stroke-linecap="round"><path d="M20 2v2.5M8.7 6.7l1.8 1.8M31.3 6.7l-1.8 1.8M3 15h2.5M37 15h-2.5"/></g><g fill="none" stroke-width="2.6" stroke-linecap="round"><path d="M4 22q4-3 8 0t8 0 8 0 8 0" stroke="#5fd0c8"/><path d="M4 27q4-3 8 0t8 0 8 0 8 0" stroke="#fff3da"/></g></svg><div><b></b><small></small></div>`;
    el.querySelector('b')!.textContent = p.name;
    el.querySelector('small')!.textContent = p.sub;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }
}
