// Dev zone tool (user 2026-12-20: "que me marque los puntos de entrega y me permita quitar, poner"). While flying
// (F), O shows every delivery zone on the map: click one to remove it (click again to keep it), click a street to add
// one there (the pad goes on the nearest street, on the side you clicked). Changes are a draft (kept in localStorage)
// until Enter / "Guardar": the dev server rewrites src/sim/zone-edits.ts and the page reloads with the new zones.
import * as THREE from 'three';
import { surfaceY, SPOTS, type SpotDef } from './sim/level.ts';
import { ZONE_EDITS, type ZoneEdits } from './sim/zone-edits.ts';
import type { Game } from './game/game.ts';

const DRAFT = 'jalon.zoneDraft.v1';
const C = { live: 0xff8a1f, gone: 0xff3b30, added: 0x22c55e };
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const clone = (e: ZoneEdits): ZoneEdits => JSON.parse(JSON.stringify(e));

export function installZones(game: Game, canvas: HTMLElement, flying: () => { enabled: boolean } | null): void {
  let on = false;
  let draft: ZoneEdits = (() => {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) ?? 'null');
      if (d && Array.isArray(d.remove) && Array.isArray(d.add)) {
        // (a draft older than a name set by hand in zone-edits.ts keeps that name)
        for (const a of d.add) if (!a.name) a.name = ZONE_EDITS.add.find((b) => b.x === a.x && b.z === a.z)?.name;
        for (const a of d.add) if (!a.name) delete a.name;
        // (points drafted before 'here' existed: every new one stays where it was clicked)
        for (const a of d.add) if (!ZONE_EDITS.add.some((b) => b.x === a.x && b.z === a.z)) a.here = true;
        return d;
      }
    } catch {
      /* ignore */
    }
    return clone(ZONE_EDITS);
  })();
  const history: ZoneEdits[] = [];
  const saved = JSON.stringify(ZONE_EDITS);
  const dirty = () => JSON.stringify(draft) !== saved;

  // the zones that exist now because of an earlier "add" (so clicking them takes the add back)
  const addedSpot = (s: SpotDef) => ZONE_EDITS.add.find((a) => Math.hypot(a.x - s.x, a.z - s.z) < 80 && nearestSpot(a.x, a.z) === s);
  const nearestSpot = (x: number, z: number) => {
    let best = SPOTS[0], bd = Infinity;
    for (const s of SPOTS) {
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < bd) (bd = d), (best = s);
    }
    return best;
  };
  const markedGone = (s: SpotDef) => draft.remove.some((r) => r.name === (s.key ?? s.name) && Math.hypot(r.x - s.x, r.z - s.z) < 40);
  const stillAdded = (s: SpotDef) => {
    const a = addedSpot(s);
    return !!a && draft.add.some((d) => d.x === a.x && d.z === a.z);
  };

  const group = new THREE.Group();
  group.renderOrder = 998;
  game.scene.add(group);
  const labels = document.createElement('div');
  labels.className = 'pen-labels';
  document.body.appendChild(labels);
  const panel = document.createElement('div');
  panel.className = 'zone-panel';
  document.body.appendChild(panel);

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const ground = (cx: number, cy: number): { x: number; z: number } | null => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, game.camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    let prev = 0;
    for (let t = 1; t < 5000; t += Math.max(1, t * 0.01)) {
      if (o.y + d.y * t <= surfaceY(o.x + d.x * t, o.z + d.z * t)) {
        let a = prev, b = t;
        for (let i = 0; i < 20; i++) {
          const m = (a + b) / 2;
          if (o.y + d.y * m <= surfaceY(o.x + d.x * m, o.z + d.z * m)) b = m;
          else a = m;
        }
        return { x: o.x + d.x * b, z: o.z + d.z * b };
      }
      prev = t;
    }
    return null;
  };

  // ---- drawing: each zone's pad as a coloured rectangle, a disc over it so it reads from up high ----
  const mats = new Map<number, THREE.MeshBasicMaterial>();
  const mat = (c: number, o: number) => {
    const k = c * 10 + Math.round(o * 9);
    if (!mats.has(k)) mats.set(k, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, side: THREE.DoubleSide }));
    return mats.get(k)!;
  };
  const discGeo = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
  const ringGeo = new THREE.RingGeometry(0.8, 1, 28).rotateX(-Math.PI / 2);
  const boxGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const put = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, z: number, sx: number, sz: number, yaw = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, surfaceY(x, z) + 0.8, z);
    o.scale.set(sx, 1, sz);
    o.rotation.y = yaw;
    o.renderOrder = 998;
    o.userData.noLooks = true;
    group.add(o);
  };
  const markR = () => Math.max(5, game.camera.position.y * 0.012);
  type Mark = { x: number; z: number; color: number; text: string };
  let marks: Mark[] = [];
  const redraw = () => {
    group.clear();
    marks = [];
    const R = markR();
    for (const s of SPOTS) {
      const color = markedGone(s) ? C.gone : addedSpot(s) ? (stillAdded(s) ? C.added : C.gone) : C.live;
      const q = s.zone;
      put(boxGeo, mat(color, 0.55), q.x, q.z, q.w, q.d, q.yaw);
      put(discGeo, mat(color, 0.85), q.x, q.z, R, R);
      marks.push({ x: q.x, z: q.z, color, text: (color === C.gone ? '✕ ' : '') + s.name });
    }
    // removed before (not in the level any more): a red ring where they were, click to bring them back
    for (const r of draft.remove)
      if (!SPOTS.some((s) => (s.key ?? s.name) === r.name && Math.hypot(r.x - s.x, r.z - s.z) < 40)) {
        put(ringGeo, mat(C.gone, 0.9), r.x, r.z, R, R);
        marks.push({ x: r.x, z: r.z, color: C.gone, text: '✕ ' + r.name });
      }
    // added, not saved yet
    for (const a of draft.add)
      if (!ZONE_EDITS.add.some((b) => b.x === a.x && b.z === a.z)) {
        put(discGeo, mat(C.added, 0.9), a.x, a.z, R, R);
        marks.push({ x: a.x, z: a.z, color: C.added, text: '+ nueva' });
      }
    // the restored "removed before" ones: shown live-coloured is enough (they come back on save)
    showPanel();
  };

  const change = (f: () => void) => {
    history.push(clone(draft));
    f();
    localStorage.setItem(DRAFT, JSON.stringify(draft));
    redraw();
  };
  const click = (p: { x: number; z: number }) => {
    const hit = Math.max(10, markR() * 1.4);
    const d = (o: { x: number; z: number }) => Math.hypot(o.x - p.x, o.z - p.z);
    // 1. a new one not saved yet: take it back
    const na = draft.add.find((a) => !ZONE_EDITS.add.some((b) => b.x === a.x && b.z === a.z) && d(a) < hit);
    if (na) return change(() => draft.add.splice(draft.add.indexOf(na), 1));
    // 2. a zone on the map (inside its pad, or near its centre)
    let best: SpotDef | null = null, bd = hit;
    for (const s of SPOTS) {
      const q = s.zone, c = Math.cos(q.yaw), sn = Math.sin(q.yaw), dx = p.x - q.x, dz = p.z - q.z;
      const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
      const inside = Math.abs(lx) < q.w / 2 + 2 && Math.abs(lz) < q.d / 2 + 2;
      const dd = inside ? 0 : d(q);
      if (dd < bd) (bd = dd), (best = s);
    }
    if (best) {
      const s = best, a = addedSpot(s);
      if (a) {
        // one added before: remove the add (or put it back)
        const i = draft.add.findIndex((b) => b.x === a.x && b.z === a.z);
        return change(() => (i >= 0 ? draft.add.splice(i, 1) : draft.add.push(a)));
      }
      const i = draft.remove.findIndex((r) => r.name === (s.key ?? s.name) && Math.hypot(r.x - s.x, r.z - s.z) < 40);
      return change(() => (i >= 0 ? draft.remove.splice(i, 1) : draft.remove.push({ name: s.key ?? s.name, x: Math.round(s.x * 10) / 10, z: Math.round(s.z * 10) / 10 })));
    }
    // 3. a ring of one removed before: bring it back
    const gone = draft.remove.find((r) => !SPOTS.some((s) => (s.key ?? s.name) === r.name) && d(r) < hit);
    if (gone) return change(() => draft.remove.splice(draft.remove.indexOf(gone), 1));
    // 4. anywhere else: a new zone on the nearest street
    change(() => draft.add.push({ x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, here: true }));
  };

  const toast = (t: string) => {
    const el = document.createElement('div');
    el.className = 'pen-toast';
    el.textContent = t;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  };
  const save = async () => {
    if (!dirty()) return toast('no hay cambios');
    try {
      const r = await fetch('/__zones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft) });
      if (!r.ok) throw new Error(await r.text());
      localStorage.removeItem(DRAFT);
      toast('✔ zonas guardadas: recargando (el mapa se recalcula, unos segundos)…');
      setTimeout(() => location.reload(), 1500); // (vite usually reloads on its own first)
    } catch (e) {
      toast('no se pudo guardar: ' + String(e));
    }
  };
  const discard = () => {
    if (!dirty()) return;
    change(() => (draft = clone(ZONE_EDITS)));
    localStorage.removeItem(DRAFT);
  };
  const undo = () => {
    const h = history.pop();
    if (!h) return;
    draft = h;
    localStorage.setItem(DRAFT, JSON.stringify(draft));
    redraw();
  };

  const showPanel = () => {
    panel.classList.toggle('show', on);
    if (!on) return;
    const gone = SPOTS.filter(markedGone).length + draft.remove.filter((r) => !SPOTS.some((s) => (s.key ?? s.name) === r.name)).length;
    const newOnes = draft.add.filter((a) => !ZONE_EDITS.add.some((b) => b.x === a.x && b.z === a.z)).length;
    const unAdded = ZONE_EDITS.add.filter((a) => !draft.add.some((b) => b.x === a.x && b.z === a.z)).length;
    const total = SPOTS.length - SPOTS.filter(markedGone).length - unAdded + newOnes;
    panel.innerHTML =
      `<b>📍 Zonas de entrega</b>` +
      `<div class="zp-n">${total} <small>zonas${total !== SPOTS.length ? ` (ahora ${SPOTS.length})` : ''}</small></div>` +
      `<div class="zp-key"><i style="--c:${hex(C.live)}"></i>zona <i style="--c:${hex(C.added)}"></i>agregada <i style="--c:${hex(C.gone)}"></i>quitada</div>` +
      `<div class="zp-help">clic en una zona = quitarla (otro clic la deja)<br>clic en una calle = zona nueva ahí<br>arrastrar = mover el mapa</div>` +
      (dirty()
        ? `<div class="zp-pend">sin guardar: ${gone ? `−${gone} ` : ''}${newOnes ? `+${newOnes} ` : ''}${unAdded ? `(−${unAdded} agregadas)` : ''}</div>` +
          `<button data-a="save">Guardar y recargar (Enter)</button><button data-a="undo">Deshacer (⌫)</button><button data-a="discard">Descartar</button>`
        : `<div class="zp-ok">todo guardado</div>`) +
      `<button data-a="close">Cerrar (O)</button>`;
  };
  panel.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest('button')?.dataset.a;
    if (a === 'save') void save();
    else if (a === 'undo') undo();
    else if (a === 'discard') discard();
    else if (a === 'close') setOn(false);
  });

  const penOn = () => !!document.querySelector('.pen-bar.show');
  const setOn = (v: boolean) => {
    on = v && !!flying();
    group.visible = on;
    if (on) redraw();
    else (labels.innerHTML = ''), showPanel();
  };

  // a click (not a drag: dragging still moves the map)
  let down: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    down = on && e.button === 0 && !penOn() ? { x: e.clientX, y: e.clientY } : null;
  }, true);
  canvas.addEventListener('pointerup', (e) => {
    if (!down || !on || penOn()) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 5) return;
    const p = ground(e.clientX, e.clientY);
    if (p) click(p);
  }, true);
  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement)?.closest?.('.lil-gui, input, textarea') || penOn()) return;
    if (e.code === 'KeyO' && flying()) setOn(!on);
    else if (on && e.code === 'Enter') void save();
    else if (on && e.code === 'Backspace') undo();
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  // names over the zones nearest the view's centre; marks resized with the height; off when landing
  let lastY = 0;
  const prev = game.onFrame!;
  game.onFrame = (dt) => {
    prev(dt);
    if (on && !flying()) setOn(false);
    if (!on) return;
    if (Math.abs(game.camera.position.y - lastY) > lastY * 0.15 + 1) (lastY = game.camera.position.y), redraw();
    const v = new THREE.Vector3();
    const shown = marks
      .map((m) => {
        v.set(m.x, surfaceY(m.x, m.z) + 1, m.z).project(game.camera);
        return { m, sx: (v.x * 0.5 + 0.5) * innerWidth, sy: (-v.y * 0.5 + 0.5) * innerHeight, ok: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05, d: Math.hypot(v.x, v.y) };
      })
      .filter((q) => q.ok)
      .sort((a, b) => a.d - b.d)
      .slice(0, 45);
    labels.innerHTML = shown
      .map((q) => `<div style="left:${q.sx}px;top:${q.sy}px;--c:${hex(q.m.color)}">${q.m.text.replace(/</g, '&lt;')}</div>`)
      .join('');
  };
  group.visible = false;
}
