import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Traffic } from './traffic.ts';
import { Walkers } from './walkers.ts';
import { CarSim, type CarInput } from '../sim/car.ts';
import { loadTuning, type CarTuning } from '../sim/tuning.ts';
import { Minimap } from './minimap.ts';
import { buildLevel, armLamps, wallSlide, SPOTS, SPAWN, WATER_Y, groundY, surfaceY, nearRoad, coverAt, DECK_COLLIDERS, MASS_COLLIDERS, DEPOT, LANDMARKS, inPlaya, onParkGrass, type DynamicProp } from '../sim/level.ts';
import { ASPH_LIFT } from './traffic-cars.ts';
import { Abilities, type AbilityEvent } from './abilities.ts';
import { YARD_LIFT } from './landmarks.ts';
import { createRenderer, createScene, buildLevelView } from './view.ts';
import { buildVanView, disposeVanView, applyVanAnim, type VanView } from './van-model.ts';
import { VANS, vanTuning, type VanId } from '../sim/vans.ts';
import { readInput, wasPressed, endFrame, pausePressed, backToRoadPressed, unflipPressed, rumble, radioPressed } from './input.ts';
import { Skids } from './fx.ts';
import { Audio } from './audio.ts';
import { RUSH_AT, type RadioAt } from './radio.ts';
import { townLoader } from './town.ts';
import { Job } from './job.ts';
import type { ModeKind } from '../sim/ride.ts';
import { Looks } from './looks.ts';
import { Portraits } from './portrait.ts';
import { randomPerson } from './people-kit.ts';
import { Comic } from './comic.ts';
import { PlaceTitles } from './place-title.ts';
import { Ui } from './ui/menus.ts';
import { setRot, PAD } from './ui/icons.ts';

export const DT = 1 / 60;

export interface CamTuning {
  dist: number;
  height: number;
  lookAhead: number;
  lookHeight: number;
  follow: number; // position follow rate (1/s)
  yawFollow: number; // heading follow rate (1/s)
  fovBase: number;
  fovSpeed: number; // extra degrees per m/s
  shake: number;
}

export const DEFAULT_CAM: CamTuning = {
  dist: 8.5,
  height: 3.6,
  lookAhead: 4,
  lookHeight: 1.0,
  follow: 9,
  yawFollow: 4.5,
  fovBase: 58,
  fovSpeed: 0.45,
  shake: 1,
};

export interface FeelTuning {
  lean: number; // body roll per m/s^2 lateral accel
  pitch: number; // body pitch per m/s^2 longitudinal accel
  springK: number;
  springDamp: number;
  squash: number; // landing squash amount
}

export const DEFAULT_FEEL: FeelTuning = { lean: 0.012, pitch: 0.008, springK: 160, springDamp: 11, squash: 0.03 };

class Spring {
  x = 0;
  v = 0;
  step(target: number, k: number, d: number, dt: number) {
    this.v += ((target - this.x) * k - this.v * d) * dt;
    this.x += this.v * dt;
  }
}

export interface GameOptions {
  dev?: boolean;
}

/** The sun's frame (it shines from (-30, 50, -20) toward the van): for snapping its shadow box to texels. */
/** A crash counts for 'sin chocar' (rides, drifts, Buen servicio, abilities) only head-on: the van going forwards
 *  faster than `speed` m/s and the hit's force within ~40° of its heading (|cos| ≥ `cos`). Scrapes, sideswipes,
 *  reversing into things and cars hitting it from the side still shake it, but don't count. */
const HEAD_ON = { speed: 2, cos: 0.77 };
const SUN_DIR = new THREE.Vector3(30, -50, 20).normalize();
const SUN_RIGHT = new THREE.Vector3(0, 1, 0).cross(SUN_DIR).normalize();
const SUN_UP = SUN_DIR.clone().cross(SUN_RIGHT).normalize();

export class Game {
  private sunFocus = new THREE.Vector3();
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  world!: RAPIER.World;
  traffic!: Traffic;
  /** The townsfolk. */
  walkers!: Walkers;
  car!: CarSim;
  props: DynamicProp[] = [];
  /** La Chiquita's tuning (the dev panel edits it); the van driven gets its own derived from it (sim/vans.ts) */
  tuning: CarTuning;
  /** The van driven (only its model is built). */
  van: VanId = 'chiquita';
  /** the vans' passive abilities + the sand (abilities.ts) */
  readonly abilities = new Abilities();
  cam: CamTuning = { ...DEFAULT_CAM };
  feel: FeelTuning = { ...DEFAULT_FEEL };
  audio = new Audio();
  timeScale = 1;
  paused = false;
  private ambAt = { x: 0, y: 0, z: 0, people: 0, quiet: false };
  private radioAt: RadioAt = { x: 0, z: 0, speed: 0, rider: false, menu: false, rush: false, quiet: false, hold: false };
  /** The start countdown (2026-12-20, user: "3, 2, 1… ¡Vámonos!"): s left; the van is held and the shift clock waits. */
  private countT = 0;
  /** Still in the depot's yard since the shift began (user 2026-12-23: the yard is a safe place; the clock and the
   *  offer cards start when the van crosses la Salida's arch, the town's welcome sign, toward the town). */
  private inYard = true;
  private countShown = '';
  private countEl?: HTMLElement;
  onFrame?: (dt: number) => void;
  /** Replaces the plain render call (the looks page adds its photo camera and FPS box). */
  renderHook?: () => void;
  /** dev fly camera: the chase camera stops, someone else moves `camera` (the map still loads around it) */
  freeCam = false;
  /** Art style (stage 3 pick: "Caricatura 3D"); the looks page can switch it for comparison. */
  looks!: Looks;
  comic!: Comic;
  /** Start screen, pause/controls/settings, the edge guide (src/game/ui/). */
  ui!: Ui;

  private sun: THREE.DirectionalLight;
  private carView!: VanView;
  private visT = 0;
  /** The van's view stands this far over its physics body: the drawn asphalt / depot yard lie over the physics ground
   *  (the wheels sank 13–21 cm into them), smoothed so a wheel crossing a kerb line doesn't pop. */
  private visLift = 0;
  private latA = 0;
  private syncProps!: (dt: number, cam?: THREE.Vector3) => void;
  private skids!: Skids;
  private events!: RAPIER.EventQueue;
  private acc = 0;
  private last = performance.now();
  private camYaw = 0;
  private camPos = new THREE.Vector3();
  private trauma = 0;
  private crashCooldown = 0;
  /** inside settle(): the van drops onto its wheels unseen, no landing or crash feedback (a puff, a boing) */
  private settling = false;
  private sinceAir = 0; // seconds with wheels down: a hit right after landing is the landing, not a crash
  private prevPos = new THREE.Vector3();
  private prevQuat = new THREE.Quaternion();
  private curPos = new THREE.Vector3();
  private curQuat = new THREE.Quaternion();
  private prevVel = new THREE.Vector3();
  private roll = new Spring();
  private pitchS = new Spring();
  private squash = new Spring();
  private input: CarInput = { throttle: 0, steer: 0, handbrake: false };
  private debugLines?: THREE.LineSegments;
  job!: Job;
  private minimap!: Minimap;
  private hud: HTMLElement;
  private speedEl!: HTMLElement;
  private popEl!: HTMLElement;
  /** While in the sea: the key that brings the van back to the road (T / the pad's View). */
  private waterHintEl!: HTMLElement;
  private places?: PlaceTitles;
  private bestAir = 0;
  private wasAir = false;
  private wasBraking = false;

  constructor(canvas: HTMLCanvasElement, hud: HTMLElement, opts: GameOptions = {}) {
    this.dev = !!opts.dev;
    this.renderer = createRenderer(canvas);
    const { scene, sun } = createScene();
    this.scene = scene;
    this.sun = sun;
    this.camera = new THREE.PerspectiveCamera(this.cam.fovBase, 1, 0.1, 1400);
    this.tuning = loadTuning();
    this.hud = hud;
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Builds everything; `progress` (the loading screen) hears how far it got, with a frame to paint between the
   *  heavy steps (they block the page). */
  async init(progress?: (v: number) => Promise<void>): Promise<void> {
    await RAPIER.init();
    await progress?.(0.68);
    this.world = new RAPIER.World({ x: 0, y: -this.tuning.gravity, z: 0 });
    this.world.timestep = DT;
    this.events = new RAPIER.EventQueue(true);
    this.props = buildLevel(this.world);
    this.car = new CarSim(this.world, this.tuning, SPAWN.pos, SPAWN.yaw);
    await progress?.(0.75);
    this.syncProps = buildLevelView(this.scene, this.props);
    await progress?.(0.92);
    this.carView = buildVanView(this.scene);
    this.skids = new Skids(this.scene);
    this.buildHud();
    this.traffic = new Traffic(this.scene, this.world);
    this.walkers = new Walkers(this.scene, this.props, this.traffic);
    this.job = new Job(this.scene, this.hud, this.audio, this.camera, this.props);
    this.abilities.onEvent = (e) => this.abilityFx(e);
    this.job.traffic = this.traffic;
    this.minimap = new Minimap(this.hud);
    this.job.start(SPAWN.pos.x, SPAWN.pos.z); // (the countdown starts when the player picks a mode)
    this.comic = new Comic(this.scene);
    this.job.onPlop = (at) => this.comic.poof(at.x, at.y + 0.3, at.z, 0.6);
    this.job.onTip = (n) => {
      const p = this.car.position(), v = this.car.body.linvel();
      this.comic.coins(p.x, p.y + 1.6, p.z, n, v.x, v.z);
    };
    this.looks = new Looks(this.renderer, this.scene, this.camera);
    this.looks.inkRoots = () => [this.carView.root, this.comic.group, ...this.job.inkRoots()];
    this.looks.set('toon3d');
    this.job.portraits = new Portraits(this.renderer, this.looks, this.scene.fog as THREE.Fog | null);
    void this.job.portraits.make(randomPerson(1)); // (compiles its shader variants while loading, not on the first ride)
    this.ui = new Ui(this);

    this.camYaw = SPAWN.yaw;
    this.snapCamera();
    this.capture(this.prevPos, this.prevQuat);
    this.capture(this.curPos, this.curQuat);

    const startAudio = () => this.audio.start();
    addEventListener('keydown', startAudio);
    addEventListener('pointerdown', startAudio);
  }

  start(): void {
    const loop = () => {
      requestAnimationFrame(loop);
      this.frame();
    };
    loop();
    // every shader the scene will need, compiled now, on the start screen (in the background where the browser can):
    // things hidden at first (a prop kind not in view yet, the shore foam, the townsfolk) compiled the first time they
    // showed up, a 10–25 ms hitch mid-drive (fps-drops session 2026-12-22). After two frames: Looks has dressed it all.
    requestAnimationFrame(() => requestAnimationFrame(() => void this.renderer.compileAsync(this.scene, this.camera)));
  }

  applyTuning(t: CarTuning): void {
    this.tuning = t;
    this.car.applyTuning(vanTuning(this.van, t));
  }

  /** Swaps the van (body, tuning, view, camera) where it stands. Not with a ride on: false. */
  setVan(id: VanId): boolean {
    if (this.job.busy) return false;
    if (id === this.van) return true;
    const p = this.car.position(), f = this.car.forward();
    this.car.dispose();
    this.van = id;
    this.abilities.reset(id);
    this.job.van = id;
    this.car = new CarSim(this.world, vanTuning(id, this.tuning), { x: p.x, y: p.y + 0.6, z: p.z }, Math.atan2(f.x, f.z), VANS[id].geo);
    disposeVanView(this.carView);
    this.carView = buildVanView(this.scene, id);
    this.looks.dress(this.carView.root);
    this.capture(this.prevPos, this.prevQuat);
    this.capture(this.curPos, this.curQuat);
    this.snapCamera();
    return true;
  }

  /** Back on the road: the last safe spot (T), or the start of the shift. */
  resetCar(toStart = false): void {
    const s = toStart ? { ...SPAWN.pos, yaw: SPAWN.yaw } : this.safe;
    this.car.reset({ x: s.x, y: s.y, z: s.z }, s.yaw);
    if (toStart) Object.assign(this.safe, { ...SPAWN.pos, yaw: SPAWN.yaw });
    if (toStart) this.inYard = true;
    this.capture(this.prevPos, this.prevQuat);
    this.capture(this.curPos, this.curQuat);
    this.camYaw = s.yaw;
    this.snapCamera();
  }

  /** Back to the start of the yard for a fresh shift. */
  newShift(): void {
    this.resetCar(true);
    this.bestAir = 0;
    this.job.newShift(SPAWN.pos.x, SPAWN.pos.z);
    this.startCountdown();
  }

  /** 3 · 2 · 1 from now (also when the loading screen lifts). */
  startCountdown(): void {
    this.countT = 3;
    this.countShown = '';
  }

  /** 3 · 2 · 1 (van held, clock waiting) then ¡Vámonos! for a moment while you go. */
  private tickCountdown(dt: number): void {
    if (this.countT <= -0.9 || !this.countEl) return;
    this.countT -= dt;
    const t = this.countT > 0 ? String(Math.ceil(this.countT)) : this.countT > -0.9 ? '¡Vámonos!' : '';
    if (t !== this.countShown) {
      this.countShown = t;
      setRot(this.countEl, t);
      this.countEl.classList.remove('tick', 'go');
      void this.countEl.offsetWidth; // (restart the animation)
      if (t) this.countEl.classList.add(this.countT > 0 ? 'tick' : 'go');
      if (t) this.audio.coin(this.countT > 0 ? 0 : 5); // (a blip per number, an octave up on ¡Vámonos!)
    }
  }

  /** Pause: the world freezes, the UI shows its pause menu. */
  setPaused(on: boolean): void {
    this.paused = on;
    document.body.classList.toggle('paused', on); // (stops the CSS clocks: the offer timer bar ran on in pause)
    this.ui.onPause(on);
  }

  /** The van's drawn root (the start screen puts its cargo in its bed). */
  get carRoot(): THREE.Object3D {
    return this.carView.root;
  }

  /** The chase camera straight behind the van (where the start transition lands). */
  chaseCamera(): void {
    const f = this.car.forward();
    this.camYaw = Math.atan2(f.x, f.z);
    this.camReach = Infinity;
    this.snapCamera();
  }

  /** The camera glides from where it is now into the chase camera over `secs` (the start: from 'Elige tu modo's shot
   *  into play, while 3·2·1 runs). Call before the chase camera is set. */
  glideFrom(secs: number): void {
    const g = this.glide;
    g.pos.copy(this.camera.position);
    g.quat.copy(this.camera.quaternion);
    g.t = 0;
    g.secs = secs;
  }
  private glide = { t: 1, secs: 1, pos: new THREE.Vector3(), quat: new THREE.Quaternion() };

  /** Runs the physics for a moment with the van held (the van settles on its wheels before the start screen
   *  freezes the world; the spawn drops it from a little height). */
  settle(seconds: number): void {
    const held = this.input;
    this.input = { throttle: 0, steer: 0, handbrake: true };
    this.settling = true;
    for (let i = 0; i < Math.round(seconds / DT); i++) this.fixedStep();
    this.settling = false;
    this.input = held;
    this.capture(this.prevPos, this.prevQuat);
    this.capture(this.curPos, this.curQuat);
  }

  /** A fresh shift in the chosen mode from the spawn (the countdown is the caller's). */
  beginShift(mode: ModeKind): void {
    this.setPaused(false);
    // (no reset: the van already stands settled on the spawn under 'Elige tu modo'; a reset dropped it again and the
    //  start cut. Only the shift's start state.)
    Object.assign(this.safe, { ...SPAWN.pos, yaw: SPAWN.yaw });
    this.inYard = true;
    this.bestAir = 0;
    this.job.setMode(mode, SPAWN.pos.x, SPAWN.pos.z);
  }

  restartShift(): void {
    this.setPaused(false);
    this.newShift();
  }

  setDebug(on: boolean): void {
    if (on && !this.debugLines) {
      this.debugLines = new THREE.LineSegments(
        new THREE.BufferGeometry(),
        new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.6 }),
      );
      this.debugLines.renderOrder = 999;
      this.debugLines.frustumCulled = false;
      this.scene.add(this.debugLines);
    } else if (!on && this.debugLines) {
      this.scene.remove(this.debugLines);
      this.debugLines = undefined;
    }
  }

  // ---------------------------------------------------------------------------

  private resize(): void {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private capture(p: THREE.Vector3, q: THREE.Quaternion): void {
    const t = this.car.body.translation();
    const r = this.car.body.rotation();
    p.set(t.x, t.y, t.z);
    q.set(r.x, r.y, r.z, r.w);
  }

  private frame(): void {
    const now = performance.now();
    if (this.ui.throttle(now)) return; // (the start screen runs at 30 fps)
    const rawDt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    // the shift summary freezes the world until the player starts another shift
    const frozen = this.paused || this.job.shiftOver || this.ui.holding;
    const dt = frozen ? 0 : rawDt * this.timeScale;

    // (the start screen and the pause menu read their own keys)
    const uiTook = this.ui.input();
    if (!uiTook) {
      if (pausePressed()) this.setPaused(true);
      if (unflipPressed()) this.car.unflip();
    }
    if (!uiTook && backToRoadPressed()) this.resetCar();
    if (!uiTook && wasPressed('KeyM')) this.audio.setMuted(!this.audio.muted);
    if (!uiTook) {
      const r = radioPressed();
      if (r) this.audio.radio.step(r);
    }
    this.input = readInput();
    if (!frozen) {
      this.tickCountdown(rawDt);
      // (held: no throttle, handbrake on; you can already steer)
      if (this.countT > 0) this.input = { ...this.input, throttle: 0, handbrake: true };
    }
    if (this.inYard) {
      const p = this.car.position(), A = LANDMARKS.salida;
      if ((p.x - A.c.x) * Math.sin(A.yaw) + (p.z - A.c.z) * Math.cos(A.yaw) > 0) this.inYard = false;
    }
    this.job.holdClock = this.countT > 0 || this.inYard;
    if (!frozen) this.job.pollOfferInput();
    endFrame(rawDt);

    this.acc += dt;
    let steps = 0;
    while (this.acc >= DT && steps < 5) {
      this.prevPos.copy(this.curPos);
      this.prevQuat.copy(this.curQuat);
      this.fixedStep();
      this.capture(this.curPos, this.curQuat);
      this.acc -= DT;
      steps++;
    }
    if (steps === 5) this.acc = 0;
    const alpha = this.acc / DT;

    this.updateVisuals(dt, alpha, rawDt);
    this.ui.update(rawDt);
    if (frozen) this.audio.skid(0); // no tyre hiss under the summary
    if (this.renderHook) this.renderHook();
    else this.looks.render(rawDt);
    this.onFrame?.(rawDt);
  }

  private fixedStep(): void {
    const car = this.car;
    const wasGrounded = car.grounded;
    const p0 = car.body.translation();
    const soft = car.grounded > 0 && !nearRoad(p0.x, p0.z, 0, undefined, true) ? (inPlaya(p0.x, p0.z) ? 'sand' : onParkGrass(p0.x, p0.z) ? 'grass' : null) : null;
    car.boost = this.abilities.step(DT, car, this.input, soft, this.job.load());
    car.update(this.input, DT);
    const cp = this.car.body.translation();
    armLamps(this.props, cp.x, cp.z);
    this.traffic.step(DT, this.car.body);
    const vBefore = this.car.body.linvel();
    this.world.step(this.events);
    wallSlide(this.world, this.car.body, vBefore);

    this.crashCooldown -= DT;
    this.sinceAir = car.grounded === 0 || wasGrounded === 0 ? 0 : this.sinceAir + DT;
    this.events.drainContactForceEvents((e) => {
      const h = car.collider.handle;
      if (e.collider1() !== h && e.collider2() !== h) return;
      const mag = e.totalForceMagnitude();
      const s = Math.min(1, (mag - 6e4) / 9e5);
      if (s > 0.05 && this.crashCooldown <= 0 && !this.settling) {
        this.crashCooldown = 0.18;
        this.trauma = Math.min(1, this.trauma + s * 0.9);
        this.audio.crash(s);
        rumble(0.35 + s * 0.65, 0.5 + s * 0.5, 90 + s * 160);
        const lv = car.body.linvel();
        const f = car.forward(), d = e.maxForceDirection();
        const fh = Math.hypot(f.x, f.z), dh = Math.hypot(d.x, d.z);
        const headOn = vBefore.x * f.x + vBefore.y * f.y + vBefore.z * f.z > HEAD_ON.speed && fh > 0 && dh > 0 &&
          Math.abs(f.x * d.x + f.z * d.z) / (fh * dh) >= HEAD_ON.cos;
        this.job.onCrash(s, new THREE.Vector3(lv.x, 0, lv.z), headOn);
        if (headOn) this.abilities.onCrash();
        // stars burst from the side of the van that hit (the way it was going)
        const p = car.position();
        const v = Math.hypot(lv.x, lv.z);
        const k = v > 1 ? 1.8 / v : 0;
        if (this.sinceAir > 0.3) this.comic.impact(p.x + lv.x * k, p.y + 0.9, p.z + lv.z * k, s);
      }
    });
    this.events.drainCollisionEvents(() => {});

    // landing
    if (wasGrounded === 0 && car.grounded > 0 && car.landingSpeed > 3 && !this.settling) {
      const s = Math.min(1, car.landingSpeed / 14);
      this.squash.v -= car.landingSpeed * this.feel.squash * 10;
      this.trauma = Math.min(1, this.trauma + s * 0.35);
      this.audio.boing(s);
      rumble(s * 0.6, 0.3 + s * 0.5, 70 + s * 110);
      this.job.onLand(s, car.lastAirTime);
      const p = car.position();
      this.comic.landing(p.x, p.z, s);
    }
  }

  private updateVisuals(dt: number, alpha: number, rawDt: number): void {
    const car = this.car;
    const cv = this.carView;
    cv.root.position.lerpVectors(this.prevPos, this.curPos, alpha);
    cv.root.quaternion.slerpQuaternions(this.prevQuat, this.curQuat, alpha);
    {
      let lift = 0;
      for (let i = 0; i < 4; i++) {
        const w = car.wheelVisual(i);
        const p = new THREE.Vector3(w.x, 0, w.z).applyQuaternion(cv.root.quaternion).add(cv.root.position);
        lift += drawnLift(p.x, p.z) / 4;
      }
      this.visLift = dt > 0 ? this.visLift + (lift - this.visLift) * (1 - Math.exp(-12 * dt)) : lift;
      cv.root.position.y += this.visLift;
    }

    // springy body: lean from local acceleration
    if (dt > 0) {
      const v = car.body.linvel();
      const vel = new THREE.Vector3(v.x, v.y, v.z);
      const acc = vel.clone().sub(this.prevVel).divideScalar(Math.max(dt, 1e-4));
      this.prevVel.copy(vel);
      const inv = cv.root.quaternion.clone().invert();
      acc.applyQuaternion(inv);
      const grounded = car.grounded >= 2;
      const latA = grounded ? THREE.MathUtils.clamp(acc.x, -40, 40) : 0;
      this.latA = latA;
      const lonA = grounded ? THREE.MathUtils.clamp(acc.z, -40, 40) : 0;
      const f = this.feel;
      const sdt = Math.min(dt, 1 / 30);
      const lean = VANS[this.van].mult.lean; // (each van's body roll, vans.ts)
      this.roll.step(latA * f.lean * lean, f.springK, f.springDamp, sdt);
      this.pitchS.step(-lonA * f.pitch * lean, f.springK, f.springDamp, sdt);
      this.squash.step(0, f.springK * 1.4, f.springDamp, sdt);
    }
    // La Chiquita's own life: steering wheel, driver leaning into the turn, rear sag with the load, brake/reverse lights
    {
      const sp = car.speed();
      const load = this.job.loadWeight();
      applyVanAnim(cv, { t: this.visT += rawDt, speed: sp, steer: car.steerAngle, latAccel: this.latA, load, brake: (car.braking && sp > 0.5) || (this.input.throttle < -0.1 && sp > 0.5), reverse: sp < -0.5 });
    }
    cv.body.rotation.set(this.pitchS.x, 0, this.roll.x);
    cv.body.position.y = this.squash.x * 0.6;
    cv.body.scale.set(1 - this.squash.x * 0.6, 1 + this.squash.x * 1.5, 1 - this.squash.x * 0.3);

    // wheels
    const right = new THREE.Vector3();
    for (let i = 0; i < 4; i++) {
      const w = car.wheelVisual(i);
      const g = cv.wheels[i];
      g.position.set(w.x, w.y, w.z);
      g.rotation.y = w.steer;
      for (const ch of g.children) ch.rotation.x = w.spin; // (La Carguera's twin rear tyres: one spin group each)
    }
    // contact shadow: just over the ground under the wheels, gone in the air
    {
      let low = Infinity, on = 0;
      for (let i = 0; i < 4; i++) {
        low = Math.min(low, car.wheelVisual(i).y);
        if (car.vehicle.wheelIsInContact(i)) on++;
      }
      cv.blob.position.y = low - car.tuning.wheelRadius + 0.05;
      (cv.blob.material as THREE.MeshBasicMaterial).opacity = 0.6 * (on / 4);
    }

    // skid marks + dust from rear wheels
    const hb = this.input.handbrake;
    const spinning = this.input.throttle > 0.5 && Math.abs(car.speed()) < 8;
    right.set(car.right().x, 0, car.right().z).normalize();
    for (let i = 0; i < 4; i++) {
      const contact = car.vehicle.wheelIsInContact(i);
      const hardBrake = car.braking && Math.abs(car.speed()) > 5;
      const marking = contact && (car.slip > 0.25 || hardBrake || (hb && i >= 2 && Math.abs(car.speed()) > 4));
      if (marking) {
        const cp = car.vehicle.wheelContactPoint(i)!;
        this.skids.mark(i, new THREE.Vector3(cp.x, cp.y + 0.15, cp.z), right, Math.min(1, car.slip + (hb || hardBrake ? 0.6 : 0)));
        if (i >= 2 && (car.slip > 0.35 || hb || hardBrake) && Math.random() < 0.16 * dt * 60) { // a light wisp from the rear tyres
          const lv = car.body.linvel();
          this.comic.skid(cp.x, cp.y + 0.35, cp.z, Math.min(1, car.slip), lv.x, lv.z, this.abilities.smokeTint ?? undefined);
        }
      } else {
        this.skids.mark(i, null, right, 0);
      }
      // tight turn that isn't a slide yet: a lighter wisp from the rear tyres
      const tight = !marking && contact && i >= 2 && Math.abs(this.input.steer) > 0.7 && Math.abs(car.speed()) > 7;
      if (tight && Math.random() < 0.1 * dt * 60) {
        const cp = car.vehicle.wheelContactPoint(i)!;
        const lv = car.body.linvel();
        this.comic.scuff(cp.x, cp.y + 0.3, cp.z, lv.x, lv.z);
      }
      if (contact && spinning && i >= 2 && Math.random() < 0.5 * dt * 60) {
        const cp = car.vehicle.wheelContactPoint(i)!;
        const fw = car.forward();
        this.comic.kick(cp.x, cp.y + 0.2, cp.z, -fw.x * 3, 0.8, -fw.z * 3, 0.6);
      }
    }
    this.comic.update(dt);
    this.traffic.sync(this.camera);
    this.walkers.update(dt, this.camera, car.body.translation(), car.body.linvel());
    this.syncProps(dt, this.camera.position);
    this.watchWater(dt);
    this.job.update(dt, car, cv.root);
    {
      const f = car.forward(), cpos = car.position();
      this.minimap.update(rawDt, { x: cpos.x, z: cpos.z, yaw: Math.atan2(f.x, f.z), speed: car.speed() }, this.job.mapInfo());
      this.updateWhere(rawDt, this.freeCam ? this.camera.position : cpos);
      if (!this.freeCam) this.places?.update(dt, cpos.x, cpos.z);
    }

    // audio
    {
      const p = car.position(), amb = this.ambAt;
      (amb.x = p.x), (amb.y = p.y), (amb.z = p.z), (amb.quiet = this.paused || this.job.shiftOver);
      amb.people = this.walkers.peopleNear(p.x, p.z, 45);
      this.audio.ambient(rawDt, amb);
      const ra = this.radioAt, job = this.job;
      (ra.x = p.x), (ra.z = p.z), (ra.speed = car.speed()), (ra.rider = job.load() !== null);
      (ra.menu = townLoader.menu), (ra.quiet = amb.quiet), (ra.hold = job.shiftOver);
      ra.rush = job.mode === 'arcade' && !job.shiftOver && !job.holdClock && job.shift.left() <= RUSH_AT;
      this.audio.music(rawDt, ra);
    }
    this.audio.engine(car.speed(), this.input.throttle, car.grounded > 0);
    const braking = car.braking && Math.abs(car.speed()) > 5 ? 0.4 + Math.min(0.3, Math.abs(car.speed()) / 80) : 0;
    this.audio.skid(car.grounded > 0 ? car.slip * 1.4 + (hb && Math.abs(car.speed()) > 4 ? 0.5 : 0) + braking : 0);
    // a hard stop gives the camera a little nudge
    if (braking && !this.wasBraking && Math.abs(car.speed()) > 15) {
      this.trauma = Math.min(1, this.trauma + 0.25);
      this.job.onHardBrake();
    }
    this.wasBraking = braking > 0;

    // air feedback
    const inAir = car.grounded === 0 && car.airTime > 0.35;
    if (inAir && !this.wasAir) {
      this.audio.whoosh();
      this.job.onTakeoff();
    }
    if (!inAir && this.wasAir && car.lastAirTime > 0.6) {
      const a = car.lastAirTime;
      const best = a > this.bestAir;
      if (best) this.bestAir = a;
      this.pop(`¡Aire! ${a.toFixed(1)} s${best ? ' · récord' : ''}`);
    }
    this.wasAir = inAir;

    if (!this.freeCam && !this.ui.holding) {
      this.updateCamera(rawDt * this.timeScale);
      const g = this.glide;
      if (g.t < 1) {
        g.t = Math.min(1, g.t + rawDt / g.secs);
        const e = g.t * g.t * (3 - 2 * g.t);
        this.camera.position.lerpVectors(g.pos, this.camera.position, e);
        this.camera.quaternion.slerpQuaternions(g.quat, this.camera.quaternion, e);
      }
    }
    this.speedEl.textContent = `${Math.round(Math.abs(car.speed()) * 3.6)}`;

    // shadow follows the car
    // snapped to the shadow map's texel grid in the light's frame: while driving, the shadow edges no longer crawl
    const p = cv.root.position, sc = this.sun.shadow.camera;
    const texel = (sc.right - sc.left) / this.sun.shadow.mapSize.x;
    const d = SUN_DIR, r = SUN_RIGHT, u = SUN_UP;
    const a = Math.round(p.dot(r) / texel) * texel, b = Math.round(p.dot(u) / texel) * texel, c = p.dot(d);
    const f = this.sunFocus.copy(r).multiplyScalar(a).addScaledVector(u, b).addScaledVector(d, c);
    this.sun.position.set(f.x - 30, f.y + 50, f.z - 20);
    this.sun.target.position.copy(f);

    if (this.debugLines) {
      const { vertices, colors } = this.world.debugRender();
      const g = this.debugLines.geometry;
      g.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
      g.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    }
  }

  /** Last place the van stood on a road, upright: where it comes back after falling in the sea. */
  private safe = { x: SPAWN.pos.x, y: SPAWN.pos.y, z: SPAWN.pos.z, yaw: SPAWN.yaw, t: 0 };
  private sunkT = 0;
  private watchWater(dt: number): void {
    if (dt <= 0) return;
    const car = this.car;
    const p = car.position();
    const safe = this.safe;
    safe.t -= dt;
    if (safe.t <= 0 && car.grounded >= 3 && car.up().y > 0.85 && p.y > WATER_Y + 1 && nearRoad(p.x, p.z, -1)) {
      const f = car.forward();
      Object.assign(safe, { x: p.x, y: p.y + 1.2, z: p.z, yaw: Math.atan2(f.x, f.z), t: 0.5 });
    }
    // fell through the ground (a very hard landing): pop it back on top, keep going
    const gy = groundY(p.x, p.z);
    if (p.y < gy - 0.6) {
      const v = car.body.linvel();
      car.body.setTranslation({ x: p.x, y: gy + 1.2, z: p.z }, true);
      car.body.setLinvel({ x: v.x, y: Math.max(0, v.y), z: v.z }, true);
      return;
    }
    // in the sea: you can drive along the bottom, but slooowly (user's rule: the bridges are the way, the sea is the
    // desperate shortcut). T still puts you back on the road.
    if (p.y < WATER_Y - 0.4) {
      if (this.sunkT === 0) {
        this.comic.poof(p.x, WATER_Y + 0.3, p.z, 1, 1.8); // splash
        this.audio.boing(0.8);
        this.pop('¡Al agua! Por el fondo, despacito…');
      }
      this.sunkT += dt;
      const v = car.body.linvel();
      const flat = Math.hypot(v.x, v.z), cap = 5;
      const k = flat > cap ? Math.max(cap / flat, Math.exp(-3 * dt)) : 1;
      car.body.setLinvel({ x: v.x * k, y: Math.max(v.y, -3), z: v.z * k }, true);
      // bubbles now and then
      if (Math.random() < dt * 3) this.comic.poof(p.x + (Math.random() - 0.5) * 2, WATER_Y + 0.2, p.z + (Math.random() - 0.5) * 2, 0.25, 0.5);
      if (this.sunkT > 0.9) this.waterHintEl.classList.add('show'); // (after the pop has had its moment)
    } else if (p.y > WATER_Y + 0.3) {
      this.sunkT = 0;
      this.waterHintEl.classList.remove('show');
    }
  }

  /** Houses between the van and the camera: pull the camera in front of them (fast in, slow back out). */
  private camReach = Infinity;
  private keepCameraInView(p: THREE.Vector3, dt: number): void {
    const from = new THREE.Vector3(p.x, p.y + 1.6, p.z);
    const dir = this.camera.position.clone().sub(from);
    const len = dir.length();
    if (len < 1e-3) return;
    dir.divideScalar(len);
    const hit = this.world.castRay(
      new RAPIER.Ray(from, dir),
      len,
      true,
      undefined,
      undefined,
      undefined,
      this.car.body,
      (c) => {
        if (MASS_COLLIDERS.has(c)) return true; // the towns' blocks
        if (!(c.parent()?.isFixed() ?? false) || c.shape.type !== RAPIER.ShapeType.Cuboid || DECK_COLLIDERS.has(c)) return false;
        const e = c.halfExtents();
        return !!e && Math.min(e.x, e.z) > 0.6 && Math.max(e.x, e.z) < 110; // buildings and walls, not posts, trees or the ground
      },
    );
    let allowed = hit ? Math.max(1.8, hit.timeOfImpact - 0.6) : len;
    // hills and cuts between the van and the camera too
    for (let i = 1; i <= 10; i++) {
      const t = (i / 10) * len;
      const x = from.x + dir.x * t, y = from.y + dir.y * t, z = from.z + dir.z * t;
      if (groundY(x, z) > y - 0.4) {
        allowed = Math.min(allowed, Math.max(1.8, t - 1));
        break;
      }
    }
    if (!Number.isFinite(this.camReach)) this.camReach = len;
    this.camReach += (allowed - this.camReach) * (1 - Math.exp(-(allowed < this.camReach ? 25 : 3) * dt));
    if (this.camReach < len) this.camera.position.copy(from).addScaledVector(dir, this.camReach);
  }

  /** Puts the van at pos facing yaw and the chase camera straight behind it (dev World Review). */
  placeCar(pos: { x: number; y: number; z: number }, yaw: number): void {
    this.ui.skipMenu(); // (scripted teleports leave the start screen)
    this.car.reset(pos, yaw);
    this.camYaw = yaw;
    this.snapCamera();
  }
  private snapCamera(): void {
    const p = this.car.position();
    const c = this.camFor();
    this.camPos.set(p.x - Math.sin(this.camYaw) * c.dist, p.y + c.height, p.z - Math.cos(this.camYaw) * c.dist);
    this.camera.position.copy(this.camPos);
    // (aimed and zoomed as updateCamera does at rest, so the first frame of play doesn't jump)
    this.camera.lookAt(p.x + Math.sin(this.camYaw) * c.lookAhead, p.y + c.lookHeight, p.z + Math.cos(this.camYaw) * c.lookAhead);
    if (Math.abs(this.camera.fov - c.fovBase) > 0.01) {
      this.camera.fov = c.fovBase;
      this.camera.updateProjectionMatrix();
    }
  }

  /** The chase camera's tuning with the van's own nudge (a taller van, a longer one). */
  private camFor(): CamTuning {
    const o = VANS[this.van].cam, c = Object.assign(this.camVan, this.cam);
    c.dist += o.dist;
    c.height += o.height;
    c.lookHeight += o.lookHeight;
    return c;
  }
  private camVan: CamTuning = { ...DEFAULT_CAM };

  private updateCamera(dt: number): void {
    const c = this.camFor();
    const car = this.car;
    const p = this.carView.root.position;
    const f = car.forward();
    const speed = car.speed();
    const flatLen = Math.hypot(f.x, f.z);
    // heading to chase: car nose, but don't swing around when reversing slowly
    if (flatLen > 0.3 && car.grounded > 0) {
      let target = Math.atan2(f.x, f.z);
      if (speed < -4) target = this.camYaw; // keep facing while reversing
      let d = target - this.camYaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const rate = c.yawFollow * (0.4 + Math.min(1, Math.abs(speed) / 10));
      this.camYaw += d * (1 - Math.exp(-rate * dt));
    }
    const sy = Math.sin(this.camYaw), cy = Math.cos(this.camYaw);
    const speedPull = Math.min(Math.abs(speed), 30) * 0.06;
    const target = new THREE.Vector3(p.x - sy * (c.dist + speedPull), p.y + c.height, p.z - cy * (c.dist + speedPull));
    const k = 1 - Math.exp(-c.follow * dt);
    this.camPos.x += (target.x - this.camPos.x) * k;
    this.camPos.z += (target.z - this.camPos.z) * k;
    this.camPos.y += (target.y - this.camPos.y) * (1 - Math.exp(-c.follow * 0.6 * dt));
    this.camPos.y = Math.max(this.camPos.y, surfaceY(this.camPos.x, this.camPos.z) + 1.4);

    this.camera.position.copy(this.camPos);
    this.keepCameraInView(p, dt);
    // never under the hill behind
    const floor = Math.max(WATER_Y, groundY(this.camera.position.x, this.camera.position.z)) + 1.2;
    if (this.camera.position.y < floor) this.camera.position.y = floor;
    // under a roof (el Túnel, the mall): stay below it
    const roof = coverAt(p.x, p.z) ?? coverAt(this.camera.position.x, this.camera.position.z);
    if (roof !== null && this.camera.position.y > roof - 1.3) {
      this.camera.position.y = roof - 1.3;
      this.camPos.y = Math.min(this.camPos.y, roof - 1.3);
    }
    // shake
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const sh = this.trauma * this.trauma * c.shake;
    if (sh > 0) {
      const t = performance.now() / 1000;
      this.camera.position.x += Math.sin(t * 53) * sh * 0.5;
      this.camera.position.y += Math.sin(t * 61 + 1) * sh * 0.4;
      this.camera.position.z += Math.sin(t * 47 + 2) * sh * 0.5;
    }
    this.camera.lookAt(p.x + sy * c.lookAhead, p.y + c.lookHeight, p.z + cy * c.lookAhead);
    const fov = c.fovBase + Math.min(Math.abs(speed), 32) * c.fovSpeed + (this.abilities.windOn ? 5 : 0); // (La Centella's tailwind)
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov += (fov - this.camera.fov) * (1 - Math.exp(-4 * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  // ---- HUD ------------------------------------------------------------------

  private buildHud(): void {
    this.hud.innerHTML = `
      <div class="speed"><span class="num">0</span><small>km/h</small></div>
      <div class="pop rot"></div>
      <div class="key-hint"><kbd>T</kbd>${PAD.VIEW} volver al camino</div>
      <div class="count rot"></div>`;
    this.waterHintEl = this.hud.querySelector('.key-hint')!;
    this.speedEl = this.hud.querySelector('.num')!;
    this.popEl = this.hud.querySelector('.pop')!;
    this.places = new PlaceTitles(this.hud);
    this.countEl = this.hud.querySelector('.count')!;
  }

  /** dev.html: the fps + coordinates line at the bottom (never on the game's own page) */
  private readonly dev: boolean;
  // temporary (user, 2026-12-18): fps + coordinates on screen so screenshots tell where they were taken; remove at the end
  private whereEl?: HTMLElement;
  private whereT = 0;
  private whereFrames = 0;
  private updateWhere(dt: number, p: { x: number; y: number; z: number }): void {
    if (!this.dev) return; // (dev.html only: user 2026-12-23, not in the normal game)
    this.whereFrames++;
    this.whereT += dt;
    if (this.whereT < 0.5) return;
    if (!this.whereEl) {
      this.whereEl = document.createElement('div');
      this.whereEl.className = 'where';
      this.hud.appendChild(this.whereEl);
    }
    let near = SPOTS[0], nd = Infinity;
    for (const s of SPOTS) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d < nd) (nd = d), (near = s);
    }
    this.whereEl.textContent = `${Math.round(this.whereFrames / this.whereT)} fps · x ${p.x.toFixed(0)}  y ${p.y.toFixed(0)}  z ${p.z.toFixed(0)} · cerca de ${near.name} (${nd.toFixed(0)} m)`;
    this.whereT = 0;
    this.whereFrames = 0;
  }

  /** The abilities' moments: a puff, a pop, a sound (no new effects: the game's own smoke, pop lane and sounds). */
  private abilityFx(e: AbilityEvent): void {
    const car = this.car;
    if (e.kind === 'chispa') {
      for (const i of [2, 3]) {
        if (!car.vehicle.wheelIsInContact(i)) continue;
        const cp = car.vehicle.wheelContactPoint(i)!, f = car.forward();
        this.comic.kick(cp.x, cp.y + 0.2, cp.z, -f.x * 2, 0.6, -f.z * 2, 0.7, 0xffd34d);
      }
      this.audio.tink(8);
      rumble(0.25, 0.4, 80);
    } else if (e.kind === 'wind') {
      this.pop('¡Viento a favor!');
      this.audio.whoosh();
    } else if (e.kind === 'charge') {
      this.audio.tink(e.level * 5);
    } else {
      car.push(e.kick);
      this.pop(['¡Turbo!', '¡Turbo doble!', '¡Turbo triple!'][e.level - 1]);
      this.audio.whoosh();
      rumble(0.3 + e.level * 0.15, 0.5, 120 + e.level * 60);
    }
  }

  private pop(text: string): void {
    const el = this.popEl;
    setRot(el, text);
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }
}

/** How far the drawn ground at (x, z) stands over the physics ground: the depot yard's paving, a street's asphalt
 *  (decks and bridges have their own colliders), else nothing. */
function drawnLift(x: number, z: number): number {
  const D = DEPOT, lx = x - D.c.x, lz = z - D.c.z;
  if (lz > 0 && lz < D.yardD + D.neck) {
    const hw = lz < D.yardD ? D.yardHW : D.yardHW + ((D.roadHW - D.yardHW) * (lz - D.yardD)) / D.neck;
    if (Math.abs(lx) < hw) return YARD_LIFT;
  }
  return nearRoad(x, z, 0, undefined, true) ? ASPH_LIFT : 0;
}
