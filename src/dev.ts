// Dev page: the game plus live tuning. Not shipped in the player bundle's entry.
import './style.css';
import GUI from 'lil-gui';
import type * as THREE from 'three';
import { loadStep, loadDone } from './load-screen.ts';
import { Game, DEFAULT_CAM, DEFAULT_FEEL } from './game/game.ts';
import { DEFAULT_TUNING, saveTuning, clearTuning, type CarTuning } from './sim/tuning.ts';
import { ITEMS, forceItem } from './game/items.ts';
import { SHIFT } from './sim/shift.ts';
import { UNLOCKS, type VanState } from './sim/garage.ts';
import { VANS, VAN_IDS, type VanId } from './sim/vans.ts';
import { surfaceY, SPOTS, MAP_HALF } from './sim/level.ts';
import { paintBase, MAP_PX_PER_M } from './game/minimap.ts';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { installPen } from './dev-pen.ts';
import { installZones } from './dev-zones.ts';
import { installBumps } from './dev-bumps.ts';
import { installAudit } from './dev-audit.ts';
import { installReview } from './dev-review.ts';

const CAM_KEY = 'jalon.cam.v1';
const FEEL_KEY = 'jalon.feel.v1';

document.body.classList.add('dev'); // dev layout: the tuning panel sits under the GPS (style.css)
const game = new Game(document.getElementById('game') as HTMLCanvasElement, document.getElementById('hud')!, { dev: true });
await game.init(loadStep);
try {
  Object.assign(game.cam, JSON.parse(localStorage.getItem(CAM_KEY) ?? '{}'));
  Object.assign(game.feel, JSON.parse(localStorage.getItem(FEEL_KEY) ?? '{}'));
} catch {
  /* ignore */
}
game.start();
loadDone(() => game.ui.readyUp());

const t = game.tuning;
const gui = new GUI({ title: '¡Sí Cabe! · dev', width: 320 });
const apply = () => {
  game.applyTuning(t);
  saveTuning(t);
};
const ranges: Record<keyof CarTuning, [number, number, number, string]> = {
  gravity: [5, 40, 0.5, 'Física'],
  mass: [300, 3000, 50, 'Física'],
  comHeight: [-1, 0.3, 0.01, 'Física'],
  inertiaScale: [0.3, 4, 0.05, 'Física'],
  wheelRadius: [0.25, 0.7, 0.01, 'Suspensión'],
  restLength: [0.1, 0.8, 0.01, 'Suspensión'],
  stiffness: [10, 150, 1, 'Suspensión'],
  compression: [0.5, 10, 0.1, 'Suspensión'],
  relaxation: [0.5, 10, 0.1, 'Suspensión'],
  maxTravel: [0.05, 0.8, 0.01, 'Suspensión'],
  engineForce: [2000, 40000, 500, 'Motor'],
  reverseForce: [1000, 20000, 500, 'Motor'],
  brakeForce: [2000, 60000, 500, 'Motor'],
  topSpeed: [8, 60, 0.5, 'Motor'],
  reverseTopSpeed: [2, 20, 0.5, 'Motor'],
  coastDrag: [0, 15, 0.1, 'Motor'],
  brakeAssist: [0, 80, 1, 'Motor'],
  steerLow: [0.1, 1.0, 0.01, 'Dirección'],
  steerHigh: [0.02, 0.8, 0.01, 'Dirección'],
  steerFadeSpeed: [2, 50, 0.5, 'Dirección'],
  steerRate: [1, 30, 0.5, 'Dirección'],
  frictionSlip: [0.5, 20, 0.1, 'Agarre'],
  sideStiffness: [0.1, 3, 0.05, 'Agarre'],
  handbrakeSideStiffness: [0, 2, 0.05, 'Agarre'],
  yawRate: [0.5, 6, 0.05, 'Asistencias arcade'],
  yawAssist: [0, 30, 0.5, 'Asistencias arcade'],
  handbrakeYawBoost: [1, 3, 0.05, 'Asistencias arcade'],
  gripAssist: [0, 30, 0.5, 'Asistencias arcade'],
  handbrakeGrip: [0, 10, 0.1, 'Asistencias arcade'],
  downforce: [0, 600, 5, 'Asistencias arcade'],
  slopeUp: [0, 1.2, 0.05, 'Pendientes'],
  slopeDown: [-0.5, 1.2, 0.05, 'Pendientes'],
  slopeMaxSpeed: [1, 1.6, 0.05, 'Pendientes'],
  hillHold: [0, 1, 0.05, 'Pendientes'],
  airUpright: [0, 15, 0.1, 'Aire'],
  airYaw: [0, 6, 0.1, 'Aire'],
  jumpLift: [1, 2.5, 0.05, 'Aire'],
  fallGravity: [1, 4, 0.05, 'Aire'],
};
// The six knobs that matter most, with plain names. Everything else lives in "Avanzado".
const main = gui.addFolder('Lo principal');
const MAIN: [keyof CarTuning, string][] = [
  ['topSpeed', 'Velocidad máxima'],
  ['engineForce', 'Aceleración'],
  ['brakeAssist', 'Frenado (más = frena en seco)'],
  ['yawRate', 'Giro (qué tan cerrado)'],
  ['gripAssist', 'Agarre (bajo = derrapa)'],
  ['jumpLift', 'Salto en lomas'],
  ['fallGravity', 'Caída (más = baja rápido)'],
];
for (const [key, label] of MAIN) {
  const [min, max, step] = ranges[key];
  main.add(t, key, min, max, step).name(label).onChange(apply).listen();
}

const adv = gui.addFolder('Avanzado');
adv.close();
const folders = new Map<string, GUI>();
for (const key of Object.keys(DEFAULT_TUNING) as (keyof CarTuning)[]) {
  const [min, max, step, folder] = ranges[key];
  if (!folders.has(folder)) folders.set(folder, adv.addFolder(folder));
  folders.get(folder)!.add(t, key, min, max, step).onChange(apply).listen();
}
for (const f of folders.values()) f.close();

const saveCam = () => localStorage.setItem(CAM_KEY, JSON.stringify(game.cam));
const camF = adv.addFolder('Cámara');
camF.add(game.cam, 'dist', 3, 20, 0.1).onChange(saveCam);
camF.add(game.cam, 'height', 1, 12, 0.1).onChange(saveCam);
camF.add(game.cam, 'lookAhead', 0, 12, 0.1).onChange(saveCam);
camF.add(game.cam, 'lookHeight', 0, 4, 0.1).onChange(saveCam);
camF.add(game.cam, 'follow', 1, 30, 0.5).onChange(saveCam);
camF.add(game.cam, 'yawFollow', 0.5, 20, 0.1).onChange(saveCam);
camF.add(game.cam, 'fovBase', 35, 90, 1).onChange(saveCam);
camF.add(game.cam, 'fovSpeed', 0, 1.5, 0.01).onChange(saveCam);
camF.add(game.cam, 'shake', 0, 3, 0.05).onChange(saveCam);
camF.close();

const saveFeel = () => localStorage.setItem(FEEL_KEY, JSON.stringify(game.feel));
const feelF = adv.addFolder('Sensación (visual)');
feelF.add(game.feel, 'lean', 0, 0.05, 0.001).onChange(saveFeel);
feelF.add(game.feel, 'pitch', 0, 0.05, 0.001).onChange(saveFeel);
feelF.add(game.feel, 'springK', 20, 500, 5).onChange(saveFeel);
feelF.add(game.feel, 'springDamp', 1, 40, 0.5).onChange(saveFeel);
feelF.add(game.feel, 'squash', 0, 0.12, 0.002).onChange(saveFeel);
feelF.close();

const dbg = { physicsLines: false, timeScale: 1 };
const dbgF = adv.addFolder('Debug');
dbgF.add(dbg, 'physicsLines').name('líneas de física').onChange((v: boolean) => game.setDebug(v));
dbgF.add(dbg, 'timeScale', 0.05, 1.5, 0.05).name('cámara lenta').onChange((v: number) => (game.timeScale = v));
dbgF.add({ reset: () => game.resetCar() }, 'reset').name('volver al camino (T)');

const actions = {
  copy: () => navigator.clipboard.writeText(JSON.stringify({ tuning: t, cam: game.cam, feel: game.feel }, null, 2)),
  defaults: () => {
    clearTuning();
    localStorage.removeItem(CAM_KEY);
    localStorage.removeItem(FEEL_KEY);
    Object.assign(t, DEFAULT_TUNING);
    Object.assign(game.cam, DEFAULT_CAM);
    Object.assign(game.feel, DEFAULT_FEEL);
    game.applyTuning(t);
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
  },
  lab: () => open('lab.html', '_blank'),
};
adv.add(actions, 'copy').name('copiar JSON del tuning');
// the van driven (docs/camionetas.md, first look): swaps body, tuning and model where it stands; not with a ride on
const vanSel = { camioneta: game.van as VanId };
const vanOpts = Object.fromEntries(VAN_IDS.map((id) => [VANS[id].name, id]));
const vanCtl = gui.add(vanSel, 'camioneta', vanOpts).name('camioneta').onChange((v: VanId) => {
  if (game.setVan(v)) return vanCtl.name('camioneta');
  vanSel.camioneta = game.van;
  vanCtl.updateDisplay();
  vanCtl.name('camioneta (termina la entrega)');
});
const itemSel = { objeto: 'auto' };
const itemOpts: Record<string, string> = { 'alternar (auto)': 'auto' };
for (const d of ITEMS) itemOpts[d.label] = d.id;
gui.add(itemSel, 'objeto', itemOpts).name('siguiente objeto').onChange((v: string) => forceItem(v === 'auto' ? null : v));
const shiftF = gui.addFolder('Turno').close();
shiftF
  .add(SHIFT, 'length', 30, 600, 10)
  .name('duración (s)')
  .onChange((v: number) => (game.job.shift.length = v));
shiftF.add({ end: () => (game.job.shift.time = game.job.shift.length) }, 'end').name('⏭ terminar el turno ya');
shiftF.add({ again: () => game.newShift() }, 'again').name('↺ turno nuevo');
// Mi cochera: set each van's state by hand (to see them in the garage); open the garage after changing them
const garF = gui.addFolder('Cochera').close();
const garage = game.job.garage;
const garSel = Object.fromEntries((Object.keys(UNLOCKS) as (keyof typeof UNLOCKS)[]).map((id) => [id, garage.state(id)])) as Record<keyof typeof UNLOCKS, VanState>;
const setVanState = (id: keyof typeof UNLOCKS, st: VanState) => {
  const s = garage.save, u = UNLOCKS[id];
  s.owned = s.owned.filter((x) => x !== id);
  if (st === 'owned') s.owned.push(id);
  if (st === 'covered') s.stats[u.need[0].stat] = Math.min(s.stats[u.need[0].stat], u.need[0].goal - 1);
  else for (const n of u.need) s.stats[n.stat] = Math.max(s.stats[n.stat], n.goal);
  if (!s.owned.includes(s.equipped)) s.equipped = 'chiquita';
  garage.write();
};
const garCtls = (Object.keys(garSel) as (keyof typeof UNLOCKS)[]).map((id) =>
  garF.add(garSel, id, { tapada: 'covered', 'lista para comprar': 'ready', 'mía': 'owned' }).name(VANS[id].name).onChange((v: VanState) => setVanState(id, v)),
);
const garAll = (st: VanState) => {
  for (const id of Object.keys(garSel) as (keyof typeof UNLOCKS)[]) setVanState(id, (garSel[id] = st));
  garCtls.forEach((c) => c.updateDisplay());
};
garF.add({ f: () => garAll('owned') }, 'f').name('✔ todas mías');
garF.add({ f: () => garAll('ready') }, 'f').name('todas listas para comprar');
garF.add({ f: () => garAll('covered') }, 'f').name('↺ todas tapadas');
garF.add({ f: () => game.job.spend(-10000) }, 'f').name('+ $10,000 a la cartera');
const trafF = gui.addFolder('Tráfico').close();
trafF.add(game.traffic, 'enabled').name('activo');
trafF.add(game.traffic, 'perKm', 0, 16, 0.5).name('carros por km');
gui.add(actions, 'defaults').name('↺ volver a como estaba');
gui.add(actions, 'lab').name('abrir lab ↗');

// live stats
const stats = document.createElement('div');
stats.id = 'stats';
document.body.appendChild(stats);
let fps = 60;
game.onFrame = (dt) => {
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  const c = game.car;
  stats.textContent =
    `fps   ${fps.toFixed(0)}\n` +
    `vel   ${c.speed().toFixed(1)} m/s\n` +
    `lat   ${c.lateralSpeed().toFixed(1)} m/s\n` +
    `ruedas ${c.grounded}/4  aire ${c.airTime.toFixed(2)} s\n` +
    `volante ${(c.steerAngle * 57.3).toFixed(0)}°  up.y ${c.up().y.toFixed(2)}`;
};
// ---- fly over the map (F), Google-Maps style: drag = move the map, right-drag = turn/tilt, wheel = zoom,
// WASD also moves. G drops the van at the centre of the view. The world holds still meanwhile.
const flyHelp = document.createElement('div');
flyHelp.className = 'fly-help';
flyHelp.innerHTML =
  '<b>volando</b> · <b>O</b> zonas de entrega · <b>B</b> saltos en el asfalto · <b>P</b> pluma para rayar · arrastra = mover · clic derecho = girar / inclinar · rueda = acercar · WASD también mueve · <b>G</b> bajar la camioneta en el centro · <b>H</b> vista limpia · <b>F</b> salir';
document.body.appendChild(flyHelp);
const flyKeys = new Set<string>();
let flyFog: { near: number; far: number } | null = null; // the game's fog, put back when landing
let flyClip: { near: number; far: number } | null = null; // the camera's near/far, put back when landing
let map: MapControls | null = null;
// clean view (H while flying): every overlay off (HUD, offers, GPS, lil-gui, stats, help, dev panels) and the stop's
// ring / curtain out of the scene, so only the map shows
let clean = false;
const setClean = (on: boolean) => {
  clean = on;
  document.body.classList.toggle('fly-clean', on);
  const g = game.job.marker.group;
  if (on) g.removeFromParent();
  else game.scene.add(g);
};
const setFly = (on: boolean) => {
  if (!on && clean) setClean(false);
  game.freeCam = on;
  game.timeScale = on ? 0 : 1; // (and WASD doesn't drive the van)
  flyHelp.classList.toggle('show', on);
  map?.dispose();
  map = null;
  const fog = game.scene.fog as THREE.Fog | null;
  if (fog && on) flyFog ??= { near: fog.near, far: fog.far };
  if (fog && !on && flyFog) (fog.near = flyFog.near), (fog.far = flyFog.far), (flyFog = null);
  if (!on && flyClip) {
    game.camera.near = flyClip.near;
    game.camera.far = flyClip.far;
    game.camera.updateProjectionMatrix();
    flyClip = null;
  }
  if (!on) return;
  flyClip ??= { near: game.camera.near, far: game.camera.far };
  const c = game.camera, p = game.car.position();
  c.position.set(p.x, p.y + 140, p.z - 110);
  c.far = 4000;
  c.updateProjectionMatrix();
  map = new MapControls(c, canvas);
  map.target.set(p.x, p.y, p.z);
  map.enableDamping = true;
  map.dampingFactor = 0.12;
  map.zoomSpeed = 1.2;
  map.minDistance = 15;
  map.maxDistance = 2500;
  map.maxPolarAngle = Math.PI * 0.47;
  map.update();
};
addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement)?.closest?.('.lil-gui')) return;
  if (e.code === 'KeyF') setFly(!map);
  else if (map && e.code === 'KeyH') setClean(!clean);
  else if (map && e.code === 'KeyG') {
    const t = map.target;
    const c = game.camera.position;
    game.car.reset({ x: t.x, y: surfaceY(t.x, t.z) + 1.5, z: t.z }, Math.atan2(t.x - c.x, t.z - c.z));
    setFly(false);
  }
  if (map) flyKeys.add(e.code);
});
addEventListener('keyup', (e) => flyKeys.delete(e.code));
addEventListener('blur', () => flyKeys.clear());
const canvas = document.getElementById('game')!;
canvas.addEventListener('contextmenu', (e) => map && e.preventDefault());
const flyStep = (dt: number) => {
  if (!map) return;
  const c = game.camera, t = map.target;
  // WASD: move along the ground, faster the higher you are
  const fx = t.x - c.position.x, fz = t.z - c.position.z, fl = Math.hypot(fx, fz) || 1;
  const ux = fx / fl, uz = fz / fl, v = Math.max(20, c.position.distanceTo(t)) * 0.9 * dt;
  let mx = 0, mz = 0;
  if (flyKeys.has('KeyW')) (mx += ux), (mz += uz);
  if (flyKeys.has('KeyS')) (mx -= ux), (mz -= uz);
  if (flyKeys.has('KeyA')) (mx += uz), (mz -= ux);
  if (flyKeys.has('KeyD')) (mx -= uz), (mz += ux);
  c.position.x += mx * v;
  c.position.z += mz * v;
  t.x += mx * v;
  t.z += mz * v;
  t.y = surfaceY(t.x, t.z); // the pivot rides on the ground
  map.update();
  if (c.position.y < surfaceY(c.position.x, c.position.z) + 2) c.position.y = surfaceY(c.position.x, c.position.z) + 2;
  // the game's fog (205–775 m) turned the whole map sky-blue from up high: push it out with the view
  const fog = game.scene.fog as THREE.Fog | null;
  if (fog && flyFog) {
    const d = c.position.distanceTo(t);
    fog.near = Math.max(flyFog.near, d * 1.5);
    fog.far = Math.min(c.far, Math.max(flyFog.far, d * 1.5 + 1600));
  }
  // near grows with the height: 0.1–4000 m left no depth precision and the stacked layers (ground, road, pads,
  // stripes) flickered through each other from up high
  const near = Math.max(0.1, (c.position.y - t.y) * 0.05);
  if (Math.abs(near - c.near) > c.near * 0.1) {
    c.near = near;
    c.updateProjectionMatrix();
  }
};
gui.add({ fly: () => setFly(!map) }, 'fly').name('✈ volar por el mapa (F)');
installPen(game, canvas, () => map);
installZones(game, canvas, () => map);
installBumps(game, canvas, {
  map: () => map,
  // drop the van there, facing yaw, and land (G in the bump tool: try one from a run-up)
  drop: (x, z, yaw) => {
    if (map) setFly(false);
    game.car.reset({ x, y: surfaceY(x, z) + 1.5, z }, yaw);
  },
  look: (x, z) => {
    const y = surfaceY(x, z);
    map!.target.set(x, y, z);
    game.camera.position.set(x + 30, y + 45, z + 30);
    map!.update();
  },
});
installAudit(game, gui, {
  // look at a point from above (fly mode, the pivot on it)
  look: (x, y, z) => {
    if (!map) setFly(true);
    const c = game.camera;
    map!.target.set(x, y, z);
    c.position.set(x + 18, y + 55, z + 18);
    map!.update();
  },
  // drop the van there, along the road
  drive: (x, z, yaw) => {
    if (map) setFly(false);
    game.car.reset({ x: x - Math.sin(yaw) * 25, y: surfaceY(x - Math.sin(yaw) * 25, z - Math.cos(yaw) * 25) + 1.5, z: z - Math.cos(yaw) * 25 }, yaw);
  },
});
installReview(game, {
  fly: (cx, cy, cz, tx, ty, tz) => {
    if (!map) setFly(true);
    game.camera.position.set(cx, cy, cz);
    map!.target.set(tx, ty, tz);
    map!.update();
  },
  land: () => map && setFly(false),
});
gui.add({ review: () => (window as unknown as { review: { open: () => void } }).review.open() }, 'review').name('🔎 World Review (J)');
const prevFrame = game.onFrame!;
game.onFrame = (dt) => {
  prevFrame(dt);
  flyStep(dt);
};
// ---- map (Z / M): the piece of the map around the van, zone dots, the target; click a zone to put the van there
const zmap = document.createElement('canvas');
zmap.className = 'zone-map';
document.body.appendChild(zmap);
let mapSpan = 700; // metres across the shorter side of the screen; the wheel zooms
const drawZoneMap = () => {
  const D = devicePixelRatio;
  const W = (zmap.width = innerWidth * D), H = (zmap.height = innerHeight * D);
  const g = zmap.getContext('2d')!;
  const base = paintBase();
  const car = game.car.position(), info = game.job.mapInfo();
  // the piece of the map around the van (user: just where I am, purely visual)
  const ppm = Math.min(W, H) / mapSpan; // screen px per metre
  const toS = (x: number, z: number) => [W / 2 + (car.x - x) * ppm, H / 2 + (car.z - z) * ppm];
  g.fillStyle = '#9fd3ea';
  g.fillRect(0, 0, W, H);
  const [bx, by] = toS(MAP_HALF, MAP_HALF), k = ppm / MAP_PX_PER_M;
  g.imageSmoothingEnabled = true;
  g.drawImage(base, bx, by, base.width * k, base.height * k);
  // drop-off zones: plain dots, no names
  for (const sp of SPOTS) {
    const [x, y] = toS(sp.zone.x, sp.zone.z);
    if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    g.beginPath();
    g.arc(x, y, 5 * D, 0, Math.PI * 2);
    g.fillStyle = '#ff8a3d';
    g.fill();
    g.lineWidth = 2 * D;
    g.strokeStyle = '#fff';
    g.stroke();
  }
  // the target (pickup or drop-off): a pulsing ring, pinned to the edge when off screen
  if (info.target) {
    let [x, y] = toS(info.target.x, info.target.z);
    const m = 30 * D;
    x = Math.max(m, Math.min(W - m, x));
    y = Math.max(m, Math.min(H - m, y));
    const pulse = 1 + 0.25 * Math.sin(performance.now() / 180);
    g.beginPath();
    g.arc(x, y, 16 * D * pulse, 0, Math.PI * 2);
    g.lineWidth = 4 * D;
    g.strokeStyle = info.color;
    g.stroke();
    g.beginPath();
    g.arc(x, y, 7 * D, 0, Math.PI * 2);
    g.fillStyle = info.color;
    g.fill();
  }
  // the van: a red arrow pointing where it faces, always at the centre
  const f = game.car.forward();
  g.save();
  g.translate(W / 2, H / 2);
  g.rotate(Math.atan2(-f.x, f.z)); // screen: world +x is left, +z is up; the arrow is drawn pointing up
  g.beginPath();
  g.moveTo(0, -14 * D);
  g.lineTo(9 * D, 10 * D);
  g.lineTo(0, 5 * D);
  g.lineTo(-9 * D, 10 * D);
  g.closePath();
  g.fillStyle = '#e8453c';
  g.fill();
  g.lineWidth = 2.5 * D;
  g.strokeStyle = '#fff';
  g.stroke();
  g.restore();
  g.font = `700 ${12 * D}px system-ui, sans-serif`;
  g.fillStyle = 'rgba(58,47,42,.6)';
  g.fillText('rueda = zoom · clic en una zona = ir · Z / M cerrar', 16 * D, H - 16 * D);
  (zmap as unknown as { toWorld: (sx: number, sy: number) => [number, number] }).toWorld = (sx, sy) => [
    car.x - (sx * D - W / 2) / ppm,
    car.z - (sy * D - H / 2) / ppm,
  ];
};
zmap.addEventListener('wheel', (e) => {
  e.preventDefault();
  mapSpan = Math.max(150, Math.min(3400, mapSpan * Math.exp(e.deltaY * 0.0015)));
  drawZoneMap();
}, { passive: false });
let zoneMapTimer = 0;
const setZoneMap = (on: boolean) => {
  zmap.classList.toggle('show', on);
  clearInterval(zoneMapTimer);
  if (on) {
    drawZoneMap();
    zoneMapTimer = window.setInterval(drawZoneMap, 100); // live: the van moves under it (the game keeps running)
  }
};
addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement)?.closest?.('.lil-gui')) return;
  if (e.code === 'KeyZ' || e.code === 'KeyM') setZoneMap(!zmap.classList.contains('show'));
});
zmap.addEventListener('click', (e) => {
  const [x, z] = (zmap as unknown as { toWorld: (sx: number, sy: number) => [number, number] }).toWorld(e.clientX, e.clientY);
  let best = SPOTS[0], bd = Infinity;
  for (const sp of SPOTS) {
    const d = Math.hypot(sp.zone.x - x, sp.zone.z - z);
    if (d < bd) (bd = d), (best = sp);
  }
  const yaw = Math.atan2(best.zone.x - best.x, best.zone.z - best.z) + Math.PI / 2;
  game.car.reset({ x: best.x, y: surfaceY(best.x, best.z) + 1.5, z: best.z }, yaw);
  setZoneMap(false);
});
gui.add({ zones: () => setZoneMap(!zmap.classList.contains('show')) }, 'zones').name('🗺 mapa de zonas (Z)');

gui.close(); // the tuning folders aren't needed for now: the title bar is the button

(window as unknown as { game: Game }).game = game; // for scripted QA
