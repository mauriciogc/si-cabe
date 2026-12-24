// Dev pen (user 2026-12-19: "una pluma … que cuando esté volando me permita rayar", to show quickly what to add,
// remove or line up). While flying (F), P turns the pen on: drag draws on the ground itself (strokes stay put when
// the view moves), 1 red = quitar, 2 green = agregar, 3 blue = alinear / mover, 4 yellow = nota. N writes a note on
// the last stroke, Z (or Backspace) undoes, C clears, Enter saves the view: the strokes (world x, z) and a picture go
// to .sketch/ in the project (dev server), where Claude reads them. Everything is also kept in localStorage.
import * as THREE from 'three';
import { surfaceY } from './sim/level.ts';
import type { Game } from './game/game.ts';

const KINDS = [
  { key: '1', name: 'quitar', color: 0xff3b30 },
  { key: '2', name: 'agregar', color: 0x22c55e },
  { key: '3', name: 'alinear', color: 0x2f7dff },
  { key: '4', name: 'nota', color: 0xffc800 },
] as const;
interface Stroke { kind: string; color: number; pts: { x: number; z: number }[]; note: string }
const STORE = 'jalon.sketch.v1';

export function installPen(game: Game, canvas: HTMLElement, flying: () => { enabled: boolean } | null): void {
  let on = false, kind = 0, cur: Stroke | null = null, dirty = false, armC = 0;
  let cleared: Stroke[] = [];
  const strokes: Stroke[] = (() => {
    try {
      return JSON.parse(localStorage.getItem(STORE) ?? '[]');
    } catch {
      return [];
    }
  })();
  const group = new THREE.Group();
  group.renderOrder = 999;
  game.scene.add(group);
  const labels = document.createElement('div');
  labels.className = 'pen-labels';
  document.body.appendChild(labels);
  const bar = document.createElement('div');
  bar.className = 'pen-bar';
  document.body.appendChild(bar);

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  /** Where the pointer meets the ground (march down the ray, then bisect). */
  const ground = (e: PointerEvent): { x: number; z: number } | null => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, game.camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    let prev = 0;
    for (let t = 1; t < 5000; t += Math.max(1, t * 0.01)) {
      const x = o.x + d.x * t, z = o.z + d.z * t;
      if (o.y + d.y * t <= surfaceY(x, z)) {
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
  const redraw = () => {
    for (const c of group.children.slice()) {
      group.remove(c);
      (c as THREE.Mesh).geometry.dispose();
    }
    for (const s of strokes.concat(cur ? [cur] : [])) {
      if (s.pts.length < 1) continue;
      // a ribbon a little over the ground, its width kept readable from up high
      const w = Math.max(0.8, game.camera.position.y * 0.006);
      const pos: number[] = [];
      const pts = s.pts.length === 1 ? [s.pts[0], { x: s.pts[0].x + 0.5, z: s.pts[0].z }] : s.pts;
      for (let k = 0; k + 1 < pts.length; k++) {
        const a = pts[k], b = pts[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const nx = (-(b.z - a.z) / l) * w, nz = ((b.x - a.x) / l) * w;
        const ya = surfaceY(a.x, a.z) + 0.6, yb = surfaceY(b.x, b.z) + 0.6;
        pos.push(a.x + nx, ya, a.z + nz, b.x + nx, yb, b.z + nz, b.x - nx, yb, b.z - nz, a.x + nx, ya, a.z + nz, b.x - nx, yb, b.z - nz, a.x - nx, ya, a.z - nz);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: s.color, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.9 }));
      m.renderOrder = 999;
      m.userData.noLooks = true;
      group.add(m);
    }
  };
  let autoT = 0;
  const save = () => {
    localStorage.setItem(STORE, JSON.stringify(strokes));
    dirty = true;
    // also to the project at once (strokes only; Enter adds the picture)
    clearTimeout(autoT);
    autoT = window.setTimeout(() => {
      const c = game.camera.position;
      fetch('/__sketch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ at: new Date().toISOString(), camera: { x: c.x, y: c.y, z: c.z }, strokes, auto: true }) }).catch(() => {});
    }, 600);
  };
  const showBar = () => {
    bar.classList.toggle('show', on);
    bar.innerHTML =
      KINDS.map((k, i) => `<span class="${i === kind ? 'sel' : ''}" style="--c:#${k.color.toString(16).padStart(6, '0')}">${k.key} ${k.name}</span>`).join('') +
      `<em>arrastra = rayar · N nota · Z deshacer · C C borrar todo · Enter = guardar + copiar imagen · P salir</em>`;
  };
  const toast = (t: string) => {
    const el = document.createElement('div');
    el.className = 'pen-toast';
    el.textContent = t;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2200);
  };
  const send = async () => {
    // a picture of exactly this view (drawn now: the canvas keeps no buffer between frames)
    game.looks.render(0);
    const gl = game.renderer.domElement as HTMLCanvasElement;
    // the picture with the strokes' numbers and notes painted in (they are HTML over the game)
    const cv = document.createElement('canvas');
    (cv.width = gl.width), (cv.height = gl.height);
    const ctx = cv.getContext('2d')!;
    ctx.drawImage(gl, 0, 0);
    const sx = gl.width / innerWidth, sy = gl.height / innerHeight;
    ctx.font = `700 ${Math.round(14 * sx)}px system-ui`;
    ctx.textAlign = 'center';
    for (const el of labels.querySelectorAll<HTMLDivElement>('div')) {
      const x = parseFloat(el.style.left) * sx, y = parseFloat(el.style.top) * sy - 14 * sy, t = el.textContent ?? '';
      const w = ctx.measureText(t).width + 14 * sx;
      ctx.fillStyle = el.style.getPropertyValue('--c');
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - 11 * sy, w, 20 * sy, 9 * sy);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(t, x, y + 4 * sy);
    }
    const png = cv.toDataURL('image/png');
    const c = game.camera.position;
    // saved first (the clipboard can sit waiting on a permission and used to keep the picture from being saved)
    let ok = false;
    try {
      const r = await fetch('/__sketch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ at: new Date().toISOString(), camera: { x: c.x, y: c.y, z: c.z }, strokes, png }) });
      ok = r.ok;
    } catch (e) {
      toast('no se pudo guardar: ' + String(e));
    }
    if (ok) toast(`✔ guardado (${strokes.length} trazos): dile a Claude "ya rayé"`);
    try {
      const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/png'));
      if (blob) {
        await Promise.race([navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 3000))]);
        toast('📋 imagen copiada: pégamela');
      }
    } catch {
      /* (no clipboard here: the saved file is enough) */
    }
    dirty = false;
  };
  const setOn = (v: boolean) => {
    on = v && !!flying();
    const m = flying();
    if (m) m.enabled = !on;
    canvas.style.cursor = on ? 'crosshair' : '';
    showBar();
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (!on || e.button !== 0) return;
    const p = ground(e);
    if (!p) return;
    cur = { kind: KINDS[kind].name, color: KINDS[kind].color, pts: [p], note: '' };
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!on || !cur) return;
    const p = ground(e);
    const last = cur.pts[cur.pts.length - 1];
    if (p && Math.hypot(p.x - last.x, p.z - last.z) > Math.max(0.5, game.camera.position.y * 0.004)) {
      cur.pts.push(p);
      redraw();
    }
    e.stopImmediatePropagation();
  }, true);
  canvas.addEventListener('pointerup', (e) => {
    if (!on || !cur) return;
    strokes.push(cur);
    cur = null;
    redraw();
    save();
    e.stopImmediatePropagation();
  }, true);
  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement)?.closest?.('.lil-gui, input, textarea')) return;
    if (e.code === 'KeyP' && flying()) {
      setOn(!on);
      e.stopImmediatePropagation();
      return;
    }
    if (!on) return;
    const k = KINDS.findIndex((q) => q.key === e.key);
    if (k >= 0) (kind = k), showBar();
    else if (e.code === 'KeyZ' || e.code === 'Backspace') {
      // right after clearing everything, Z brings it all back
      if (!strokes.length && cleared.length) strokes.push(...cleared.splice(0)), toast('↩ trazos recuperados');
      else strokes.pop();
      redraw(), save();
    } else if (e.code === 'KeyC') {
      // (user 2026-12-19 lost a whole sketch to one stray C: twice within 1.5 s, and Z undoes it)
      if (performance.now() - armC > 1500) {
        armC = performance.now();
        toast('presiona C otra vez para borrar todo');
      } else if (strokes.length) {
        cleared = strokes.splice(0);
        armC = 0;
        redraw(), save();
        toast('borrado · Z para recuperarlos');
      }
    }
    else if (e.code === 'KeyN' && strokes.length) {
      const t = prompt('Nota para el último trazo:', strokes[strokes.length - 1].note);
      if (t !== null) (strokes[strokes.length - 1].note = t), save();
    } else if (e.code === 'Enter') void send();
    else return;
    e.stopImmediatePropagation();
    e.preventDefault();
  }, true);

  // numbers (and notes) over each stroke, the ribbons' width following the height; the pen ends with flying
  let lastY = 0;
  const prev = game.onFrame!;
  game.onFrame = (dt) => {
    prev(dt);
    if (on && !flying()) setOn(false);
    group.visible = !!flying() || on;
    if (Math.abs(game.camera.position.y - lastY) > lastY * 0.15 + 1) (lastY = game.camera.position.y), redraw();
    let html = '';
    if (group.visible)
      strokes.forEach((s, i) => {
        const p = s.pts[0], v = new THREE.Vector3(p.x, surfaceY(p.x, p.z) + 1, p.z).project(game.camera);
        if (v.z > 1) return;
        const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight;
        html += `<div style="left:${x}px;top:${y}px;--c:#${s.color.toString(16).padStart(6, '0')}">${i + 1}${s.note ? ' · ' + s.note.replace(/</g, '&lt;') : ''}</div>`;
      });
    labels.innerHTML = html;
  };
  redraw();
  void dirty;
}
