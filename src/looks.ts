// Looks page: the game re-dressed in each candidate art style. Keys 1-4 switch style,
// C toggles a fixed photo camera, H hides the HUD. URL: ?look=cel&photo=1&hud=0&board=1
import './style.css';
import * as THREE from 'three';
import { Game } from './game/game.ts';
import { LOOKS, PHOTO_SPOT, type LookId } from './game/looks.ts';
import { forceItem } from './game/items.ts';
import { groundY } from './sim/level.ts';

const q = new URLSearchParams(location.search);
forceItem(q.get('item') ?? 'bear');
const game = new Game(document.getElementById('game') as HTMLCanvasElement, document.getElementById('hud')!);
await game.init();

const looks = game.looks; // the game already dresses itself; this page just switches styles to compare

const label = document.getElementById('look-label')!;
Object.assign(label.style, {
  position: 'fixed', right: '16px', top: '16px', background: 'rgba(255,248,238,.9)', padding: '8px 14px',
  borderRadius: '12px', font: '600 14px ui-rounded, system-ui', color: '#3a2f2a', pointerEvents: 'none',
});

let photo = q.get('photo') === '1';
const hud = document.getElementById('hud')!;
if (q.get('hud') === '0') hud.style.display = 'none';

function setLook(id: LookId) {
  looks.set(id);
  const i = LOOKS.findIndex((l) => l.id === id);
  label.innerHTML = `<b>${i + 1} · ${LOOKS[i].name}</b> — ${LOOKS[i].note}<br><span style="opacity:.6;font-size:12px">1–4 estilo · C cámara foto · H interfaz · Esc pausa</span>`;
  history.replaceState(null, '', `?${new URLSearchParams({ ...Object.fromEntries(q), look: id })}`);
}
setLook((q.get('look') as LookId) ?? 'toon3d');

addEventListener('keydown', (e) => {
  const n = Number(e.key);
  if (n >= 1 && n <= LOOKS.length) setLook(LOOKS[n - 1].id);
  if (e.code === 'KeyC') photo = !photo;
  if (e.code === 'KeyH') hud.style.display = hud.style.display === 'none' ? '' : 'none';
  if (e.code === 'KeyL') label.style.display = label.style.display === 'none' ? '' : 'none';
});
if (q.get('label') === '0') label.style.display = 'none';

// fixed 3/4 rear camera on the van, so every style is judged on the same shot
const PHOTO = { back: 5.0, side: 3.9, up: 2.5, look: 1.1 };
const up = new THREE.Vector3(0, 1, 0);
let last = performance.now();
game.renderer.info.autoReset = false; // count every pass of the frame, not just the last one
game.renderHook = () => {
  game.renderer.info.reset();
  const now = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (photo) {
    const p = game.car.position();
    const f = game.car.forward();
    const fw = new THREE.Vector3(f.x, 0, f.z).normalize();
    const left = new THREE.Vector3().crossVectors(up, fw);
    game.camera.position.set(p.x, p.y, p.z).addScaledVector(fw, -PHOTO.back).addScaledVector(left, PHOTO.side).add(new THREE.Vector3(0, PHOTO.up, 0));
    game.camera.lookAt(p.x + fw.x * 0.8, p.y + PHOTO.look, p.z + fw.z * 0.8);
  }
  looks.render(dt);
  fpsTick(dt);
};

// FPS box: frames per second, frame time and draw load, averaged over half a second
const fpsEl = document.createElement('div');
Object.assign(fpsEl.style, {
  position: 'fixed', left: '16px', top: '16px', background: 'rgba(30,24,40,.82)', color: '#fff', padding: '8px 12px',
  borderRadius: '10px', font: '600 13px ui-monospace, monospace', pointerEvents: 'none', whiteSpace: 'pre', zIndex: '10',
});
document.body.append(fpsEl);
let fpsN = 0, fpsT = 0, worst = 0;
function fpsTick(dt: number) {
  fpsN++;
  fpsT += dt;
  worst = Math.max(worst, dt);
  if (fpsT < 0.5) return;
  const fps = fpsN / fpsT;
  const info = game.renderer.info.render;
  const col = fps >= 55 ? '#7dff9a' : fps >= 40 ? '#ffd166' : '#ff6b6b';
  fpsEl.innerHTML =
    `<span style="color:${col};font-size:20px">${fps.toFixed(0)} FPS</span> <span style="opacity:.6">cuadros por segundo (60 = fluido)</span>\n` +
    `${((fpsT / fpsN) * 1000).toFixed(1)} ms <span style="opacity:.6">por cuadro (16.7 = 60 FPS)</span>\n` +
    `${(worst * 1000).toFixed(0)} ms <span style="opacity:.6">el cuadro más lento (tirones)</span>\n` +
    `${info.calls} <span style="opacity:.6">llamadas de dibujo a la GPU</span>\n` +
    `${(info.triangles / 1000).toFixed(0)}k <span style="opacity:.6">triángulos dibujados</span>`;
  fpsN = 0;
  fpsT = 0;
  worst = 0;
}
if (q.get('fps') === '0') fpsEl.style.display = 'none';

/** QA helper: drive into the first offer's ring so the customer and item board, then park in town. */
async function board(): Promise<void> {
  const job = game.job;
  const o = job.currentOffer;
  if (!o) return;
  job.acceptOffer();
  game.car.reset({ x: o.ride.from.x, y: 1.2, z: o.ride.from.z }, 0);
  for (let i = 0; i < 200 && job.ride.state !== 'riding'; i++) await new Promise((r) => setTimeout(r, 50));
  game.car.reset({ x: PHOTO_SPOT.x, y: groundY(PHOTO_SPOT.x, PHOTO_SPOT.z) + 1.2, z: PHOTO_SPOT.z }, PHOTO_SPOT.yaw);
  await new Promise((r) => setTimeout(r, 5000)); // let the item finish its hop into the bed
  game.paused = true; // freeze the ride so the customer can't run out of patience mid-photo (P resumes)
  document.body.dataset.ready = '1';
}

game.start();
if (q.get('board') === '1') board();
else document.body.dataset.ready = '1';
Object.assign(window, { game, looks });
