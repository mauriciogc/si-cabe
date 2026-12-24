// La radio (user 2026-12-24): one station per zone, picked by where the van is ('Automática'), or one fixed by the
// player (N / pad d-pad ← →), or off. The menus play La Cochera, Modo Arcade's last 15 s Ola Grande from its chorus.
// Two chips so a change crossfades; the layers follow the van (speed = drums and rhythm, a customer aboard = a
// second voice). Exists before the audio starts (the HUD reads it); `attach` once there is an AudioContext.
import { Chip } from './music/chip.ts';
import { SONGS } from './music/songs/index.ts';
import type { Song } from './music/song.ts';
import { townAt } from '../sim/level.ts';

/** Each town's song, as level.ts TOWNS: el Pueblo, el Mirador, el Malecón, el Centro, los Residenciales, el Barrio del Lago. */
const TOWN_SONG = ['cucaracha', 'cumbia', 'bamba', 'mambo', 'electro', 'jarabe'];
/** Outside the towns (la Sierra, the bridges, el Estadio, Plaza Marea…). */
const OUTSIDE = 'surf';
const MENU = 'cochera';
const RUSH = 'ola';
const RUSH_SECTION = 'coro_sube';
/** Seconds before the arcade clock runs out when the rush starts. */
export const RUSH_AT = 15;
/** The stations the player cycles through, in order (then off, then Automática). */
const DIAL = ['bamba', 'cucaracha', 'cumbia', 'mambo', 'jarabe', 'electro', 'surf'];
/** Made-up frequencies, always the same per station. */
const FREQ: Record<string, string> = {
  bamba: '98.5', cucaracha: '91.3', cumbia: '95.1', mambo: '104.7', jarabe: '88.9', electro: '101.3', surf: '107.9', ola: '99.9', cochera: '93.7',
};
const KEY = 'jalon.radio.v1';
/** Seconds a new town must hold before its song comes in; how long off every town before la Sierra's. */
const ENTER_HOLD = 2;
const LEAVE_HOLD = 10;
const FADE_OUT = 1.6;
const FADE_IN = 1.2;
/** The music's level in the mix (the effects bus is 1.0); quieter in the pause and the summary, under voices. */
const LEVEL = 0.55;
const QUIET = 0.4;
const DUCK = 0.5;
const SPEED_FULL = 22; // m/s for the full drive layer

export type RadioMode = 'auto' | 'off' | string;

export interface RadioAt {
  x: number;
  z: number;
  speed: number;
  rider: boolean;
  /** the start screen / Mi cochera */
  menu: boolean;
  /** Modo Arcade's last seconds */
  rush: boolean;
  /** paused / summary */
  quiet: boolean;
  /** the summary is up: the song doesn't change */
  hold: boolean;
}

const byId = (id: string): Song => SONGS.find((s) => s.id === id)!;

export class Radio {
  mode: RadioMode = 'auto';
  /** bumped on every change of what plays or of the mode (the HUD redraws its text) */
  version = 0;
  private ctx: AudioContext | null = null;
  private bus!: GainNode;
  private duckGain!: GainNode;
  private chips: Chip[] = [];
  private cur = 0;
  private song: Song | null = null;
  private town = -2;
  private townT = 0;
  private outT = 0;
  private zone = OUTSIDE;
  private level = 1;
  private intensity = -1;
  private rider = false;

  constructor() {
    try {
      const m = localStorage.getItem(KEY);
      if (m === 'auto' || m === 'off' || (m && DIAL.includes(m))) this.mode = m;
    } catch {
      /* private mode */
    }
  }

  attach(ctx: AudioContext, dest: AudioNode): void {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = LEVEL * this.level;
    this.duckGain = ctx.createGain();
    this.bus.connect(this.duckGain).connect(dest);
    this.chips = [new Chip(ctx, this.bus), new Chip(ctx, this.bus)];
  }

  /** Music volume 0..1 (Ajustes). */
  setLevel(v: number): void {
    this.level = v;
    if (this.ctx) this.bus.gain.setTargetAtTime(LEVEL * v * (this.quiet ? QUIET : 1), this.ctx.currentTime, 0.1);
  }
  private quiet = false;

  /** The music dips while a customer talks (audio.ts voice). */
  duck(until: number): void {
    if (!this.ctx) return;
    const g = this.duckGain.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(DUCK, t, 0.05);
    g.setTargetAtTime(1, until + 0.15, 0.3);
  }

  /** Next / previous on the dial: Automática → each station → off → Automática. */
  step(dir: 1 | -1): void {
    const ring: RadioMode[] = ['auto', ...DIAL, 'off'];
    const i = ring.indexOf(this.mode);
    this.mode = ring[(i + dir + ring.length) % ring.length];
    try {
      localStorage.setItem(KEY, this.mode);
    } catch {
      /* private mode */
    }
    this.version++;
  }

  /** What is playing (null: off or not started). */
  get playing(): Song | null {
    return this.song;
  }

  /** '98.5 FM · AUTOMÁTICA' */
  get dialLine(): string {
    const s = this.song;
    if (!s) return '';
    const what = this.mode === 'auto' || s.id === RUSH || s.id === MENU ? (s.id === RUSH ? s.station : s.id === MENU ? 'Cochera' : 'Automática') : s.station;
    return `${FREQ[s.id] ?? '90.0'} FM · ${what}`;
  }

  eq(out: Float32Array): void {
    if (this.chips.length && this.song) this.chips[this.cur].eq(out);
    else out.fill(0);
  }

  update(dt: number, at: RadioAt): void {
    // where the van is: a town once it holds for a moment, the outside's song once off every town for a while
    const t = townAt(at.x, at.z);
    if (t !== this.town) (this.town = t), (this.townT = 0);
    this.townT += dt;
    this.outT = t >= 0 ? 0 : this.outT + dt;
    if (t >= 0 && this.townT >= ENTER_HOLD) this.zone = TOWN_SONG[t] ?? OUTSIDE;
    else if (t < 0 && this.outT >= LEAVE_HOLD) this.zone = OUTSIDE;
    if (this.town === -2) this.zone = t >= 0 ? TOWN_SONG[t] : OUTSIDE;
    if (!this.ctx) return;

    let want: string | null;
    if (this.mode === 'off') want = null;
    else if (at.menu) want = MENU;
    else if (at.hold) want = this.song?.id ?? null;
    else if (at.rush) want = RUSH;
    else if (this.mode === 'auto') want = this.zone;
    else want = this.mode;
    if (want !== (this.song?.id ?? null)) this.switchTo(want);

    if (at.quiet !== this.quiet) {
      this.quiet = at.quiet;
      this.setLevel(this.level);
    }
    const k = Math.min(1, Math.abs(at.speed) / SPEED_FULL);
    const intensity = at.menu ? 0.6 : at.rush ? 1 : Math.round(k * 10) / 10;
    if (intensity !== this.intensity || at.rider !== this.rider) {
      this.intensity = intensity;
      this.rider = at.rider;
      for (const c of this.chips) (c.intensity = intensity), (c.rider = at.rider), c.mix();
    }
  }

  private switchTo(id: string | null): void {
    const old = this.chips[this.cur];
    if (old.playing) old.stop(FADE_OUT);
    this.song = id ? byId(id) : null;
    this.version++;
    if (!this.song) return;
    this.cur = 1 - this.cur;
    const c = this.chips[this.cur];
    c.load(this.song);
    if (id === RUSH) c.cue(RUSH_SECTION);
    c.intensity = this.intensity < 0 ? 0 : this.intensity;
    c.rider = this.rider;
    c.mix();
    c.play(id === RUSH ? 0.15 : FADE_IN);
  }
}
