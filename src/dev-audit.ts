// Dev page: the map audit (src/sim/audit.ts) live on the game's own colliders, as a panel with the counts per type,
// the list of issues (previous / next, drive there, look from above) and diagnostic layers drawn over the map:
// road centre lines, asphalt edges, deck transitions and the issues as coloured posts
// (red error · yellow warning · purple overlap · blue transition; green = a checked crossing that passed); and (stage 5)
// crossing outlines, zebras/arrows (no-paint zones), zebras left out and why, block edges, colliders, barrier end
// pieces, road ends (joined / loose) and the ground's triangles.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type GUI from 'lil-gui';
import type { Game } from './game/game.ts';
import { auditMap, physicsCast, summarize, ISSUE_LABEL, type AuditReport, type Issue, type IssueType } from './sim/audit.ts';
import { ROADS, ROAD_GRAPH, surfaceY, MASSES, WALLS, BARRIER_ENDS, type P2 } from './sim/level.ts';
import { junctionOutlines, markPlan, ZEBRA_SKIPS } from './sim/marks.ts';

const SEV_COLOR = { error: 0xff3b30, warn: 0xffcc00, overlap: 0xaf52de, transition: 0x0a84ff } as const;
const SEV_DOT = { error: '🔴', warn: '🟡', overlap: '🟣', transition: '🔵' } as const;

export function installAudit(game: Game, gui: GUI, view: { look: (x: number, y: number, z: number) => void; drive: (x: number, z: number, yaw: number) => void }): void {
  let rep: AuditReport | null = null;
  let list: Issue[] = [];
  let cur = -1;
  let filter: IssueType | '' = '';
  const opts = { marks: true, axes: false, edges: false, transitions: true, errorsOnly: false };

  // ---- the panel
  const box = document.createElement('div');
  box.className = 'audit-box';
  box.style.cssText =
    'position:fixed;left:12px;top:140px;z-index:30;width:360px;max-height:70vh;overflow:auto;background:rgba(20,18,30,.92);color:#f4efe6;font:12px/1.45 ui-monospace,Menlo,monospace;border-radius:10px;padding:10px 12px;display:none;box-shadow:0 6px 24px rgba(0,0,0,.35)';
  document.body.appendChild(box);
  const html = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
  const render = () => {
    if (!rep) {
      box.innerHTML = '<b>Auditoría</b><br>sin correr';
      return;
    }
    const s = rep.stats;
    const rows = summarize(rep)
      .map(
        (r) =>
          `<tr data-t="${r.type}" style="cursor:pointer;${filter === r.type ? 'background:rgba(255,255,255,.12)' : ''}"><td>${html(r.label)}</td><td style="text-align:right;color:#ff6b61">${r.error || ''}</td><td style="text-align:right;color:#ffd84d">${r.warn || ''}</td><td style="text-align:right;color:#c58af0">${r.overlap || ''}</td><td style="text-align:right;color:#5aa9ff">${r.transition || ''}</td></tr>`,
      )
      .join('');
    const i = list[cur];
    box.innerHTML =
      `<div style="display:flex;justify-content:space-between;align-items:center"><b>Auditoría del mapa</b><span style="opacity:.6">${(s.ms / 1000).toFixed(1)} s</span></div>` +
      `<div style="opacity:.75;margin:2px 0 6px">segmentos ${s.segments.toLocaleString()} · cruces ${s.crossings} · puentes ${s.decks} · barreras ${s.walls}</div>` +
      `<table style="width:100%;border-collapse:collapse"><tr style="opacity:.6"><td>tipo ${filter ? '(clic otra vez: todos)' : '(clic: filtrar)'}</td><td>🔴</td><td>🟡</td><td>🟣</td><td>🔵</td></tr>${rows}</table>` +
      `<div style="margin-top:8px;border-top:1px solid rgba(255,255,255,.15);padding-top:6px">` +
      (i
        ? `<div>${cur + 1} / ${list.length} ${SEV_DOT[i.sev]} <b>${html(ISSUE_LABEL[i.type])}</b></div><div>${html(i.msg)} ${i.n > 1 ? `(×${i.n})` : ''}</div><div style="opacity:.7">${i.x.toFixed(0)}, ${i.z.toFixed(0)} · ${html(i.roads.slice(0, 3).join(' · '))}</div>`
        : `<div style="opacity:.7">${list.length ? 'elige con ◀ ▶' : 'nada que mostrar'}</div>`) +
      `<div style="display:flex;gap:6px;margin-top:6px"><button data-a="prev">◀</button><button data-a="next">▶</button><button data-a="top">ver arriba</button><button data-a="drive">ir en la camioneta</button></div></div>`;
  };
  box.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const tr = el.closest('tr[data-t]') as HTMLElement | null;
    if (tr) {
      filter = filter === tr.dataset.t ? '' : (tr.dataset.t as IssueType);
      rebuildList();
      return;
    }
    const a = el.dataset.a;
    if (!a || !list.length) return;
    if (a === 'prev') go(cur <= 0 ? list.length - 1 : cur - 1);
    if (a === 'next') go(cur >= list.length - 1 ? 0 : cur + 1);
    if (a === 'top' && list[cur]) view.look(list[cur].x, list[cur].y, list[cur].z);
    if (a === 'drive' && list[cur]) {
      const i = list[cur];
      view.drive(i.x, i.z, roadYaw(i.x, i.z));
    }
  });
  const go = (k: number) => {
    cur = k;
    const i = list[cur];
    if (i) view.look(i.x, i.y, i.z);
    paintMarks();
    render();
  };
  const rebuildList = () => {
    list = (rep?.issues ?? []).filter((i) => (filter ? i.type === filter : i.sev !== 'transition') && (!opts.errorsOnly || i.sev === 'error'));
    cur = list.length ? 0 : -1;
    paintMarks();
    render();
  };

  // ---- layers
  const layer = new THREE.Group();
  layer.userData.noLooks = true;
  game.scene.add(layer);
  const lineMat = (c: number) => new THREE.LineBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: 0.85 });
  const marks = new THREE.Group();
  layer.add(marks);
  const post = new THREE.CylinderGeometry(0.35, 0.35, 8, 6).translate(0, 4, 0);
  const ring = new THREE.TorusGeometry(2.2, 0.25, 6, 24).rotateX(Math.PI / 2);
  const markMat = new Map<number, THREE.MeshBasicMaterial>();
  const mm = (c: number) => {
    let m = markMat.get(c);
    if (!m) markMat.set(c, (m = new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: 0.9 })));
    return m;
  };
  const paintMarks = () => {
    marks.clear();
    if (!rep || !opts.marks) return;
    for (const i of rep.issues) {
      if (i.sev === 'transition' ? !opts.transitions : opts.errorsOnly && i.sev !== 'error') continue;
      if (filter && i.type !== filter) continue;
      const m = new THREE.Mesh(post, mm(SEV_COLOR[i.sev]));
      m.position.set(i.x, i.y, i.z);
      m.renderOrder = 999;
      m.userData.noLooks = true;
      marks.add(m);
      if (list[cur] === i) {
        const r = new THREE.Mesh(ring, mm(0xffffff));
        r.position.set(i.x, i.y + 0.3, i.z);
        r.renderOrder = 999;
        r.userData.noLooks = true;
        marks.add(r);
      }
    }
    // crossings that passed (green dots), only when looking at everything
    if (!filter && !opts.errorsOnly) {
      const bad = new Set(rep.issues.filter((i) => i.sev !== 'transition').map((i) => `${Math.round(i.x / 8)}:${Math.round(i.z / 8)}`));
      const pts: number[] = [];
      ROAD_GRAPH.nodes.forEach((n, ni) => {
        if (ROAD_GRAPH.adj[ni].length < 3 || bad.has(`${Math.round(n.x / 8)}:${Math.round(n.z / 8)}`)) return;
        const y = surfaceY(n.x, n.z) + 0.5;
        pts.push(n.x - 1.2, y, n.z, n.x + 1.2, y, n.z, n.x, y, n.z - 1.2, n.x, y, n.z + 1.2);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const l = new THREE.LineSegments(g, lineMat(0x34c759));
      l.renderOrder = 998;
      marks.add(l);
    }
  };
  const roadLines = (offsets: (w: number) => number[], color: number) => {
    const pts: number[] = [];
    for (const r of ROADS)
      for (const o of offsets(r.w))
        for (let k = 0; k + 1 < r.dense.length; k++) {
          const P = (j: number) => {
            const a = r.dense[Math.max(0, j - 1)], b = r.dense[Math.min(r.dense.length - 1, j + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
            return [r.dense[j].x - ((b.z - a.z) / l) * o, r.prof[j] + 0.35, r.dense[j].z + ((b.x - a.x) / l) * o];
          };
          pts.push(...P(k), ...P(k + 1));
        }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const l = new THREE.LineSegments(g, lineMat(color));
    l.renderOrder = 997;
    l.visible = false;
    layer.add(l);
    return l;
  };
  let axes: THREE.LineSegments | null = null, edges: THREE.LineSegments | null = null;

  const roadYaw = (x: number, z: number) => {
    let best = Infinity, yaw = 0;
    for (const r of ROADS)
      for (let k = 0; k + 1 < r.dense.length; k++) {
        const a = r.dense[k];
        const d = Math.hypot(a.x - x, a.z - z);
        if (d < best) (best = d), (yaw = Math.atan2(r.dense[k + 1].x - a.x, r.dense[k + 1].z - a.z));
      }
    return yaw;
  };

  const run = () => {
    box.style.display = 'block';
    box.innerHTML = '<b>Auditoría</b><br>revisando el mapa…';
    setTimeout(() => {
      rep = auditMap(physicsCast(game.world, RAPIER));
      (window as unknown as { audit: AuditReport }).audit = rep; // (scripted QA)
      rebuildList();
    }, 30);
  };

  const f = gui.addFolder('Auditoría del mapa').close();
  f.add({ run }, 'run').name('🔍 auditar ahora');
  f.add({ toggle: () => (box.style.display = box.style.display === 'none' ? 'block' : 'none') }, 'toggle').name('mostrar / ocultar panel');
  f.add(opts, 'marks').name('marcar problemas').onChange(paintMarks);
  f.add(opts, 'transitions').name('🔵 uniones calle–puente').onChange(paintMarks);
  f.add(opts, 'errorsOnly').name('solo 🔴').onChange(rebuildList);
  f.add(opts, 'axes').name('ejes de las calles').onChange((v: boolean) => {
    axes ??= roadLines(() => [0], 0x34c759);
    axes.visible = v;
  });
  f.add(opts, 'edges').name('bordes del asfalto').onChange((v: boolean) => {
    edges ??= roadLines((w) => [-w / 2, w / 2], 0xffffff);
    edges.visible = v;
  });

  // ---- more layers (map audit stage 5), each built the first time it's switched on
  const Y = (x: number, z: number) => surfaceY(x, z) + 0.45;
  const lines = (color: number, fill: (push: (a: P2, b: P2, ya?: number, yb?: number) => void) => void) => {
    const pts: number[] = [];
    fill((a, b, ya, yb) => pts.push(a.x, ya ?? Y(a.x, a.z), a.z, b.x, yb ?? Y(b.x, b.z), b.z));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const l = new THREE.LineSegments(g, lineMat(color));
    l.renderOrder = 997;
    l.userData.noLooks = true;
    layer.add(l);
    return l;
  };
  const loop = (push: (a: P2, b: P2) => void, l: P2[]) => l.forEach((p, i) => push(p, l[(i + 1) % l.length]));
  const box4 = (push: (a: P2, b: P2) => void, c: P2, fx: number, fz: number, along: number, across: number) => {
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([t, s]) => ({ x: c.x + fx * along * t - fz * across * s, z: c.z + fz * along * t + fx * across * s }));
    loop(push, q);
  };
  const LAYERS: [string, string, () => THREE.Object3D][] = [
    ['cruces', '🟠 contornos de los cruces', () => lines(0xff9500, (push) => junctionOutlines().forEach((o) => loop(push, o.poly)))],
    ['zebras', '⬜ cebras y flechas (zonas sin rayas)', () => lines(0xffffff, (push) => {
      const plan = markPlan();
      for (const z of plan.zebras) box4(push, z.p, z.fx, z.fz, 2.5, z.hw + 1);
      for (const a of plan.arrows) box4(push, a.p, a.fx, a.fz, 1.4, 0.7);
    })],
    ['skips', '❌ cebras omitidas (mar · calle · barrera · cruce)', () => {
      const g = new THREE.Group();
      const col = { mar: 0x0a84ff, calle: 0xff3b30, barrera: 0xffcc00, cruce: 0xaf52de } as const;
      for (const why of Object.keys(col) as (keyof typeof col)[])
        g.add(lines(col[why], (push) => {
          for (const z of ZEBRA_SKIPS.filter((k) => k.why === why)) {
            box4(push, z.p, z.fx, z.fz, 1.5, z.hw);
            const c = [{ x: z.p.x - z.fx * 1.5 - z.fz * z.hw, z: z.p.z - z.fz * 1.5 + z.fx * z.hw }, { x: z.p.x + z.fx * 1.5 + z.fz * z.hw, z: z.p.z + z.fz * 1.5 - z.fx * z.hw }];
            push(c[0], c[1]);
          }
        }));
      layer.add(g);
      return g;
    }],
    ['blocks', '🩷 orillas de las manzanas (banqueta)', () => lines(0xff6fb1, (push) => MASSES.forEach((m) => m.loops.forEach((l) => loop(push, l))))],
    ['walls', '🧱 colisiones (cercas, barandales, manzanas, islas)', () => {
      const g = new THREE.Group();
      const col = { fence: 0xffcc00, rail: 0x0a84ff, mass: 0xff3b30, island: 0x34c759 } as const;
      for (const kind of Object.keys(col) as (keyof typeof col)[])
        g.add(lines(col[kind], (push) => {
          for (const w of WALLS.filter((w) => w.kind === kind))
            for (let k = 0; k + 1 < w.pts.length; k++) push(w.pts[k], w.pts[k + 1], w.ys[k] + 1.2, w.ys[k + 1] + 1.2);
        }));
      layer.add(g);
      return g;
    }],
    ['ends', '📍 remates de barreras', () => lines(0x0a84ff, (push) => {
      for (const b of BARRIER_ENDS) {
        const c = { x: b.x, z: b.z };
        push(c, c, b.y, b.y + 4);
        push(c, { x: b.x + b.dx * Math.max(0.5, b.len), z: b.z + b.dz * Math.max(0.5, b.len) }, b.y + 1, b.y + 0.2);
      }
    })],
    ['joints', '🔗 puntas de calle (verde unida · roja suelta)', () => {
      const g = new THREE.Group();
      const on: P2[] = [], loose: P2[] = [];
      for (const r of ROADS) {
        if (r.closed) continue;
        for (const p of [r.pts[0], r.pts[r.pts.length - 1]])
          (ROAD_GRAPH.nodes.some((n, ni) => ROAD_GRAPH.adj[ni].length >= 2 && Math.hypot(n.x - p.x, n.z - p.z) < 1) ? on : loose).push(p);
      }
      for (const [list, c] of [[on, 0x34c759], [loose, 0xff3b30]] as const)
        g.add(lines(c, (push) => list.forEach((p) => {
          push({ x: p.x - 1.5, z: p.z }, { x: p.x + 1.5, z: p.z });
          push({ x: p.x, z: p.z - 1.5 }, { x: p.x, z: p.z + 1.5 });
          push(p, p, Y(p.x, p.z), Y(p.x, p.z) + 3);
        })));
      layer.add(g);
      return g;
    }],
  ];
  const built = new Map<string, THREE.Object3D>();
  const lopts: Record<string, boolean> = {};
  for (const [key, label, build] of LAYERS) {
    lopts[key] = false;
    f.add(lopts, key).name(label).onChange((v: boolean) => {
      if (v && !built.has(key)) built.set(key, build());
      const o = built.get(key);
      if (o) o.visible = v;
    });
  }
  // (scripted QA: window.auditLayer('cruces', true))
  (window as unknown as { auditLayer: (k: string, v: boolean) => void }).auditLayer = (k, v) => {
    const c = f.controllers.find((c) => c.property === k);
    if (c) c.setValue(v);
  };
  // the triangles of the ground and the asphalt
  const wire = { on: false };
  f.add(wire, 'on').name('△ triangulación del piso').onChange((v: boolean) => {
    game.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material & { wireframe?: boolean };
      if ((o as THREE.Mesh).isMesh && o.userData.ground && m && 'wireframe' in m) m.wireframe = v;
    });
  });
}
