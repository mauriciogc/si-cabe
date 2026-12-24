// Mambo del Centro (ours), el Centro's station: a 16-bit salsa. Piano montuno, the bass's tumbao, a 3-2 clave,
// brass punches, a sung coro and a charanga flute an octave up with a customer aboard. Two-bar loop: Dm7 G7 | C.
import { rep, up, comp, bass, type Song } from '../song.ts';

const Dm7 = 'D4+F4+A4+C5';
const G7 = 'B3+D4+F4+G4';
const C = 'C4+E4+G4';
const Am = 'A3+C4+E4';
const MONTUNO = 'x.xx.x.x.xx.x.xx';
const TUMBAO = 'r.....f.....r---';
const CLAVE = 'E6:1 .2 E6:1 .2 E6:1 .9 | .4 E6:1 .3 E6:1 .7';
const BEAT = 'k.hh.sh.k.hh.sh.';
const FILL = 'k.hh.sh.s.ss.sss';
const LOOP = [`${Dm7}/${G7}`, C];
const ROOTS = ['D2/G2', 'C2'];
const x4 = <T>(a: T[]): T[] => [...a, ...a, ...a, ...a];
const LOOP8 = x4(LOOP);
const ROOTS8 = x4(ROOTS);

const RIFF = 'F5+A5:2 .1 F5+A5 .2 G5+B5:2 .2 F5+A5 G5+B5 .4 | E5+G5:4 .2 E5+G5 .1 C5+E5:2 G5+C6:6';
const RIFF2 = 'A5+C6:2 .1 A5+C6 .2 B5+D6:2 .2 A5+C6 B5+D6 .4 | G5+C6:4 .2 E5+G5 .1 G5+C6:2 C6+E6:6';
const PUNCH = rep('.16', 1) + ' | .12 G5+C6:2 G5+C6:2';

const CORO = [
  'A4:2 C5:2 D5:2 F5:2 E5:2 D5:2 C5:4',
  'E5:6 D5:2 C5:4 .4',
  'A4:2 C5:2 D5:2 F5:2 G5:2 F5:2 D5:2 B4:2',
  'C5:8 .4 G4:2 A4:2',
  'A4:2 C5:2 D5:2 F5:2 E5:2 D5:2 C5:4',
  'E5:6 D5:2 C5:4 .4',
  'A5:2 G5:2 F5:2 D5:2 E5:2 D5:2 B4:2 G4:2',
  'C5:12 .4',
].join(' | ');

export const MAMBO: Song = {
  id: 'mambo',
  title: 'Mambo del Centro',
  station: 'Centro',
  bpm: 104,
  swing: 0.06,
  tracks: {
    voz: { layer: 'base', inst: { wave: 'pulse25', vol: 0.13, a: 0.008, d: 0.12, s: 0.65, r: 0.08, vib: [5.5, 12], echo: 0.2 } },
    metales: { layer: 'drive', inst: { wave: 'saw', vol: 0.06, a: 0.01, d: 0.12, s: 0.6, r: 0.05, cut: 3000, echo: 0.15 } },
    flauta: { layer: 'ride', inst: { wave: 'tri', vol: 0.12, a: 0.02, d: 0.1, s: 0.7, r: 0.08, vib: [5, 10], pan: 0.3, echo: 0.3 } },
    piano: { layer: 'base', inst: { wave: 'pulse25', vol: 0.04, a: 0.002, d: 0.08, s: 0.15, r: 0.05, cut: 3200, pan: -0.25 } },
    bajo: { layer: 'base', inst: { wave: 'tri', vol: 0.34, a: 0.003, d: 0.2, s: 0.6, r: 0.05 } },
    clave: { layer: 'base', inst: { wave: 'tri', vol: 0.05, a: 0.001, d: 0.03, s: 0, r: 0.02, pan: 0.2 } },
    tumbas: { layer: 'drive', inst: { wave: 'drums', vol: 0.32 } },
  },
  sections: {
    intro: {
      piano: comp(MONTUNO, [...LOOP, ...LOOP]),
      bajo: rep('.16', 2) + ' | ' + bass(TUMBAO, ROOTS),
      clave: rep(CLAVE, 2),
      tumbas: rep('.'.repeat(16), 3) + ' | k.s.k.s.s.ssssss',
      metales: rep('.16', 3) + ' | .8 G5+C6:2 G5+C6:2 B5+D6:4',
    },
    montuno: {
      piano: comp(MONTUNO, LOOP8),
      bajo: bass(TUMBAO, ROOTS8),
      clave: rep(CLAVE, 4),
      tumbas: rep(BEAT, 8),
      metales: rep(RIFF, 3) + ' | ' + RIFF2,
    },
    coro: {
      voz: CORO,
      flauta: up(CORO, 12),
      piano: comp(MONTUNO, LOOP8),
      bajo: bass(TUMBAO, ROOTS8),
      clave: rep(CLAVE, 4),
      tumbas: [rep(BEAT, 7), FILL].join(' | '),
      metales: rep(PUNCH, 4),
    },
    mambo: {
      metales: [RIFF, RIFF2, RIFF, RIFF2].join(' | '),
      flauta: up(CORO, 12),
      piano: comp('x.x.xx.xx.x.xx.x', LOOP8),
      bajo: bass(TUMBAO, ROOTS8),
      clave: rep(CLAVE, 4),
      tumbas: [rep('k.hhksh.k.hhkshh', 7), FILL].join(' | '),
    },
    descarga: {
      piano: comp(MONTUNO, x4([Am, `${Dm7}/${G7}`])),
      bajo: bass(TUMBAO, x4(['A1', 'D2/G2'])),
      clave: rep(CLAVE, 4),
      tumbas: rep('..hh.sh...hh.shh', 7) + ' | ' + FILL,
    },
  },
  intro: ['intro'],
  flow: [['montuno'], ['coro'], ['mambo', 'coro'], ['descarga', 'montuno'], ['coro'], ['mambo']],
};
