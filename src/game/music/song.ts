// Song format for the radio (user 2026-12-24: 16-bit-style arrangements of well-known public-domain tunes, one per
// zone). A song is plain TS: tracks (an instrument + a layer) and sections, each section one text line per track.
//   notes   "C5" "F#4" "Bb3", a chord "C4+E4+G4", ":n" = length in steps (16 steps a bar), "." / ".n" = rest
//   drums   one character a step: k kick, s snare, h hat, o open hat, x kick + snare, q kick + open hat, . nothing
//   "|"     bar line: every bar must add up to 16 steps (checked, errors shown in the jukebox)
// Layers: base always plays; drive follows the van's speed (stopped = bass and chords only); ride = a customer aboard.

export type Wave = 'pulse12' | 'pulse25' | 'pulse50' | 'tri' | 'saw' | 'drums';
export type Layer = 'base' | 'drive' | 'ride';

export interface Inst {
  wave: Wave;
  vol: number;
  /** envelope, seconds (s = sustain level 0..1) */
  a?: number;
  d?: number;
  s?: number;
  r?: number;
  /** vibrato [Hz, cents] */
  vib?: [number, number];
  /** lowpass Hz */
  cut?: number;
  pan?: number;
  /** echo send 0..1 (the SNES-style delay) */
  echo?: number;
}

export interface Track {
  inst: Inst;
  layer: Layer;
}

export interface Song {
  id: string;
  title: string;
  /** the zone / radio station name shown in game */
  station: string;
  bpm: number;
  /** delay of every odd step, as a fraction of a step */
  swing?: number;
  tracks: Record<string, Track>;
  sections: Record<string, Record<string, string>>;
  /** played once at the start, in order */
  intro: string[];
  /** then each slot picks one of its sections at random, looping */
  flow: string[][];
}

/** One note (or chord, or drum hit) at a step. Drums: notes = drum codes (DRUM). */
export interface Ev {
  step: number;
  notes: number[];
  dur: number;
}

export interface Part {
  name: string;
  steps: number;
  tracks: Record<string, Ev[]>;
}

export const BAR = 16;
export const DRUM: Record<string, number[]> = { k: [0], s: [1], h: [2], o: [3], x: [0, 1], q: [0, 3] };

const NOTE = /^([A-G])([#b]?)(-?\d)$/;
const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function midi(name: string): number {
  const m = NOTE.exec(name);
  if (!m) throw new Error(`nota "${name}"`);
  return 12 * (Number(m[3]) + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function noteName(n: number): string {
  return NAMES[n % 12] + (Math.floor(n / 12) - 1);
}

/** Parses one track line of a section; errors get the bar number. */
function parseLine(src: string, drums: boolean, where: string, errors: string[]): { evs: Ev[]; steps: number } {
  const evs: Ev[] = [];
  let step = 0;
  src.split('|').forEach((bar, bi) => {
    const start = step;
    if (drums) {
      for (const ch of bar.replace(/\s+/g, '')) {
        if (ch !== '.') {
          if (!(ch in DRUM)) errors.push(`${where} compás ${bi + 1}: golpe "${ch}"`);
          else evs.push({ step, notes: DRUM[ch], dur: 1 });
        }
        step++;
      }
    } else {
      for (const tok of bar.trim().split(/\s+/)) {
        if (!tok) continue;
        const [head, len] = tok.split(':');
        const dur = len ? Number(len) : head.startsWith('.') && head.length > 1 ? Number(head.slice(1)) : 1;
        if (!(dur > 0)) {
          errors.push(`${where} compás ${bi + 1}: largo "${tok}"`);
          continue;
        }
        if (!head.startsWith('.')) {
          try {
            evs.push({ step, notes: head.split('+').map(midi), dur });
          } catch (e) {
            errors.push(`${where} compás ${bi + 1}: ${(e as Error).message}`);
          }
        }
        step += dur;
      }
    }
    if (step - start !== BAR) errors.push(`${where} compás ${bi + 1}: ${step - start} pasos (deben ser ${BAR})`);
  });
  return { evs, steps: step };
}

/** Every section ready to play, and what's wrong in the text. */
export function compile(song: Song): { parts: Record<string, Part>; errors: string[] } {
  const errors: string[] = [];
  const parts: Record<string, Part> = {};
  for (const [name, lines] of Object.entries(song.sections)) {
    const part: Part = { name, steps: 0, tracks: {} };
    for (const [track, line] of Object.entries(lines)) {
      const t = song.tracks[track];
      if (!t) {
        errors.push(`${name}: no hay pista "${track}"`);
        continue;
      }
      const { evs, steps } = parseLine(line, t.inst.wave === 'drums', `${name}/${track}`, errors);
      if (part.steps && steps !== part.steps) errors.push(`${name}/${track}: ${steps / BAR} compases, las demás ${part.steps / BAR}`);
      part.steps = Math.max(part.steps, steps);
      part.tracks[track] = evs;
    }
    parts[name] = part;
  }
  for (const n of [...song.intro, ...song.flow.flat()]) if (!parts[n]) errors.push(`orden: no hay sección "${n}"`);
  return { parts, errors };
}

// ---- helpers for writing songs ----

/** The same bar n times. */
export function rep(bar: string, n: number): string {
  return Array(n).fill(bar).join(' | ');
}

/** A line moved by semitones (notes only; rests and bar lines kept). */
export function up(line: string, semis: number): string {
  return line.replace(/[A-G][#b]?-?\d/g, (n) => noteName(midi(n) + semis));
}

/** Chords on a rhythm, bar by bar. rhythm: 16 characters, x = hit, - = hold the hit, . = rest; each bar's entry
 *  is a chord ("C4+E4+G4"), or two ("A/B") with the second from step 8. */
export function comp(rhythm: string, bars: string[]): string {
  return bars.map((b) => hits(rhythm, b.split('/'), (c) => c)).join(' | ');
}

/** A bass line: rhythm characters r root, f fifth above, l fifth below, o octave, - hold, . rest; each bar's
 *  entry a root note ("C2"), or two ("C2/G2") with the second from step 8. */
export function bass(rhythm: string, bars: string[]): string {
  return bars.map((b) => hits(rhythm, b.split('/'), (root, ch) => noteName(midi(root) + (ch === 'f' ? 7 : ch === 'l' ? -5 : ch === 'o' ? 12 : 0)))).join(' | ');
}

function hits(rhythm: string, chords: string[], pick: (chord: string, ch: string) => string): string {
  const r = rhythm.replace(/\s+/g, '');
  if (r.length !== BAR) throw new Error(`ritmo "${rhythm}": ${r.length} pasos`);
  const out: string[] = [];
  for (let i = 0; i < BAR; ) {
    const ch = r[i];
    let n = 1;
    while (i + n < BAR && r[i + n] === '-') n++;
    out.push(ch === '.' || ch === '-' ? `.${n}` : `${pick(chords[i >= 8 && chords[1] ? 1 : 0], ch)}:${n}`);
    i += n;
  }
  return out.join(' ');
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** A line moved by scale degrees (−2 = a third below), in the major scale on `key` (0 = C major, the same notes as A minor).
 *  Sharps and flats outside the scale keep their step. */
export function dia(line: string, degrees: number, key = 0): string {
  return line.replace(/[A-G][#b]?-?\d/g, (name) => {
    const n = midi(name) - key;
    const oct = Math.floor(n / 12);
    const pc = n - oct * 12;
    let deg = MAJOR.indexOf(pc);
    const off = deg < 0 ? 1 : 0;
    if (deg < 0) deg = MAJOR.indexOf(pc - 1);
    const d = deg + degrees;
    const o = oct + Math.floor(d / 7);
    return noteName(key + o * 12 + MAJOR[((d % 7) + 7) % 7] + off);
  });
}
