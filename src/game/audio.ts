// Tiny synthesized audio: engine hum, skid hiss, crash thump, landing boing; the places' ambience (ambience.ts);
// the radio's music (radio.ts).
import { Ambience, type AmbientAt } from './ambience.ts';
import { Radio, type RadioAt } from './radio.ts';
export class Audio {
  private ctx: AudioContext | null = null;
  private engOsc1!: OscillatorNode;
  private engOsc2!: OscillatorNode;
  private engGain!: GainNode;
  private duck!: GainNode; // engine dips while someone talks
  private engFilter!: BiquadFilterNode;
  private skidGain!: GainNode;
  private squealGain!: GainNode;
  private squealOsc!: OscillatorNode;
  private master!: GainNode;
  private noise!: AudioBuffer;
  muted = false;
  /** Engine hum level. 0 = off (the user prefers hearing voices, skids and jumps only). */
  engineVolume = 0;
  // Mix buses (calibrated with the user): voices and coins on top, effects in the middle.
  /** Skids, squeal, whoosh, hits, landing boing, hops, rope snap. */
  fx = 1.0;
  /** Customers' gibberish voices. */
  voices = 1.7;
  /** Payout coins. */
  coins = 1.8;
  private out!: AudioNode;
  private amb: Ambience | null = null;
  /** The music (exists before the audio starts: the HUD and the settings read it). */
  readonly radio = new Radio();

  /** Must be called from a user gesture. */
  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.6 * this.volume;
    const comp = ctx.createDynamicsCompressor();
    // limiter only: high threshold so it doesn't add make-up gain to quiet sounds (the engine)
    comp.threshold.value = -2;
    comp.knee.value = 0;
    comp.ratio.value = 20;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    this.master.connect(comp).connect(ctx.destination);
    this.out = comp;

    // engine: two detuned oscillators through a lowpass
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 600;
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0;
    this.engOsc1 = ctx.createOscillator();
    this.engOsc1.type = 'sawtooth';
    this.engOsc2 = ctx.createOscillator();
    this.engOsc2.type = 'square';
    this.engOsc1.connect(this.engFilter);
    this.engOsc2.connect(this.engFilter);
    this.duck = ctx.createGain();
    this.engFilter.connect(this.engGain).connect(this.duck).connect(this.master);
    this.engOsc1.start();
    this.engOsc2.start();

    // noise buffer for skid / crash
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const skid = ctx.createBufferSource();
    skid.buffer = this.noise;
    skid.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    bp.Q.value = 1.2;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0;
    skid.connect(bp).connect(this.skidGain).connect(this.master);
    skid.start();
    this.amb = new Ambience(ctx, this.noise, this.master, this.master, comp);
    this.radio.attach(ctx, this.master);

    // tyre squeal: a wobbly tone on top of the hiss
    this.squealOsc = ctx.createOscillator();
    this.squealOsc.type = 'triangle';
    this.squealOsc.frequency.value = 980;
    const vib = ctx.createOscillator();
    vib.frequency.value = 23;
    const vibAmt = ctx.createGain();
    vibAmt.gain.value = 40;
    vib.connect(vibAmt).connect(this.squealOsc.frequency);
    const sqf = ctx.createBiquadFilter();
    sqf.type = 'bandpass';
    sqf.frequency.value = 1100;
    sqf.Q.value = 3;
    this.squealGain = ctx.createGain();
    this.squealGain.gain.value = 0;
    this.squealOsc.connect(sqf).connect(this.squealGain).connect(this.master);
    this.squealOsc.start();
    vib.start();
  }

  /** Overall level 0..1 (UI 2's settings; 1 = the calibrated mix). */
  volume = 1;
  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.6 * this.volume;
  }
  setVolume(v: number): void {
    this.volume = v;
    this.setMuted(this.muted);
  }

  /** The places' sound around the van (sea, townsfolk, el Estadio, parks, hilltops, roofs). */
  ambient(dt: number, at: AmbientAt): void {
    this.amb?.update(dt, at);
  }

  /** The radio: which song by where the van is, its layers by speed and the customer. */
  music(dt: number, at: RadioAt): void {
    this.radio.update(dt, at);
  }

  engine(speed: number, throttle: number, grounded: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.abs(speed);
    // fake gears: pitch climbs then drops back a bit
    const gear = Math.min(3, Math.floor(s / 9));
    const inGear = (s - gear * 9) / 9;
    let f = 55 + gear * 14 + inGear * 45 + Math.abs(throttle) * 12;
    if (!grounded) f += 30 * Math.abs(throttle);
    this.engOsc1.frequency.setTargetAtTime(f, t, 0.05);
    this.engOsc2.frequency.setTargetAtTime(f * 0.5 + 1.5, t, 0.05);
    this.engFilter.frequency.setTargetAtTime(400 + s * 30 + Math.abs(throttle) * 500, t, 0.08);
    this.engGain.gain.setTargetAtTime((0.05 + Math.abs(throttle) * 0.05 + s * 0.0012) * 0.22 * this.engineVolume, t, 0.08);
  }

  skid(amount: number): void {
    if (!this.ctx) return;
    const a = Math.min(1, amount);
    const t = this.ctx.currentTime;
    this.skidGain.gain.setTargetAtTime(a * 0.22 * this.fx, t, 0.05);
    this.squealGain.gain.setTargetAtTime(a > 0.3 ? (a - 0.3) * 0.26 * this.fx : 0, t, 0.04);
    this.squealOsc.frequency.setTargetAtTime(880 + a * 260, t, 0.1);
  }

  crash(strength: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.min(1, strength);
    // thump
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5 * s * this.fx, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.3);
    // crunch
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900 + 1800 * s;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.35 * s * this.fx, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    n.connect(f).connect(ng).connect(this.master);
    n.start(t, Math.random() * 0.5, 0.25);
  }

  boing(strength: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(260, t);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.25 * Math.min(1, strength) * this.fx, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.3);
  }

  whoosh(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(2000, t + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.3 * this.fx, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    n.connect(f).connect(g).connect(this.master);
    n.start(t, Math.random() * 0.5, 0.45);
  }

  private tone(freq: number, at: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, bus = this.fx): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol * bus, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(this.master);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  /** Passenger jumps on/off. */
  hop(): void {
    if (!this.ctx) return;
    this.tone(220, this.ctx.currentTime, 0.28, 'sine', 0.22, 660);
  }

  /** Rope tied. */
  snap(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(1400, t, 0.05, 'square', 0.06, 700);
    this.tone(1900, t + 0.06, 0.05, 'square', 0.05, 900);
  }

  /** Coin i of a payout: climbs a pentatonic scale. */
  coin(i: number): void {
    if (!this.ctx) return;
    const scale = [0, 2, 4, 7, 9];
    const semis = scale[i % 5] + 12 * Math.floor(i / 5);
    const f = 880 * Math.pow(2, semis / 12);
    const t = this.ctx.currentTime;
    this.tone(f, t, 0.18, 'triangle', 0.12, undefined, this.coins);
    this.tone(f * 2, t, 0.08, 'sine', 0.04, undefined, this.coins);
  }

  /** A tip coin caught back by the van: a short quiet tink, climbing with each one (k) of the burst. */
  tink(k: number): void {
    if (!this.ctx) return;
    const f = 1320 * Math.pow(2, Math.min(k, 20) / 24);
    this.tone(f, this.ctx.currentTime, 0.07, 'triangle', 0.05, undefined, this.coins);
  }

  /** Cartoon gibberish voice, `n` syllables: buzzy source through a moving "mouth" filter. */
  voice(n: number, pitch = 1, excited = false): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const base = (excited ? 330 : 250) * pitch;
    const out = ctx.createGain();
    out.gain.value = 1.1 * this.voices;
    out.connect(this.master);
    // duck the engine under the voice
    const end = t0 + n * 0.085;
    this.duck.gain.cancelScheduledValues(t0);
    this.duck.gain.setTargetAtTime(0.35, t0, 0.03);
    this.duck.gain.setTargetAtTime(1, end + 0.1, 0.25);
    this.radio.duck(end);
    for (let i = 0; i < n; i++) {
      const at = t0 + i * 0.085;
      const f = base * (0.8 + Math.random() * 0.5) * (excited ? 1 + i * 0.04 : 1);
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, at);
      o.frequency.exponentialRampToValueAtTime(f * (excited ? 1.35 : 0.85), at + 0.08);
      // vowel-ish formant: bandpass sweeping like a mouth opening/closing
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 4;
      const vowel = [700, 1100, 500, 1500, 900][Math.floor(Math.random() * 5)];
      bp.frequency.setValueAtTime(vowel * 0.6, at);
      bp.frequency.linearRampToValueAtTime(vowel, at + 0.035);
      bp.frequency.linearRampToValueAtTime(vowel * 0.7, at + 0.08);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.9, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.085);
      o.connect(bp).connect(g).connect(out);
      o.start(at);
      o.stop(at + 0.1);
    }
  }

  // ---- item sounds -----------------------------------------------------------

  /** Plush toy squeeze: a rubbery squeak that rises and falls (two of them on hard hits). */
  squeak(strength: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const s = Math.min(1, strength);
    const n = s > 0.5 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const at = ctx.currentTime + k * 0.13;
      const f = 900 + Math.random() * 250 - k * 120;
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f * 0.8, at);
      o.frequency.exponentialRampToValueAtTime(f * 1.25, at + 0.06);
      o.frequency.exponentialRampToValueAtTime(f * 0.9, at + 0.16);
      const vib = ctx.createOscillator();
      vib.frequency.value = 32;
      const va = ctx.createGain();
      va.gain.value = f * 0.04;
      vib.connect(va).connect(o.frequency);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f * 1.3;
      bp.Q.value = 2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime((0.25 + s * 0.2) * this.fx, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
      o.connect(bp).connect(g).connect(this.master);
      o.start(at);
      vib.start(at);
      o.stop(at + 0.2);
      vib.stop(at + 0.2);
    }
  }

  /** Metal "tink" of the lamp, plus the bead chain jingling. */
  clink(strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    const f = 2300 + Math.random() * 300;
    this.tone(f, t, 0.35, 'sine', 0.1 + s * 0.08);
    this.tone(f * 2.76, t, 0.18, 'sine', 0.04 + s * 0.03); // inharmonic partial: sounds like metal
    const beads = 3 + Math.round(s * 5);
    for (let k = 0; k < beads; k++) {
      this.tone(4200 + Math.random() * 2200, t + 0.03 + k * (0.025 + Math.random() * 0.03), 0.04, 'sine', 0.03 + Math.random() * 0.02);
    }
  }

  /** Sofa springs: a wobbly "boi-oi-oing" over a soft thud. */
  springs(strength: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.min(1, strength);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(320, t);
    o.frequency.exponentialRampToValueAtTime(140, t + 0.5);
    const lfo = ctx.createOscillator();
    lfo.frequency.setValueAtTime(22, t);
    lfo.frequency.linearRampToValueAtTime(9, t + 0.5);
    const la = ctx.createGain();
    la.gain.value = 60;
    lfo.connect(la).connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime((0.16 + s * 0.12) * this.fx, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(g).connect(this.master);
    o.start(t);
    lfo.start(t);
    o.stop(t + 0.6);
    lfo.stop(t + 0.6);
    this.tone(90, t, 0.18, 'sine', 0.2 + s * 0.15, 50); // cushion thud
  }

  /** Wedding cake: two little wedding bells (boarding, flying). */
  bells(strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    [1319, 1760, 1568].forEach((f, k) => {
      this.tone(f, t + k * 0.12, 0.7, 'sine', 0.07 + s * 0.05);
      this.tone(f * 2.4, t + k * 0.12, 0.3, 'sine', 0.025 + s * 0.02);
    });
  }

  /** Wedding cake on a hit: a soft frosting squish. */
  squish(strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    this.tone(240, t, 0.16, 'sine', 0.18 + s * 0.15, 80);
    this.tone(620, t + 0.02, 0.1, 'triangle', 0.05 + s * 0.05, 260);
  }

  /** Fishbowl: bubbly bloops; a splash of droplets on hard hits. */
  bloop(strength: number, splash = false): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    const n = 2 + Math.round(s * 2);
    for (let k = 0; k < n; k++) {
      const f = 260 + Math.random() * 220;
      this.tone(f, t + k * (0.06 + Math.random() * 0.05), 0.09, 'sine', 0.12 + s * 0.08, f * 3);
    }
    if (splash) for (let k = 0; k < 6 + Math.round(s * 6); k++) {
      this.tone(2600 + Math.random() * 2400, t + 0.02 + Math.random() * 0.25, 0.03, 'sine', 0.025 + Math.random() * 0.03, 1400);
    }
  }

  /** Retro fridge: a heavy metal clunk and the bottles rattling inside. */
  clunk(strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    this.tone(120, t, 0.22, 'triangle', 0.22 + s * 0.15, 55);
    this.tone(410, t, 0.12, 'square', 0.025 + s * 0.02, 300);
    for (let k = 0; k < 2 + Math.round(s * 4); k++) {
      this.tone(1700 + Math.random() * 900, t + 0.05 + k * (0.03 + Math.random() * 0.04), 0.06, 'sine', 0.03 + Math.random() * 0.03);
    }
  }

  /** Old TV: a burst of static and the antennas' twang. */
  tvStatic(strength: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.min(1, strength);
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 2200;
    const g = ctx.createGain();
    const dur = 0.25 + s * 0.35;
    g.gain.setValueAtTime((0.08 + s * 0.1) * this.fx, t);
    g.gain.setValueAtTime((0.05 + s * 0.06) * this.fx, t + dur * 0.5);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(f).connect(g).connect(this.master);
    n.start(t, Math.random() * 0.5, dur + 0.05);
    this.tone(640 + Math.random() * 80, t, 0.3, 'triangle', 0.05 + s * 0.05, 380); // the rabbit ears: "bdoing"
  }

  /** Moving boxes: a hollow cardboard thump. */
  cardboard(strength: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.min(1, strength);
    this.tone(150, t, 0.14, 'sine', 0.2 + s * 0.15, 75);
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 520;
    f.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime((0.18 + s * 0.15) * this.fx, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    n.connect(f).connect(g).connect(this.master);
    n.start(t, Math.random() * 0.5, 0.15);
  }

  /** Giant plant: the leaves rustling. */
  rustle(strength: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.min(1, strength);
    for (let k = 0; k < 2 + Math.round(s * 2); k++) {
      const at = t + k * (0.07 + Math.random() * 0.06);
      const n = ctx.createBufferSource();
      n.buffer = this.noise;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 3000 + Math.random() * 2500;
      f.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime((0.06 + s * 0.08) * this.fx, at + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
      n.connect(f).connect(g).connect(this.master);
      n.start(at, Math.random() * 0.5, 0.2);
    }
  }

  /** Washing machine: a heavy thump and the water sloshing inside. */
  washer(strength: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.min(1, strength);
    this.tone(95, t, 0.2, 'sine', 0.22 + s * 0.15, 50);
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1400, t);
    f.frequency.exponentialRampToValueAtTime(300, t + 0.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime((0.12 + s * 0.12) * this.fx, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    n.connect(f).connect(g).connect(this.master);
    n.start(t, Math.random() * 0.5, 0.5);
  }

  /** Chest of drawers: a drawer slamming (a wooden knock and a short slide). */
  drawer(strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    this.tone(210, t, 0.09, 'triangle', 0.16 + s * 0.14, 120);
    this.tone(520, t + 0.005, 0.05, 'square', 0.02 + s * 0.02, 300);
    this.tone(160, t + 0.08, 0.07, 'triangle', 0.08 + s * 0.06, 100);
  }

  /** The popsicle man's little hand bell: "tilín tilín". */
  handbell(strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    const n = 2 + Math.round(s * 3);
    for (let k = 0; k < n; k++) {
      const f = 2600 + (k % 2) * 180;
      this.tone(f, t + k * 0.11, 0.25, 'sine', 0.06 + s * 0.04);
      this.tone(f * 2.6, t + k * 0.11, 0.1, 'sine', 0.02 + s * 0.015);
    }
  }

  /** A burst of filtered noise (air, scratch, grind). */
  private hiss(at: number, dur: number, f0: number, f1: number, q: number, vol: number): void {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, at);
    f.frequency.exponentialRampToValueAtTime(f1, at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol * this.fx, at + Math.min(0.03, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    n.connect(f).connect(g).connect(this.master);
    n.start(at, Math.random() * 0.5, dur + 0.05);
  }

  /** Upright piano: a few out-of-tune keys (a whole sour chord when it lands from a jump). */
  piano(strength: number, chord = false): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    // somewhere between C3 and C5, every key a little off (the piano has not been tuned since 1987)
    const n = chord ? 3 + Math.round(s * 2) : 1 + Math.round(s * 2);
    const root = 130.8 * Math.pow(2, Math.floor(Math.random() * 12) / 12);
    for (let k = 0; k < n; k++) {
      const semis = chord ? [0, 4, 7, 11, 14][k] + (Math.random() < 0.5 ? 1 : 0) : Math.floor(Math.random() * 24);
      const f = root * Math.pow(2, semis / 12) * (1 + (Math.random() - 0.5) * 0.05);
      const at = t + (chord ? k * 0.012 : k * (0.07 + Math.random() * 0.06));
      const dur = chord ? 1.3 : 0.6;
      this.tone(f, at, dur, 'triangle', 0.09 + s * 0.06);
      this.tone(f * 1.006, at, dur * 0.8, 'sine', 0.05 + s * 0.03); // the second string, sharp: the honky-tonk beat
      this.tone(f * 2, at, dur * 0.4, 'sine', 0.02 + s * 0.02);
    }
    if (chord) this.tone(70, t, 0.25, 'triangle', 0.2 + s * 0.12, 45); // the thud of the case
  }

  /** Watermelons knocking together: hollow "tok"s. */
  melons(strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    for (let k = 0; k < 2 + Math.round(s * 3); k++) {
      const f = 150 + Math.random() * 70;
      this.tone(f, t + k * (0.05 + Math.random() * 0.07), 0.13, 'sine', 0.2 + s * 0.12, f * 0.7);
    }
  }

  /** Jukebox: a few bars of a wobbly cumbia riff; on a knock the needle skips (a scratch and a repeat). */
  jukebox(strength: number, skip = false): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    if (skip) {
      this.hiss(t, 0.18, 3000, 600, 3, 0.18 + s * 0.12);
      for (let k = 0; k < 3; k++) this.tone(392, t + 0.2 + k * 0.12, 0.1, 'square', 0.035, 380);
      return;
    }
    const riff = [392, 494, 587, 494, 440, 523, 659, 523];
    riff.forEach((f, k) => this.tone(f * (1 + Math.sin(k * 1.7) * 0.006), t + k * 0.13, 0.12, 'square', 0.03 + s * 0.015));
    [98, 147, 110, 165].forEach((f, k) => this.tone(f, t + k * 0.26, 0.2, 'triangle', 0.1 + s * 0.04));
  }

  /** Inflatable: a rubbery squeal (vinyl rubbing) and a little hiss of air. */
  inflatable(strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    const f = 330 + Math.random() * 120;
    this.tone(f, t, 0.18, 'sawtooth', 0.025 + s * 0.025, f * 1.8);
    this.tone(f * 1.5, t + 0.12, 0.14, 'triangle', 0.04 + s * 0.03, f * 0.9);
    if (s > 0.4) this.hiss(t + 0.05, 0.35, 5000, 7000, 1.5, 0.05 + s * 0.04);
  }

  /** Gumball machine: the balls rattle in the globe; a hard knock drops one down the chute ("clonc"). */
  gumballs(strength: number, drop = false): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    for (let k = 0; k < 4 + Math.round(s * 8); k++) {
      this.tone(1500 + Math.random() * 1600, t + Math.random() * 0.22, 0.035, 'sine', 0.03 + Math.random() * 0.03);
    }
    if (drop) {
      this.tone(700, t + 0.15, 0.08, 'triangle', 0.08, 500);
      this.tone(520, t + 0.32, 0.12, 'sine', 0.1, 420);
    }
  }

  /** Bathtub: water slapping the sides, and the rubber duck's squeak. */
  quack(strength: number, splash = true): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    if (splash) this.hiss(t, 0.3 + s * 0.2, 900, 400, 1.2, 0.08 + s * 0.12);
    const f = 1150 + Math.random() * 200;
    for (let k = 0; k < (s > 0.5 ? 2 : 1); k++) {
      const at = t + 0.06 + k * 0.16;
      this.tone(f, at, 0.1, 'square', 0.03 + s * 0.02, f * 0.7);
      this.tone(f * 0.5, at, 0.1, 'triangle', 0.05 + s * 0.03, f * 0.4);
    }
  }

  /** Christmas tree: sleigh bells (a quick shower of high little bells); a bauble bouncing on the bed: "tin-tin". */
  jingle(strength: number, drop = false): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    for (let k = 0; k < 6 + Math.round(s * 8); k++) {
      const f = 2600 + Math.random() * 2200, at = t + Math.random() * 0.28;
      this.tone(f, at, 0.07, 'sine', 0.025 + s * 0.02);
      this.tone(f * 1.48, at, 0.04, 'sine', 0.012);
    }
    if (drop) [0.18, 0.36, 0.48].forEach((d, k) => this.tone(2093, t + d, 0.12, 'triangle', 0.06 / (k + 1), 2000));
  }

  /** Arcade cabinet, chiptune: insert coin on boarding, a falling "game over" on knocks, a power-up in the air, a coin
   *  "bling" on landings. */
  arcade(kind: 'hit' | 'land' | 'board' | 'air', strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    const v = 0.035 + s * 0.02;
    if (kind === 'board') [523, 659, 784, 1047].forEach((f, k) => this.tone(f, t + k * 0.07, 0.08, 'square', v));
    else if (kind === 'hit') [392, 330, 262, 196].forEach((f, k) => this.tone(f, t + k * 0.13, 0.14, 'square', v, f * 0.94));
    else if (kind === 'air') this.tone(300, t, 0.4, 'square', v, 1400);
    else [988, 1319].forEach((f, k) => this.tone(f, t + k * 0.08, k ? 0.3 : 0.08, 'square', v));
  }

  /** Giant cactus: the clay pot's hollow "tok" on the bed; the sombrero's flap when it hops off. */
  clay(strength: number, flap = false): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    this.tone(210 + Math.random() * 40, t, 0.12, 'triangle', 0.16 + s * 0.12, 150);
    this.tone(640, t, 0.04, 'sine', 0.03 + s * 0.03, 480);
    if (flap) for (let k = 0; k < 3; k++) this.hiss(t + 0.06 + k * 0.08, 0.07, 900, 1400, 1.2, 0.06);
  }

  /** Motorcycle: a "mec-mec" horn on boarding and landings, a backfire pop and a rattle on knocks, a rev in the air. */
  moto(kind: 'hit' | 'land' | 'board' | 'air', strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    if (kind === 'board' || kind === 'land') [0, 0.17].forEach((d) => (this.tone(415, t + d, 0.12, 'square', 0.05 + s * 0.02), this.tone(523, t + d, 0.12, 'square', 0.035)));
    else if (kind === 'hit') {
      this.hiss(t, 0.09, 600, 200, 0.8, 0.2 + s * 0.15);
      this.tone(70, t, 0.12, 'triangle', 0.18 + s * 0.1, 40);
      for (let k = 0; k < 3; k++) this.tone(900 + Math.random() * 500, t + 0.05 + k * 0.05, 0.03, 'square', 0.02);
    } else this.tone(60, t, 0.5, 'sawtooth', 0.05 + s * 0.03, 160);
  }

  /** Claw machine: the fairground ditty on boarding, the cable's whirr and a buzzer on knocks (it slips), the win
   *  jingle on landings. */
  claw(kind: 'hit' | 'land' | 'board' | 'air', strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    if (kind === 'board') [659, 784, 659, 523, 587, 659].forEach((f, k) => this.tone(f, t + k * 0.11, 0.1, 'triangle', 0.06 + s * 0.02));
    else if (kind === 'hit') {
      this.tone(220, t, 0.6, 'sawtooth', 0.02 + s * 0.015, 330);
      this.tone(110, t + 0.7, 0.3, 'square', 0.05 + s * 0.02);
    } else if (kind === 'land') [784, 988, 1175, 1568].forEach((f, k) => this.tone(f, t + k * 0.08, 0.14, 'triangle', 0.06));
    else this.tone(500, t, 0.3, 'triangle', 0.05, 900);
  }

  /** Piñatas: tissue paper crinkling and the clay pot's knock; a party blower in the air. */
  paper(strength: number, blower = false): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    for (let k = 0; k < 3 + Math.round(s * 3); k++) this.hiss(t + Math.random() * 0.25, 0.04 + Math.random() * 0.04, 3500, 5000, 2, 0.04 + s * 0.04);
    this.tone(180, t, 0.08, 'triangle', 0.06 + s * 0.06, 140);
    if (blower) (this.tone(440, t + 0.05, 0.45, 'sawtooth', 0.03, 520), this.tone(445, t + 0.05, 0.45, 'square', 0.015, 525));
  }

  /** Rolled rug: a soft, muffled fabric thump and a swish. */
  rug(strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    this.tone(85, t, 0.16, 'sine', 0.2 + s * 0.15, 55);
    this.hiss(t + 0.02, 0.22, 700, 1500, 0.8, 0.05 + s * 0.06);
  }

  /** Popcorn machine: a run of little pops. */
  popcorn(strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    for (let k = 0; k < 3 + Math.round(s * 7); k++) {
      const at = t + Math.random() * 0.4;
      this.hiss(at, 0.02, 1800 + Math.random() * 1500, 900, 1.5, 0.12 + Math.random() * 0.08);
      this.tone(600 + Math.random() * 300, at, 0.025, 'triangle', 0.04, 300);
    }
  }

  /** Double bed: the bedsprings' creak (a wobbling squeak) and the mattress' soft thump. */
  bedsprings(strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    this.tone(70, t, 0.14, 'sine', 0.15 + s * 0.12, 50);
    for (let k = 0; k < 1 + Math.round(s * 2); k++) {
      const f = 520 + Math.random() * 120, at = t + 0.04 + k * 0.17;
      this.tone(f, at, 0.12, 'sawtooth', 0.012 + s * 0.012, f * 1.35);
      this.tone(f * 1.35, at + 0.08, 0.1, 'sawtooth', 0.01 + s * 0.01, f);
    }
  }

  /** Marble: a heavy stone knock, grit grinding; the pigeon's wings when it takes off. */
  stone(strength: number, flap = false): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, strength);
    this.tone(95, t, 0.2, 'triangle', 0.2 + s * 0.15, 60);
    this.tone(1250, t, 0.05, 'square', 0.02 + s * 0.02, 900);
    this.hiss(t + 0.02, 0.18, 2500, 1200, 2, 0.04 + s * 0.05);
    if (flap) for (let k = 0; k < 5; k++) this.hiss(t + 0.08 + k * 0.07, 0.06, 700, 1100, 1.5, 0.08);
  }

  /** The cat: "mi-a-au", offended if angry (lower, longer). */
  meow(angry = false): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const dur = angry ? 0.6 : 0.42;
    const f = (angry ? 480 : 620) * (0.9 + Math.random() * 0.2);
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f * 0.85, t);
    o.frequency.linearRampToValueAtTime(f * 1.2, t + dur * 0.35);
    o.frequency.linearRampToValueAtTime(f * 0.75, t + dur);
    // mouth: m (closed) → ee → ow
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 5;
    bp.frequency.setValueAtTime(700, t);
    bp.frequency.linearRampToValueAtTime(2300, t + dur * 0.3);
    bp.frequency.linearRampToValueAtTime(900, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9 * this.voices, t + 0.05);
    g.gain.setValueAtTime(0.9 * this.voices, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(bp).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
}
