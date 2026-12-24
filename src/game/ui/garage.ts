// Mi cochera (docs/camionetas.md → "Desbloqueo y cochera"; redesigned 2026-12-22 from the user's reference): its own
// screen. One showroom bay seen from a fixed, framed view: a square garage (2026-12-23) whose rolled-up shutter door opens to the bay and the sea; one van at a
// time on a turntable the player turns by hand (drag / right stick, it never spins by itself); ← → (LB/RB) swap the van
// with a cut and a little pop. Left: one teal plate (restyled 2026-12-23 after the user's .review/ref-cochera.png): name,
// motto, segmented bars, a boxed card (skill / challenge / purchase, with the action), the collection in two rows of
// tiles; bottom right: 'Vacía / Con carga' (shows an item tied in the bed) over one hints bar. Every van but La
// Chiquita stays under a canvas tarp shaped on its own body until it is bought: its challenge done ('ready',
// sim/garage.ts) only lets you pay; then the tarp flies off in one yank, the van bounces
// and only then are its name and numbers shown. Built when it opens, freed when it closes; the world stays frozen.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Game } from '../game.ts';
import { Looks } from '../looks.ts';
import { buildVanView, disposeVanView, vanColor, type VanView } from '../van-model.ts';
import { VANS, VAN_IDS, bedSpot, type VanId } from '../../sim/vans.ts';
import { UNLOCKS } from '../../sim/garage.ts';
import { DEFAULT_TUNING } from '../../sim/tuning.ts';
import { wasPressed, padEdge, pausePressed } from '../input.ts';
import { rot, PAD, LOCK, CHECK, COIN, VAN_ICON, MOUSE } from './icons.ts';
import { SOFA, type ItemRig } from '../items.ts';
import { palm, roundTree } from '../flora.ts';
import { playaItem } from '../playa.ts';
import { buildSky } from '../sky.ts';
import type { PlayaItem } from '../../sim/level.ts';
import { Builder } from '../facade-kit.ts';
import { money } from './hud.ts';

const CAM = { pos: new THREE.Vector3(-4.6, 2.6, 11.8), look: new THREE.Vector3(0, 1.5, 0), fov: 38 }; // the fixed view
const REST_YAW = 0.45; // the turntable's yaw a van comes in at (its front three-quarters to the camera)
const LOAD_TURN = 3.05; // 'Con carga' turns the bed (and what's tied in it) to the camera
const INTRO_TIME = 1.6, INTRO_SWING = 0.8; // the opening shot: seconds, radians swung round the van
/** the first collection's size: the strip's first group (then las trabajadoras) */
const FIRST_FIVE = 5;
const PANEL_REM = 50; // the plate's right edge (the van is framed in the space right of it)

interface Info {
  motto: string;
  skill: string;
  skillText: string;
  /** Vel, Acel, Freno, Maniobra, Derrape, Terreno, Carga (1–10, the spec's bars; 'Carga' = how still the load rides:
   *  the same in the first five, user 2026-12-22, only las trabajadoras change it) */
  bars: number[];
}
const BAR_NAMES = ['Velocidad', 'Aceleración', 'Freno', 'Maniobra', 'Derrape', 'Terreno', 'Carga'];
/** Each skill's drawn picture (line art in currentColor, 24 × 24). */
const SKILL_ICON: Record<VanId, string> = {
  chiquita: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z"/>', // a heart
  chispa: '<path d="M13.5 2.5 5 13.5h6.2L10 21.5l9-12h-6.6z"/>', // a bolt
  centella: '<path d="M3 8.5h11a3 3 0 1 0-3-3M3 12.5h16a3 3 0 1 1-3 3M3 16.5h7"/>', // wind
  trompo: '<path d="M4 19c2-8 7.5-12 16-12.5M15.5 3.5 20 6.5l-3.5 4M3 10h4M2.5 14h3"/>', // a sliding curve
  roca: '<path d="M2 19.5 9 8l4 6 3-4 6 9.5z"/>', // mountains
  carguera: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M18.4 5.6l-1.8 1.8M5.6 18.4l1.8-1.8M18.4 18.4l-1.8-1.8"/>', // a gear
  ligera: '<path d="M20 4C11 4 6 9 6 18l-2 2M6 18c7.5 0 12.5-5 14-14M10 14h5.5"/>', // a feather
  larga: '<rect x="4" y="5" width="16" height="8" rx="1.5"/><path d="M4 18.5h16M7 16l-3 2.5L7 21M17 16l3 2.5-3 2.5"/>', // a long box
  serrana: '<path d="M2 20.5 10 8.5l4 5 2.5-3 5.5 10zM18 8V2.5M15.5 5 18 2.5 20.5 5"/>', // up the hill
};
const skillIcon = (id: VanId) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SKILL_ICON[id]}</svg>`;
const INFO: Record<VanId, Info> = {
  chiquita: { motto: 'La de siempre: todo cabe sabiéndolo acomodar', skill: 'Buen servicio', skillText: '+10 % de propina en entregas sin choques', bars: [6, 6, 6, 6, 6, 6, 6] },
  chispa: { motto: 'Chiquita, pero arranca como rayo', skill: 'Arranque relámpago', skillText: 'Tras un alto, sale disparada un momento', bars: [5, 10, 7, 9, 3, 5, 6] },
  centella: { motto: 'Cruza la isla antes de que digas «¿sí cabe?»', skill: 'Viento a favor', skillText: 'Rápido y en recta unos segundos, gana más velocidad', bars: [10, 3, 4, 5, 8, 4, 6] },
  trompo: { motto: 'De ladito también se llega', skill: 'Derrape turbo', skillText: 'Derrapa con el freno de mano y suelta un impulso', bars: [7, 5, 10, 7, 10, 3, 6] },
  roca: { motto: 'Por donde sea, como sea', skill: 'Todo terreno', skillText: 'La arena no la frena y sube las cuestas sin aflojar', bars: [5, 5, 7, 4, 2, 10, 6] },
  carguera: { motto: 'Échale otro, todavía aguanta', skill: 'Motor de trabajo', skillText: 'El peso de la carga casi no le quita aceleración, y sus redilas sujetan lo compacto', bars: [4, 4, 8, 4, 3, 5, 9] },
  ligera: { motto: 'En lo que pestañeas, ya fui y regresé', skill: 'Caja vacía', skillText: 'Hasta 20 % más rápida cuando lleva poco peso o va vacía', bars: [7, 8, 6, 8, 7, 3, 4] },
  larga: { motto: 'Hasta el sofá de la abuela cabe', skill: 'Caja extendida', skillText: 'Los muebles largos y voluminosos se balancean la mitad', bars: [7, 5, 7, 3, 3, 4, 9] },
  serrana: { motto: 'La subida es lo de menos', skill: 'Fuerza serrana', skillText: 'Sube sin aflojar, frena con motor en las bajadas y no se regresa en las cuestas', bars: [6, 7, 8, 6, 4, 8, 8] },
};

/** The tarp's height field over a van, built once per van a session (raycast down on its body, then draped). */
interface TarpField {
  x0: number;
  z0: number;
  step: number;
  nx: number;
  nz: number;
  h: Float32Array;
  hx: number;
  hz: number;
}
const tarpCache = new Map<VanId, TarpField>();

function tarpField(id: VanId, v: VanView): TarpField {
  const hit = tarpCache.get(id);
  if (hit) return hit;
  const meshes: THREE.Mesh[] = [];
  v.root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o !== v.blob) meshes.push(o as THREE.Mesh);
  });
  const box = new THREE.Box3();
  for (const m of meshes) box.expandByObject(m);
  const step = 0.1, M = 0.8;
  const x0 = box.min.x - M, z0 = box.min.z - M;
  const nx = Math.ceil((box.max.x + M - x0) / step) + 1, nz = Math.ceil((box.max.z + M - z0) / step) + 1;
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3();
  const raw = new Float32Array(nx * nz);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      from.set(x0 + i * step, box.max.y + 1, z0 + j * step);
      ray.set(from, down);
      const h = ray.intersectObjects(meshes, false)[0];
      raw[i * nz + j] = h ? h.point.y : 0;
    }
  // min/max over a disc of r metres (erode / dilate)
  const disc = (src: Float32Array, r: number, max: boolean): Float32Array => {
    const out = new Float32Array(nx * nz), R = Math.ceil(r / step), r2 = (r / step) ** 2;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        let m = max ? 0 : Infinity;
        for (let a = -R; a <= R; a++)
          for (let b = -R; b <= R; b++) {
            if (a * a + b * b > r2) continue;
            const ii = i + a, jj = j + b, v = ii >= 0 && jj >= 0 && ii < nx && jj < nz ? src[ii * nz + jj] : 0;
            m = max ? Math.max(m, v) : Math.min(m, v);
          }
        out[i * nz + j] = m;
      }
    return out;
  };
  // thin things (mirrors, stalks, racks, a wing's end plates) opened away: a cover lies over the body, not tented on
  // a mirror (they made peaks and poked through); then the body grown ~0.18 m so the cloth stands off its walls
  const opened = disc(disc(raw, 0.26, false), 0.26, true);
  const body = disc(opened, 0.18, true);
  // the top: the body with its hollows (the bed, the open cab) half filled, as cloth spans them
  let top = body.slice();
  for (let pass = 0; pass < 3; pass++) {
    const src = top.slice();
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        let s = 0, n = 0;
        for (let a = -3; a <= 3; a++)
          for (let b = -3; b <= 3; b++) {
            const ii = i + a, jj = j + b;
            if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
            s += src[ii * nz + jj];
            n++;
          }
        top[i * nz + j] = Math.max(body[i * nz + j], s / n);
      }
  }
  // the hang: off every edge the cloth drops nearly straight, then flares out on the floor ((1 − d/L)^1.7)
  const L = 0.55, R = Math.ceil(L / step), h = new Float32Array(nx * nz);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      let best = 0;
      for (let a = -R; a <= R; a++)
        for (let b = -R; b <= R; b++) {
          const ii = i + a, jj = j + b;
          if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
          const d = Math.hypot(a, b) * step;
          if (d >= L) continue;
          const v = body[ii * nz + jj] > 0.1 ? top[ii * nz + jj] : 0;
          best = Math.max(best, v * (1 - d / L) ** 1.7);
        }
      h[i * nz + j] = best;
    }
  // rounded off (the crease at every edge), never into the grown body
  for (let pass = 0; pass < 2; pass++) {
    const src = h.slice();
    for (let i = 1; i < nx - 1; i++)
      for (let j = 1; j < nz - 1; j++) {
        let s = 0;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) s += src[(i + a) * nz + j + b];
        h[i * nz + j] = Math.max(s / 9, body[i * nz + j] + 0.03);
      }
  }
  for (let k = 0; k < h.length; k++) h[k] = Math.max(h[k] + 0.02, 0.015);
  const f = { x0, z0, step, nx, nz, h, hx: (box.max.x - box.min.x) / 2, hz: (box.max.z - box.min.z) / 2 };
  tarpCache.set(id, f);
  return f;
}

const TARP_MAT = new THREE.MeshStandardMaterial({ color: 0xf1e2c2, side: THREE.DoubleSide });
const ROPE_MAT = new THREE.MeshStandardMaterial({ color: 0xb88a52 });

class Tarp {
  group = new THREE.Group();
  private mesh: THREE.Mesh;
  /** every moving geometry (the cloth, the ropes) with its rest positions */
  private parts: { g: THREE.BufferGeometry; base: Float32Array }[] = [];
  flyT = -1; // ≥ 0 while it flies off
  constructor(f: TarpField) {
    const { nx, nz, x0, z0, step, h } = f;
    const pos = new Float32Array(nx * nz * 3), idx: number[] = [];
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const k = i * nz + j, x = x0 + i * step, z = z0 + j * step;
        // small wrinkles where it hangs (the skirt), none on top
        const skirt = Math.max(0, 1 - h[k] / 0.9);
        pos.set([x, h[k] + skirt * 0.02 * Math.sin(x * 9.1 + z * 3.7), z], k * 3);
        if (i < nx - 1 && j < nz - 1) idx.push(k, k + 1, k + nz, k + 1, k + nz + 1, k + nz);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.mesh = new THREE.Mesh(g, TARP_MAT);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.group.add(this.mesh);
    this.parts.push({ g, base: pos.slice() });
    // two ropes across, lying on the cloth from floor to floor (every cell, over its highest neighbour)
    for (const zf of [-0.5, 0.3]) {
      const j = Math.round((zf * f.hz - z0) / step), pts: THREE.Vector3[] = [];
      for (let i = 0; i < nx; i++) {
        let y = 0;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) y = Math.max(y, h[Math.min(nx - 1, Math.max(0, i + a)) * nz + j + b]);
        if (y > 0.06 || (i > 0 && h[(i - 1) * nz + j] > 0.06) || (i < nx - 1 && h[(i + 1) * nz + j] > 0.06)) pts.push(new THREE.Vector3(x0 + i * step, y + 0.035, zf * f.hz));
      }
      const rg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.026, 5);
      const rope = new THREE.Mesh(rg, ROPE_MAT);
      rope.castShadow = true;
      this.group.add(rope);
      this.parts.push({ g: rg, base: (rg.getAttribute('position').array as Float32Array).slice() });
    }
  }
  update(dt: number, t: number): void {
    if (this.flyT >= 0) {
      this.flyT += dt;
      const k = this.flyT;
      this.group.position.set(0, k * k * 9 + k * 2, -k * 3.5);
      this.group.rotation.set(-k * 1.6, 0, k * 0.5);
      this.group.scale.setScalar(Math.max(0.01, 1 - k * 0.6));
      return;
    }
    // a breeze along the hanging skirt (the top lies still)
    for (const { g, base: b } of this.parts) {
      const pos = g.getAttribute('position') as THREE.BufferAttribute, a = pos.array as Float32Array;
      for (let k = 0; k < a.length; k += 3) {
        const x = b[k], y = b[k + 1], z = b[k + 2];
        const sk = Math.max(0, 1 - y / 0.9);
        a[k + 1] = y + sk * 0.015 * Math.sin(t * 2.3 + x * 2.1 + z * 1.4);
      }
      pos.needsUpdate = true;
      if (g === this.mesh.geometry) g.computeVertexNormals();
    }
  }
  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
}

interface Slot {
  id: VanId;
  /** on the turntable: the van, its tarp, its load */
  group: THREE.Group;
  van: VanView;
  tarp: Tarp | null;
  bounceT: number;
}

export interface GarageHost {
  game: Game;
  /** back to the start screen */
  close(): void;
}

const IDLE_UP = new THREE.Vector3(0, 1, 0);

export class GarageScreen {
  private host: GarageHost;
  private game: Game;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private looks: Looks;
  private plate = new THREE.Group(); // the turntable's turning part
  private sky: (dt: number, cam: THREE.Vector3) => void;
  private slots: Slot[] = [];
  private cur = 0;
  private yaw = REST_YAW;
  private spin = 0; // rad/s left from a flick
  /** a turn the turntable eases to by itself (the toggle: the bed to the camera with a load, the front without) */
  private yawTo: number | null = null;
  private popT = 1; // 0 → 1 after a swap
  private t = 0;
  /** 0 → 1: the opening shot swinging round to the fixed view */
  private introT = 0;
  private loaded = false; // 'Con carga'
  private load: ItemRig | null = null;
  private loadParts: THREE.Object3D[] = [];
  private el: HTMLElement;
  private drag: { x: number; yaw: number; lx: number; lt: number } | null = null;
  private onDown: (e: PointerEvent) => void;
  private onMove: (e: PointerEvent) => void;
  private onUp: () => void;
  private onResize: () => void;
  private toast = '';

  constructor(host: GarageHost, root: HTMLElement) {
    this.host = host;
    this.game = host.game;
    const garage = this.game.job.garage;
    this.camera = new THREE.PerspectiveCamera(CAM.fov, innerWidth / innerHeight, 0.3, 1600);
    this.sky = buildSky(this.scene); // the game's own dome and drifting clouds
    this.scene.add(new THREE.HemisphereLight(0xfff3e0, 0xc9a98a, 1.55));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.3);
    sun.position.set(6, 12, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
    sun.shadow.bias = -0.0015;
    sun.shadow.normalBias = 0.04;
    this.scene.add(sun, sun.target);
    this.buildRoom();
    this.buildTurntable();
    VAN_IDS.forEach((id) => this.slots.push(this.buildSlot(id)));
    this.looks = new Looks(this.game.renderer, this.scene, this.camera);
    this.looks.inkRoots = () => [this.plate];
    this.looks.set(this.game.looks.current);
    this.cur = Math.max(0, VAN_IDS.indexOf(garage.save.equipped));
    this.show(this.cur);

    this.el = document.createElement('div');
    this.el.className = 'ui-garage';
    root.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-g]');
      if (!b) return;
      const g = b.dataset.g!;
      if (g === 'back') this.host.close();
      else if (g === 'act') this.act();
      else if (g === 'empty') this.setLoaded(false);
      else if (g === 'full') this.setLoaded(true);
      else if (g.startsWith('van')) this.select(Number(g.slice(3)));
    });
    const canvas = this.game.renderer.domElement;
    this.onDown = (e) => (this.drag = { x: e.clientX, yaw: this.yaw, lx: e.clientX, lt: performance.now() });
    this.onMove = (e) => {
      if (!this.drag) return;
      const now = performance.now(), d = this.drag;
      this.yaw = d.yaw + ((e.clientX - d.x) / innerWidth) * 6;
      const dt = Math.max(1, now - d.lt) / 1000;
      this.spin = (((e.clientX - d.lx) / innerWidth) * 6) / dt;
      d.lx = e.clientX;
      d.lt = now;
    };
    this.onUp = () => {
      if (this.drag && performance.now() - this.drag.lt > 80) this.spin = 0; // held still before letting go
      this.drag = null;
    };
    this.onResize = () => {
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
    };
    canvas.addEventListener('pointerdown', this.onDown);
    addEventListener('pointermove', this.onMove);
    addEventListener('pointerup', this.onUp);
    addEventListener('resize', this.onResize);
    this.render();
    this.game.renderHook = () => this.looks.render(1 / 30);
  }

  // ---- the set --------------------------------------------------------------------------------------------------

  private buildRoom(): void {
    // every piece one merged mesh per shadow flag (vertex colours): the whole room costs 2 draw calls
    const parts: Record<'cast' | 'flat', THREE.BufferGeometry[]> = { cast: [], flat: [] };
    const put = (geo: THREE.BufferGeometry, color: number | null, shadow: boolean) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      if (color !== null) {
        const c = new THREE.Color(color), n = g.getAttribute('position').count, col = new Float32Array(n * 3);
        for (let k = 0; k < n; k++) col.set([c.r, c.g, c.b], k * 3);
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      if (g.getAttribute('uv')) g.deleteAttribute('uv');
      parts[shadow ? 'cast' : 'flat'].push(g);
      if (g !== geo) geo.dispose();
    };
    const add = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, shadow = true, ry = 0) =>
      put(geo.rotateY(ry).translate(x, y, z), color, shadow);
    const W = 16, BACK = -6.5, FRONT = 14, H = 6.6;
    // floor: warm tiles in two tones, 1.2 m
    for (let i = -7; i < 7; i++)
      for (let j = Math.floor(BACK / 1.2); j < 12; j++)
        add(new THREE.BoxGeometry(1.18, 0.1, 1.18), (i + j) & 1 ? 0xf7d4bc : 0xefc0a4, (i + 0.5) * 1.2, -0.05, (j + 0.5) * 1.2, false);
    add(new THREE.BoxGeometry(W + 2, 0.1, 30), 0xdcae94, 0, -0.07, 4, false); // grout under the tiles
    // the back wall: a square door opening (its rolled shutter up top) in a peach wall, a teal dado and a coral stripe
    // (after the user's reference .review/ref-cochera.png, 2026-12-23)
    const PEACH = 0xf7dcc6, DADO = 0x2f8f8c, STRIPE = 0xf56b60, DARK = 0x1f6f70, STEEL = 0x8a9a98;
    const AW = 5.2, DH = 4.7; // door half width, height
    const wall = new THREE.Shape([new THREE.Vector2(-W / 2, 0), new THREE.Vector2(W / 2, 0), new THREE.Vector2(W / 2, H), new THREE.Vector2(-W / 2, H)]);
    wall.holes.push(new THREE.Path([new THREE.Vector2(-AW, 0), new THREE.Vector2(AW, 0), new THREE.Vector2(AW, DH), new THREE.Vector2(-AW, DH)]));
    add(new THREE.ExtrudeGeometry(wall, { depth: 0.5, bevelEnabled: false }), PEACH, 0, 0, BACK - 0.5, false);
    const side = W / 2 - AW, sx0 = AW + side / 2;
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(side, 1.1, 0.05), DADO, s * sx0, 0.55, BACK + 0.03, false);
      add(new THREE.BoxGeometry(side, 0.24, 0.05), STRIPE, s * sx0, 2.6, BACK + 0.03, false);
      add(new THREE.BoxGeometry(0.28, DH, 0.34), STEEL, s * (AW + 0.12), DH / 2, BACK + 0.17, false); // the shutter's rails
    }
    add(new THREE.BoxGeometry(2 * AW + 0.9, H - DH, 0.06), DARK, 0, (H + DH) / 2, BACK + 0.03, false); // the header
    add(new THREE.BoxGeometry(2 * AW + 0.6, 0.95, 0.8), 0x2b8a8a, 0, DH + 0.5, BACK + 0.4, false); // the roll's box
    add(new THREE.BoxGeometry(2 * AW, 0.55, 0.06), 0x3aa39c, 0, DH - 0.27, BACK + 0.12, false); // the shutter's last slats
    for (const y of [DH - 0.08, DH - 0.24, DH - 0.4]) add(new THREE.BoxGeometry(2 * AW, 0.035, 0.08), DARK, 0, y, BACK + 0.13, false);
    add(new THREE.BoxGeometry(2 * AW, 0.08, 0.12), STEEL, 0, DH - 0.57, BACK + 0.13, false); // its bottom bar
    // side walls, the same bands
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.4, H, FRONT - BACK), PEACH, (s * W) / 2, H / 2, (BACK + FRONT) / 2, false);
      add(new THREE.BoxGeometry(0.05, 1.1, FRONT - BACK), DADO, s * (W / 2 - 0.22), 0.55, (BACK + FRONT) / 2, false);
      add(new THREE.BoxGeometry(0.05, 0.24, FRONT - BACK), STRIPE, s * (W / 2 - 0.22), 2.6, (BACK + FRONT) / 2, false);
    }
    // ceiling and its teal beams; two tube lamps hang from them
    add(new THREE.BoxGeometry(W, 0.3, FRONT - BACK), 0x2a7d7c, 0, H + 0.15, (BACK + FRONT) / 2, false);
    for (let z = BACK + 1; z < FRONT; z += 2.6) add(new THREE.BoxGeometry(W, 0.35, 0.35), DARK, 0, H - 0.18, z, false);
    for (const x of [-4.5, 4.5]) add(new THREE.BoxGeometry(0.35, 0.35, FRONT - BACK), DARK, x, H - 0.4, (BACK + FRONT) / 2, false);
    const LAMPS = [[-2.7, -2.9], [2.7, -2.9]] as const, LY = 5.45;
    for (const [x, z] of LAMPS) {
      add(new THREE.BoxGeometry(2.2, 0.16, 0.5), DARK, x, LY + 0.08, z, false);
      for (const dx of [-0.8, 0.8]) add(new THREE.CylinderGeometry(0.025, 0.025, H - 0.35 - LY, 4), 0x3a2f2a, x + dx, (H - 0.35 + LY) / 2, z, false);
    }
    // dress: a teal shelf of boxes, the hand truck, a pot of bougainvillea, yellow bollards by the door
    const SX = 6.82, SZ = BACK + 0.42, wood = [0xc89a68, 0xd8aa76, 0xb98a5a]; // the shelf, on the back wall right of the door
    for (const dx of [-0.9, 0.9]) for (const dz of [-0.3, 0.3]) add(new THREE.BoxGeometry(0.07, 2.7, 0.07), DARK, SX + dx, 1.35, SZ + dz);
    [0.35, 1.25, 2.15].forEach((y, k) => {
      add(new THREE.BoxGeometry(1.9, 0.06, 0.66), DARK, SX, y, SZ);
      for (let q = 0; q < 2; q++) {
        const w = 0.65 + ((k + q) % 2) * 0.2, h = 0.45 + ((k * 3 + q) % 3) * 0.1;
        add(new THREE.BoxGeometry(w, h, 0.55), wood[(k + q) % 3], SX - 0.42 + q * 0.86, y + 0.03 + h / 2, SZ, true, (q - 0.5) * 0.12);
      }
    });
    const TX = 6.0, TZ = -2.5; // the hand truck, leaning a little on its wheels
    const truck: THREE.BufferGeometry[] = [];
    for (const dz of [-0.22, 0.22]) truck.push(new THREE.BoxGeometry(0.06, 1.45, 0.06).translate(0, 0.78, dz));
    for (const y of [0.5, 1.0]) truck.push(new THREE.BoxGeometry(0.05, 0.05, 0.5).translate(0, y, 0));
    truck.push(new THREE.BoxGeometry(0.4, 0.04, 0.52).translate(-0.18, 0.06, 0));
    for (const g of truck) add(g.rotateZ(-0.12), 0xe0453a, TX, 0, TZ);
    for (const dz of [-0.33, 0.33]) add(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 10).rotateX(Math.PI / 2), 0x3a2f2a, TX + 0.12, 0.15, TZ + dz);
    const PX0 = 7.1, PZ0 = -4.0; // the bougainvillea
    add(new THREE.CylinderGeometry(0.42, 0.3, 0.7, 12), 0xd9704f, PX0, 0.35, PZ0);
    add(new THREE.CylinderGeometry(0.05, 0.06, 1.4, 5), 0x7a5a3c, PX0, 1.3, PZ0);
    for (let k = 0; k < 16; k++) {
      const a = k * 2.4, r = 0.25 + (k % 3) * 0.13, y = 1.4 + ((k * 7) % 5) * 0.22;
      add(new THREE.SphereGeometry(k % 3 ? 0.2 : 0.26, 7, 5), k % 3 ? 0xe2508f : 0x5aa64e, PX0 + Math.cos(a) * r, y, PZ0 + Math.sin(a) * r);
    }
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.17, 0.17, 1.1, 10), 0xf9c23c, s * (AW + 0.4), 0.55, BACK + 0.55);
    // ---- outside, through the door: the beach, the bay, el Puente Coral, the far shore and its lighthouse ----
    const b = new Builder(), rr = (() => { let q = 7; return () => ((q = (q * 16807) % 2147483647) / 2147483647); })();
    const SHORE = -16; // the waterline
    add(new THREE.BoxGeometry(60, 0.2, SHORE - BACK + 4).translate(0, 0, 0), 0xf2d6ae, 0, -0.2, (BACK + SHORE) / 2 - 1, false); // sand
    add(new THREE.BoxGeometry(60, 0.1, 2.2), 0xe3c88e, 0, -0.16, SHORE + 0.6, false); // wet sand
    add(new THREE.BoxGeometry(60, 0.06, 0.7), 0xffffff, 0, -0.42, SHORE - 0.7, false); // foam
    add(new THREE.BoxGeometry(80, 0.05, 10), 0x86dde2, 0, -0.46, SHORE - 6, false); // the shallows
    add(new THREE.CircleGeometry(700, 32).rotateX(-Math.PI / 2), 0x4fbfd3, 0, -0.5, -300, false); // the bay
    // el malecón's coral rail along the sand, posts every 2 m, lamps
    const RZ = BACK - 2.2;
    add(new THREE.BoxGeometry(40, 0.14, 0.14), 0xf56b60, 0, 0.95, RZ, false);
    add(new THREE.BoxGeometry(40, 0.1, 0.1), 0xf56b60, 0, 0.55, RZ, false);
    for (let x = -20; x <= 20; x += 2) add(new THREE.BoxGeometry(0.16, 1.0, 0.16), 0xfff0d9, x, 0.5, RZ, false);
    for (const x of [-9, 9]) {
      add(new THREE.CylinderGeometry(0.07, 0.09, 3.6, 6), 0x2b8a8a, x, 1.8, RZ - 0.4);
      add(new THREE.SphereGeometry(0.26, 8, 6), 0xfff3c4, x, 3.75, RZ - 0.4, false);
    }
    // on the sand: a palapa, the lifeguard's tower, towels, a sandcastle, parasols, a float, pangas pulled up
    const P = (kind: PlayaItem['kind'], x: number, z: number, yaw = 0, v = 0) => playaItem(b, { kind, x, y: 0, z, yaw, v });
    P('palapa', -10.5, BACK - 5.5, 0.4);
    P('tower', 10.5, BACK - 6.5, -0.5);
    P('towel', -2.6, BACK - 6.0, 0.3, 0);
    P('towel', -0.6, BACK - 6.6, -0.2, 2);
    P('castle', 1.8, BACK - 7.4, 0.5, 1);
    P('float', 3.4, BACK - 6.2, 0, 1);
    P('boat', -4.6, SHORE + 1.2, 1.2, 0);
    P('boat', 5.2, SHORE + 1.0, 1.9, 3);
    for (const [x, z, c] of [[-6.2, BACK - 5.2, 0xf56b60], [7.4, BACK - 7.6, 0x14b1a8]] as const) {
      add(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 5), 0xfff0d9, x, 1.15, z);
      add(new THREE.ConeGeometry(1.3, 0.55, 8), c, x, 2.4, z);
    }
    palm(b, 6.4, 0, BACK - 3.2, 6.5, rr);
    palm(b, -7.4, 0, BACK - 3.6, 5.2, rr);
    palm(b, 11, 0, BACK - 8, 7.2, rr);
    palm(b, -12, 0, BACK - 9, 6.4, rr);
    // a wooden pier out into the bay with a lancha and kayaks by it
    const PX = 6.5, P0 = SHORE + 1, P1 = SHORE - 34;
    add(new THREE.BoxGeometry(2.6, 0.22, P0 - P1), 0xa86f45, PX, 0.55, (P0 + P1) / 2, false);
    for (let z = P0 - 1; z > P1; z -= 3) for (const sx of [-1.15, 1.15]) add(new THREE.BoxGeometry(0.22, 1.6, 0.22), 0x7d5233, PX + sx, -0.2, z, false);
    for (const sx of [-1.25, 1.25]) add(new THREE.BoxGeometry(0.08, 0.08, P0 - P1), 0xfff0d9, PX + sx, 1.25, (P0 + P1) / 2, false);
    P('lancha', PX - 3.4, P1 + 6, 0.1, 1);
    P('kayak', PX + 3.2, SHORE - 14, 0.6, 2);
    P('kayak', PX + 4.4, SHORE - 18, 0.2, 0);
    // buoys
    for (const [x, z] of [[-10, -46], [-2, -60], [16, -52]] as const) {
      add(new THREE.SphereGeometry(0.5, 8, 6), 0xf56b60, x, -0.3, z, false);
      add(new THREE.CylinderGeometry(0.52, 0.52, 0.22, 8), 0xfff8e8, x, -0.05, z, false);
    }
    // el Puente Coral across the bay: two towers, the deck, its cables
    const BZ = -260, BY = 9;
    add(new THREE.BoxGeometry(150, 1.2, 5), 0xfff0d9, -10, BY, BZ, false);
    add(new THREE.BoxGeometry(150, 0.5, 5.4), 0xf56b60, -10, BY - 0.8, BZ, false);
    for (const tx of [-45, 25]) {
      for (const sz of [-2.2, 2.2]) add(new THREE.BoxGeometry(1.6, 34, 1.6), 0xf56b60, tx, 15, BZ + sz, false);
      for (const y of [BY + 6, BY + 16, BY + 23]) add(new THREE.BoxGeometry(1.2, 1.2, 6), 0xf56b60, tx, y, BZ, false);
    }
    for (const sz of [-2.4, 2.4]) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 30; k++) {
        const x = -85 + (k / 30) * 150, tx = x < -45 ? (x + 85) / 40 : x < 25 ? (x + 45) / 70 : (x - 25) / 40;
        const top = BY + 23, sag = x < -45 || x > 25 ? (x < -45 ? BY + 1 + (top - BY - 1) * tx : top - (top - BY - 1) * tx) : top - Math.sin(Math.PI * tx) * 20;
        pts.push(new THREE.Vector3(x, sag, BZ + sz));
      }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.3, 4), 0xc9473e, 0, 0, 0, false);
    }
    // the far shore: green hills, round trees, the lighthouse (no town: its houses didn't look like ours, user 2026-12-22)
    for (const [x, z, r, h] of [[-90, -200, 70, 26], [-10, -220, 80, 34], [70, -205, 60, 22], [130, -230, 70, 30]] as const)
      add(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(r, h, r * 0.42), 0x9ccf86, x, -0.5, z, false);
    add(new THREE.BoxGeometry(320, 1.2, 14), 0xf2d6ae, 0, -0.1, -172, false); // its beach
    for (let k = 0; k < 26; k++) roundTree(b, -110 + k * 9 + Math.sin(k * 4.1) * 3, 6 + Math.abs(Math.sin(k * 1.7)) * 10, -205 - Math.abs(Math.sin(k * 2.9)) * 14, 1.4 + (k % 3) * 0.3, rr);
    // the lighthouse on the right headland
    const LX = 62, LZ = -168;
    add(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(22, 9, 14), 0x8cc46e, LX, -0.5, LZ, false);
    add(new THREE.CylinderGeometry(1.6, 2.3, 14, 10), 0xfff8e8, LX, 14, LZ, false);
    for (const y of [10, 15.5]) add(new THREE.CylinderGeometry(2.05, 2.12, 1.6, 10), 0xf56b60, LX, y, LZ, false);
    add(new THREE.CylinderGeometry(1.2, 1.2, 1.8, 8), 0xfff3c4, LX, 22, LZ, false);
    add(new THREE.ConeGeometry(1.7, 1.6, 8), 0xf56b60, LX, 23.7, LZ, false);
    // two little islands out in the bay
    for (const [x, z, r] of [[-40, -95, 6], [36, -110, 4]] as const) {
      add(new THREE.DodecahedronGeometry(r, 0).scale(1, 0.6, 1), 0xb9a89a, x, -0.5, z, false);
      roundTree(b, x, r * 0.5, z, 0.9, rr);
    }
    const pg = b.geo();
    if (pg) put(pg, null, false);
    for (const k of ['cast', 'flat'] as const) {
      const m = new THREE.Mesh(mergeGeometries(parts[k]), new THREE.MeshStandardMaterial({ vertexColors: true }));
      parts[k].forEach((g) => g.dispose());
      m.receiveShadow = true;
      m.castShadow = k === 'cast';
      this.scene.add(m);
    }
    // the tube lamps' lit faces (one unlit mesh, no ink)
    const lit = mergeGeometries(LAMPS.map(([x, z]) => new THREE.BoxGeometry(1.95, 0.06, 0.34).translate(x, LY - 0.02, z)));
    const tubes = new THREE.Mesh(lit, new THREE.MeshBasicMaterial({ color: 0xfff1c4 }));
    tubes.userData.noLooks = true;
    this.scene.add(tubes);
  }

  private buildTurntable(): void {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.15, 0.16, 48), new THREE.MeshStandardMaterial({ color: 0xfff0d9 }));
    base.position.y = 0.08;
    base.receiveShadow = true;
    this.scene.add(base);
    this.plate.position.y = 0.16;
    this.scene.add(this.plate);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.72, 0.12, 48), new THREE.MeshStandardMaterial({ color: 0xf2d6ae }));
    top.position.y = 0.06;
    top.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.71, 0.06, 4, 48).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf56b60 }));
    rim.position.y = 0.1;
    this.plate.add(top, rim);
  }

  private buildSlot(id: VanId): Slot {
    const group = new THREE.Group();
    group.visible = false;
    this.plate.add(group);
    const van = buildVanView(this.scene, id);
    const def = VANS[id], g = def.geo;
    const wr = def.wheels?.wheelRadius ?? DEFAULT_TUNING.wheelRadius;
    const len = (def.wheels?.restLength ?? DEFAULT_TUNING.restLength) * 0.65; // sagged under its own weight
    const wy = g.wheelY - len;
    [[g.wheelX, g.wheelZF], [-g.wheelX, g.wheelZF], [g.wheelX, g.wheelZR], [-g.wheelX, g.wheelZR]].forEach(([x, z], k) => van.wheels[k].position.set(x, wy, z));
    van.blob.position.y = wy - wr + 0.05;
    van.root.removeFromParent();
    van.root.position.set(0, 0.12 + wr - wy, 0);
    van.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o !== van.blob) o.castShadow = true;
    });
    group.add(van.root);
    const slot: Slot = { id, group, van, tarp: null, bounceT: -1 };
    if (this.game.job.garage.state(id) !== 'owned') this.cover(slot);
    return slot;
  }

  private cover(s: Slot): void {
    // the field is measured on the van alone, standing at the origin of its slot
    const parent = this.plate;
    parent.remove(s.group);
    s.group.position.set(0, 0, 0);
    s.group.rotation.set(0, 0, 0);
    s.group.updateMatrixWorld(true);
    const f = tarpField(s.id, s.van);
    parent.add(s.group);
    const tarp = new Tarp(f);
    s.group.add(tarp.group);
    s.tarp = tarp;
    s.van.root.visible = false; // under the tarp nothing of the van shows
  }

  /** The item tied in the bed ('Con carga'): the sofa on the bed floor, two straps over it to the bed's cleats. */
  private setLoaded(on: boolean): void {
    if (this.loaded === on) return;
    this.loaded = on;
    this.game.audio.snap();
    const want = on ? REST_YAW + LOAD_TURN : REST_YAW, d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yawTo = this.yaw + d;
    this.spin = 0;
    this.placeLoad();
    this.render();
  }

  private placeLoad(): void {
    for (const o of this.loadParts) {
      o.removeFromParent();
      o.traverse((m) => (m as THREE.Mesh).geometry?.dispose());
    }
    this.loadParts = [];
    this.load = null;
    const s = this.slots[this.cur];
    if (!this.loaded || this.game.job.garage.state(s.id) !== 'owned') return;
    // placed as cargo.ts rides it: the doll's hip at rest over the anchor, facing back, roped from the bed's cleats
    // to its waist
    const g = VANS[s.id].geo, rig = SOFA.build(), spot = bedSpot(s.id, SOFA.id);
    rig.root.position.set(g.anchor.x, g.anchor.y + spot.y + SOFA.doll.standH, g.anchor.z + spot.z);
    rig.root.rotation.y = Math.PI;
    rig.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    s.van.body.add(rig.root);
    this.load = rig;
    this.loadParts.push(rig.root);
    rig.update({ dt: 0, t: 0, squash: 0, arms: 0, impact: 0, sway: new THREE.Vector3(), up: IDLE_UP });
    rig.root.updateMatrix();
    const rope = new THREE.MeshStandardMaterial({ color: 0xd9b98c, roughness: 0.9 });
    for (const side of [1, -1]) {
      const a = new THREE.Vector3(side * g.cleat.x, g.cleat.y, g.anchor.z + spot.z);
      const local = a.clone().applyMatrix4(rig.root.matrix.clone().invert());
      const w = new THREE.Vector3(Math.sign(local.x) * SOFA.rope.x, SOFA.rope.y, 0).applyMatrix4(rig.root.matrix);
      const mid = a.clone().add(w).multiplyScalar(0.5);
      mid.y -= 0.1;
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, w), 8, 0.045, 5, false), rope);
      m.castShadow = true;
      s.van.body.add(m);
      this.loadParts.push(m);
    }
  }

  /** One van on the turntable: a cut, then a small pop up to size. */
  private show(i: number): void {
    this.slots.forEach((s, k) => (s.group.visible = k === i));
    this.yaw = REST_YAW + (this.loaded && this.game.job.garage.state(this.slots[i].id) === 'owned' ? LOAD_TURN : 0);
    this.yawTo = null;
    this.spin = 0;
    this.popT = 0;
    this.placeLoad();
  }

  // ---- frame ------------------------------------------------------------------------------------------------

  update(dt: number): void {
    this.t += dt;
    const s = this.slots[this.cur];
    // turned by hand only: a flick keeps going a little and stops
    if (this.drag) this.yawTo = null;
    else if (this.yawTo !== null) {
      this.yaw += (this.yawTo - this.yaw) * (1 - Math.exp(-5 * dt));
      if (Math.abs(this.yawTo - this.yaw) < 0.002) this.yawTo = null;
    } else {
      this.yaw += this.spin * dt;
      this.spin *= Math.exp(-3.2 * dt);
    }
    const st = navigator.getGamepads?.().find((p) => p)?.axes[2] ?? 0;
    if (Math.abs(st) > 0.2) this.yaw += st * dt * 2.4;
    this.plate.rotation.y = this.yaw;
    this.popT = Math.min(1, this.popT + dt / 0.35);
    const k = this.popT;
    s.group.scale.setScalar(1 - 0.12 * Math.exp(-7 * k) * Math.cos(k * 14) * (1 - k));
    if (s.tarp) {
      s.tarp.update(dt, this.t);
      if (s.tarp.flyT > 1.2) {
        s.tarp.dispose();
        s.tarp = null;
      }
    }
    if (s.bounceT >= 0) {
      s.bounceT += dt;
      s.van.body.position.y = 0.09 * Math.sin(s.bounceT * 15) * Math.exp(-s.bounceT * 3.5);
      if (s.bounceT > 2) (s.bounceT = -1), (s.van.body.position.y = 0);
    }
    if (this.load) this.load.update({ dt, t: this.t, squash: 0, arms: 0, impact: 0, sway: new THREE.Vector3(), up: IDLE_UP });
    // camera: fixed; the opening shot swings round to it. The van is framed in the space left of the card.
    this.introT = Math.min(1, this.introT + dt / INTRO_TIME);
    const e = 1 - (1 - this.introT) ** 3, swing = (1 - e) * INTRO_SWING;
    const pos = CAM.pos.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, swing);
    pos.y += (1 - e) * 1.5;
    this.camera.position.copy(pos);
    this.camera.lookAt(CAM.look);
    const W = innerWidth, H = innerHeight, left = Math.min(W * 0.5, (PANEL_REM / 72) * H);
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const ndcX = ((left + (W - left) / 2) / W) * 2 - 1;
    this.camera.rotateY(Math.atan(ndcX * tanV * (W / H)));
    this.sky(dt, this.camera.position);
  }

  /** Keys and pad (from the menus' input pass: the presses are gone by the frame's update). */
  input(): void {
    if (pausePressed() || wasPressed('Backspace') || padEdge(1)) return this.host.close();
    const left = wasPressed('ArrowLeft') || wasPressed('KeyA') || padEdge(14) || padEdge(4);
    const right = wasPressed('ArrowRight') || wasPressed('KeyD') || padEdge(15) || padEdge(5);
    if (left) this.select(this.cur - 1);
    if (right) this.select(this.cur + 1);
    if (wasPressed('Enter') || wasPressed('NumpadEnter') || wasPressed('Space') || padEdge(0)) this.act();
    if (wasPressed('KeyC') || padEdge(3)) this.setLoaded(!this.loaded);
  }

  private select(i: number): void {
    const n = this.slots.length, j = ((i % n) + n) % n;
    if (j === this.cur) return;
    this.cur = j;
    this.toast = '';
    this.game.audio.snap();
    this.show(j);
    this.render();
  }

  /** Enter: use it (owned) or buy it (ready). */
  private act(): void {
    const s = this.slots[this.cur], garage = this.game.job.garage, st = garage.state(s.id);
    if (st === 'owned') {
      if (garage.save.equipped === s.id) return;
      garage.equip(s.id);
      this.game.setVan(s.id);
      this.game.audio.snap();
      s.bounceT = 0;
      this.toast = `¡Ahora manejas ${VANS[s.id].name}!`;
    } else if (st === 'ready') {
      const left = garage.buy(s.id, this.game.job.money);
      if (left === null) {
        this.toast = `Te faltan ${money(UNLOCKS[s.id as keyof typeof UNLOCKS].price - this.game.job.money)}`;
        this.game.audio.snap();
      } else {
        this.game.job.spend(this.game.job.money - left);
        if (s.tarp) s.tarp.flyT = 0;
        s.van.root.visible = true;
        s.bounceT = 0.15;
        this.game.audio.coin(6);
        this.toast = `¡Es ${VANS[s.id].name}! Ya es tuya`;
        this.placeLoad();
      }
    }
    this.render();
  }

  // ---- the plate ---------------------------------------------------------------------------------------------

  private render(): void {
    const s = this.slots[this.cur], garage = this.game.job.garage, st = garage.state(s.id), info = INFO[s.id];
    const known = st === 'owned'; // name, numbers and skill only once bought
    const bars = BAR_NAMES.map((n, k) => {
      const v = info.bars[k];
      const segs = Array.from({ length: 10 }, (_, q) => `<i${known && q < v ? ' class="on"' : ''}></i>`).join('');
      return `<div class="bar"><span>${n}</span><em>${known ? v : '?'}</em><b>${segs}</b></div>`;
    }).join('');
    // the boxed card under the bars: the skill (owned), the challenge (covered) or the purchase (ready); its foot
    // holds the action
    const toast = this.toast ? `<span class="gtoast">${this.toast}</span>` : '';
    // the action (use / buy) is a wide sun button under the card
    const big = (label: string) => `<button class="gbig" data-g="act"><span class="gl">${label}</span><kbd>Enter</kbd>${PAD.A}</button>`;
    const foot = (inner: string) => (inner || toast ? `<div class="sfoot">${inner}${toast}</div>` : '');
    let card: string;
    if (st === 'owned') {
      const eq = garage.save.equipped === s.id;
      card = `<div class="card"><span class="tab">Habilidad</span><span class="sico">${skillIcon(s.id)}</span>
        <div class="cbody">${rot(info.skill)}<p>${info.skillText}</p>${foot(eq ? `<span class="eqd"><span class="dot">${CHECK}</span>Equipada</span>` : '')}</div></div>
        ${eq ? '' : big('Usar esta camioneta')}`;
    } else if (st === 'ready') {
      const u = UNLOCKS[s.id as keyof typeof UNLOCKS];
      card = `<div class="card"><span class="tab">Lista para comprar</span><span class="sico coin">${COIN}</span>
        <div class="cbody">${rot('¡Reto cumplido!')}<p>Págala y quítale la manta</p>${foot('')}</div></div>
        ${big(`Comprar · ${money(u.price)}`)}`;
    } else {
      const ps = garage.progress(s.id as keyof typeof UNLOCKS), u = UNLOCKS[s.id as keyof typeof UNLOCKS];
      const parts = ps.map((p) => `<p>${p.line}</p><div class="prog"><i style="width:${(100 * p.have) / p.goal}%"></i></div>`).join('');
      card = `<div class="card"><span class="tab">Para destaparla</span><span class="sico">${LOCK}</span>
        <div class="cbody chal">${parts}<p class="then">luego ${money(u.price)}</p></div></div>`;
    }
    // the collection: two rows of tiles (the first five, then las trabajadoras): a covered van is a lock, one ready
    // to buy a coin, an owned one its little pickup in its own paint (a check on the one in use)
    const tile = (x: Slot, k: number) => {
      const t = garage.state(x.id), eq = garage.save.equipped === x.id;
      const body = t === 'covered' ? LOCK : t === 'ready' ? `<span class="coin">${COIN}</span>` : `<span style="color:${vanColor(x.id)}">${VAN_ICON}</span>`;
      const name = t === 'owned' ? VANS[x.id].name : t === 'ready' ? 'Lista para comprar' : 'Tapada';
      return `<button data-g="van${k}" class="chip ${t}${k === this.cur ? ' sel' : ''}" title="${name}" aria-label="${name}">${body}${eq ? `<span class="eq">${CHECK}</span>` : ''}</button>`;
    };
    const group = (label: string, from: number, to: number) =>
      `<span class="pill">${label}</span><div class="tiles">${this.slots.slice(from, to).map((x, j) => tile(x, from + j)).join('')}</div>`;
    const mine = this.slots.filter((x) => garage.state(x.id) === 'owned').length;
    this.el.innerHTML = `<div class="plate gpanel">
        <div class="ghead">${rot('Mi cochera', 'ivory')}</div>
        <div class="gname">${rot(known ? VANS[s.id].name : '¿Cuál será?')}</div>
        <p class="motto">${known ? info.motto : 'Algo hay debajo de la manta…'}</p>
        <div class="bars">${bars}</div>
        ${card}
        <nav class="strip"><div class="shead"><span>Colección</span><span><b>${mine}</b> de ${this.slots.length}</span></div>
          ${group('Clásicas', 0, FIRST_FIVE)}${group('Trabajadoras', FIRST_FIVE, this.slots.length)}</nav>
      </div>
      <div class="plate gwallet"><small>Cartera</small>${rot(money(this.game.job.money))}</div>
      ${known ? `<div class="plate gload"><button data-g="empty" class="${this.loaded ? '' : 'on'}">Vacía</button><button data-g="full" class="${this.loaded ? 'on' : ''}">Con carga</button><span class="keys"><kbd>C</kbd>${PAD.Y}</span></div>` : ''}
      <div class="plate ghints"><span><kbd>←</kbd><kbd>→</kbd>${PAD.LB}${PAD.RB} cambiar</span><span class="only-kb">${MOUSE} arrastrar para girar</span><span class="only-pad">${PAD.R} girar</span><button data-g="back"><kbd>Esc</kbd>${PAD.B} volver</button></div>`;
  }

  dispose(): void {
    const canvas = this.game.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onDown);
    removeEventListener('pointermove', this.onMove);
    removeEventListener('pointerup', this.onUp);
    removeEventListener('resize', this.onResize);
    this.game.renderHook = undefined;
    this.el.remove();
    const geos = new Set<THREE.BufferGeometry>(), mats = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      geos.add(m.geometry);
      // (ink hulls share the looks' module-wide ink materials with the game: kept)
      if (!m.userData.isHull) for (const x of Array.isArray(m.material) ? m.material : [m.material]) if (x !== TARP_MAT && x !== ROPE_MAT) mats.add(x);
    });
    for (const s of this.slots) {
      s.tarp?.dispose();
      disposeVanView(s.van);
    }
    geos.forEach((g) => g.dispose());
    // (the looks' copies and the room's own; the van kit's shared materials were swapped out of these meshes)
    if (this.looks.current !== 'base') mats.forEach((m) => m.dispose());
    this.scene.clear();
  }
}
