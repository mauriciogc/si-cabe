// Ola Grande (ours), Modo Arcade's last stretch, the final 15 s (user 2026-12-24: "ufff"; asked for as "one more
// like Surf de la Sierra, it's movida and it motivates"): faster surf-punk. 15 s ≈ 10 bars: the game should start it
// straight on the chorus a tone up (queue 'coro_sube'), not the intro. Galloping bass and drums, a reverb guitar riff, a sing-along chorus, tremolo dives,
// and the last chorus a whole tone up. Riff Em C D B, chorus G D Em C.
import { rep, up, comp, bass, type Song } from '../song.ts';

const Em = 'B3+E4+G4';
const C = 'C4+E4+G4';
const D = 'A3+D4+F#4';
const B = 'B3+D#4+F#4';
const G = 'B3+D4+G4';
const RIFF_CH = [Em, C, D, B, Em, C, D, B];
const RIFF_BS = ['E1', 'C2', 'D2', 'B1', 'E1', 'C2', 'D2', 'B1'];
const CORO_CH = [G, D, Em, C, G, D, Em, `${C}/${B}`];
const CORO_BS = ['G1', 'D2', 'E1', 'C2', 'G1', 'D2', 'E1', 'C2/B1'];
const MUTE = 'x.xxx.xxx.xxx.xx';
const GALLOP = 'r.rrr.rrr.rrf.ff';
const BEAT = 'k.kks.kkk.kks.kk';
const OPEN = 'q.hhx.hhq.hhx.hh';
const FILL = 'k.kks.kks.ssssss';

const RIFF = [
  'E5:2 G5:2 B5:2 E6:2 D6:2 B5:2 G5:2 B5:2',
  'C6:4 B5:2 G5:2 E5:4 G5:4',
  'D6:2 A5:2 F#5:2 A5:2 D6:4 E6:2 F#6:2',
  'D#6:8 B5:4 F#5:4',
  'E5:2 G5:2 B5:2 E6:2 D6:2 B5:2 G5:2 B5:2',
  'G5:2 C6:2 E6:2 C6:2 G6:4 E6:4',
  'F#6:2 E6:2 D6:2 A5:2 F#5:2 A5:2 D6:2 F#6:2',
  'B5:8 .4 B4:2 D#5:2',
].join(' | ');

const CORO = [
  'B5:6 A5:2 G5:4 D5:4',
  'A5:6 G5:2 F#5:4 D5:4',
  'G5:4 B5:4 E6:6 D6:2',
  'C6:8 B5:4 G5:4',
  'B5:6 A5:2 G5:4 B5:4',
  'D6:6 C6:2 A5:4 F#5:4',
  'E6:4 D6:4 B5:4 G5:4',
  'C6:8 B5:8',
].join(' | ');

/** Tremolo, one note a half bar; and dives: a chromatic run down. */
const trem = (a: string, b: string): string => `${Array(8).fill(a).join(' ')} ${Array(8).fill(b).join(' ')}`;
const PICADA = [
  trem('B5', 'G5'),
  'E6 D#6 D6 C#6 C6 B5 A#5 A5 G#5 G5 F#5 F5 E5:4',
  trem('A5', 'F#5'),
  'F#6 F6 E6 D#6 D6 C#6 C6 B5 A#5 A5 G#5 G5 F#5:4',
  trem('E6', 'B5'),
  trem('E6', 'G6'),
  trem('F#6', 'D6'),
  'D#6:4 F#6:4 B6:8',
].join(' | ');

export const OLA: Song = {
  id: 'ola',
  title: 'Ola Grande',
  station: 'Recta final',
  bpm: 168,
  tracks: {
    guitarra: { layer: 'base', inst: { wave: 'saw', vol: 0.07, a: 0.003, d: 0.12, s: 0.6, r: 0.05, cut: 3400, vib: [6.5, 9], echo: 0.45 } },
    ritmo: { layer: 'drive', inst: { wave: 'pulse50', vol: 0.04, a: 0.002, d: 0.05, s: 0.25, r: 0.03, cut: 1900, pan: -0.3 } },
    organo: { layer: 'ride', inst: { wave: 'pulse25', vol: 0.03, a: 0.02, d: 0.2, s: 0.8, r: 0.1, cut: 1600, vib: [6.5, 10], pan: 0.3 } },
    bajo: { layer: 'base', inst: { wave: 'tri', vol: 0.3, a: 0.002, d: 0.07, s: 0.5, r: 0.03 } },
    bateria: { layer: 'drive', inst: { wave: 'drums', vol: 0.42 } },
  },
  sections: {
    intro: {
      guitarra: '.16 | .16 | .16 | .8 B4:2 D#5:2 F#5:2 B5:2',
      bajo: rep('.16', 2) + ' | ' + bass(GALLOP, ['E1', 'B1']),
      bateria: ['k...k...k...k...', 'k.k.k.k.k.k.k.k.', BEAT, FILL].join(' | '),
    },
    riff: {
      guitarra: RIFF,
      ritmo: comp(MUTE, RIFF_CH),
      organo: comp('x---------------', RIFF_CH),
      bajo: bass(GALLOP, RIFF_BS),
      bateria: [rep(BEAT, 7), FILL].join(' | '),
    },
    coro: {
      guitarra: CORO,
      ritmo: comp('x-.xx-.xx-.xx-.x', CORO_CH),
      organo: comp('x-------x-------', CORO_CH),
      bajo: bass('r.r.r.r.r.r.o.f.', CORO_BS),
      bateria: [rep(OPEN, 7), FILL].join(' | '),
    },
    picada: {
      guitarra: PICADA,
      ritmo: comp(MUTE, RIFF_CH),
      organo: comp('x---------------', RIFF_CH),
      bajo: bass(GALLOP, RIFF_BS),
      bateria: [rep(BEAT, 6), 'k.k.s.s.k.k.s.s.', FILL].join(' | '),
    },
    coro_sube: {
      guitarra: up(CORO, 2),
      ritmo: up(comp('x-.xx-.xx-.xx-.x', CORO_CH), 2),
      organo: up(comp('x-------x-------', CORO_CH), 2),
      bajo: up(bass('r.r.r.r.r.r.o.f.', CORO_BS), 2),
      bateria: [rep(OPEN, 7), FILL].join(' | '),
    },
  },
  intro: ['intro'],
  flow: [['riff'], ['coro'], ['picada', 'riff'], ['coro_sube'], ['riff'], ['coro', 'picada']],
};
