// Vitrina (dev, 2026-12-21): the new models before they go into the game, in the game's real look (Looks 'toon3d':
// toon steps + ink hulls). Row 1: the player's vans, La Chiquita and the four unlockable ones (van-model.ts); row 2: the 5 traffic cars
// (traffic-cars.ts), near LOD, each in its palette's colours; row 3: their far LOD; row 4: the people (people-kit.ts,
// when it exists); row 5: the townsfolk (walker-kit.ts); row 6: the items (items.ts). Drag to orbit, wheel to zoom; keys: Space turntable, B brake
// lights, R reverse, A animate the van (steer / idle / load sag), C next colour, 1–6 focus a row, F far LOD only,
// W the townsfolk's act, G their far figure, I items' fake sway, K a bump.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createRenderer, createScene } from './game/view.ts';
import { Looks } from './game/looks.ts';
import { buildVanView, applyVanAnim, type VanView } from './game/van-model.ts';
import { VANS, VAN_IDS } from './sim/vans.ts';
import { DEFAULT_TUNING } from './sim/tuning.ts';
import { WALKER_KINDS, WalkerDraw, ACTS, newPose, poseLimbs } from './game/walker-kit.ts';
import { ITEMS } from './game/items.ts';
import { TRAFFIC_CAR_KINDS, TRAFFIC_CAR_PALETTE, TAIL_DIM, TAIL_BRAKE, GROUND_Y, BEACON_X, BEACON_ON, trafficCarParts, type TrafficCarKind } from './game/traffic-cars.ts';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = createRenderer(canvas);
const { scene, sun } = createScene();
scene.fog = null;
scene.background = new THREE.Color(0xfbf1dc);
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
camera.position.set(10, 7, 14);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.8, -3);
controls.enableDamping = true;
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20 });

const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.MeshStandardMaterial({ color: 0xf3e6cc, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const label = (text: string, x: number, z: number) => {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1f5f5e';
  g.font = '800 54px ui-rounded, system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.5), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.01, z);
  m.userData.noLooks = true;
  scene.add(m);
};

// row 1 (z 0): the player's vans side by side, La Chiquita first (sim/vans.ts, van-model.ts), with their tris
const spinners: THREE.Object3D[] = [];
const vans: VanView[] = VAN_IDS.map((id, i) => {
  const v = buildVanView(scene, id), d = VANS[id], rest = d.wheels?.restLength ?? DEFAULT_TUNING.restLength;
  // (in the game physics places the wheels every frame (car.wheelVisual): here at the van's mounts, suspension at rest)
  const g = d.geo;
  const mounts = [[g.wheelX, g.wheelZF], [-g.wheelX, g.wheelZF], [g.wheelX, g.wheelZR], [-g.wheelX, g.wheelZR]];
  v.wheels.forEach((w, j) => w.position.set(mounts[j][0], g.wheelY - rest + 0.1, mounts[j][1]));
  v.root.position.set((i - (VAN_IDS.length - 1) / 2) * 4.8, 0, 0);
  // (lift the root so the tyres touch the ground)
  const box = new THREE.Box3().setFromObject(v.root);
  v.root.position.y -= box.min.y;
  spinners.push(v.root);
  label(`${d.name} · ${v.tris.total}`, v.root.position.x, 2.9);
  return v;
});
const van = vans[0];

// rows 2–3: traffic cars, near and far
type Car = { kind: TrafficCarKind; paint: THREE.Mesh; tail: THREE.Mesh; colour: number };
const cars: Car[] = [];
const carMat = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
TRAFFIC_CAR_KINDS.forEach((kind, i) => {
  for (const far of [false, true]) {
    const p = trafficCarParts(kind, far);
    const g = new THREE.Group();
    const paint = new THREE.Mesh(p.paint, carMat());
    const trim = new THREE.Mesh(p.trim, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, vertexColors: true }));
    const tail = new THREE.Mesh(p.tail ?? new THREE.BufferGeometry(), carMat()); // (the far LOD has its tail lights in the trim)
    (paint.material as THREE.MeshStandardMaterial).color.set(TRAFFIC_CAR_PALETTE[kind][0]);
    (tail.material as THREE.MeshStandardMaterial).color.set(TAIL_DIM);
    for (const m of [paint, trim, tail]) (m.castShadow = true), (m.receiveShadow = true), g.add(m);
    // (the patrol car's light bar: its lamp twice, red and blue, lit)
    if (p.beacon) for (const j of [0, 1]) {
      const lamp = new THREE.Mesh(p.beacon, new THREE.MeshStandardMaterial({ color: BEACON_ON[j], emissive: 0x303030 }));
      lamp.position.x = j ? -BEACON_X : BEACON_X;
      g.add(lamp);
    }
    g.position.set((i - (TRAFFIC_CAR_KINDS.length - 1) / 2) * 3.4, -GROUND_Y, far ? -12 : -6);
    scene.add(g);
    spinners.push(g);
    cars.push({ kind, paint, tail, colour: 0 });
    if (!far) label(kind, g.position.x, -3.2);
  }
});
label('lejos (LOD)', 0, -15.4);

// row 4: the people (people-kit.ts, built by another pass: shown when it is there)
const peopleMods = import.meta.glob('./game/people-kit.ts');
const peopleRow = new THREE.Group();
peopleRow.position.z = -19;
scene.add(peopleRow);
const people: { obj: THREE.Object3D; anim?: (t: number, dt: number) => void }[] = [];
// P cycles the people's animation state (all at once: compare them side by side)
const PSTATES = ['wait', 'hail', 'bye', 'ride', 'celebrate', 'upset', 'walk'];
let pState = 0;
(async () => {
  const load = peopleMods['./game/people-kit.ts'];
  if (!load) return label('(personajes: pendiente)', 0, -19);
  try {
    const m = (await load()) as Record<string, any>;
    const list: any[] = m.CHARACTERS ?? [];
    list.forEach((rec, i) => {
      const p = m.buildPerson(rec.recipe ?? rec, 0);
      const obj: THREE.Object3D = p.root;
      obj.position.set((i - (list.length - 1) / 2) * 1.6, p.hipHeight ?? 0.46, 0);
      peopleRow.add(obj);
      people.push({ obj, anim: m.animatePerson ? (t, dt) => m.animatePerson(p, PSTATES[pState], t, dt, { both: rec.recipe?.bothArms, since: 1 }) : undefined });
      label(String(rec.name ?? i + 1), obj.position.x, -17.6);
    });
    for (let i = 0; i < 6; i++) {
      if (!m.randomPerson) break;
      const rec = m.randomPerson(1000 + i), p = m.buildPerson(rec, 1);
      const obj: THREE.Object3D = p.root;
      obj.position.set((i - 2.5) * 1.6, p.hipHeight ?? 0.46, -3);
      peopleRow.add(obj);
      people.push({ obj, anim: m.animatePerson ? (t, dt) => m.animatePerson(p, 'walk', t, dt, {}) : undefined });
    }
  } catch (e) {
    console.error(e);
    label('(personajes: error, ver consola)', 0, -19);
  }
})();

// row 6: the items (items.ts), on the ground as if on the bed floor, shaken by a fake ride (I: sway on/off,
// K: a bump) so the secondary motion shows (the cake leaning, the bowl's water, the fridge door)
const ITEM_Z = -40;
const itemRigs = ITEMS.map((d, i) => {
  // (two lines of 10: the second one 5 m behind)
  const per = 10, line = Math.floor(i / per), inLine = Math.min(per, ITEMS.length - line * per);
  const x = ((i % per) - (inLine - 1) / 2) * 3.2, z = ITEM_Z - line * 5;
  const rig = d.build();
  rig.root.position.set(x, d.doll.standH, z);
  rig.root.traverse((o) => (o.castShadow = true));
  scene.add(rig.root);
  let tris = 0;
  rig.root.traverse((o) => {
    if (o instanceof THREE.Mesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  label(`${d.n} · ${Math.round(tris)}`, x, z + 1.9);
  return rig;
});
let itemSway = true, itemImpact = 0;
const itemIn = { dt: 0, t: 0, squash: 0, arms: 0.5, impact: 0, sway: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) };
const shakeItems = (t: number, dt: number) => {
  itemImpact = Math.max(0, itemImpact - dt * 1.5);
  const k = itemSway ? 1 : 0;
  itemIn.sway.set(Math.sin(t * 1.7) * 3.5 * k, 0, Math.sin(t * 1.1 + 1) * 2.5 * k);
  itemIn.up.set(-Math.sin(t * 1.7) * 0.15 * k, 1, 0).normalize();
  Object.assign(itemIn, { dt, t, impact: itemImpact, arms: 0.5 + itemImpact * 2 });
  for (const r of itemRigs) r.update(itemIn);
};

// row 5: the townsfolk (walker-kit.ts), every kind in every look (columns = kinds, rows = looks), all doing the same
// act (W cycles it), drawn the way walkers.ts draws them: instanced, near figure (G: the far one)
const walkDraw = new WalkerDraw(scene, 64);
const walkPose = newPose();
const WALK_Z = -26;
WALKER_KINDS.forEach((k, i) => label(k.name, (i - (WALKER_KINDS.length - 1) / 2) * 1.5, WALK_Z + 1.6));
let walkAct = 0, walkFar = false;
const drawWalkers = (t: number) => {
  walkDraw.begin();
  WALKER_KINDS.forEach((k, i) => k.looks.forEach((pal, j) => {
    const act = ACTS[walkAct];
    poseLimbs(walkPose, k, act, t * Math.PI * 2 * (k.gait.speed / k.gait.stride), t + i + j);
    Object.assign(walkPose, { x: (i - (WALKER_KINDS.length - 1) / 2) * 1.5, y: act === 'sit' ? 0.45 - 0.62 * k.build.s : 0, z: WALK_Z - j * 1.8, yaw: spin ? t * 0.5 : 0, s: k.build.s });
    if (act === 'tumble') walkPose.q = new THREE.Quaternion().setFromEuler(new THREE.Euler(t * 3, t * 0.5, 0));
    walkDraw.add(i, walkFar, walkPose, pal);
  }));
  walkDraw.end();
};
const walkTris = walkDraw.tris();

const looks = new Looks(renderer, scene, camera);
looks.inkRoots = () => [...vans.map((v) => v.root), peopleRow, ...itemRigs.map((r) => r.root)];
looks.set('toon3d');
scene.background = new THREE.Color(0xfbf1dc);
scene.fog = null;

let spin = true, brake = false, reverse = false, animate = false, farOnly = false;
const hud = document.getElementById('hud')!;
const help = () => (hud.textContent = `Vitrina · Espacio girar ${spin ? '●' : '○'} · B frenos ${brake ? '●' : '○'} · R reversa ${reverse ? '●' : '○'} · A animar camioneta ${animate ? '●' : '○'} · C colores · F solo lejanos ${farOnly ? '●' : '○'} · P gente: ${PSTATES[pState]} · W peatones: ${ACTS[walkAct]} · G peatones lejos ${walkFar ? '●' : '○'} (${walkTris.near.join('/')} · lejos ${walkTris.far} tris) · I vaivén objetos ${itemSway ? '●' : '○'} · K golpe · 1–6 filas`);
help();
const ROWS = [[0, 0.8, 0], [0, 0.8, -6], [0, 0.8, -12], [0, 0.8, -19], [0, 0.8, -29], [0, 0.8, -42]];
addEventListener('keydown', (e) => {
  if (e.code === 'Space') spin = !spin;
  else if (e.code === 'KeyB') brake = !brake;
  else if (e.code === 'KeyR') reverse = !reverse;
  else if (e.code === 'KeyA') animate = !animate;
  else if (e.code === 'KeyF') farOnly = !farOnly;
  else if (e.code === 'KeyP') pState = (pState + 1) % PSTATES.length;
  else if (e.code === 'KeyW') walkAct = (walkAct + 1) % ACTS.length;
  else if (e.code === 'KeyG') walkFar = !walkFar;
  else if (e.code === 'KeyI') itemSway = !itemSway;
  else if (e.code === 'KeyK') itemImpact = 1;
  else if (e.code === 'KeyC') for (const c of cars) {
    const pal = TRAFFIC_CAR_PALETTE[c.kind];
    c.colour = (c.colour + 1) % pal.length;
    (c.paint.material as THREE.MeshStandardMaterial).color.set(pal[c.colour]);
  }
  else if (/^Digit[1-6]$/.test(e.code)) {
    const [x, y, z] = ROWS[+e.code.slice(5) - 1];
    controls.target.set(x, y, z);
    camera.position.set(x + 8, y + 5, z + 10);
  }
  help();
});
// (Looks swaps materials: change colours through the mesh's current material)
const tint = (m: THREE.Mesh, c: number) => (m.material as THREE.MeshStandardMaterial).color?.set(c);

const resize = () => {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
};
addEventListener('resize', resize);
resize();
let t = 0, last = performance.now();
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  t += dt;
  if (spin) for (const s of spinners) s.rotation.y += dt * 0.5;
  for (const c of cars) {
    tint(c.tail, brake ? TAIL_BRAKE : TAIL_DIM);
    c.paint.parent!.visible = !farOnly || cars.indexOf(c) % 2 === 1;
  }
  const steer = animate ? Math.sin(t * 1.3) * 0.5 : 0;
  for (const van of vans) applyVanAnim(van, { t, speed: animate ? 0 : 5, steer, latAccel: animate ? Math.sin(t * 1.3) * 12 : 0, load: animate ? 0.5 + 0.5 * Math.sin(t * 0.7) : 0, brake, reverse });
  for (const p of people) p.anim?.(t, dt);
  drawWalkers(t);
  shakeItems(t, dt);
  controls.update();
  looks.render(dt);
});
(window as unknown as { vitrina: object }).vitrina = { scene, camera, controls, van, vans, cars, setSpin: (v: boolean) => ((spin = v), help()), setWalkAct: (a: string) => (walkAct = Math.max(0, ACTS.indexOf(a as never))), setWalkFar: (f: boolean) => (walkFar = f), walkTris, setPeopleState: (k: string) => (pState = Math.max(0, PSTATES.indexOf(k))), bumpItems: () => (itemImpact = 1), setItemSway: (v: boolean) => (itemSway = v) };
