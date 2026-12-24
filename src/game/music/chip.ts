// The radio's synth: SNES-flavoured chip sounds (pulse waves at 12.5/25/50 %, triangle, saw, noise drums, one
// echo) scheduled a little ahead of the audio clock. One Chip plays one song; `out` is its bus.
import { compile, BAR, type Song, type Part, type Ev, type Inst, type Wave } from './song.ts';

const AHEAD = 0.12; // s scheduled ahead
const PUMP_MS = 25;
const HITS = 128;

interface Lane {
  inst: Inst;
  layer: Song['tracks'][string]['layer'];
  input: GainNode;
  gain: GainNode;
  lfo: GainNode | null;
  nodes: AudioNode[];
}

export class Chip {
  readonly out: GainNode;
  private ctx: AudioContext;
  private noise: AudioBuffer;
  private waves = new Map<Wave, PeriodicWave>();
  private echoIn: GainNode;
  private echoDelay: DelayNode;
  private lanes = new Map<string, Lane>();
  private song: Song | null = null;
  private parts: Record<string, Part> = {};
  errors: string[] = [];
  private part: Part | null = null;
  private step = 0;
  private nextT = 0;
  private introAt = 0;
  private slot = 0;
  private timer = 0;
  private stopTimer = 0;
  private marks: { t: number; part: string; step: number }[] = [];
  // the EQ: every note's time and band (0 drums, 1 bass, 2 chords, 3 melody) in a ring, read as they sound
  private hitT = new Float64Array(HITS);
  private hitB = new Uint8Array(HITS);
  private hitN = 0;
  private hitRead = 0;
  private lastHit = new Float64Array(4);
  /** the next section, from the jukebox */
  queued: string | null = null;
  /** 0.8..1.2 */
  tempo = 1;
  /** 0 stopped .. 1 full speed (the drive layer) */
  intensity = 1;
  /** a customer aboard (the ride layer) */
  rider = false;
  readonly muted = new Set<string>();
  readonly solo = new Set<string>();

  constructor(ctx: AudioContext, dest: AudioNode) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // the echo: a dotted-eighth delay through a lowpass, fed back a little
    this.echoIn = ctx.createGain();
    this.echoDelay = ctx.createDelay(1);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    this.echoIn.connect(this.echoDelay).connect(lp).connect(fb).connect(this.echoDelay);
    lp.connect(wet).connect(this.out);
  }

  get playing(): boolean {
    return this.timer !== 0;
  }

  get current(): Song | null {
    return this.song;
  }

  /** Loads a song; while playing, a new version of the same song keeps its place (the jukebox's live edits). */
  load(song: Song): void {
    const same = this.song?.id === song.id;
    this.song = song;
    const c = compile(song);
    this.parts = c.parts;
    this.errors = c.errors;
    for (const l of this.lanes.values()) for (const n of l.nodes) n.disconnect();
    this.lanes.clear();
    for (const [name, t] of Object.entries(song.tracks)) this.lanes.set(name, this.lane(t.inst, t.layer));
    this.echoDelay.delayTime.value = Math.min(0.9, (3 * 60) / (song.bpm * 4));
    this.mix();
    if (same && this.part) {
      const p = this.parts[this.part.name];
      this.part = p ?? null;
      if (p) this.step %= p.steps || 1;
    } else {
      this.part = null;
      this.introAt = 0;
      this.slot = 0;
    }
  }

  /** Starts on a section, skipping the intro (Ola Grande's last stretch starts on its chorus). */
  cue(section: string): void {
    this.queued = section;
    this.introAt = this.song?.intro.length ?? 0;
  }

  /** The EQ's four bars 0..1 (drums, bass, chords, melody): how recently each sounded. */
  eq(out: Float32Array): void {
    const now = this.ctx.currentTime;
    while (this.hitRead < this.hitN && this.hitT[this.hitRead % HITS] <= now) {
      const i = this.hitRead % HITS;
      this.lastHit[this.hitB[i]] = this.hitT[i];
      this.hitRead++;
    }
    for (let b = 0; b < 4; b++) out[b] = this.playing ? Math.exp(-(now - this.lastHit[b]) * 7) : 0;
  }

  play(fade = 0.4): void {
    if (!this.song) return;
    const t = this.ctx.currentTime;
    window.clearTimeout(this.stopTimer); // a fade-out under way is called off
    this.stopTimer = 0;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(1, t, fade / 3);
    if (this.timer) return;
    this.nextT = t + 0.05;
    this.timer = window.setInterval(() => this.pump(), PUMP_MS);
  }

  /** Fades out and stops; the next play starts the song over. */
  stop(fade = 0.6): void {
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(0, t, fade / 3);
    window.clearTimeout(this.stopTimer);
    this.stopTimer = window.setTimeout(() => {
      this.stopTimer = 0;
      window.clearInterval(this.timer);
      this.timer = 0;
      this.part = null;
      this.introAt = 0;
      this.slot = 0;
      this.marks.length = 0;
    }, fade * 1000 + 100);
  }

  /** The lanes' levels from layers, mutes and solos (call after changing any of them). */
  mix(): void {
    const t = this.ctx.currentTime;
    for (const [name, l] of this.lanes) {
      const layer = l.layer === 'drive' ? this.intensity : l.layer === 'ride' ? (this.rider ? 1 : 0) : 1;
      const on = this.solo.size ? this.solo.has(name) : !this.muted.has(name);
      l.gain.gain.setTargetAtTime(on ? l.inst.vol * layer : 0, t, 0.25);
    }
  }

  /** What is sounding now (for the jukebox). */
  position(): { part: string; step: number; bars: number } | null {
    const t = this.ctx.currentTime;
    let m = null;
    for (const k of this.marks) if (k.t <= t) m = k;
    if (!m) return null;
    return { part: m.part, step: m.step, bars: (this.parts[m.part]?.steps ?? 0) / BAR };
  }

  private lane(inst: Inst, layer: Lane['layer']): Lane {
    const ctx = this.ctx;
    const input = ctx.createGain();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const nodes: AudioNode[] = [input, gain];
    let head: AudioNode = input;
    if (inst.cut) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = inst.cut;
      head.connect(f);
      head = f;
      nodes.push(f);
    }
    head.connect(gain);
    let tail: AudioNode = gain;
    if (inst.pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = inst.pan;
      gain.connect(p);
      tail = p;
      nodes.push(p);
    }
    tail.connect(this.out);
    if (inst.echo) {
      const s = ctx.createGain();
      s.gain.value = inst.echo;
      tail.connect(s).connect(this.echoIn);
      nodes.push(s);
    }
    let lfo: GainNode | null = null;
    if (inst.vib) {
      const o = ctx.createOscillator();
      o.frequency.value = inst.vib[0];
      lfo = ctx.createGain();
      lfo.gain.value = inst.vib[1];
      o.connect(lfo);
      o.start();
      nodes.push(o, lfo);
    }
    return { inst, layer, input, gain, lfo, nodes };
  }

  private nextPart(): Part | null {
    const s = this.song!;
    let name: string | undefined;
    if (this.queued && this.parts[this.queued]) {
      name = this.queued;
      this.queued = null;
    } else if (this.introAt < s.intro.length) {
      name = s.intro[this.introAt++];
    } else if (s.flow.length) {
      const pick = s.flow[this.slot % s.flow.length];
      this.slot++;
      name = pick[Math.floor(Math.random() * pick.length)];
    }
    return (name && this.parts[name]) || null;
  }

  private pump(): void {
    const s = this.song;
    if (!s) return;
    const now = this.ctx.currentTime;
    if (this.nextT < now) this.nextT = now + 0.02; // fell behind (a hidden tab): skip ahead, don't burst
    while (this.nextT < now + AHEAD) {
      if (!this.part || this.step >= this.part.steps) {
        this.part = this.nextPart();
        this.step = 0;
        if (!this.part || !this.part.steps) return;
      }
      const dur = 60 / (s.bpm * this.tempo) / 4;
      const t = this.nextT + (this.step % 2 ? (s.swing ?? 0) * dur : 0);
      for (const [name, evs] of Object.entries(this.part.tracks)) {
        const lane = this.lanes.get(name);
        if (!lane) continue;
        for (const e of evs) if (e.step === this.step) this.sound(lane, e, t, dur);
      }
      this.marks.push({ t, part: this.part.name, step: this.step });
      if (this.marks.length > 64) this.marks.splice(0, 32);
      this.step++;
      this.nextT += dur;
    }
  }

  private wave(w: Wave): PeriodicWave {
    let p = this.waves.get(w);
    if (!p) {
      const duty = w === 'pulse12' ? 0.125 : w === 'pulse25' ? 0.25 : 0.5;
      const n = 40;
      const re = new Float32Array(n);
      const im = new Float32Array(n);
      for (let k = 1; k < n; k++) {
        re[k] = Math.sin(2 * Math.PI * k * duty) / (k * Math.PI);
        im[k] = (1 - Math.cos(2 * Math.PI * k * duty)) / (k * Math.PI);
      }
      p = this.ctx.createPeriodicWave(re, im);
      this.waves.set(w, p);
    }
    return p;
  }

  private sound(lane: Lane, e: Ev, t: number, step: number): void {
    const inst = lane.inst;
    const band = inst.wave === 'drums' ? 0 : e.notes.length > 1 ? 2 : inst.wave === 'tri' && e.notes[0] < 52 ? 1 : 3;
    if (this.hitN - this.hitRead >= HITS) this.hitRead = this.hitN - HITS + 1;
    this.hitT[this.hitN % HITS] = t;
    this.hitB[this.hitN % HITS] = band;
    this.hitN++;
    if (inst.wave === 'drums') {
      for (const d of e.notes) this.drum(lane.input, d, t);
      return;
    }
    const ctx = this.ctx;
    const a = inst.a ?? 0.004;
    const dec = inst.d ?? 0.1;
    const sus = inst.s ?? 0.6;
    const rel = inst.r ?? 0.06;
    const gate = Math.max(a, e.dur * step * 0.92);
    const level = e.notes.length > 1 ? 0.7 : 1;
    for (const n of e.notes) {
      const o = ctx.createOscillator();
      if (inst.wave === 'tri') o.type = 'triangle';
      else if (inst.wave === 'saw') o.type = 'sawtooth';
      else o.setPeriodicWave(this.wave(inst.wave));
      o.frequency.value = 440 * Math.pow(2, (n - 69) / 12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + a);
      g.gain.setTargetAtTime(level * sus, t + a, dec / 3);
      g.gain.setTargetAtTime(0, t + gate, rel / 3);
      o.connect(g).connect(lane.input);
      const lfo = lane.lfo;
      if (lfo) {
        lfo.connect(o.detune);
        o.onended = () => {
          try {
            lfo.disconnect(o.detune);
          } catch {
            /* the lane was rebuilt (a new song loaded) and already dropped every connection */
          }
        };
      }
      o.start(t);
      o.stop(t + gate + rel * 2 + 0.02);
    }
  }

  private drum(dest: AudioNode, kind: number, t: number): void {
    const ctx = this.ctx;
    if (kind === 0) {
      // kick: a sine falling fast
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      const g = ctx.createGain();
      g.gain.setValueAtTime(1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g).connect(dest);
      o.start(t);
      o.stop(t + 0.2);
      return;
    }
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const len = kind === 1 ? 0.13 : kind === 3 ? 0.22 : 0.035;
    if (kind === 1) {
      f.type = 'bandpass';
      f.frequency.value = 1900;
      f.Q.value = 0.8;
      g.gain.setValueAtTime(0.7, t);
      // the snare's body
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(220, t);
      o.frequency.exponentialRampToValueAtTime(150, t + 0.06);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.5, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      o.connect(og).connect(dest);
      o.start(t);
      o.stop(t + 0.1);
    } else {
      f.type = 'highpass';
      f.frequency.value = 7000;
      g.gain.setValueAtTime(kind === 3 ? 0.3 : 0.35, t);
    }
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    n.connect(f).connect(g).connect(dest);
    n.start(t, Math.random() * 0.8);
    n.stop(t + len + 0.02);
  }
}
