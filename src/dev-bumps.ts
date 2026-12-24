// Dev bump tool (user 2026-12-23: jumps in the asphalt, "tú las marcas"): while flying (F), B shows the jump bumps
// of src/sim/bump-list.ts (read/written by the dev server's /__bumps). The saved ones are built in the game (level.ts
// BUMPS, drawn in the tiles); one that is moved, changed or new gets a green preview hump and a collider of its own
// here (the built one's collider is turned off) until it is saved: saving rewrites the list, the page reloads and
// rebakes (~40 s). Click a street = a new bump
// there, across it (centred on the street, as wide as it + 1 m, along its heading); click one = pick it; drag it =
// move it along the streets; Q / E turn it (Shift = fine); 1 / 2 / 3 = chica / mediana / grande; X = show the flights the other
// way; Supr = delete; G = drop the van 110 m before it to try it; Enter = save. The panel edits name, note, state and
// the numbers. Flights at 60 / 90 / 120 km/h: white = lands clean, red = runs into something, yellow = on top of
// something.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { groundY, streetY, ROADS, BUMPS, BUMP_COLLIDERS } from './sim/level.ts';
import { DEFAULT_TUNING } from './sim/tuning.ts';
import { BUMP_SIZES, bumpMesh, bumpHalf, bumpFlight, vanSweep, type BumpPlan, type BumpSize } from './sim/bumps.ts';
import type { Game } from './game/game.ts';

const DRAFT = 'jalon.bumpDraft.v1';
const SPEEDS = [60, 90, 120];
const COL = { preview: 0x22c55e, pick: 0x22c55e, ok: 0xfff8ee, wall: 0xff3b30, top: 0xffd23f };
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const round = (v: number, k = 10) => Math.round(v * k) / k;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** the street point nearest (x, z) within 25 m: where a bump goes, its heading and width */
function streetAt(x: number, z: number): { x: number; z: number; h: number; w: number } | null {
  let best: { x: number; z: number; h: number; w: number; d: number } | null = null;
  for (const rd of ROADS) {
    if (rd.floor) continue;
    const d = rd.dense;
    for (let i = 0; i + 1 < d.length; i++) {
      const dd = Math.hypot(d[i].x - x, d[i].z - z);
      if (dd < 25 && (!best || dd < best.d)) best = { x: d[i].x, z: d[i].z, h: Math.atan2(d[i + 1].x - d[i].x, d[i + 1].z - d[i].z), w: rd.w, d: dd };
    }
  }
  return best;
}

const local = (b: BumpPlan) => {
  const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), px = Math.cos(b.yaw), pz = -Math.sin(b.yaw), base = groundY(b.x, b.z);
  return { fx, fz, px, pz, base, ground: (l: number, s: number) => groundY(b.x + fx * s + px * l, b.z + fz * s + pz * l) - base };
};

/** an edited bump's preview: its hump just over the drawn asphalt */
function previewGeometry(b: BumpPlan): THREE.BufferGeometry {
  const m = bumpMesh(b, (x, z) => streetY(x, z) + 0.17);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  g.setIndex(new THREE.BufferAttribute(m.idx, 1));
  return g;
}

export function installBumps(game: Game, canvas: HTMLElement, fly: { map: () => { enabled: boolean } | null; drop: (x: number, z: number, yaw: number) => void; look: (x: number, z: number) => void }): void {
  let on = false;
  let saved = '[]';
  let plan: BumpPlan[] = [];
  let pick: BumpPlan | null = null;
  let flip: 1 | -1 = 1;
  const history: string[] = [];

  const group = new THREE.Group();
  const marks = new THREE.Group();
  game.scene.add(group, marks);
  const mat = new THREE.MeshBasicMaterial({ color: COL.preview, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const lineMats = new Map<number, THREE.LineBasicMaterial>();
  const lineMat = (c: number) => lineMats.get(c) ?? (lineMats.set(c, new THREE.LineBasicMaterial({ color: c, depthTest: false, transparent: true })), lineMats.get(c)!);
  const dotGeo = new THREE.SphereGeometry(0.7, 10, 8);
  const dotMats = new Map<number, THREE.MeshBasicMaterial>();
  const dotMat = (c: number) => dotMats.get(c) ?? (dotMats.set(c, new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true })), dotMats.get(c)!);
  const labels = document.createElement('div');
  labels.className = 'pen-labels';
  document.body.appendChild(labels);
  const panel = document.createElement('div');
  panel.className = 'zone-panel bump-panel';
  document.body.appendChild(panel);

  // ---- the bumps in the world: the saved ones are the game's own; an edited or new one gets a preview mesh and a
  // fixed trimesh body here (and its built collider is turned off) ----
  const built = new Map<string, { mesh: THREE.Mesh; body: RAPIER.RigidBody; key: string }>();
  const own = new Set<number>([...BUMP_COLLIDERS.values()].map((c) => c.handle));
  const keyOf = (b: BumpPlan) => [b.x, b.z, b.yaw, b.w, b.h, b.angle, b.size].join();
  const builtKey = new Map(BUMPS.map((b) => [b.id, keyOf(b)]));
  const build = () => {
    const world = game.world;
    for (const [id, c] of BUMP_COLLIDERS) c.setEnabled(plan.some((b) => b.id === id && keyOf(b) === builtKey.get(id)));
    for (const [id, x] of built)
      if (!plan.some((b) => b.id === id && keyOf(b) === x.key)) {
        x.mesh.geometry.dispose();
        group.remove(x.mesh);
        for (let i = 0; i < x.body.numColliders(); i++) own.delete(x.body.collider(i).handle);
        world.removeRigidBody(x.body);
        built.delete(id);
      }
    for (const b of plan) {
      if (built.has(b.id) || keyOf(b) === builtKey.get(b.id)) continue;
      const mesh = new THREE.Mesh(previewGeometry(b), mat);
      mesh.userData.noLooks = true;
      group.add(mesh);
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      const t = bumpMesh(b, streetY);
      own.add(world.createCollider(RAPIER.ColliderDesc.trimesh(t.pos, t.idx, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.9), body).handle);
      built.set(b.id, { mesh, body, key: keyOf(b) });
    }
  };

  // ---- flights ----
  type Fl = ReturnType<typeof bumpFlight> & { kmh: number; color: number; what: string };
  const flights = (b: BumpPlan): Fl[] => {
    const sweep = vanSweep(game.world, b.yaw, (c) => own.has(c.handle) || c.parent() === game.car.body);
    return SPEEDS.map((kmh) => {
      const f = bumpFlight(b, groundY, flip, kmh, DEFAULT_TUNING, sweep);
      const color = f.hit === 'wall' ? COL.wall : f.hit === 'top' ? COL.top : COL.ok;
      const what = f.hit === 'wall' ? 'choca' : f.hit === 'top' ? 'cae encima de algo' : f.air < 0.25 ? 'casi ni despega' : 'cae bien';
      return { ...f, kmh, color, what };
    });
  };

  type Label = { x: number; y: number; z: number; color: number; text: string };
  let tags: Label[] = [];
  const redraw = () => {
    marks.clear();
    tags = [];
    if (!on) return void (labels.innerHTML = '');
    for (const b of plan) {
      tags.push({ x: b.x, y: groundY(b.x, b.z) + b.h + 2.5, z: b.z, color: b === pick ? COL.pick : b.status === 'aprobada' ? 0x2f7d4f : 0xb4523f, text: b.name || `${b.id} · ${b.size}` });
      if (b !== pick) continue;
      for (const f of flights(b)) {
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(f.pts.map((p) => new THREE.Vector3(p.x, p.y + 0.6, p.z))), lineMat(f.color));
        line.renderOrder = 999;
        line.userData.noLooks = true;
        marks.add(line);
        const dot = new THREE.Mesh(dotGeo, dotMat(f.color));
        dot.position.set(f.end.x, f.end.y + 0.6, f.end.z);
        dot.renderOrder = 999;
        dot.userData.noLooks = true;
        marks.add(dot);
        tags.push({ x: f.end.x, y: f.end.y + 1.5, z: f.end.z, color: f.color === COL.ok ? 0x3a2f2a : f.color, text: `${f.kmh} km/h · ${Math.round(f.dist)} m` });
      }
      const L = local(b), half = bumpHalf(b) + 0.3, hw = b.w / 2 + 0.3, y = L.base + 0.4;
      const p = (l: number, s: number) => new THREE.Vector3(b.x + L.fx * s + L.px * l, y + L.ground(l, s), b.z + L.fz * s + L.pz * l);
      const box = new THREE.Line(new THREE.BufferGeometry().setFromPoints([p(-hw, -half), p(hw, -half), p(hw, half), p(-hw, half), p(-hw, -half)]), lineMat(COL.pick));
      box.renderOrder = 999;
      box.userData.noLooks = true;
      marks.add(box);
    }
    showPanel();
  };

  // ---- edits ----
  const store = () => localStorage.setItem(DRAFT, JSON.stringify(plan));
  const change = (f: () => void) => {
    history.push(JSON.stringify(plan));
    if (history.length > 80) history.shift();
    const id = pick?.id;
    f();
    if (id) pick = plan.find((b) => b.id === id) ?? null;
    store();
    build();
    redraw();
  };
  const newId = () => {
    let n = 1;
    while (plan.some((b) => b.id === 'l' + n)) n++;
    return 'l' + n;
  };
  const sized = (b: BumpPlan, size: BumpSize) => {
    b.size = size;
    b.h = BUMP_SIZES[size].h;
    b.angle = BUMP_SIZES[size].angle;
  };
  const camYaw = (h: number, x: number, z: number) => {
    const c = game.camera.position, cam = Math.atan2(x - c.x, z - c.z);
    return Math.abs(Math.atan2(Math.sin(cam - h), Math.cos(cam - h))) <= Math.PI / 2 ? h : h + Math.PI;
  };
  const add = (x: number, z: number) => {
    const st = streetAt(x, z);
    if (!st) return toast('haz clic sobre una calle');
    const b: BumpPlan = { id: newId(), name: '', size: 'chica', x: round(st.x), z: round(st.z), yaw: round(camYaw(st.h, st.x, st.z), 1000), w: st.w + 1, h: 0, angle: 0, status: 'propuesta', note: '' };
    sized(b, 'chica');
    change(() => plan.push(b));
    pick = b;
    redraw();
  };
  const at = (p: { x: number; z: number }) => {
    for (const b of plan) {
      const L = local(b), dx = p.x - b.x, dz = p.z - b.z, s = dx * L.fx + dz * L.fz, l = dx * L.px + dz * L.pz;
      if (Math.abs(s) < bumpHalf(b) + 1.5 && Math.abs(l) < b.w / 2 + 1.5) return b;
    }
    return null;
  };

  // ---- the panel ----
  const num = (k: keyof BumpPlan, label: string, step = 0.1) => `<label>${label}<input type="number" step="${step}" data-k="${k}" value="${pick![k]}"></label>`;
  const showPanel = () => {
    panel.classList.toggle('show', on);
    if (!on) return;
    const dirty = JSON.stringify(plan) !== saved;
    let h = `<b>Saltos en el asfalto</b><div class="zp-help">clic en una calle = loma nueva · clic en una = escogerla · arrastrarla = moverla · Q / E girar (Shift fino) · 1 chica · 2 mediana · 3 grande · X ver el otro sentido · Supr borrar · G probarla</div>`;
    h += `<div class="rp-list">${plan.map((b) => `<button data-go="${b.id}" class="${b === pick ? 'sel' : ''}"><i style="--c:${b.status === 'aprobada' ? '#2f7d4f' : '#b4523f'}"></i>${esc(b.name || `${b.id} · ${b.size}`)}</button>`).join('') || '<em>sin lomas: haz clic en una calle</em>'}</div>`;
    if (pick) {
      const b = pick;
      h += `<div class="rp-edit"><label class="wide">nombre<input data-k="name" value="${esc(b.name)}"></label>`;
      h += `<label>tamaño<select data-k="size"><option${b.size === 'chica' ? ' selected' : ''}>chica</option><option${b.size === 'mediana' ? ' selected' : ''}>mediana</option><option${b.size === 'grande' ? ' selected' : ''}>grande</option></select></label>`;
      h += `<label>estado<select data-k="status"><option${b.status === 'propuesta' ? ' selected' : ''}>propuesta</option><option${b.status === 'aprobada' ? ' selected' : ''}>aprobada</option></select></label>`;
      h += num('h', 'alto', 0.05) + num('angle', 'pendiente °', 0.5) + num('w', 'ancho');
      h += `<label>giro °<input type="number" step="1" data-k="yawDeg" value="${Math.round((b.yaw * 180) / Math.PI)}"></label>`;
      h += `<label class="wide">nota<textarea data-k="note" rows="2">${esc(b.note)}</textarea></label></div>`;
      h += `<div class="zp-help">${(bumpHalf(b) * 2).toFixed(1)} m de largo · sentido ${flip > 0 ? 'de ida' : 'de vuelta'} (X cambia)</div>`;
      h += `<div class="rp-fl">${flights(b).map((f) => `<div><i style="--c:${hex(f.color)}"></i>${f.kmh} km/h: ${Math.round(f.dist)} m, ${f.air.toFixed(1)} s, sube ${f.apex.toFixed(1)} m · ${f.what}</div>`).join('')}</div>`;
      h += `<button data-a="try">Probarla (G)</button><button data-a="del">Borrar (Supr)</button>`;
    }
    h += dirty ? `<div class="zp-pend">sin guardar</div><button data-a="save">Guardar (Enter)</button><button data-a="undo">Deshacer (⌫)</button>` : `<div class="zp-ok">todo guardado</div>`;
    h += `<button data-a="close">Cerrar (B)</button>`;
    panel.innerHTML = h;
  };
  panel.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest('button');
    if (!t) return;
    if (t.dataset.go) {
      pick = plan.find((b) => b.id === t.dataset.go) ?? null;
      if (pick) fly.look(pick.x, pick.z);
      redraw();
    } else if (t.dataset.a === 'save') void save();
    else if (t.dataset.a === 'undo') undo();
    else if (t.dataset.a === 'del') del();
    else if (t.dataset.a === 'try') tryIt();
    else if (t.dataset.a === 'close') setOn(false);
  });
  panel.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement, k = el.dataset.k;
    if (!k || !pick) return;
    change(() => {
      const b = pick!;
      if (k === 'size') sized(b, el.value === 'mediana' || el.value === 'grande' ? el.value : 'chica');
      else if (k === 'status') b.status = el.value === 'aprobada' ? 'aprobada' : 'propuesta';
      else if (k === 'name' || k === 'note') b[k] = el.value;
      else if (k === 'yawDeg') b.yaw = round((Number(el.value) * Math.PI) / 180, 1000);
      else {
        const v = Math.max(0.05, Number(el.value));
        if (Number.isFinite(v)) (b as unknown as Record<string, number>)[k] = round(v, 100);
      }
    });
  });

  const toast = (t: string) => {
    const el = document.createElement('div');
    el.className = 'pen-toast';
    el.textContent = t;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  };
  const save = async () => {
    try {
      const res = await fetch('/__bumps', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(plan) });
      if (!res.ok) throw new Error(await res.text());
      saved = JSON.stringify(plan);
      localStorage.removeItem(DRAFT);
      toast('lomas guardadas: la página se recarga y se rehornea (~40 s)');
      showPanel();
    } catch (err) {
      toast('no se pudo guardar: ' + String(err));
    }
  };
  const undo = () => {
    const h = history.pop();
    if (!h) return;
    const id = pick?.id;
    plan = JSON.parse(h);
    pick = plan.find((b) => b.id === id) ?? null;
    store();
    build();
    redraw();
  };
  const del = () => {
    if (!pick) return;
    const b = pick;
    pick = null;
    change(() => plan.splice(plan.indexOf(b), 1));
  };
  const tryIt = () => {
    if (!pick) return;
    // 110 m before it along its street, the way the flights show
    const fx = Math.sin(pick.yaw) * flip, fz = Math.cos(pick.yaw) * flip;
    const st = streetAt(pick.x - fx * 110, pick.z - fz * 110);
    const x = st?.x ?? pick.x - fx * 110, z = st?.z ?? pick.z - fz * 110;
    fly.drop(x, z, Math.atan2(pick.x - x, pick.z - z));
  };
  const setOn = (v: boolean) => {
    on = v && !!fly.map();
    redraw();
    showPanel();
  };

  // ---- mouse ----
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const ground = (cx: number, cy: number): { x: number; z: number } | null => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    rc.setFromCamera(ndc, game.camera);
    const o = rc.ray.origin, d = rc.ray.direction;
    let prev = 0;
    for (let t = 1; t < 5000; t += Math.max(1, t * 0.01)) {
      if (o.y + d.y * t <= groundY(o.x + d.x * t, o.z + d.z * t)) {
        let a = prev, c = t;
        for (let i = 0; i < 20; i++) {
          const m = (a + c) / 2;
          if (o.y + d.y * m <= groundY(o.x + d.x * m, o.z + d.z * m)) c = m;
          else a = m;
        }
        return { x: o.x + d.x * c, z: o.z + d.z * c };
      }
      prev = t;
    }
    return null;
  };
  const penOn = () => !!document.querySelector('.pen-bar.show');
  let down: { x: number; y: number; drag: BumpPlan | null; moved: boolean } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    down = null;
    if (!on || e.button !== 0 || penOn()) return;
    const p = ground(e.clientX, e.clientY);
    const b = p && at(p);
    down = { x: e.clientX, y: e.clientY, drag: b && b === pick ? b : null, moved: false };
    if (down.drag) {
      history.push(JSON.stringify(plan));
      e.stopImmediatePropagation();
      canvas.setPointerCapture(e.pointerId);
    }
  }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!down?.drag) return;
    const p = ground(e.clientX, e.clientY);
    const st = p && streetAt(p.x, p.z);
    if (!st) return;
    down.moved = true;
    const b = down.drag;
    b.x = round(st.x);
    b.z = round(st.z);
    b.yaw = round(Math.abs(Math.atan2(Math.sin(st.h - b.yaw), Math.cos(st.h - b.yaw))) <= Math.PI / 2 ? st.h : st.h + Math.PI, 1000);
    b.w = st.w + 1;
    build();
    redraw();
    e.stopImmediatePropagation();
  }, true);
  canvas.addEventListener('pointerup', (e) => {
    if (!down || !on) return;
    const d = down;
    down = null;
    if (d.drag) {
      if (d.moved) store();
      else history.pop();
      return;
    }
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return;
    const p = ground(e.clientX, e.clientY);
    if (!p) return;
    const b = at(p);
    if (b) pick = b;
    else if (pick) pick = null;
    else add(p.x, p.z);
    redraw();
  }, true);

  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement)?.closest?.('.lil-gui, input, textarea, select') || penOn()) return;
    if (e.code === 'KeyB' && fly.map()) setOn(!on);
    else if (!on) return;
    else if (e.code === 'Enter') void save();
    else if (e.code === 'Backspace') undo();
    else if (pick && (e.code === 'KeyQ' || e.code === 'KeyE')) {
      const step = ((e.shiftKey ? 1 : 5) * Math.PI) / 180;
      change(() => (pick!.yaw = round(pick!.yaw + (e.code === 'KeyQ' ? step : -step), 1000)));
    } else if (pick && (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3')) change(() => sized(pick!, e.code === 'Digit1' ? 'chica' : e.code === 'Digit2' ? 'mediana' : 'grande'));
    else if (pick && e.code === 'KeyX') (flip = flip > 0 ? -1 : 1), redraw();
    else if (pick && e.code === 'Delete') del();
    else if (pick && e.code === 'KeyG') tryIt();
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  const prev = game.onFrame!;
  const v = new THREE.Vector3();
  game.onFrame = (dt) => {
    prev(dt);
    if (on && !fly.map()) setOn(false);
    if (!on) return;
    labels.innerHTML = tags
      .map((t) => {
        v.set(t.x, t.y, t.z).project(game.camera);
        if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return '';
        return `<div style="left:${(v.x * 0.5 + 0.5) * innerWidth}px;top:${(-v.y * 0.5 + 0.5) * innerHeight}px;--c:${hex(t.color)}">${esc(t.text)}</div>`;
      })
      .join('');
  };

  void fetch('/__bumps', { cache: 'no-store' })
    .then((r) => r.json())
    .then((list: BumpPlan[]) => {
      saved = JSON.stringify(list);
      let draft: BumpPlan[] | null = null;
      try {
        draft = JSON.parse(localStorage.getItem(DRAFT) ?? 'null');
      } catch {
        /* ignore */
      }
      plan = Array.isArray(draft) ? draft : list;
      build();
      redraw();
    })
    .catch(() => {});
}
