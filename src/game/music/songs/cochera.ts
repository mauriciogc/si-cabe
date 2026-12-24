// La Cochera (ours), the menus' and Mi cochera's tune: slow and warm, an electric piano, a soft melody, a lazy beat.
import { rep, up, dia, comp, bass, type Song } from '../song.ts';

const Fmaj7 = 'F3+A3+C4+E4';
const Em7 = 'E3+G3+B3+D4';
const Dm7 = 'D3+F3+A3+C4';
const Cmaj7 = 'C3+E3+G3+B3';
const LOOP = [Fmaj7, Em7, Dm7, Cmaj7];
const ROOTS = ['F1', 'E1', 'D1', 'C1'];
const x2 = <T>(a: T[]): T[] => [...a, ...a];
const EP = 'x---..x-...x--..';
const LAZY = 'r---...r..f-....';
const BEAT = 'k...s..kk.k.s...';

const THEME = [
  'A5:4 G5:2 E5:2 C5:8',
  'B4:4 D5:4 G5:8',
  'F5:4 E5:2 D5:2 A4:8',
  'E5:12 .4',
  'A5:4 G5:2 E5:2 C6:8',
  'B5:4 G5:2 E5:2 D5:8',
  'C5:4 D5:2 F5:2 A5:4 G5:4',
  'E5:16',
].join(' | ');

export const COCHERA: Song = {
  id: 'cochera',
  title: 'La Cochera',
  station: 'Cochera',
  bpm: 88,
  swing: 0.15,
  tracks: {
    melodia: { layer: 'base', inst: { wave: 'tri', vol: 0.14, a: 0.02, d: 0.25, s: 0.6, r: 0.15, vib: [4.5, 10], echo: 0.4 } },
    campana: { layer: 'ride', inst: { wave: 'pulse12', vol: 0.04, a: 0.002, d: 0.3, s: 0.05, r: 0.2, cut: 3000, pan: 0.3, echo: 0.45 } },
    piano: { layer: 'base', inst: { wave: 'pulse50', vol: 0.045, a: 0.01, d: 0.4, s: 0.4, r: 0.15, cut: 1200, vib: [3, 6] } },
    bajo: { layer: 'base', inst: { wave: 'tri', vol: 0.3, a: 0.01, d: 0.3, s: 0.6, r: 0.1 } },
    bateria: { layer: 'drive', inst: { wave: 'drums', vol: 0.2 } },
  },
  sections: {
    intro: {
      piano: comp(EP, LOOP),
      bajo: '.16 | .16 | ' + bass(LAZY, ROOTS.slice(2)),
    },
    tema: {
      melodia: THEME,
      campana: dia(up(THEME, 12), -2),
      piano: comp(EP, x2(LOOP)),
      bajo: bass(LAZY, x2(ROOTS)),
      bateria: rep(BEAT, 8),
    },
    vamp: {
      campana: up(THEME, 12),
      piano: comp('x---..x-..x-x-..', x2(LOOP)),
      bajo: bass(LAZY, x2(ROOTS)),
      bateria: rep('k...s..kk.k.s.hh', 8),
    },
  },
  intro: ['intro'],
  flow: [['tema'], ['vamp', 'tema'], ['tema']],
};
