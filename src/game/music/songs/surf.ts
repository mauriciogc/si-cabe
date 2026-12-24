// Surf de la Sierra (ours), la Sierra's station (the highway, the tunnel, the bridges): reverb guitar, tremolo
// picking, pumping eighths in the bass, a rock beat with speed, a surf organ with a customer aboard. Am F G E.
import { rep, comp, bass, type Song } from '../song.ts';

const Am = 'A3+C4+E4';
const F = 'A3+C4+F4';
const G = 'B3+D4+G4';
const E = 'B3+E4+G#4';
const LOOP = [Am, F, G, E];
const ROOTS = ['A1', 'F1', 'G1', 'E1'];
const x2 = <T>(a: T[]): T[] => [...a, ...a];
const RHYTHM = 'x-.x-.x-x-.x-.x-';
const PUMP = 'r.r.r.r.r.r.o.f.';
const BEAT = 'k.h.s.hkk.h.s.hh';
const FILL = 'k.h.s.hks.ssssss';

const RIFF = [
  'A5:4 E5:2 A5:2 C6:4 B5:2 A5:2',
  'A5:4 F5:2 A5:2 C6:6 .2',
  'G5:4 D5:2 G5:2 B5:4 A5:2 G5:2',
  'G#5:8 E5:4 B4:4',
  'A5:4 E5:2 A5:2 C6:4 B5:2 A5:2',
  'C6:4 A5:2 F5:2 A5:4 C6:4',
  'D6:4 B5:2 G5:2 E6:4 D6:2 B5:2',
  'E6:8 .8',
].join(' | ');

/** Tremolo picking: each half bar one note in sixteenths. */
const trem = (a: string, b: string): string => `${Array(8).fill(a).join(' ')} ${Array(8).fill(b).join(' ')}`;
const TREM = [trem('E5', 'C5'), trem('F5', 'A5'), trem('G5', 'B5'), trem('G#5', 'E5'), trem('A5', 'C6'), trem('C6', 'A5'), trem('B5', 'D6'), trem('E6', 'B5')].join(' | ');

export const SURF: Song = {
  id: 'surf',
  title: 'Surf de la Sierra',
  station: 'Sierra',
  bpm: 152,
  tracks: {
    guitarra: { layer: 'base', inst: { wave: 'saw', vol: 0.07, a: 0.003, d: 0.15, s: 0.55, r: 0.06, cut: 3200, vib: [6, 8], echo: 0.45 } },
    ritmo: { layer: 'drive', inst: { wave: 'pulse50', vol: 0.04, a: 0.002, d: 0.06, s: 0.3, r: 0.03, cut: 2000, pan: -0.3 } },
    organo: { layer: 'ride', inst: { wave: 'pulse25', vol: 0.03, a: 0.03, d: 0.2, s: 0.8, r: 0.1, cut: 1500, vib: [6.5, 10], pan: 0.3 } },
    bajo: { layer: 'base', inst: { wave: 'tri', vol: 0.3, a: 0.002, d: 0.08, s: 0.5, r: 0.03 } },
    bateria: { layer: 'drive', inst: { wave: 'drums', vol: 0.4 } },
  },
  sections: {
    intro: {
      bajo: bass(PUMP, ROOTS),
      bateria: ['.'.repeat(16), '.'.repeat(16), BEAT, FILL].join(' | '),
      guitarra: '.16 | .16 | .16 | .8 E5:2 G#5:2 B5:2 E6:2',
    },
    riff: {
      guitarra: RIFF,
      ritmo: comp(RHYTHM, x2(LOOP)),
      organo: comp('x---------------', x2(LOOP)),
      bajo: bass(PUMP, x2(ROOTS)),
      bateria: [rep(BEAT, 7), FILL].join(' | '),
    },
    tremolo: {
      guitarra: TREM,
      ritmo: comp(RHYTHM, x2(LOOP)),
      organo: comp('x-------x-------', x2(LOOP)),
      bajo: bass(PUMP, x2(ROOTS)),
      bateria: [rep('k.hhs.hkk.hhs.hh', 7), FILL].join(' | '),
    },
    carretera: {
      bajo: bass('r.r.r.r.r.r.r.r.', x2(ROOTS)),
      ritmo: comp('x...x...x...x...', x2(LOOP)),
      organo: comp('x---------------', x2(LOOP)),
      bateria: [rep('k...s...k.k.s...', 7), FILL].join(' | '),
    },
  },
  intro: ['intro'],
  flow: [['riff'], ['tremolo'], ['riff', 'carretera'], ['tremolo'], ['riff']],
};
