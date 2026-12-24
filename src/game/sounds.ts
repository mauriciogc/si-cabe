// The game's one-shot sounds as recipes in the Sound Machine format (https://neobenjax.github.io/sound-machine-generator/
// by neobenjax): a JSON exported from there can be pasted here as is. Short form: a layer only needs what differs from
// LAYER / ENV. Played by sfx.ts; `node scripts/sound-machine.ts <session> <name>` sends one to a live Sound Machine to
// hear and tune it. Sounds that change with the hit are functions (strength 0..1, a little chance) that build the recipe.
// Volumes: in the game a layer peaks at gain × 10^(masterVolumeDb/20) × the mix bus (audio.ts fx / voices / coins).
// The continuous sounds (engine, skid, squeal), the ambience and the radio are not recipes: they follow the game live.

export type Envelope = { attack: number; decay: number; sustain: number; release: number };
export type Layer = {
  enabled: boolean;
  type: 'tone' | 'noise' | 'fm';
  oscillatorType: OscillatorType;
  noiseType: 'white' | 'pink' | 'brown';
  delayMs: number;
  durationMs: number;
  frequency: number;
  frequencyEnd?: number;
  pitchCurve: 'exponential' | 'linear';
  harmonicity: number;
  modulationIndex: number;
  fmDecayMs: number;
  unisonVoices: number;
  detuneCents: number;
  envelope: Envelope;
  filter?: { type: BiquadFilterType; frequency: number; frequencyEnd?: number; Q?: number };
  gain: number;
  pan: number;
};
export type LayerIn = Partial<Omit<Layer, 'envelope'>> & { envelope?: Partial<Envelope> };
export type Recipe = {
  name?: string;
  description?: string;
  masterVolumeDb?: number;
  reverbMix?: number;
  reverbDecaySec?: number;
  layers: LayerIn[];
};

/** A layer's defaults: what a short-form recipe leaves out (the Sound Machine's own). */
export const LAYER: Omit<Layer, 'envelope'> = {
  enabled: true, type: 'tone', oscillatorType: 'sine', noiseType: 'white', delayMs: 0, durationMs: 120, frequency: 440,
  pitchCurve: 'exponential', harmonicity: 2, modulationIndex: 2, fmDecayMs: 120, unisonVoices: 1, detuneCents: 0, gain: 0.5, pan: 0,
};
export const ENV: Envelope = { attack: 0.005, decay: 0.1, sustain: 0, release: 0.05 };

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
/** A plucked envelope: quick rise, gone by `sec`. */
const pluck = (sec: number, attack = 0.012): Partial<Envelope> => ({ attack, decay: sec - attack, sustain: 0, release: 0.01 });

// ---- Driving ----

/** The van hits something: a body thump, a crunch (brighter when hard) and a tinny clank of the sheet metal. */
export const crash = (s: number): Recipe => ({
  name: 'Choque', masterVolumeDb: -6, layers: [
    { frequency: 140, frequencyEnd: 45, durationMs: 180, envelope: { attack: 0.002, decay: 0.248, sustain: 0, release: 0.07 }, gain: 1 },
    { type: 'noise', durationMs: 200, envelope: pluck(0.2, 0.002), filter: { type: 'lowpass', frequency: 900 + 1800 * s, Q: 0.7 }, gain: 0.7 },
    { type: 'fm', frequency: rnd(560, 680), durationMs: 110, harmonicity: 1.41, modulationIndex: 1.8, fmDecayMs: 70, envelope: pluck(0.14, 0.002), gain: 0.12 + 0.2 * s },
  ],
});

/** Landing after a jump: a cartoon boing down. */
export const boing: Recipe = {
  name: 'Aterrizaje', masterVolumeDb: -10, layers: [
    { oscillatorType: 'triangle', frequency: 260, frequencyEnd: 90, durationMs: 200, envelope: { attack: 0.002, decay: 0.248, sustain: 0, release: 0.05 }, gain: 0.79 },
  ],
};

/** Air: a jump's take-off or a near-miss. */
export const whoosh: Recipe = {
  name: 'Whoosh', masterVolumeDb: -10, layers: [
    { type: 'noise', durationMs: 350, envelope: { attack: 0.1, decay: 0.3, sustain: 0, release: 0.05 }, filter: { type: 'bandpass', frequency: 400, frequencyEnd: 2000, Q: 2 }, gain: 0.95 },
  ],
};

/** The customer hops on or off. */
export const hop: Recipe = {
  name: 'Brinco', masterVolumeDb: -12, layers: [
    { frequency: 220, frequencyEnd: 660, durationMs: 280, envelope: pluck(0.28), gain: 0.88 },
  ],
};

/** The rope tied round the load. */
export const snap: Recipe = {
  name: 'Amarre', masterVolumeDb: -24, layers: [
    { oscillatorType: 'square', frequency: 1400, frequencyEnd: 700, durationMs: 50, envelope: pluck(0.05), gain: 0.95 },
    { oscillatorType: 'square', frequency: 1900, frequencyEnd: 900, delayMs: 60, durationMs: 50, envelope: pluck(0.05), gain: 0.79 },
  ],
};

// ---- Money ----

/** One coin of a payout (audio.ts moves it up a pentatonic scale). */
export const coin: Recipe = {
  name: 'Moneda', masterVolumeDb: -18, reverbMix: 0.1, reverbDecaySec: 0.5, layers: [
    { oscillatorType: 'triangle', frequency: 880, durationMs: 180, envelope: pluck(0.18), gain: 0.95 },
    { frequency: 1760, durationMs: 80, envelope: pluck(0.08), gain: 0.32 },
  ],
};

/** A tip coin caught back by the van (climbs with each one of the burst). */
export const tink: Recipe = {
  name: 'Tin', masterVolumeDb: -26, layers: [
    { oscillatorType: 'triangle', frequency: 1320, durationMs: 70, envelope: pluck(0.07), gain: 1 },
  ],
};

// ---- The tip streak (job.ts: each play of a streak, its payout, a crash losing it) ----

/** A drift's tip in a streak: a rubbery zip up with a little scrape (audio.ts raises it as the streak grows). */
export const streakDrift: Recipe = {
  name: 'Racha derrape', masterVolumeDb: -20, layers: [
    { oscillatorType: 'square', frequency: 520, frequencyEnd: 880, durationMs: 90, envelope: pluck(0.09, 0.004), filter: { type: 'lowpass', frequency: 2400, Q: 0.7 }, gain: 0.6 },
    { type: 'noise', noiseType: 'pink', durationMs: 70, envelope: pluck(0.07, 0.004), filter: { type: 'bandpass', frequency: 1800, frequencyEnd: 3200, Q: 1.5 }, gain: 0.35 },
  ],
};

/** A jump's tip: a whistle rising "fiuu" and a small ding on top. */
export const streakAir: Recipe = {
  name: 'Racha salto', masterVolumeDb: -18, reverbMix: 0.12, reverbDecaySec: 0.5, layers: [
    { frequency: 520, frequencyEnd: 1400, durationMs: 260, envelope: { attack: 0.03, decay: 0.23, sustain: 0, release: 0.03 }, gain: 0.7 },
    { oscillatorType: 'triangle', frequency: 1760, delayMs: 220, durationMs: 160, envelope: pluck(0.16), gain: 0.5 },
  ],
};

/** A near miss's tip: a short brassy "¡uy!", two quick notes (the closer, the higher: audio.ts). */
export const streakNear: Recipe = {
  name: 'Racha roce', masterVolumeDb: -19, layers: [
    { type: 'fm', oscillatorType: 'sawtooth', frequency: 392, frequencyEnd: 380, durationMs: 80, harmonicity: 1, modulationIndex: 2.5, fmDecayMs: 60, envelope: pluck(0.08, 0.006), filter: { type: 'lowpass', frequency: 2200, Q: 0.8 }, gain: 0.55 },
    { type: 'fm', oscillatorType: 'sawtooth', frequency: 523, frequencyEnd: 500, delayMs: 85, durationMs: 120, harmonicity: 1, modulationIndex: 2.5, fmDecayMs: 90, envelope: pluck(0.12, 0.006), filter: { type: 'lowpass', frequency: 2600, Q: 0.8 }, gain: 0.55 },
  ],
};

/** A streak paid: a register's "ka-ching" (a click, then two bright bells); big = a rising run and a held chord. */
export const cash = (big: boolean): Recipe => ({
  name: big ? 'Cobro grande' : 'Cobro', masterVolumeDb: big ? -15 : -17, reverbMix: 0.15, reverbDecaySec: 0.7, layers: [
    { type: 'noise', durationMs: 30, envelope: pluck(0.03, 0.002), filter: { type: 'highpass', frequency: 2500 }, gain: 0.5 },
    { type: 'fm', frequency: 1568, delayMs: 40, durationMs: 260, harmonicity: 3.5, modulationIndex: 1.2, fmDecayMs: 150, envelope: pluck(0.26, 0.003), gain: 0.55 },
    { type: 'fm', frequency: 2093, delayMs: 110, durationMs: 380, harmonicity: 3.5, modulationIndex: 1.2, fmDecayMs: 200, envelope: pluck(0.38, 0.003), gain: 0.5 },
    ...(big ? [659, 784, 988, 1319].map((f, i): LayerIn => (
      { oscillatorType: 'triangle', frequency: f, delayMs: 200 + i * 70, durationMs: i === 3 ? 520 : 140, envelope: pluck(i === 3 ? 0.52 : 0.14), gain: 0.6 })) : []),
    ...(big ? [523, 659].map((f): LayerIn => (
      { oscillatorType: 'square', frequency: f, delayMs: 410, durationMs: 420, envelope: pluck(0.42, 0.01), filter: { type: 'lowpass', frequency: 1800 }, gain: 0.18 })) : []),
  ],
});

/** A crash lost the streak: a sad trombone "wah-wah" down. */
export const streakLost: Recipe = {
  name: 'Racha perdida', masterVolumeDb: -16, layers: [
    { oscillatorType: 'sawtooth', frequency: 311, frequencyEnd: 294, durationMs: 220, envelope: { attack: 0.02, decay: 0.2, sustain: 0, release: 0.02 }, filter: { type: 'lowpass', frequency: 900, frequencyEnd: 500, Q: 3 }, gain: 0.6 },
    { oscillatorType: 'sawtooth', frequency: 277, frequencyEnd: 208, delayMs: 230, durationMs: 420, envelope: { attack: 0.02, decay: 0.4, sustain: 0, release: 0.03 }, filter: { type: 'lowpass', frequency: 900, frequencyEnd: 350, Q: 3 }, gain: 0.6 },
  ],
};

// ---- Voices ----

/**
 * A customer's cartoon gibberish, n syllables: a buzzy saw through a "mouth" (a bandpass opening on a vowel and closing
 * again: each syllable is two layers, the opening and the closing).
 */
export const voice = (n: number, pitch = 1, excited = false): Recipe => {
  const base = (excited ? 330 : 250) * pitch;
  const layers: LayerIn[] = [];
  for (let i = 0; i < n; i++) {
    const f = base * rnd(0.8, 1.3) * (excited ? 1 + i * 0.04 : 1);
    const fe = f * (excited ? 1.35 : 0.85);
    const fm = f * (fe / f) ** (35 / 80);
    const v = [700, 1100, 500, 1500, 900][Math.floor(Math.random() * 5)];
    const at = i * 85;
    layers.push(
      { oscillatorType: 'sawtooth', frequency: f, frequencyEnd: fm, delayMs: at, durationMs: 35, envelope: { attack: 0.012, decay: 0.001, sustain: 1, release: 0.01 },
        filter: { type: 'bandpass', frequency: v * 0.6, frequencyEnd: v, Q: 4 }, gain: 0.99 },
      { oscillatorType: 'sawtooth', frequency: fm, frequencyEnd: fe, delayMs: at + 33, durationMs: 47, envelope: { attack: 0.006, decay: 0.044, sustain: 0, release: 0.005 },
        filter: { type: 'bandpass', frequency: v, frequencyEnd: v * 0.7, Q: 4 }, gain: 0.99 },
    );
  }
  return { name: 'Voz', masterVolumeDb: 0, layers };
};

/** The cat on the sofa / the boxes: a meow, m (closed) → ee → ow; a longer, lower one when it's angry. */
export const meow = (angry = false): Recipe => {
  const dur = angry ? 0.6 : 0.42;
  const f = (angry ? 480 : 620) * rnd(0.9, 1.1);
  const up = dur * 0.35 * 1000;
  return {
    name: angry ? 'Gato enojado' : 'Gato', masterVolumeDb: 0, layers: [
      { oscillatorType: 'sawtooth', frequency: f * 0.85, frequencyEnd: f * 1.2, pitchCurve: 'linear', durationMs: up, envelope: { attack: 0.05, decay: 0.001, sustain: 1, release: 0.02 },
        filter: { type: 'bandpass', frequency: 700, frequencyEnd: 2300, Q: 5 }, gain: 0.9 },
      { oscillatorType: 'sawtooth', frequency: f * 1.2, frequencyEnd: f * 0.75, pitchCurve: 'linear', delayMs: up - 15, durationMs: dur * 1000 - up + 15,
        envelope: { attack: 0.015, decay: dur * 0.6, sustain: 0.05, release: 0.02 }, filter: { type: 'bandpass', frequency: 2300, frequencyEnd: 900, Q: 5 }, gain: 0.9 },
    ],
  };
};

// ---- Items (strength s 0..1 is in the gains: played at the fx bus) ----

/** Item recipes sit at −12 dB: g() turns a peak level (the old mix's numbers) into the layer's gain. */
const ITEM_DB = -12;
const g = (peak: number): number => Math.round(peak * 10 ** (-ITEM_DB / 20) * 1000) / 1000;
/** A plain plucked note: the building block of most item sounds (at in ms, dur in s, vol = peak level). */
const note = (f: number, at: number, dur: number, type: OscillatorType, vol: number, slideTo?: number): LayerIn => ({
  oscillatorType: type, frequency: f, frequencyEnd: slideTo ?? f, delayMs: at, durationMs: dur * 1000, envelope: pluck(dur), gain: g(vol),
});
const item = (name: string, layers: LayerIn[], reverbMix = 0, reverbDecaySec = 0.65): Recipe => (
  { name, masterVolumeDb: ITEM_DB, reverbMix, reverbDecaySec, layers });

/** Giant teddy bear: a rubbery squeak up and down with a wobble (two on hard hits). */
export const squeak = (s: number): Recipe => {
  const layers: LayerIn[] = [];
  for (let k = 0; k < (s > 0.5 ? 2 : 1); k++) {
    const f = 900 + Math.random() * 250 - k * 120;
    const at = k * 130;
    // the wobble: a slow FM at 32 Hz, ±4 %
    const wob = { type: 'fm' as const, oscillatorType: 'triangle' as const, harmonicity: 32 / f, modulationIndex: 0.04, fmDecayMs: 5000,
      filter: { type: 'bandpass' as const, frequency: f * 1.3, Q: 2 }, gain: g(0.25 + s * 0.2) };
    layers.push(
      { ...wob, frequency: f * 0.8, frequencyEnd: f * 1.25, delayMs: at, durationMs: 60, envelope: { attack: 0.02, decay: 0.001, sustain: 1, release: 0.01 } },
      { ...wob, frequency: f * 1.25, frequencyEnd: f * 0.9, delayMs: at + 55, durationMs: 120, envelope: { attack: 0.008, decay: 0.117, sustain: 0, release: 0.01 } },
    );
  }
  return item('Peluche', layers);
};

/** Floor lamp: a metal tink (with an inharmonic partial) and the bead chain jingling. */
export const clink = (s: number): Recipe => {
  const f = 2300 + Math.random() * 300;
  const layers = [note(f, 0, 0.35, 'sine', 0.1 + s * 0.08), note(f * 2.76, 0, 0.18, 'sine', 0.04 + s * 0.03)];
  const beads = 3 + Math.round(s * 5);
  for (let k = 0; k < beads; k++) layers.push(note(4200 + Math.random() * 2200, 30 + k * (25 + Math.random() * 30), 0.04, 'sine', 0.03 + Math.random() * 0.02));
  return item('Lámpara', layers, 0.12, 0.5);
};

/** Sofa: a wobbly "boi-oi-oing" of the springs (FM at 22 Hz slowing to 9 as the pitch drops) over a cushion thud. */
export const springs = (s: number): Recipe => item('Sofá', [
  { type: 'fm', oscillatorType: 'triangle', frequency: 320, frequencyEnd: 140, durationMs: 520, harmonicity: 22 / 320, modulationIndex: 60 / 320, fmDecayMs: 5000,
    envelope: { attack: 0.015, decay: 0.52, sustain: 0, release: 0.02 }, gain: g(0.16 + s * 0.12) },
  note(90, 0, 0.18, 'sine', 0.2 + s * 0.15, 50),
]);

/** Wedding cake boarding or flying: three little wedding bells, with a bit of hall. */
export const bells = (s: number): Recipe => item('Pastel', [1319, 1760, 1568].flatMap((f, k) => [
  note(f, k * 120, 0.7, 'sine', 0.07 + s * 0.05),
  note(f * 2.4, k * 120, 0.3, 'sine', 0.025 + s * 0.02),
]), 0.18, 0.9);

/** Wedding cake on a hit: a soft frosting squish (and a wet smear). */
export const squish = (s: number): Recipe => item('Pastel aplastado', [
  note(240, 0, 0.16, 'sine', 0.18 + s * 0.15, 80),
  note(620, 20, 0.1, 'triangle', 0.05 + s * 0.05, 260),
  { type: 'noise', noiseType: 'pink', durationMs: 90, envelope: pluck(0.09, 0.005), filter: { type: 'lowpass', frequency: 900, frequencyEnd: 300, Q: 1 }, gain: g(0.05 + s * 0.06) },
]);

/** Fishbowl: bubbly bloops; a splash of droplets on hard hits. */
export const bloop = (s: number, splash = false): Recipe => {
  const layers: LayerIn[] = [];
  for (let k = 0; k < 2 + Math.round(s * 2); k++) {
    const f = 260 + Math.random() * 220;
    layers.push(note(f, k * (60 + Math.random() * 50), 0.09, 'sine', 0.12 + s * 0.08, f * 3));
  }
  if (splash) for (let k = 0; k < 6 + Math.round(s * 6); k++) {
    layers.push(note(2600 + Math.random() * 2400, 20 + Math.random() * 250, 0.03, 'sine', 0.025 + Math.random() * 0.03, 1400));
  }
  return item('Pecera', layers);
};

/** Retro fridge: a heavy metal clunk and the bottles rattling inside. */
export const clunk = (s: number): Recipe => {
  const layers = [note(120, 0, 0.22, 'triangle', 0.22 + s * 0.15, 55), note(410, 0, 0.12, 'square', 0.025 + s * 0.02, 300)];
  for (let k = 0; k < 2 + Math.round(s * 4); k++) layers.push(note(1700 + Math.random() * 900, 50 + k * (30 + Math.random() * 40), 0.06, 'sine', 0.03 + Math.random() * 0.03));
  return item('Refri', layers);
};

/** Old TV: a burst of static and the rabbit ears' "bdoing". */
export const tvStatic = (s: number): Recipe => {
  const dur = 0.25 + s * 0.35;
  const hi = 0.08 + s * 0.1;
  return item('Tele', [
    { type: 'noise', durationMs: dur * 500, envelope: { attack: 0.001, decay: dur * 0.5, sustain: (0.05 + s * 0.06) / hi, release: dur * 0.5 },
      filter: { type: 'highpass', frequency: 2200, Q: 0.7 }, gain: g(hi) },
    note(640 + Math.random() * 80, 0, 0.3, 'triangle', 0.05 + s * 0.05, 380),
  ]);
};

/** Moving boxes: a hollow cardboard thump. */
export const cardboard = (s: number): Recipe => item('Cajas', [
  note(150, 0, 0.14, 'sine', 0.2 + s * 0.15, 75),
  { type: 'noise', durationMs: 120, envelope: pluck(0.12, 0.002), filter: { type: 'bandpass', frequency: 520, Q: 1.4 }, gain: g(0.18 + s * 0.15) },
]);

/** Giant plant: the leaves rustling. */
export const rustle = (s: number): Recipe => {
  const layers: LayerIn[] = [];
  for (let k = 0; k < 2 + Math.round(s * 2); k++) {
    layers.push({ type: 'noise', delayMs: k * (70 + Math.random() * 60), durationMs: 160, envelope: pluck(0.16, 0.03),
      filter: { type: 'bandpass', frequency: 3000 + Math.random() * 2500, Q: 0.8 }, gain: g(0.06 + s * 0.08) });
  }
  return item('Planta', layers);
};

/** Washing machine: a heavy thump and the water sloshing inside, then a smaller slosh back. */
export const washer = (s: number): Recipe => item('Lavadora', [
  note(95, 0, 0.2, 'sine', 0.22 + s * 0.15, 50),
  { type: 'noise', durationMs: 400, envelope: { attack: 0.06, decay: 0.39, sustain: 0, release: 0.02 }, filter: { type: 'lowpass', frequency: 1400, frequencyEnd: 300, Q: 0.7 }, gain: g(0.12 + s * 0.12) },
  { type: 'noise', noiseType: 'pink', delayMs: 230, durationMs: 260, envelope: { attack: 0.05, decay: 0.21, sustain: 0, release: 0.02 }, filter: { type: 'lowpass', frequency: 900, frequencyEnd: 250, Q: 0.7 }, gain: g((0.12 + s * 0.12) * 0.5) },
]);

/** Chest of drawers: a drawer slamming (a short wooden slide, the knock and its bounce). */
export const drawer = (s: number): Recipe => item('Cómoda', [
  note(210, 0, 0.09, 'triangle', 0.16 + s * 0.14, 120),
  note(520, 5, 0.05, 'square', 0.02 + s * 0.02, 300),
  note(160, 80, 0.07, 'triangle', 0.08 + s * 0.06, 100),
  { type: 'noise', noiseType: 'pink', durationMs: 60, envelope: pluck(0.06, 0.01), filter: { type: 'bandpass', frequency: 1300, frequencyEnd: 700, Q: 1.5 }, gain: g(0.04 + s * 0.04) },
]);

/** The popsicle man's little hand bell: "tilín tilín". */
export const handbell = (s: number): Recipe => {
  const layers: LayerIn[] = [];
  for (let k = 0; k < 2 + Math.round(s * 3); k++) {
    const f = 2600 + (k % 2) * 180;
    layers.push(note(f, k * 110, 0.25, 'sine', 0.06 + s * 0.04), note(f * 2.6, k * 110, 0.1, 'sine', 0.02 + s * 0.015));
  }
  return item('Campana', layers, 0.15, 0.6);
};

/** A burst of band-passed noise (air, scratch, grind, paper): at in ms, dur in s, the band sweeps f0 → f1. */
const hiss = (at: number, dur: number, f0: number, f1: number, q: number, vol: number): LayerIn => ({
  type: 'noise', delayMs: at, durationMs: dur * 1000, envelope: pluck(dur, Math.min(0.03, dur * 0.3)),
  filter: { type: 'bandpass', frequency: f0, frequencyEnd: f1, Q: q }, gain: g(vol),
});
/** What happened to the item: the hit, a landing, boarding, flying. */
export type ItemKind = 'hit' | 'land' | 'board' | 'air';

/** Upright piano: a few out-of-tune keys (a whole sour chord when it lands from a jump), a touch of room. */
export const piano = (s: number, chord = false): Recipe => {
  const layers: LayerIn[] = [];
  // somewhere between C3 and C5, every key a little off (the piano has not been tuned since 1987)
  const n = chord ? 3 + Math.round(s * 2) : 1 + Math.round(s * 2);
  const root = 130.8 * 2 ** (Math.floor(Math.random() * 12) / 12);
  for (let k = 0; k < n; k++) {
    const semis = chord ? [0, 4, 7, 11, 14][k] + (Math.random() < 0.5 ? 1 : 0) : Math.floor(Math.random() * 24);
    const f = root * 2 ** (semis / 12) * (1 + (Math.random() - 0.5) * 0.05);
    const at = chord ? k * 12 : k * (70 + Math.random() * 60);
    const dur = chord ? 1.3 : 0.6;
    layers.push(
      note(f, at, dur, 'triangle', 0.09 + s * 0.06),
      note(f * 1.006, at, dur * 0.8, 'sine', 0.05 + s * 0.03), // the second string, sharp: the honky-tonk beat
      note(f * 2, at, dur * 0.4, 'sine', 0.02 + s * 0.02),
    );
  }
  if (chord) layers.push(note(70, 0, 0.25, 'triangle', 0.2 + s * 0.12, 45)); // the thud of the case
  return item('Piano', layers, 0.12, 0.8);
};

/** Watermelons knocking together: hollow "tok"s. */
export const melons = (s: number): Recipe => {
  const layers: LayerIn[] = [];
  for (let k = 0; k < 2 + Math.round(s * 3); k++) {
    const f = 150 + Math.random() * 70;
    layers.push(note(f, k * (50 + Math.random() * 70), 0.13, 'sine', 0.2 + s * 0.12, f * 0.7));
  }
  return item('Sandías', layers);
};

/** Jukebox: a few bars of a wobbly cumbia riff; on a knock the needle skips (a scratch and a repeat). */
export const jukebox = (s: number, skip = false): Recipe => {
  if (skip) return item('Rocola rayada', [
    hiss(0, 0.18, 3000, 600, 3, 0.18 + s * 0.12),
    ...[0, 1, 2].map((k) => note(392, 200 + k * 120, 0.1, 'square', 0.035, 380)),
  ]);
  const riff = [392, 494, 587, 494, 440, 523, 659, 523];
  return item('Rocola', [
    ...riff.map((f, k) => note(f * (1 + Math.sin(k * 1.7) * 0.006), k * 130, 0.12, 'square', 0.03 + s * 0.015)),
    ...[98, 147, 110, 165].map((f, k) => note(f, k * 260, 0.2, 'triangle', 0.1 + s * 0.04)),
  ]);
};

/** Inflatable: a rubbery squeal (vinyl rubbing) and a little hiss of air. */
export const inflatable = (s: number): Recipe => {
  const f = 330 + Math.random() * 120;
  const layers = [note(f, 0, 0.18, 'sawtooth', 0.025 + s * 0.025, f * 1.8), note(f * 1.5, 120, 0.14, 'triangle', 0.04 + s * 0.03, f * 0.9)];
  if (s > 0.4) layers.push(hiss(50, 0.35, 5000, 7000, 1.5, 0.05 + s * 0.04));
  return item('Inflable', layers);
};

/** Gumball machine: the balls rattle in the globe; a hard knock drops one down the chute ("clonc"). */
export const gumballs = (s: number, drop = false): Recipe => {
  const layers: LayerIn[] = [];
  for (let k = 0; k < 4 + Math.round(s * 8); k++) layers.push(note(1500 + Math.random() * 1600, Math.random() * 220, 0.035, 'sine', 0.03 + Math.random() * 0.03));
  if (drop) layers.push(note(700, 150, 0.08, 'triangle', 0.08, 500), note(520, 320, 0.12, 'sine', 0.1, 420));
  return item('Chicles', layers);
};

/** Bathtub: water slapping the sides, and the rubber duck's squeak. */
export const quack = (s: number, splash = true): Recipe => {
  const layers: LayerIn[] = [];
  if (splash) layers.push(hiss(0, 0.3 + s * 0.2, 900, 400, 1.2, 0.08 + s * 0.12));
  const f = 1150 + Math.random() * 200;
  for (let k = 0; k < (s > 0.5 ? 2 : 1); k++) {
    const at = 60 + k * 160;
    layers.push(note(f, at, 0.1, 'square', 0.03 + s * 0.02, f * 0.7), note(f * 0.5, at, 0.1, 'triangle', 0.05 + s * 0.03, f * 0.4));
  }
  return item('Tina', layers);
};

/** Christmas tree: sleigh bells (a quick shower of high little bells); a bauble bouncing on the bed: "tin-tin". */
export const jingle = (s: number, drop = false): Recipe => {
  const layers: LayerIn[] = [];
  for (let k = 0; k < 6 + Math.round(s * 8); k++) {
    const f = 2600 + Math.random() * 2200;
    const at = Math.random() * 280;
    layers.push(note(f, at, 0.07, 'sine', 0.025 + s * 0.02), note(f * 1.48, at, 0.04, 'sine', 0.012));
  }
  if (drop) [180, 360, 480].forEach((d, k) => layers.push(note(2093, d, 0.12, 'triangle', 0.06 / (k + 1), 2000)));
  return item('Árbol de Navidad', layers, 0.1, 0.5);
};

/** Arcade cabinet, chiptune: insert coin on boarding, a falling "game over" on knocks, a power-up in the air, a coin
 *  "bling" on landings. */
export const arcade = (kind: ItemKind, s: number): Recipe => {
  const v = 0.035 + s * 0.02;
  if (kind === 'board') return item('Arcade', [523, 659, 784, 1047].map((f, k) => note(f, k * 70, 0.08, 'square', v)));
  if (kind === 'hit') return item('Arcade game over', [392, 330, 262, 196].map((f, k) => note(f, k * 130, 0.14, 'square', v, f * 0.94)));
  if (kind === 'air') return item('Arcade power-up', [note(300, 0, 0.4, 'square', v, 1400)]);
  return item('Arcade moneda', [988, 1319].map((f, k) => note(f, k * 80, k ? 0.3 : 0.08, 'square', v)));
};

/** Giant cactus: the clay pot's hollow "tok" on the bed; the sombrero's flap when it hops off. */
export const clay = (s: number, flap = false): Recipe => {
  const layers = [note(210 + Math.random() * 40, 0, 0.12, 'triangle', 0.16 + s * 0.12, 150), note(640, 0, 0.04, 'sine', 0.03 + s * 0.03, 480)];
  if (flap) for (let k = 0; k < 3; k++) layers.push(hiss(60 + k * 80, 0.07, 900, 1400, 1.2, 0.06));
  return item('Cactus', layers);
};

/** Motorcycle: a "mec-mec" horn on boarding and landings, a backfire pop and a rattle on knocks, a rev in the air. */
export const moto = (kind: ItemKind, s: number): Recipe => {
  if (kind === 'board' || kind === 'land') return item('Moto claxon', [0, 170].flatMap((d) => [note(415, d, 0.12, 'square', 0.05 + s * 0.02), note(523, d, 0.12, 'square', 0.035)]));
  if (kind === 'hit') return item('Moto petardeo', [
    hiss(0, 0.09, 600, 200, 0.8, 0.2 + s * 0.15),
    note(70, 0, 0.12, 'triangle', 0.18 + s * 0.1, 40),
    ...[0, 1, 2].map((k) => note(900 + Math.random() * 500, 50 + k * 50, 0.03, 'square', 0.02)),
  ]);
  return item('Moto acelerón', [note(60, 0, 0.5, 'sawtooth', 0.05 + s * 0.03, 160)]);
};

/** Claw machine: the fairground ditty on boarding, the cable's whirr and a buzzer on knocks (it slips), the win
 *  jingle on landings. */
export const claw = (kind: ItemKind, s: number): Recipe => {
  if (kind === 'board') return item('Peluches', [659, 784, 659, 523, 587, 659].map((f, k) => note(f, k * 110, 0.1, 'triangle', 0.06 + s * 0.02)));
  if (kind === 'hit') return item('Peluches se suelta', [note(220, 0, 0.6, 'sawtooth', 0.02 + s * 0.015, 330), note(110, 700, 0.3, 'square', 0.05 + s * 0.02)]);
  if (kind === 'land') return item('Peluches premio', [784, 988, 1175, 1568].map((f, k) => note(f, k * 80, 0.14, 'triangle', 0.06)));
  return item('Peluches gancho', [note(500, 0, 0.3, 'triangle', 0.05, 900)]);
};

/** Piñata: tissue paper crinkling and the clay pot's knock; a party blower in the air. */
export const paper = (s: number, blower = false): Recipe => {
  const layers: LayerIn[] = [];
  for (let k = 0; k < 3 + Math.round(s * 3); k++) layers.push(hiss(Math.random() * 250, 0.04 + Math.random() * 0.04, 3500, 5000, 2, 0.04 + s * 0.04));
  layers.push(note(180, 0, 0.08, 'triangle', 0.06 + s * 0.06, 140));
  if (blower) layers.push(note(440, 50, 0.45, 'sawtooth', 0.03, 520), note(445, 50, 0.45, 'square', 0.015, 525));
  return item('Piñata', layers);
};

/** Rolled rug: a soft, muffled fabric thump and a swish. */
export const rug = (s: number): Recipe => item('Alfombra', [note(85, 0, 0.16, 'sine', 0.2 + s * 0.15, 55), hiss(20, 0.22, 700, 1500, 0.8, 0.05 + s * 0.06)]);

/** Popcorn machine: a run of little pops. */
export const popcorn = (s: number): Recipe => {
  const layers: LayerIn[] = [];
  for (let k = 0; k < 3 + Math.round(s * 7); k++) {
    const at = Math.random() * 400;
    layers.push(hiss(at, 0.02, 1800 + Math.random() * 1500, 900, 1.5, 0.12 + Math.random() * 0.08), note(600 + Math.random() * 300, at, 0.025, 'triangle', 0.04, 300));
  }
  return item('Palomitas', layers);
};

/** Double bed: the bedsprings' creak (a wobbling squeak) and the mattress' soft thump. */
export const bedsprings = (s: number): Recipe => {
  const layers = [note(70, 0, 0.14, 'sine', 0.15 + s * 0.12, 50)];
  for (let k = 0; k < 1 + Math.round(s * 2); k++) {
    const f = 520 + Math.random() * 120;
    const at = 40 + k * 170;
    layers.push(note(f, at, 0.12, 'sawtooth', 0.012 + s * 0.012, f * 1.35), note(f * 1.35, at + 80, 0.1, 'sawtooth', 0.01 + s * 0.01, f));
  }
  return item('Cama', layers);
};

/** Marble statue: a heavy stone knock, grit grinding; the pigeon's wings when it takes off. */
export const stone = (s: number, flap = false): Recipe => {
  const layers = [note(95, 0, 0.2, 'triangle', 0.2 + s * 0.15, 60), note(1250, 0, 0.05, 'square', 0.02 + s * 0.02, 900), hiss(20, 0.18, 2500, 1200, 2, 0.04 + s * 0.05)];
  if (flap) for (let k = 0; k < 5; k++) layers.push(hiss(80 + k * 70, 0.06, 700, 1100, 1.5, 0.08));
  return item('Estatua', layers);
};
