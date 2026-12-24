// El Jarabe Tapatío (traditional, public domain: the hat-dance tune), el Barrio del Lago's station, as a 16-bit
// mariachi: the trumpet takes the tune, the violins answer an octave up, the vihuela strums, the guitarrón walks.
// The fanfare and the zapateado are ours.
import { rep, up, dia, comp, bass, type Song } from '../song.ts';

const C = 'C4+E4+G4';
const G7 = 'B3+D4+F4';
const F = 'C4+F4+A4';
const STRUM = 'x.xxx.xxx.xxx.xx';
const BASS_R = 'r-..f-..r-..l-..';
const BEAT = 'k.h.s.h.k.h.s.hh';
const FILL = 'k.h.s.h.s.ssssss';

/** The hat dance: three hops up to the tonic, a turn, the same on the dominant. */
const TEMA = [
  'G4 C5:2 .1 G4 C5:2 .1 G4 C5:2 .1 E5:4',
  'D5:2 C5:2 B4:2 C5:2 D5:4 .4',
  'G4 B4:2 .1 G4 B4:2 .1 G4 B4:2 .1 D5:4',
  'E5:2 D5:2 C5:2 B4:2 C5:4 .4',
  'G4 C5:2 .1 G4 C5:2 .1 G4 C5:2 .1 E5:4',
  'F5:2 E5:2 D5:2 E5:2 F5:4 .4',
  'E5:2 D5:2 C5:2 D5:2 E5:2 D5:2 C5:2 B4:2',
  'C5:4 G4:4 C5:4 .4',
].join(' | ');
const CH_TEMA = [C, G7, G7, C, C, F, `${C}/${G7}`, C];
const BS_TEMA = ['C3', 'G2', 'G2', 'C3', 'C3', 'F2', 'C3/G2', 'C3'];

/** The fanfare (ours). */
const FANFARE = [
  'C5:2 C5 C5 E5:2 G5:2 C6:6 .2',
  'B5:2 B5 B5 G5:2 D5:2 G5:6 .2',
  'C6 B5 A5 G5 F5 E5 D5 C5 B4:2 D5:2 G5:4',
  'C6:4 .4 G5:2 G5:2 C6:4',
].join(' | ');
const CH_FANFARE = [C, G7, `${F}/${G7}`, `${C}/${G7}`];
const BS_FANFARE = ['C3', 'G2', 'F2/G2', 'C3/G2'];

/** The zapateado: fast runs over the stamping (ours). */
const ZAPATEADO = [
  'C5 E5 G5 E5 C5 E5 G5 E5 C5 E5 G5 C6 B5 A5 G5:2',
  'B4 D5 F5 D5 B4 D5 F5 D5 B4 D5 F5 B5 A5 G5 F5:2',
  'C5 E5 G5 E5 C5 E5 G5 E5 C5 E5 G5 C6 D6 C6 B5:2',
  'C6:2 G5:2 E5:2 G5:2 C6:4 .4',
  'A5 G5 F5 E5 F5 G5 A5 C6 B5 A5 G5 F5 E5 D5 C5:2',
  'D5 E5 F5 G5 A5 B5 C6 D6 B5:4 G5:4',
  'E5:2 G5:2 C6:2 G5:2 F5:2 A5:2 B5:2 D6:2',
  'C6:4 .2 C5:2 C5:4 .4',
].join(' | ');
const CH_ZAP = [C, G7, C, C, F, G7, `${C}/${G7}`, C];
const BS_ZAP = ['C3', 'G2', 'C3', 'C3', 'F2', 'G2', 'C3/G2', 'C3'];

export const JARABE: Song = {
  id: 'jarabe',
  title: 'El Jarabe Tapatío',
  station: 'Barrio del Lago',
  bpm: 132,
  tracks: {
    trompeta: { layer: 'base', inst: { wave: 'saw', vol: 0.09, a: 0.02, d: 0.1, s: 0.8, r: 0.06, cut: 2600, vib: [5.5, 10], echo: 0.2 } },
    trompeta2: { layer: 'ride', inst: { wave: 'saw', vol: 0.05, a: 0.02, d: 0.1, s: 0.8, r: 0.06, cut: 2000, pan: 0.35 } },
    violines: { layer: 'drive', inst: { wave: 'pulse25', vol: 0.07, a: 0.03, d: 0.2, s: 0.7, r: 0.1, vib: [6, 16], pan: -0.35, echo: 0.3 } },
    vihuela: { layer: 'base', inst: { wave: 'pulse50', vol: 0.045, a: 0.002, d: 0.05, s: 0.1, r: 0.03, cut: 2800, pan: 0.2 } },
    guitarron: { layer: 'base', inst: { wave: 'tri', vol: 0.34, a: 0.003, d: 0.15, s: 0.6, r: 0.05 } },
    zapateo: { layer: 'drive', inst: { wave: 'drums', vol: 0.36 } },
  },
  sections: {
    intro: {
      trompeta: FANFARE,
      trompeta2: dia(FANFARE, -2),
      vihuela: comp(STRUM, CH_FANFARE),
      guitarron: bass(BASS_R, BS_FANFARE),
      zapateo: ['.'.repeat(16), '.'.repeat(16), 'k...s...k...s...', 'k.s.k.s.ssssssss'].join(' | '),
    },
    tema: {
      trompeta: TEMA,
      trompeta2: dia(TEMA, -2),
      violines: rep('.16', 4) + ' | ' + up(TEMA, 12).split(' | ').slice(4).join(' | '),
      vihuela: comp(STRUM, CH_TEMA),
      guitarron: bass(BASS_R, BS_TEMA),
      zapateo: rep(BEAT, 8),
    },
    tema_violin: {
      violines: up(TEMA, 12),
      trompeta2: dia(TEMA, -2),
      vihuela: comp(STRUM, CH_TEMA),
      guitarron: bass('r-.rf-..r-.rl-.o', BS_TEMA),
      zapateo: [rep(BEAT, 7), FILL].join(' | '),
    },
    zapateado: {
      trompeta: ZAPATEADO,
      violines: dia(ZAPATEADO, -2),
      vihuela: comp(STRUM, CH_ZAP),
      guitarron: bass('r.r.f.f.r.r.l.l.', BS_ZAP),
      zapateo: [rep('ksksksskksksksss', 7), FILL].join(' | '),
    },
  },
  intro: ['intro'],
  flow: [['tema'], ['tema_violin', 'tema'], ['zapateado'], ['tema'], ['zapateado', 'tema_violin']],
};
