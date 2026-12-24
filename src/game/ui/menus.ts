// The game's menus in UI style A · Rótulo plano (user 2026-12-21). The start screen is its own screen over the live
// scene at la Salida (a painted wall on the left, the van orbiting on the right); picking a mode starts the shift
// straight away (no camera swing into the game: user 2026-12-21). The pause menu is one light plate like the ride HUD's,
// with Controles / Ajustes in a second plate beside it. The shift summary's two actions are read here too.
// The world stays frozen on the start screen (no physics step) and it renders at 30 fps.
import * as THREE from 'three';
import './ui.css';
import type { Game } from '../game.ts';
import { wasPressed, pausePressed, confirmPressed, padEdge, padStick } from '../input.ts';
import type { ModeKind } from '../../sim/ride.ts';
import { SHIFT, SHIFT_MINUTES, setShiftMinutes } from '../../sim/shift.ts';
import { bestShiftKey, BEST_ARCADE_KEY, isProgressKey } from '../job.ts';
import { GARAGE_KEY } from '../../sim/garage.ts';
import { PAD, CHEV, rot } from './icons.ts';
import { turnCompass, money } from './hud.ts';
import { GarageScreen } from './garage.ts';
import { howtoHtml, HOWTO_KEY, HOWTO_PAGES } from './howto.ts';
import { townLoader } from '../town.ts';
import { RadioPlate } from './radio-plate.ts';

/** The start screen / Mi cochera up or not: the page's class, and the tile loader's fast pace (town.ts). */
const setMenu = (on: boolean) => {
  document.body.classList.toggle('ui-menu', on);
  townLoader.menu = on;
};

type State = 'start' | 'garage' | 'swing' | 'play';
/** Seconds of the swing from the start screen's shot to the chase camera, before the 3·2·1. */
const SWING_TIME = 1.5;
type View = 'main' | 'settings' | 'wipe';

const SETTINGS_KEY = 'jalon.settings.v1';
/** Ajustes' rows: 'Cómo se juega' the sixth, 'Borrar partida' the seventh (focus goes back to them from their plates). */
const HOWTO_ROW = 5, WIPE_ROW = 6;
/** The pause list's rows that open a plate in its place. */
const PAUSE_HOWTO = 2, PAUSE_SETTINGS = 3;
const MINUTES_KEY = 'jalon.shiftMinutes.v1';
/** 'Elige tu modo', top to bottom. */
const MODES: Mode[] = ['arcade', 'shift', 'free'];
type Mode = 'arcade' | 'shift' | 'free';
/** The start screen's two steps (user 2026-12-23): the van centred with Mi cochera / Jugar / Ajustes, then (Jugar)
 *  the camera behind the van and 'Elige tu modo'. */
type Step = 'home' | 'modes';
const HOME_PLAY = 1;
interface Settings {
  volume: number; // 0..10
  voices: number;
  fx: number;
  /** the radio (user 2026-12-24) */
  music: number;
  shake: boolean;
}
const DEFAULTS: Settings = { volume: 10, voices: 10, fx: 10, music: 8, shake: true };
// the calibrated mix (audio.ts): the sliders scale these
const BUS = { voices: 1.7, fx: 1.0, coins: 1.8 };


export class Ui {
  private game: Game;
  private radioPlate: RadioPlate;
  private state: State = 'start';
  private ready = false;
  private root: HTMLElement;
  private startEl: HTMLElement;
  private pauseEl: HTMLElement;
  private boardEl: HTMLElement;
  private view: View = 'main';
  /** Ajustes was opened from the start screen: there is no pause list, back closes it. */
  private fromStart = false;
  private focus = 0;
  private step: Step = 'home';
  private modeFocus = 0;
  /** What the camera take does when it ends (start a shift, or show a step). */
  private swingDone: () => void = () => {};
  /** Arrancar pressed: the mode panel slides out left before the shift starts. */
  private leaving = false;
  /** In Ajustes the focus is on the board's rows; the pause list keeps its own. */
  private boardFocus = 0;
  private sumFocus = 0;
  private lastRender = 0;
  private t = 0;
  private settings: Settings;
  private stickLatch = 0;
  private garage: GarageScreen | null = null;
  private howtoEl: HTMLElement;
  /** 'Cómo se juega' is up on this page (-1: not shown); `howtoFirst`: the first launch's (closing it brings the start
   *  screen in), otherwise it was opened from the pause list or Ajustes and closing it shows them again. */
  private howto = -1;
  private howtoFirst = false;

  constructor(game: Game) {
    this.game = game;
    setMenu(true);
    this.settings = { ...DEFAULTS, ...this.load() };
    const min = Number(localStorage.getItem(MINUTES_KEY));
    if (SHIFT_MINUTES.includes(min)) setShiftMinutes(min);

    this.root = document.createElement('div');
    this.root.id = 'ui';
    document.body.appendChild(this.root);
    this.startEl = this.add('ui-start');
    this.pauseEl = this.add('plate ui-pause');
    this.boardEl = this.add('plate ui-board');
    this.howtoEl = this.add('plate ui-howto');
    this.howtoEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-h]');
      if (b) this.howtoStep(b.dataset.h === 'next' ? 1 : -1);
    });

    // the radio plate in the HUD's top-right corner (user 2026-12-24: it replaces the pause button; Esc / P / Menu pause)
    const hud = document.getElementById('hud')!;
    this.radioPlate = new RadioPlate(hud, game.audio.radio);
    // the summary's actions (job.ts draws them)
    hud.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-sum]');
      if (b) this.summaryAct(b.dataset.sum!);
    });

    this.applySettings();
    game.setVan(game.job.garage.save.equipped);
    game.settle(1.5);
    this.renderStart();
    this.orbit();
  }

  private add(cls: string): HTMLElement {
    const el = document.createElement('div');
    el.className = cls;
    this.root.appendChild(el);
    return el;
  }

  // ---- for the game loop ------------------------------------------------------------------

  /** The start screen is up: the world waits and the chase camera stays off. */
  get holding(): boolean {
    return this.state !== 'play';
  }

  /** The loading screen lifted: the start screen takes input and its buttons come in. */
  readyUp(): void {
    this.ready = true;
    this.applySettings(); // (the dev page loads its camera tuning after init)
    if (new URLSearchParams(location.search).has('play')) {
      // (?play: straight into a shift, no start screen: the dev scripts' shots and benches)
      this.skipMenu();
      this.game.startCountdown();
      return;
    }
    let seen = true;
    try {
      seen = !!localStorage.getItem(HOWTO_KEY);
    } catch {
      /* private mode: no first launch to tell apart */
    }
    if (!seen) {
      this.howtoFirst = true;
      return this.showHowto(0);
    }
    this.startEl.classList.add('in');
    this.syncFocus();
  }

  throttle(now: number): boolean {
    if (this.state === 'play' || this.state === 'swing') return false;
    if (now - this.lastRender < 30) return true; // 30 fps on the start screen and in the garage
    this.lastRender = now;
    return false;
  }

  onPause(on: boolean): void {
    if (on) this.openPause();
    else this.closePause();
  }

  input(): boolean {
    const paused = this.pauseEl.classList.contains('show');
    const board = this.boardEl.classList.contains('show');
    if (this.state === 'garage') {
      this.garage!.input();
      return true;
    }
    if (this.state === 'swing') return true;
    if (this.howto >= 0) {
      this.howtoInput();
      return true;
    }
    if (this.state === 'start' && !board) {
      if (this.ready) this.startInput();
      return true;
    }
    if (this.state === 'play' && this.game.job.shiftOver && !paused) return this.summaryInput();
    if (!paused && !board) return false;
    if (pausePressed() || wasPressed('Backspace') || padEdge(1)) {
      this.back();
      return true;
    }
    if (this.view === 'main' && wasPressed('KeyR')) {
      this.restart();
      return true;
    }
    if (this.view === 'settings') this.navigate(this.boardButtons(), 'boardFocus');
    else if (this.view === 'wipe') this.wipeInput();
    else if (this.view === 'main') this.navigate(this.pauseButtons(), 'focus');
    return true;
  }

  /** Leaves the start screen at once, into the current shift (?play, scripted teleports, the dev fly camera). */
  skipMenu(): void {
    if (this.state === 'play') return;
    this.state = 'play';
    this.startEl.classList.remove('in');
    setMenu(false);
    if (this.fromStart) this.closePause();
  }

  update(dt: number): void {
    this.radioPlate.update(dt);
    if (this.state === 'garage' && this.game.freeCam) this.closeGarage();
    if (this.state !== 'play' && this.game.freeCam) this.skipMenu();
    this.t += dt;
    if (this.state === 'start' && this.step === 'home') this.orbit();
    else if (this.state === 'garage') this.garage!.update(dt);
    else if (this.state === 'swing') this.swingStep(dt);
    else if (!this.game.job.shiftOver) turnCompass(this.game.job.guide, this.game.camera);
  }

  // ---- start screen ----------------------------------------------------------------

  /** Both steps' markup; the start element's class 'modes' shows the second. */
  private renderStart(): void {
    const row = (a: Mode, name: string, extra = '') => `<button data-a="${a}" tabindex="-1"><span>${name}</span>${extra}</button>`;
    this.startEl.innerHTML = `
      <div class="ui-title">${rot('¡Sí Cabe!')}<div>${rot('Fletes, mudanzas y jalones', 'ivory cond')}</div></div>
      <nav class="ui-bar">
        <button data-a="garage" tabindex="-1"><kbd>C</kbd>${PAD.X}<span>Mi cochera</span></button>
        <button data-a="play" tabindex="-1"><kbd>Enter</kbd>${PAD.A}<span>Jugar</span></button>
        <button data-a="settings" tabindex="-1"><kbd>Esc</kbd>${PAD.MENU}<span>Ajustes</span></button>
      </nav>
      <div class="plate ui-modes">
        ${rot('Elige tu modo', 'title')}
        <nav class="list">
          ${row('arcade', 'Arcade')}
          ${row('shift', 'Turno', `<span class="mins"><i data-d="-1" class="left">${CHEV}</i><b></b><i data-d="1">${CHEV}</i></span>`)}
          ${row('free', 'Libre')}
        </nav>
        <p class="desc"></p>
        <p class="rec"></p>
        <div class="ui-hints"><span><kbd>Enter</kbd>${PAD.A} arrancar</span><span><kbd>Esc</kbd>${PAD.B} volver</span></div>
      </div>
      <div class="plate ui-wallet"><small>Cartera</small><b></b></div>`;
    const wire = (btns: HTMLButtonElement[], set: (i: number) => void) =>
      btns.forEach((b, i) => {
        b.addEventListener('click', () => this.act(b.dataset.a!));
        // (no DOM focus from a click: Enter then fired the browser's click on it besides ours)
        b.addEventListener('mousedown', (e) => e.preventDefault());
        // (only a real move takes the focus: a resting pointer stole it from the keys)
        b.addEventListener('pointermove', () => set(i));
      });
    wire(this.homeButtons(), (i) => {
      if (this.focus !== i) (this.focus = i), this.syncFocus();
    });
    wire(this.modeButtons(), (i) => {
      if (this.modeFocus !== i) (this.modeFocus = i), this.syncFocus();
    });
    this.startEl.querySelector('.mins')!.addEventListener('click', (e) => {
      const d = (e.target as HTMLElement).closest<HTMLElement>('[data-d]');
      if (!d) return;
      e.stopPropagation();
      this.stepMinutes(Number(d.dataset.d));
    });
    this.focus = HOME_PLAY;
    this.modeFocus = 0; // Arcade picked on arrival (user 2026-12-23); Volver keeps the last pick
    this.showStep('home');
  }

  private showStep(step: Step): void {
    this.step = step;
    this.startEl.classList.toggle('modes', step === 'modes');
    this.renderModes();
    this.syncFocus();
  }

  /** 'Elige tu modo': the shift length, the picked mode's line and record, the wallet. */
  private renderModes(): void {
    const best = (k: string) => Number(localStorage.getItem(k) ?? 0) || 0;
    const m = MODES[this.modeFocus], min = SHIFT.minutes;
    this.startEl.querySelector('.mins b')!.textContent = `${min} min`;
    this.startEl.querySelector('.desc')!.textContent =
      m === 'arcade' ? 'Gana tiempo con cada cliente. ¡Que no se acabe el reloj!'
      : m === 'shift' ? 'Gana lo más que puedas en el tiempo elegido.'
      : 'Recorre San Apretón y haz entregas sin prisa.';
    const r = m === 'arcade' ? best(BEST_ARCADE_KEY) : m === 'shift' ? best(bestShiftKey(min)) : -1;
    this.startEl.querySelector('.rec')!.textContent = r < 0 ? '' : r ? `Récord ${money(r)}` : 'Sin récord';
    this.startEl.querySelector('.ui-wallet b')!.textContent = money(best('jalon.money.v1'));
  }

  private stepMinutes(d: number): void {
    const i = SHIFT_MINUTES.indexOf(SHIFT.minutes);
    this.pickMinutes(SHIFT_MINUTES[Math.max(0, Math.min(SHIFT_MINUTES.length - 1, i + d))]);
  }

  private pickMinutes(m: number): void {
    if (m === SHIFT.minutes) return;
    setShiftMinutes(m);
    try {
      localStorage.setItem(MINUTES_KEY, String(m));
    } catch {
      /* private mode */
    }
    this.game.audio.snap();
    this.renderModes();
    const b = this.startEl.querySelector<HTMLElement>('.mins b');
    b?.classList.remove('bump');
    void b?.offsetWidth;
    b?.classList.add('bump');
  }

  private homeButtons(): HTMLButtonElement[] {
    return Array.from(this.startEl.querySelectorAll<HTMLButtonElement>('.ui-bar button'));
  }

  private modeButtons(): HTMLButtonElement[] {
    return Array.from(this.startEl.querySelectorAll<HTMLButtonElement>('.ui-modes .list button'));
  }

  private act(a: string): void {
    this.game.audio.snap();
    switch (a) {
      case 'shift':
      case 'arcade':
      case 'free':
        if (this.state === 'start' && this.ready) this.begin(a);
        break;
      case 'play':
        if (this.state === 'start' && this.ready) this.toModes();
        break;
      case 'garage':
        if (this.state === 'start' && this.ready) this.openGarage();
        break;
      case 'settings':
        if (this.state === 'start') this.openBoardFromStart();
        else this.show('settings');
        break;
      case 'continue':
        this.game.setPaused(false);
        break;
      case 'restart':
        this.restart();
        break;
      case 'howto':
        this.showHowto(0);
        break;
      case 'home':
        this.home();
        break;
    }
  }

  // ---- Mi cochera ---------------------------------------------------------------------------------------------

  /** Into the garage: the start screen goes, the garage's own shot swings in round the van in use. */
  private openGarage(): void {
    this.state = 'garage';
    this.startEl.classList.remove('in');
    this.garage = new GarageScreen({ game: this.game, close: () => this.closeGarage() }, this.root);
  }

  private closeGarage(): void {
    this.garage?.dispose();
    this.garage = null;
    this.state = 'start';
    this.game.settle(1.2); // (a van picked in the garage was swapped in where the old one stood)
    this.renderStart();
    this.t = 0;
    this.orbit();
    this.startEl.classList.add('in');
    this.focus = 0;
    this.syncFocus();
  }

  /** Jugar: the camera swings from the start shot round to behind the van (the chase camera's place) and 'Elige tu
   *  modo' comes up there. */
  private toModes(): void {
    this.startEl.classList.remove('in');
    this.swing(() => this.game.chaseCamera(), () => {
      this.state = 'start';
      this.startEl.classList.add('in');
      this.showStep('modes');
    });
  }

  /** Esc / B in 'Elige tu modo': the camera swings back to the start shot. */
  private toHome(): void {
    this.startEl.classList.remove('in');
    this.t += SWING_TIME; // (the shot the take lands on is the one the orbit shows when it ends)
    this.swing(() => this.orbit(), () => {
      this.state = 'start';
      this.startEl.classList.add('in');
      this.showStep('home');
    });
    this.t -= SWING_TIME;
  }

  /** One camera take from where the camera is to where `aim` puts it, then `done`. */
  private swing(aim: () => void, done: () => void): void {
    const cam = this.game.camera;
    this.swingFrom = { pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: cam.fov };
    aim();
    this.swingTo = { pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: cam.fov };
    this.swingDone = done;
    this.state = 'swing';
    this.swingT = 0;
    this.swingStep(0);
  }

  /** Arrancar, all in one go while 3·2·1 runs: the panel slides out left, the HUD comes in, the camera glides from
   *  where the swing left it into the chase camera (if anything differs). */
  private begin(mode: ModeKind): void {
    if (this.leaving) return;
    this.leaving = true;
    this.startEl.classList.add('go');
    this.game.beginShift(mode);
    this.state = 'play';
    setMenu(false);
    this.game.glideFrom(1.6);
    this.game.chaseCamera();
    this.game.startCountdown();
    document.body.classList.add('hud-in');
    setTimeout(() => {
      this.leaving = false;
      this.startEl.classList.remove('in', 'go');
      document.body.classList.remove('hud-in');
    }, 900);
  }

  private swingFrom = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 50 };
  private swingTo = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 50 };
  private swingT = 0;

  /** The take: eased in and out, the camera's path bowed out and up round the van so it never cuts through it. */
  private swingStep(dt: number): void {
    this.swingT = Math.min(1, this.swingT + dt / SWING_TIME);
    const k = this.swingT, e = k * k * (3 - 2 * k), cam = this.game.camera, a = this.swingFrom, b = this.swingTo;
    const c = this.game.carRoot.position;
    // round the van: angle and distance interpolated about it (a straight line from the front to behind would pass
    // over the roof), lifted a little mid-way
    const ra = Math.atan2(a.pos.x - c.x, a.pos.z - c.z), rb = Math.atan2(b.pos.x - c.x, b.pos.z - c.z);
    let d = rb - ra;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const ang = ra + d * e;
    const da = Math.hypot(a.pos.x - c.x, a.pos.z - c.z), db = Math.hypot(b.pos.x - c.x, b.pos.z - c.z);
    const dist = da + (db - da) * e, y = a.pos.y + (b.pos.y - a.pos.y) * e + Math.sin(Math.PI * e) * 1.2;
    cam.position.set(c.x + Math.sin(ang) * dist, y, c.z + Math.cos(ang) * dist);
    cam.quaternion.slerpQuaternions(a.quat, b.quat, e);
    // (aim at the van mid-way, so it stays in frame)
    const look = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(cam.position, new THREE.Vector3(c.x, c.y + 1, c.z), cam.up));
    cam.quaternion.slerp(look, Math.sin(Math.PI * e) * 0.8);
    const fov = a.fov + (b.fov - a.fov) * e;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    if (k < 1) return;
    this.swingDone();
  }

  /** Orbit the parked van slowly, centred under the title (the bar at the bottom). */
  private orbit(): void {
    const cam = this.game.camera;
    const root = this.game.carRoot;
    const p = root.position;
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion);
    const yaw = Math.atan2(f.x, f.z);
    if (Math.abs(cam.fov - 50) > 0.01) {
      cam.fov = 50;
      cam.updateProjectionMatrix();
    }
    // back off until the van (~4.8 m across at three-quarters) fills at most 34 % of the width
    const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), aspect = innerWidth / innerHeight;
    const R = Math.max(9.2, 4.8 / (2 * tanV * aspect * 0.34));
    const a = yaw + 0.7 + Math.sin(this.t * 0.11) * 0.38; // front-left three-quarters, swaying
    cam.position.set(p.x + Math.sin(a) * R, p.y + 2.3 + Math.sin(this.t * 0.07) * 0.25, p.z + Math.cos(a) * R);
    // (aimed a little low: the van sits between the title and the bar)
    cam.lookAt(p.x, p.y + 0.9, p.z);
  }

  /** Pause → Volver al inicio, and the summary's 'Volver al inicio'. */
  home(): void {
    this.closePause();
    this.game.setPaused(false);
    this.game.newShift(); // clears the ride; the countdown waits for the next start
    this.game.settle(1.2);
    this.state = 'start';
    setMenu(true);
    this.renderStart();
    this.t = 0;
    this.orbit();
    this.startEl.classList.add('in');
  }

  private restart(): void {
    this.closePause();
    this.game.restartShift();
  }

  // ---- end of shift -------------------------------------------------------------------

  private summaryInput(): boolean {
    const btns = Array.from(document.querySelectorAll<HTMLButtonElement>('#hud .summary [data-sum]'));
    if (!btns.length) return true;
    const st = padStick();
    const lr = wasPressed('ArrowLeft') || wasPressed('ArrowRight') || wasPressed('KeyA') || wasPressed('KeyD') || padEdge(14) || padEdge(15);
    const flick = Math.abs(st.x) > 0.6;
    if (lr || (flick && !this.stickLatch)) this.sumFocus = 1 - this.sumFocus;
    this.stickLatch = flick ? 1 : 0;
    btns.forEach((b, i) => b.classList.toggle('focus', i === this.sumFocus));
    if (pausePressed() || padEdge(1) || wasPressed('Backspace')) this.summaryAct('home');
    else if (confirmPressed()) this.summaryAct(btns[this.sumFocus].dataset.sum!);
    return true;
  }

  private summaryAct(a: string): void {
    this.game.audio.snap();
    this.sumFocus = 0;
    if (a === 'home') this.home();
    else this.game.newShift();
  }

  // ---- pause: one light plate, Controles / Ajustes in a second plate beside it ---------------------------

  private openPause(): void {
    this.fromStart = false;
    const job = this.game.job, free = job.free;
    const r = job.rideInfo();
    this.pauseEl.innerHTML = `${rot('Pausa', 'title')}
      <p class="trip">${r ? r : { shift: `Turno · ${SHIFT.minutes} min`, arcade: 'Arcade', free: 'Libre' }[job.mode]}</p>
      <nav class="list">
        <button data-a="continue">Continuar</button>
        <button data-a="restart">${free ? 'Empezar de nuevo' : 'Reiniciar turno'}<kbd>R</kbd></button>
        <button data-a="howto">Cómo se juega</button>
        <button data-a="settings">Ajustes</button>
        <button data-a="home">Volver al inicio</button>
      </nav>
      <div class="ui-hints"><span><kbd>Enter</kbd>${PAD.A} elegir</span><span><kbd>Esc</kbd>${PAD.B} seguir</span></div>`;
    this.pauseButtons().forEach((b, i) => {
      b.addEventListener('click', () => this.act(b.dataset.a!));
      b.addEventListener('pointerenter', () => {
        if (this.view !== 'main') return;
        this.focus = i;
        this.syncFocus();
      });
    });
    this.pauseEl.classList.add('show');
    document.body.classList.add('ui-paused');
    this.show('main');
  }

  private openBoardFromStart(): void {
    this.fromStart = true;
    this.show('settings');
  }

  private closePause(): void {
    this.pauseEl.classList.remove('show');
    this.boardEl.classList.remove('show');
    document.body.classList.remove('ui-paused');
    this.view = 'main';
    if (this.fromStart) {
      this.fromStart = false;
      this.syncFocus();
    }
  }

  private back(): void {
    if (this.view === 'wipe') return this.show('settings', undefined, WIPE_ROW);
    if (this.fromStart) return this.closePause();
    if (this.view !== 'main') return this.show('main', PAUSE_SETTINGS);
    this.game.setPaused(false);
  }

  private pauseButtons(): HTMLButtonElement[] {
    return Array.from(this.pauseEl.querySelectorAll<HTMLButtonElement>('.list button'));
  }

  private boardButtons(): HTMLButtonElement[] {
    return Array.from(this.boardEl.querySelectorAll<HTMLButtonElement>('.rows > button'));
  }

  private show(view: View, focus?: number, boardFocus = 0): void {
    this.view = view;
    if (focus != null) this.focus = focus;
    else if (view === 'main') this.focus = 0;
    else this.focus = PAUSE_SETTINGS; // (the list keeps its place marked while the board is up)
    if (view === 'main') {
      this.boardEl.classList.remove('show');
      this.syncFocus();
      return;
    }
    const back = `<div class="ui-hints"><span><kbd>Esc</kbd>${PAD.B} volver</span></div>`;
    if (view === 'wipe') {
      this.boardEl.innerHTML = `${rot('¿Borrar partida?', 'title ivory')}
        <p class="what">Perderás tu dinero, tus récords y tus camionetas.</p>
        <p class="nope">No se puede deshacer.</p>
        <div class="yn"><button class="focus" data-w="no" tabindex="-1">Cancelar</button><button data-w="yes" tabindex="-1">Borrar</button></div>${back}`;
      this.wipeFocus = 0;
      this.wipeButtons().forEach((b, i) => {
        b.addEventListener('pointerenter', () => this.focusWipe(i));
        b.addEventListener('click', () => this.wipeAct(b.dataset.w!));
      });
    } else {
      this.boardEl.innerHTML = `${rot('Ajustes', 'title ivory')}
        <div class="rows">
          ${this.sliderRow('volume', 'Volumen general')}
          ${this.sliderRow('voices', 'Voces')}
          ${this.sliderRow('fx', 'Efectos y monedas')}
          ${this.sliderRow('music', 'Música')}
          <button class="set" data-s="shake"><span class="lbl">Sacudida de cámara</span><span class="sw ${this.settings.shake ? 'on' : ''}"><i></i></span></button>
          <button class="set howto" tabindex="-1"><span class="lbl">Cómo se juega</span></button>
          <button class="set wipe" tabindex="-1"><span class="lbl">Borrar partida</span></button>
        </div>${back}`;
      this.boardButtons().forEach((b, i) => {
        b.addEventListener('pointerenter', () => {
          this.boardFocus = i;
          this.syncFocus();
        });
        if (b.dataset.s === 'shake') b.addEventListener('click', () => this.setSetting('shake', !this.settings.shake));
        if (b.classList.contains('howto')) b.addEventListener('click', () => this.showHowto(0));
        if (b.classList.contains('wipe')) b.addEventListener('click', () => this.show('wipe'));
      });
      this.boardEl.querySelectorAll<HTMLElement>('.seg i').forEach((seg) =>
        seg.addEventListener('click', (e) => {
          e.stopPropagation();
          const r = seg.closest<HTMLElement>('.set')!;
          this.setSetting(r.dataset.s as 'volume', Number(seg.dataset.v));
        }),
      );
      this.boardFocus = boardFocus;
    }
    this.boardEl.classList.toggle('alone', this.fromStart);
    this.boardEl.classList.toggle('danger', view === 'wipe');
    this.boardEl.classList.add('show');
    this.syncFocus();
  }

  // ---- 'Cómo se juega' (howto.ts): ← → / Enter / A page on, Esc / B back (on the first page: skip / volver) ----

  private showHowto(page: number): void {
    this.howto = page;
    this.howtoEl.innerHTML = howtoHtml(page, this.howtoFirst);
    this.howtoEl.classList.add('show');
  }

  private howtoStep(d: number): void {
    this.game.audio.snap();
    const page = this.howto + d;
    if (page >= 0 && page < HOWTO_PAGES) return this.showHowto(page);
    // past the last page, or back from the first: closed (the pause list or Ajustes it came from show again)
    this.howto = -1;
    this.howtoEl.classList.remove('show');
    if (!this.howtoFirst) {
      if (this.view === 'settings') this.boardFocus = HOWTO_ROW;
      else this.focus = PAUSE_HOWTO;
      return this.syncFocus();
    }
    // the first launch's: seen, and the start screen comes in
    this.howtoFirst = false;
    try {
      localStorage.setItem(HOWTO_KEY, '1');
    } catch {
      /* private mode */
    }
    this.startEl.classList.add('in');
    this.syncFocus();
  }

  private howtoInput(): void {
    const st = padStick();
    const flick = Math.abs(st.x) > 0.6 ? Math.sign(st.x) : 0;
    const left = wasPressed('ArrowLeft') || wasPressed('KeyA') || padEdge(14) || (flick < 0 && !this.stickLatch);
    const right = wasPressed('ArrowRight') || wasPressed('KeyD') || padEdge(15) || (flick > 0 && !this.stickLatch);
    this.stickLatch = flick ? 1 : 0;
    if (pausePressed() || wasPressed('Backspace') || padEdge(1)) return this.howtoStep(-1);
    if (left && this.howto > 0) return this.howtoStep(-1);
    if (right || wasPressed('Enter') || wasPressed('NumpadEnter') || wasPressed('Space') || padEdge(0)) this.howtoStep(1);
  }

  // ---- 'Borrar partida' (user's mockups 2026-12-24): its own plate over Ajustes; Cancelar has the focus ----------

  private wipeFocus = 0;
  private wipeButtons(): HTMLButtonElement[] {
    return Array.from(this.boardEl.querySelectorAll<HTMLButtonElement>('.yn button'));
  }
  private focusWipe(i: number): void {
    this.wipeFocus = i;
    this.wipeButtons().forEach((b, k) => b.classList.toggle('focus', k === i));
  }
  private wipeInput(): void {
    const st = padStick();
    const flick = Math.abs(st.x) > 0.6;
    const lr = wasPressed('ArrowLeft') || wasPressed('ArrowRight') || wasPressed('KeyA') || wasPressed('KeyD') || padEdge(14) || padEdge(15);
    if (lr || (flick && !this.stickLatch)) this.focusWipe(1 - this.wipeFocus);
    this.stickLatch = flick ? 1 : 0;
    if (wasPressed('Enter') || wasPressed('NumpadEnter') || wasPressed('Space') || padEdge(0)) this.wipeAct(this.wipeFocus ? 'yes' : 'no');
  }
  /** Yes: the progress goes (wallet, garage, records, last mode and shift length; settings stay) and the game reloads. */
  private wipeAct(w: string): void {
    this.game.audio.snap();
    if (w !== 'yes') return this.show('settings', undefined, WIPE_ROW);
    for (const k of Object.keys(localStorage)) if (isProgressKey(k) || k === GARAGE_KEY || k === MINUTES_KEY) localStorage.removeItem(k);
    location.reload();
  }

  private sliderRow(key: 'volume' | 'voices' | 'fx' | 'music', label: string): string {
    const v = this.settings[key];
    return `<button class="set" data-s="${key}"><span class="lbl">${label}</span><span class="seg">${Array.from({ length: 10 }, (_, i) => `<i data-v="${i + 1}" class="${i < v ? 'on' : ''}"></i>`).join('')}</span><span class="val">${v * 10}%</span></button>`;
  }

  // ---- navigation ---------------------------------------------------------------

  private navigate(btns: HTMLButtonElement[], which: 'focus' | 'boardFocus'): void {
    if (!btns.length) return;
    const st = padStick();
    let sy = 0, sx = 0;
    if (Math.abs(st.y) > 0.6 || Math.abs(st.x) > 0.6) {
      if (this.stickLatch === 0) (sy = Math.abs(st.y) > Math.abs(st.x) ? Math.sign(st.y) : 0), (sx = sy ? 0 : Math.sign(st.x));
      this.stickLatch = 1;
    } else this.stickLatch = 0;
    const up = wasPressed('ArrowUp') || wasPressed('KeyW') || padEdge(12) || sy < 0;
    const down = wasPressed('ArrowDown') || wasPressed('KeyS') || padEdge(13) || sy > 0;
    const left = wasPressed('ArrowLeft') || wasPressed('KeyA') || padEdge(14) || sx < 0;
    const right = wasPressed('ArrowRight') || wasPressed('KeyD') || padEdge(15) || sx > 0;
    const n = btns.length;
    if (up) this[which] = (this[which] - 1 + n) % n;
    if (down) this[which] = (this[which] + 1) % n;
    if (up || down) this.syncFocus();
    const cur = btns[Math.min(this[which], n - 1)];
    const s = cur?.dataset.s as keyof Settings | undefined;
    if (s && (left || right)) {
      if (s === 'shake') this.setSetting('shake', !this.settings.shake);
      else this.setSetting(s, Math.max(0, Math.min(10, (this.settings[s] as number) + (right ? 1 : -1))));
      return;
    }
    if (wasPressed('Enter') || wasPressed('NumpadEnter') || wasPressed('Space') || padEdge(0)) {
      if (s === 'shake') this.setSetting('shake', !this.settings.shake);
      else if (!s) cur?.click();
    }
  }

  /** The start screen's keys. Home: ← → along the bar, Enter / A, or straight C / Y = Mi cochera, Esc / Start =
   *  Ajustes. 'Elige tu modo': ↑ ↓, ← → / LB RB the shift length on Turno, Enter / A arranca, Esc / B vuelve
   *  (the user's table, 2026-12-23). */
  private startInput(): void {
    if (this.leaving) return;
    const st = padStick();
    let sy = 0, sx = 0;
    if (Math.abs(st.y) > 0.6 || Math.abs(st.x) > 0.6) {
      if (this.stickLatch === 0) (sy = Math.abs(st.y) > Math.abs(st.x) ? Math.sign(st.y) : 0), (sx = sy ? 0 : Math.sign(st.x));
      this.stickLatch = 1;
    } else this.stickLatch = 0;
    const up = wasPressed('ArrowUp') || wasPressed('KeyW') || padEdge(12) || sy < 0;
    const down = wasPressed('ArrowDown') || wasPressed('KeyS') || padEdge(13) || sy > 0;
    const left = wasPressed('ArrowLeft') || wasPressed('KeyA') || padEdge(14) || sx < 0;
    const right = wasPressed('ArrowRight') || wasPressed('KeyD') || padEdge(15) || sx > 0;
    const enter = wasPressed('Enter') || wasPressed('NumpadEnter') || wasPressed('Space') || padEdge(0);
    if (this.step === 'home') {
      if (pausePressed()) return this.act('settings');
      if (wasPressed('KeyC') || padEdge(2)) return this.act('garage');
      const was = this.focus;
      if (left) this.focus = Math.max(0, this.focus - 1);
      if (right) this.focus = Math.min(2, this.focus + 1);
      if (this.focus !== was) this.game.audio.snap(), this.syncFocus();
      if (enter) this.homeButtons()[this.focus]?.click();
      return;
    }
    if (pausePressed() || wasPressed('Backspace') || padEdge(1)) {
      this.game.audio.snap();
      return this.toHome();
    }
    const was = this.modeFocus;
    if (up) this.modeFocus = Math.max(0, this.modeFocus - 1);
    if (down) this.modeFocus = Math.min(MODES.length - 1, this.modeFocus + 1);
    if (this.modeFocus !== was) this.game.audio.snap(), this.syncFocus();
    const lb = padEdge(4), rb = padEdge(5);
    if (MODES[this.modeFocus] === 'shift' && (left || right || lb || rb)) this.stepMinutes(right || rb ? 1 : -1);
    if (enter) this.modeButtons()[this.modeFocus]?.click();
  }

  private syncFocus(): void {
    if (this.pauseEl.classList.contains('show')) this.pauseButtons().forEach((b, i) => b.classList.toggle('focus', i === this.focus));
    else {
      this.homeButtons().forEach((b, i) => b.classList.toggle('focus', i === this.focus));
      this.modeButtons().forEach((b, i) => b.classList.toggle('focus', i === this.modeFocus));
      if (this.state === 'start') this.renderModes();
    }
    if (this.view !== 'wipe') this.boardButtons().forEach((b, i) => b.classList.toggle('focus', i === this.boardFocus));
  }

  // ---- settings -------------------------------------------------------------------

  private load(): Partial<Settings> {
    try {
      return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}');
    } catch {
      return {};
    }
  }

  private setSetting<K extends keyof Settings>(k: K, v: Settings[K]): void {
    this.settings[k] = v;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      /* private mode */
    }
    this.applySettings();
    const row = this.boardEl.querySelector<HTMLElement>(`[data-s="${k}"]`);
    if (row) {
      if (k === 'shake') row.querySelector('.sw')?.classList.toggle('on', !!v);
      else {
        row.querySelectorAll<HTMLElement>('.seg i').forEach((s, i) => s.classList.toggle('on', i < (v as number)));
        row.querySelector('.val')!.textContent = `${(v as number) * 10}%`;
      }
    }
    if (k !== 'shake') this.game.audio.coin(2); // a blip at the new level
  }

  private applySettings(): void {
    const s = this.settings, a = this.game.audio;
    a.setVolume(s.volume / 10);
    a.voices = BUS.voices * (s.voices / 10);
    a.fx = BUS.fx * (s.fx / 10);
    a.coins = BUS.coins * (s.fx / 10);
    a.radio.setLevel(s.music / 10);
    if (!s.shake) this.game.cam.shake = 0;
    else if (this.game.cam.shake === 0) this.game.cam.shake = 1;
  }
}
