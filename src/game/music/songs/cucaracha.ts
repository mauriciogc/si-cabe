// La Cucaracha (traditional, public domain), el Pueblo's station, as a norteño polka: the accordion sings the
// melody, the bajo sexto goes oom-pah, a snare on the off-beats. The accordion's runs (adorno) are ours.
import { rep, up, dia, comp, bass, type Song } from '../song.ts';

const C = 'C4+E4+G4';
const G7 = 'B3+D4+F4';
const F = 'C4+F4+A4';
const OOMPAH = '..x...x...x...x.';
const BASS_R = 'r-..f-..r-..f-..';
const BEAT = 'k.s.k.s.k.s.k.s.';
const FILL = 'k.s.k.s.s.ssssss';

const CH_VERSE = [C, C, C, G7, G7, G7, `${G7}/${C}`, C];
const BS_VERSE = ['C3', 'C3', 'C3', 'G2', 'G2', 'G2', 'G2/C3', 'C3'];

/** "La cucaracha, la cucaracha, ya no puede caminar, porque no tiene, porque le falta, las dos patitas de atrás" */
const VERSE = [
  '.10 G4:2 G4:2 G4:2',
  'C5:4 E5:6 G4:2 G4:2 G4:2',
  'C5:4 E5:6 .2 C5:2 C5:2',
  'B4:2 B4:2 A4:2 A4:2 G4:2 G4:2 G4:2 G4:2',
  'B4:4 D5:6 G4:2 G4:2 G4:2',
  'B4:4 D5:6 .2 E5:2 E5:2',
  'D5:2 D5:2 C5:2 C5:2 B4:2 B4:2 C5:4',
  'G4:2 E4:2 C4:4 .8',
].join(' | ');

/** The accordion's run between verses (ours). */
const ADORNO = [
  'E5 G5 E5 C5 E5 G5 C6:2 B5 A5 G5 F5 E5:4',
  'D5 F5 D5 B4 D5 F5 B5:2 A5 G5 F5 E5 D5:4',
  'E5 G5 E5 C5 E5 G5 C6:2 D6 C6 B5 A5 G5:4',
  'F5:2 E5:2 D5:2 B4:2 C5:4 .4',
  'G5:2 G5 A5 G5:2 E5:2 C5:2 E5:2 G5:4',
  'F5:2 F5 G5 F5:2 D5:2 B4:2 D5:2 F5:4',
  'E5 D5 E5 F5 G5:2 E5:2 F5 E5 F5 G5 A5:2 B5:2',
  'C6:4 G5:2 E5:2 C5:4 .4',
].join(' | ');

const CH_ADORNO = [C, G7, C, `${G7}/${C}`, C, G7, `${C}/${F}`, `${G7}/${C}`];
const BS_ADORNO = ['C3', 'G2', 'C3', 'G2/C3', 'C3', 'G2', 'C3/F2', 'G2/C3'];

export const CUCARACHA: Song = {
  id: 'cucaracha',
  title: 'La Cucaracha',
  station: 'Pueblo',
  bpm: 116,
  tracks: {
    acordeon: { layer: 'base', inst: { wave: 'pulse25', vol: 0.13, a: 0.01, d: 0.1, s: 0.75, r: 0.06, vib: [6.5, 18], echo: 0.15 } },
    segunda: { layer: 'ride', inst: { wave: 'pulse12', vol: 0.06, a: 0.01, d: 0.1, s: 0.7, r: 0.06, vib: [6.5, 18], pan: 0.3 } },
    sexto: { layer: 'base', inst: { wave: 'pulse50', vol: 0.05, a: 0.002, d: 0.07, s: 0.15, r: 0.04, cut: 2200, pan: -0.3 } },
    bajo: { layer: 'base', inst: { wave: 'tri', vol: 0.32, a: 0.003, d: 0.12, s: 0.6, r: 0.04 } },
    tarola: { layer: 'drive', inst: { wave: 'drums', vol: 0.38 } },
  },
  sections: {
    intro: {
      acordeon: ADORNO.split(' | ').slice(4).join(' | '),
      sexto: comp(OOMPAH, CH_ADORNO.slice(4)),
      bajo: bass(BASS_R, BS_ADORNO.slice(4)),
      tarola: [rep('.'.repeat(16), 2), BEAT, FILL].join(' | '),
    },
    verso: {
      acordeon: VERSE,
      segunda: dia(VERSE, -2),
      sexto: comp(OOMPAH, CH_VERSE),
      bajo: bass(BASS_R, BS_VERSE),
      tarola: rep(BEAT, 8),
    },
    verso_alto: {
      acordeon: up(VERSE, 12),
      segunda: dia(up(VERSE, 12), -2),
      sexto: comp(OOMPAH, CH_VERSE),
      bajo: bass('r-.rf-..r-.rf-.o', BS_VERSE),
      tarola: [rep(BEAT, 7), FILL].join(' | '),
    },
    adorno: {
      acordeon: ADORNO,
      segunda: dia(ADORNO, -2),
      sexto: comp(OOMPAH, CH_ADORNO),
      bajo: bass(BASS_R, BS_ADORNO),
      tarola: [rep(BEAT, 7), FILL].join(' | '),
    },
  },
  intro: ['intro'],
  flow: [['verso'], ['verso', 'verso_alto'], ['adorno'], ['verso_alto', 'verso'], ['adorno']],
};
