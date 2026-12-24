// Ambience (stage 3 step 5, user 2026-12-23: sound of the places, no background music): all synthesized from one
// noise buffer, a few always-running nodes whose levels follow where the van is (asked ~5 times a second):
//   sea     low rolling noise with swells, louder near the shore (landDist)
//   crowd   a murmur by how many townsfolk are near (walkers.peopleNear), el Estadio's crowd with a cheer now and then
//   birds   short chirps inside the parks
//   wind    soft gusts on el Faro's and el Mirador's tops
//   roof    under a cover (Túnel Marea, Plaza Marea's halls, the hotel): an echo on everything plus a low hum
import { landDist, coverAt, groundY, PARKS, LANDMARKS } from '../sim/level.ts';

export interface AmbientAt {
  x: number;
  y: number;
  z: number;
  /** townsfolk within ~45 m */
  people: number;
  /** paused / summary: everything at a lower level */
  quiet: boolean;
}

/** Relative levels (the effects bus is 1.0; the ambience sits well under it). */
const MIX = { sea: 0.16, crowd: 0.09, stadium: 0.16, birds: 0.05, wind: 0.07, hum: 0.05, echo: 0.32 };
const SEA_REACH = 90; // m inland where the sea is gone (the islands are narrow: most streets are within 150 m of it)
const CROWD_FULL = 10; // townsfolk near for a full murmur
const ASK = 0.2; // s between level updates

export class Ambience {
  private ctx: AudioContext;
  private bus: GainNode;
  private sea: GainNode;
  private swell: GainNode;
  private seaLp: BiquadFilterNode;
  private crowd: GainNode;
  private wind: GainNode;
  private gust: GainNode;
  private hum: GainNode;
  private echo: GainNode;
  private t = 0;
  private nextWave = 0;
  private nextCheer = 0;
  private cheerEnd = 0;
  private nextChirp = 0;
  private nextGust = 0;
  private stadiumK = 0;

  /** dest: the master bus (mute/volume apply); echoOut: after it (the echo's return must not feed itself);
   *  send: what the echo hears (the master). */
  constructor(ctx: AudioContext, noise: AudioBuffer, dest: AudioNode, send: AudioNode, echoOut: AudioNode) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.connect(dest);
    const src = (rate: number) => {
      const s = ctx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      s.playbackRate.value = rate;
      s.start(ctx.currentTime, Math.random());
      return s;
    };
    const gain = (v = 0) => {
      const g = ctx.createGain();
      g.gain.value = v;
      return g;
    };
    const filter = (type: BiquadFilterType, f: number, q = 0.7) => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      return b;
    };
    // sea: rolling low noise, each wave a swell of level and brightness
    this.seaLp = filter('lowpass', 420);
    this.swell = gain(0.3);
    this.sea = gain();
    src(0.7).connect(filter('highpass', 60)).connect(this.seaLp).connect(this.swell).connect(this.sea).connect(this.bus);
    // crowd: two voice-band noises, each trembling at a syllable-ish rate
    this.crowd = gain();
    for (const [f, q, rate] of [[520, 1.3, 3.7], [1150, 2.2, 5.3]] as const) {
      const am = gain(0.55), lfo = ctx.createOscillator(), depth = gain(0.4);
      lfo.frequency.value = rate;
      lfo.connect(depth).connect(am.gain);
      lfo.start();
      src(1).connect(filter('bandpass', f, q)).connect(am).connect(this.crowd);
    }
    this.crowd.connect(this.bus);
    // wind: a wide band of noise, gusting
    this.gust = gain(0.4);
    this.wind = gain();
    src(0.5).connect(filter('bandpass', 380, 0.6)).connect(this.gust).connect(this.wind).connect(this.bus);
    // under a roof: a low hum, and an echo of everything (master → delay ↺ → after the master)
    this.hum = gain();
    src(0.25).connect(filter('lowpass', 110)).connect(this.hum).connect(this.bus);
    this.echo = gain();
    const delay = ctx.createDelay(1), fb = gain(0.38), lp = filter('lowpass', 2400);
    delay.delayTime.value = 0.13;
    send.connect(this.echo).connect(delay).connect(lp).connect(fb).connect(delay);
    lp.connect(echoOut);
  }

  /** Call every frame (it acts a few times a second). */
  update(dt: number, at: AmbientAt): void {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = ASK;
    const ctx = this.ctx, now = ctx.currentTime, k = at.quiet ? 0.4 : 1;
    const to = (g: GainNode, v: number, tau = 0.8) => g.gain.setTargetAtTime(v, now, tau);
    // sea
    const shore = landDist(at.x, at.z);
    to(this.sea, MIX.sea * k * Math.max(0, Math.min(1, 1 - shore / SEA_REACH)) ** 1.5);
    if (now > this.nextWave) {
      const up = 1.4 + Math.random() * 1.2, peak = 0.7 + Math.random() * 0.3;
      this.swell.gain.setTargetAtTime(peak, now, up / 3);
      this.swell.gain.setTargetAtTime(0.25, now + up, 1.1);
      this.seaLp.frequency.setTargetAtTime(900 + Math.random() * 300, now, up / 3);
      this.seaLp.frequency.setTargetAtTime(380, now + up, 1.2);
      this.nextWave = now + up + 2.5 + Math.random() * 3.5;
    }
    // crowd: townsfolk near, el Estadio louder (inside its ring and a little beyond)
    const st = LANDMARKS.stadium, ds = Math.hypot(at.x - st.c.x, at.z - st.c.z);
    this.stadiumK = Math.max(0, Math.min(1, 1 - (ds - st.r) / (st.ring + 60 - st.r)));
    const crowd = (MIX.crowd * Math.min(1, at.people / CROWD_FULL) + MIX.stadium * this.stadiumK) * k;
    if (this.stadiumK > 0.2 && now > this.nextCheer) {
      // a cheer: the crowd swells for a couple of seconds
      const hold = 1.6 + Math.random();
      this.cheerEnd = now + hold;
      this.nextCheer = now + 9 + Math.random() * 14;
      this.crowd.gain.setTargetAtTime(crowd * 2.4, now, 0.35);
    }
    if (now > this.cheerEnd) to(this.crowd, crowd);
    // birds in the parks
    const birds = PARKS.some((p) => p.inside(at.x, at.z, -25));
    if (birds && !at.quiet && now > this.nextChirp) {
      this.chirp(now);
      this.nextChirp = now + 0.6 + Math.random() * 2.6;
    }
    // wind on the hilltops
    let top = 0;
    for (const h of [LANDMARKS.faro, LANDMARKS.mirador]) {
      const d = Math.hypot(at.x - h.c.x, at.z - h.c.z);
      top = Math.max(top, Math.max(0, Math.min(1, 1 - (d - h.r) / 60)) * Math.max(0, Math.min(1, (at.y - (h.y - 25)) / 15)));
    }
    to(this.wind, MIX.wind * k * top);
    if (top > 0 && now > this.nextGust) {
      const g = 0.5 + Math.random() * 0.5;
      this.gust.gain.setTargetAtTime(g, now, 0.9);
      this.gust.gain.setTargetAtTime(0.3, now + 1.5 + Math.random() * 1.5, 1.4);
      this.nextGust = now + 3 + Math.random() * 4;
    }
    // under a roof (the van's height under the roof's: not when driving over the tunnel)
    const roof = coverAt(at.x, at.z), under = roof !== null && at.y < roof && at.y > groundY(at.x, at.z) - 6 ? 1 : 0;
    to(this.hum, MIX.hum * k * under, 0.4);
    to(this.echo, MIX.echo * under, 0.3);
  }

  /** A little bird: two to four quick sweeps high up, panned nowhere (they're all around). */
  private chirp(at: number): void {
    const ctx = this.ctx, n = 2 + Math.floor(Math.random() * 3), f = 2600 + Math.random() * 1800, vol = MIX.birds * (0.5 + Math.random() * 0.5);
    for (let i = 0; i < n; i++) {
      const t = at + i * (0.07 + Math.random() * 0.05), o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f * (1 + Math.random() * 0.15), t);
      o.frequency.exponentialRampToValueAtTime(f * (Math.random() < 0.5 ? 1.35 : 0.75), t + 0.06);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      o.connect(g).connect(this.bus);
      o.start(t);
      o.stop(t + 0.08);
    }
  }
}
