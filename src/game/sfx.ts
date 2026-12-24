// Plays recipes in the Sound Machine format (sounds.ts; https://neobenjax.github.io/sound-machine-generator/) with
// Web Audio, no audio files. Ported from the Sound Machine's own vanilla export: layers of tone / noise / fm, each with
// its envelope, pitch slide, filter sweep, unison and pan; a recipe-level volume and reverb send.
import { ENV, LAYER, type Recipe } from './sounds.ts';

type NoiseColor = 'white' | 'pink' | 'brown';

export class Sfx {
  private noise: Partial<Record<NoiseColor, AudioBuffer>> = {};
  /** One reverb per tail length, shared by every sound (a convolver per play would cost too much). */
  private verbs = new Map<string, ConvolverNode>();

  private ctx: AudioContext;
  private out: AudioNode;

  constructor(ctx: AudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.out = out;
  }

  /**
   * vol: times the recipe's volume (strength × the mix bus); semis: the whole recipe up or down; when: seconds from now.
   */
  play(recipe: Recipe, vol = 1, semis = 0, when = 0): void {
    const ctx = this.ctx;
    const now = ctx.currentTime + when;
    const k = 2 ** (semis / 12);
    const master = ctx.createGain();
    master.gain.value = 10 ** ((recipe.masterVolumeDb ?? -6) / 20) * vol;
    master.connect(this.out);
    let end = 0;
    let wet: GainNode | null = null;
    if (recipe.reverbMix && recipe.reverbMix > 0) {
      const dec = recipe.reverbDecaySec ?? 0.65;
      wet = ctx.createGain();
      wet.gain.value = recipe.reverbMix;
      master.connect(wet).connect(this.verb(dec));
      end = dec;
    }
    for (const raw of recipe.layers) {
      const l = { ...LAYER, ...raw, envelope: { ...ENV, ...raw.envelope } };
      if (!l.enabled) continue;
      const t = now + l.delayMs / 1000;
      const dur = Math.max(0.005, l.durationMs / 1000);
      const { attack, decay, sustain, release } = l.envelope;
      const stop = t + dur + release + 0.05;
      end = Math.max(end, stop - now);
      const f0 = Math.max(20, l.frequency * k);
      const f1 = Math.max(20, (l.frequencyEnd ?? l.frequency) * k);
      const lin = l.pitchCurve === 'linear';
      const voices = l.type === 'noise' ? 1 : Math.min(3, Math.max(1, Math.round(l.unisonVoices)));
      for (let v = 0; v < voices; v++) {
        const off = voices === 1 ? 0 : (v / (voices - 1)) * 2 - 1;
        const g = l.type === 'noise' ? l.gain : l.gain / Math.sqrt(voices);
        // up in the attack, down to the sustain, out by the end of the release
        const env = ctx.createGain();
        const peak = Math.max(0.001, g);
        const te = t + dur + release;
        const td = Math.min(t + attack + decay, te - 0.002);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(peak, t + Math.max(0.001, Math.min(attack, td - t - 0.001)));
        env.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * sustain), td);
        env.gain.exponentialRampToValueAtTime(0.0001, te);
        let last: AudioNode = env;
        if (l.pan || off) {
          const p = ctx.createStereoPanner();
          p.pan.value = Math.max(-1, Math.min(1, l.pan + off * 0.22));
          env.connect(p);
          last = p;
        }
        last.connect(master);
        let into: AudioNode = env;
        if (l.filter) {
          const f = ctx.createBiquadFilter();
          f.type = l.filter.type;
          f.Q.value = Math.max(0.1, l.filter.Q ?? 1);
          f.frequency.setValueAtTime(Math.max(20, l.filter.frequency), t);
          const fe = l.filter.frequencyEnd;
          if (fe && Math.abs(fe - l.filter.frequency) > 1) f.frequency.exponentialRampToValueAtTime(Math.max(20, fe), t + dur);
          f.connect(env);
          into = f;
        }
        if (l.type === 'noise') {
          const s = ctx.createBufferSource();
          const b = this.noiseBuf(l.noiseType);
          s.buffer = b;
          s.loop = true;
          s.connect(into);
          s.start(t, Math.random() * b.duration);
          s.stop(stop);
          continue;
        }
        const o = ctx.createOscillator();
        o.type = l.oscillatorType;
        o.frequency.setValueAtTime(f0, t);
        if (off && l.detuneCents) o.detune.value = off * l.detuneCents;
        if (Math.abs(f1 - f0) > 0.5) {
          if (lin) o.frequency.linearRampToValueAtTime(f1, t + dur);
          else o.frequency.exponentialRampToValueAtTime(f1, t + dur);
        }
        if (l.type === 'fm') {
          // a sine wobbles the pitch, hard at first and settling (fmDecayMs): bells, plucks, and slow ones = vibrato
          const h = Math.max(0.01, l.harmonicity);
          const m = ctx.createOscillator();
          const mg = ctx.createGain();
          const dev = Math.max(1, f0 * Math.max(0.01, l.modulationIndex));
          m.frequency.setValueAtTime(f0 * h, t);
          if (Math.abs(f1 - f0) > 0.5) {
            if (lin) m.frequency.linearRampToValueAtTime(f1 * h, t + dur);
            else m.frequency.exponentialRampToValueAtTime(f1 * h, t + dur);
          }
          mg.gain.setValueAtTime(dev, t);
          mg.gain.exponentialRampToValueAtTime(Math.max(0.5, dev * 0.04), t + Math.max(0.005, l.fmDecayMs / 1000));
          m.connect(mg).connect(o.frequency);
          m.start(t);
          m.stop(stop);
        }
        o.connect(into);
        o.start(t);
        o.stop(stop);
      }
    }
    setTimeout(() => {
      master.disconnect();
      wet?.disconnect();
    }, (end + when + 0.3) * 1000);
  }

  /** Noise of each colour, made once (2 s; each sound starts at a random spot of it). */
  private noiseBuf(color: NoiseColor): AudioBuffer {
    const have = this.noise[color];
    if (have) return have;
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (color === 'pink') {
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.296516;
        b2 = 0.57 * b2 + w * 1.052691;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
      } else if (color === 'brown') {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    this.noise[color] = buf;
    return buf;
  }

  /** The shared reverb of a tail length: a procedural impulse, as the Sound Machine makes it. */
  private verb(sec: number): ConvolverNode {
    const key = sec.toFixed(2);
    const have = this.verbs.get(key);
    if (have) return have;
    const ctx = this.ctx;
    const len = Math.max(1, Math.floor(ctx.sampleRate * sec));
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let smooth = 0;
      for (let i = 0; i < len; i++) {
        const p = i / len;
        smooth = smooth * 0.48 + (Math.random() * 2 - 1) * 0.52;
        d[i] = smooth * Math.pow(1 - p, 2.4) * Math.exp(-2.2 * p) * 0.65;
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = buf;
    conv.connect(this.out);
    this.verbs.set(key, conv);
    return conv;
  }
}
