// Synthesized audio, no files: engine hum, skid hiss and squeal live here; the one-shots are Sound Machine recipes
// (sounds.ts, played by sfx.ts); the places' ambience (ambience.ts); the radio's music (radio.ts).
import { Ambience, type AmbientAt } from './ambience.ts';
import { Radio, type RadioAt } from './radio.ts';
import { Sfx } from './sfx.ts';
import * as S from './sounds.ts';
import type { TipKind } from '../sim/ride.ts';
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
  private sfx: Sfx | null = null;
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
    this.master.gain.value = 0.6 * this.volume;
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
    this.sfx = new Sfx(ctx, this.master);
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
  setVolume(v: number): void {
    this.volume = v;
    if (this.master) this.master.gain.value = 0.6 * v;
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
    if (!this.sfx) return;
    const s = Math.min(1, strength);
    this.sfx.play(S.crash(s), s * this.fx);
  }

  boing(strength: number): void {
    this.sfx?.play(S.boing, Math.min(1, strength) * this.fx);
  }

  whoosh(): void {
    this.sfx?.play(S.whoosh, this.fx);
  }

  /** Passenger jumps on/off. */
  hop(): void {
    this.sfx?.play(S.hop, this.fx);
  }

  /** Rope tied. */
  snap(): void {
    this.sfx?.play(S.snap, this.fx);
  }

  /** Coin i of a payout: climbs a pentatonic scale. */
  coin(i: number): void {
    const scale = [0, 2, 4, 7, 9];
    this.sfx?.play(S.coin, this.coins, scale[i % 5] + 12 * Math.floor(i / 5));
  }

  /** A play of the tip streak (job.ts): its own sound by kind, a step higher per play (step 0..); near: tier 0 = closest. */
  streak(kind: TipKind, step: number, tier = 2): void {
    const up = Math.min(step, 8) * 2 + (Math.random() - 0.5) * 0.6; // (a hair of detune: never twice the same)
    this.sfx?.play(kind === 'drift' ? S.streakDrift : kind === 'air' ? S.streakAir : S.streakNear, this.coins, kind === 'near' ? up + (2 - tier) * 2 : up);
  }

  /** The streak paid (big: the run and chord) / lost to a crash. */
  cash(big: boolean): void {
    this.sfx?.play(S.cash(big), this.coins);
  }
  streakLost(): void {
    this.sfx?.play(S.streakLost, this.fx);
  }

  /** A tip coin caught back by the van: a short quiet tink, climbing with each one (k) of the burst. */
  tink(k: number): void {
    this.sfx?.play(S.tink, this.coins, Math.min(k, 20) / 2);
  }

  /** Cartoon gibberish voice, `n` syllables; the engine and the radio dip under it. */
  voice(n: number, pitch = 1, excited = false): void {
    if (!this.ctx || !this.sfx) return;
    const t0 = this.ctx.currentTime;
    const end = t0 + n * 0.085;
    this.duck.gain.cancelScheduledValues(t0);
    this.duck.gain.setTargetAtTime(0.35, t0, 0.03);
    this.duck.gain.setTargetAtTime(1, end + 0.1, 0.25);
    this.radio.duck(end);
    this.sfx.play(S.voice(n, pitch, excited), this.voices);
  }

  // ---- item sounds -----------------------------------------------------------

  /** Plush toy squeeze: a rubbery squeak that rises and falls (two of them on hard hits). */
  squeak(strength: number): void {
    this.sfx?.play(S.squeak(Math.min(1, strength)), this.fx);
  }

  /** Metal "tink" of the lamp, plus the bead chain jingling. */
  clink(strength: number): void {
    this.sfx?.play(S.clink(Math.min(1, strength)), this.fx);
  }

  /** Sofa springs: a wobbly "boi-oi-oing" over a soft thud. */
  springs(strength: number): void {
    this.sfx?.play(S.springs(Math.min(1, strength)), this.fx);
  }

  /** Wedding cake: two little wedding bells (boarding, flying). */
  bells(strength: number): void {
    this.sfx?.play(S.bells(Math.min(1, strength)), this.fx);
  }

  /** Wedding cake on a hit: a soft frosting squish. */
  squish(strength: number): void {
    this.sfx?.play(S.squish(Math.min(1, strength)), this.fx);
  }

  /** Fishbowl: bubbly bloops; a splash of droplets on hard hits. */
  bloop(strength: number, splash = false): void {
    this.sfx?.play(S.bloop(Math.min(1, strength), splash), this.fx);
  }

  /** Retro fridge: a heavy metal clunk and the bottles rattling inside. */
  clunk(strength: number): void {
    this.sfx?.play(S.clunk(Math.min(1, strength)), this.fx);
  }

  /** Old TV: a burst of static and the antennas' twang. */
  tvStatic(strength: number): void {
    this.sfx?.play(S.tvStatic(Math.min(1, strength)), this.fx);
  }

  /** Moving boxes: a hollow cardboard thump. */
  cardboard(strength: number): void {
    this.sfx?.play(S.cardboard(Math.min(1, strength)), this.fx);
  }

  /** Giant plant: the leaves rustling. */
  rustle(strength: number): void {
    this.sfx?.play(S.rustle(Math.min(1, strength)), this.fx);
  }

  /** Washing machine: a heavy thump and the water sloshing inside. */
  washer(strength: number): void {
    this.sfx?.play(S.washer(Math.min(1, strength)), this.fx);
  }

  /** Chest of drawers: a drawer slamming (a wooden knock and a short slide). */
  drawer(strength: number): void {
    this.sfx?.play(S.drawer(Math.min(1, strength)), this.fx);
  }

  /** The popsicle man's little hand bell: "tilín tilín". */
  handbell(strength: number): void {
    this.sfx?.play(S.handbell(Math.min(1, strength)), this.fx);
  }


  /** Upright piano: a few out-of-tune keys (a whole sour chord when it lands from a jump). */
  piano(strength: number, chord = false): void {
    this.sfx?.play(S.piano(Math.min(1, strength), chord), this.fx);
  }

  /** Watermelons knocking together: hollow "tok"s. */
  melons(strength: number): void {
    this.sfx?.play(S.melons(Math.min(1, strength)), this.fx);
  }

  /** Jukebox: a few bars of a wobbly cumbia riff; on a knock the needle skips (a scratch and a repeat). */
  jukebox(strength: number, skip = false): void {
    this.sfx?.play(S.jukebox(Math.min(1, strength), skip), this.fx);
  }

  /** Inflatable: a rubbery squeal (vinyl rubbing) and a little hiss of air. */
  inflatable(strength: number): void {
    this.sfx?.play(S.inflatable(Math.min(1, strength)), this.fx);
  }

  /** Gumball machine: the balls rattle in the globe; a hard knock drops one down the chute ("clonc"). */
  gumballs(strength: number, drop = false): void {
    this.sfx?.play(S.gumballs(Math.min(1, strength), drop), this.fx);
  }

  /** Bathtub: water slapping the sides, and the rubber duck's squeak. */
  quack(strength: number, splash = true): void {
    this.sfx?.play(S.quack(Math.min(1, strength), splash), this.fx);
  }

  /** Christmas tree: sleigh bells (a quick shower of high little bells); a bauble bouncing on the bed: "tin-tin". */
  jingle(strength: number, drop = false): void {
    this.sfx?.play(S.jingle(Math.min(1, strength), drop), this.fx);
  }

  /** Arcade cabinet, chiptune: insert coin on boarding, a falling "game over" on knocks, a power-up in the air, a coin
   *  "bling" on landings. */
  arcade(kind: S.ItemKind, strength: number): void {
    this.sfx?.play(S.arcade(kind, Math.min(1, strength)), this.fx);
  }

  /** Giant cactus: the clay pot's hollow "tok" on the bed; the sombrero's flap when it hops off. */
  clay(strength: number, flap = false): void {
    this.sfx?.play(S.clay(Math.min(1, strength), flap), this.fx);
  }

  /** Motorcycle: a "mec-mec" horn on boarding and landings, a backfire pop and a rattle on knocks, a rev in the air. */
  moto(kind: S.ItemKind, strength: number): void {
    this.sfx?.play(S.moto(kind, Math.min(1, strength)), this.fx);
  }

  /** Claw machine: the fairground ditty on boarding, the cable's whirr and a buzzer on knocks (it slips), the win
   *  jingle on landings. */
  claw(kind: S.ItemKind, strength: number): void {
    this.sfx?.play(S.claw(kind, Math.min(1, strength)), this.fx);
  }

  /** Piñatas: tissue paper crinkling and the clay pot's knock; a party blower in the air. */
  paper(strength: number, blower = false): void {
    this.sfx?.play(S.paper(Math.min(1, strength), blower), this.fx);
  }

  /** Rolled rug: a soft, muffled fabric thump and a swish. */
  rug(strength: number): void {
    this.sfx?.play(S.rug(Math.min(1, strength)), this.fx);
  }

  /** Popcorn machine: a run of little pops. */
  popcorn(strength: number): void {
    this.sfx?.play(S.popcorn(Math.min(1, strength)), this.fx);
  }

  /** Double bed: the bedsprings' creak (a wobbling squeak) and the mattress' soft thump. */
  bedsprings(strength: number): void {
    this.sfx?.play(S.bedsprings(Math.min(1, strength)), this.fx);
  }

  /** Marble: a heavy stone knock, grit grinding; the pigeon's wings when it takes off. */
  stone(strength: number, flap = false): void {
    this.sfx?.play(S.stone(Math.min(1, strength), flap), this.fx);
  }

  /** The cat: "mi-a-au", offended if angry (lower, longer). */
  meow(angry = false): void {
    this.sfx?.play(S.meow(angry), this.voices);
  }
}
