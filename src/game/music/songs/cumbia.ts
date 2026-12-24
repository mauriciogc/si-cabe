// Cumbia del Mirador (ours), el Mirador's station (user 2026-12-24: the bolero sounded like a funeral, "movidonas"):
// a sonidero cumbia. The organ sings, the güiro scrapes, the keyboard chops the off-beats, the bass hops 1 · 3,
// a big echo. Am Dm G C | F Dm E Am.
import { rep, up, dia, comp, bass, type Song } from '../song.ts';

const Am = 'A3+C4+E4';
const Dm = 'A3+D4+F4';
const G = 'B3+D4+G4';
const C = 'C4+E4+G4';
const F = 'A3+C4+F4';
const E = 'B3+E4+G#4';
const CH = [Am, Dm, G, C, F, Dm, E, Am];
const BS = ['A1', 'D2', 'G1', 'C2', 'F1', 'D2', 'E1', 'A1'];
const CHOP = '..x...x...x...x.';
const HOP = 'r-.fr-..f-.rf-..';
const GUIRO = 'k.hhs.hhk.hhs.hh';
const GUIRO_FULL = 'k.hhx.hhk.hhx.hk';
const FILL = 'k.hhs.hhs.sss.ss';

const TEMA = [
  'A4:2 C5:2 E5:2 A5:2 G5:2 E5:2 C5:2 E5:2',
  'F5:4 D5:2 F5:2 A5:4 G5:2 F5:2',
  'G5:2 D5:2 B4:2 D5:2 G5:2 A5:2 B5:4',
  'C6:4 B5:2 A5:2 G5:4 E5:4',
  'A5:2 F5:2 C5:2 F5:2 A5:2 C6:2 A5:2 F5:2',
  'D5:2 F5:2 A5:2 D6:2 C6:2 A5:2 F5:4',
  'G#5:4 B5:2 G#5:2 E5:4 D5:2 B4:2',
  'A4:4 E5:2 A5:2 .8',
].join(' | ');

/** Call and answer: a short phrase, the keyboard answers. */
const PREGON = [
  'E5:2 E5:2 E5:2 C5:2 E5:4 .4',
  '.8 F5:2 E5:2 D5:4',
  'D5:2 D5:2 D5:2 B4:2 D5:4 .4',
  '.8 E5:2 D5:2 C5:4',
  'C5:2 C5:2 C5:2 A4:2 C5:4 .4',
  '.8 D5:2 C5:2 A4:4',
  'B4:2 B4:2 B4:2 G#4:2 B4:2 D5:2 E5:4',
  'A4:8 .8',
].join(' | ');
const RESPUESTA = [
  '.12 C6:2 A5:2',
  'F5 A5 C6 A5 D6:4 .8',
  '.12 B5:2 G5:2',
  'C6 E6 C6 G5 E6:4 .8',
  '.12 A5:2 F5:2',
  'D5 F5 A5 F5 D6:4 .8',
  '.12 B5:2 G#5:2',
  'A5 C6 E6 C6 A6:4 .8',
].join(' | ');

/** The organ goes wild (ours). */
const SOLO = [
  'A5 G5 E5 C5 A4 C5 E5 G5 A5 C6 A5 G5 E5:4',
  'F5 E5 D5 A4 D5 F5 A5 D6 C6 A5 F5 D5 F5:4',
  'G5 F5 D5 B4 G4 B4 D5 F5 G5 B5 D6 B5 G5:4',
  'C6:2 E6:2 C6:2 G5:2 E6:4 D6:2 C6:2',
  'A5 C6 F5 A5 C5 F5 A5 C6 F6:4 E6:2 C6:2',
  'D6 C6 A5 F5 D5 F5 A5 D6 F6:4 D6:4',
  'E6:2 D6:2 B5:2 G#5:2 E5:2 G#5:2 B5:2 D6:2',
  'C6:2 B5:2 A5:4 E5:2 A5:2 .4',
].join(' | ');

export const CUMBIA: Song = {
  id: 'cumbia',
  title: 'Cumbia del Mirador',
  station: 'Mirador',
  bpm: 96,
  tracks: {
    organo: { layer: 'base', inst: { wave: 'pulse25', vol: 0.12, a: 0.005, d: 0.12, s: 0.7, r: 0.06, vib: [6, 14], echo: 0.4 } },
    segunda: { layer: 'ride', inst: { wave: 'pulse12', vol: 0.06, a: 0.005, d: 0.12, s: 0.7, r: 0.06, vib: [6, 14], pan: 0.3, echo: 0.3 } },
    teclado: { layer: 'base', inst: { wave: 'pulse50', vol: 0.05, a: 0.002, d: 0.05, s: 0.1, r: 0.03, cut: 2600, pan: -0.3 } },
    bajo: { layer: 'base', inst: { wave: 'tri', vol: 0.34, a: 0.003, d: 0.15, s: 0.6, r: 0.04 } },
    guiro: { layer: 'drive', inst: { wave: 'drums', vol: 0.3 } },
  },
  sections: {
    intro: {
      organo: '.16 | .16 | ' + SOLO.split(' | ').slice(6).join(' | '),
      teclado: comp(CHOP, CH.slice(4)),
      bajo: '.16 | .16 | ' + bass(HOP, BS.slice(6)),
      guiro: rep('..hh..hh..hh..hh', 2) + ' | ' + GUIRO + ' | ' + FILL,
    },
    tema: {
      organo: TEMA,
      segunda: dia(TEMA, -2),
      teclado: comp(CHOP, CH),
      bajo: bass(HOP, BS),
      guiro: [rep(GUIRO, 7), FILL].join(' | '),
    },
    pregon: {
      organo: PREGON,
      segunda: RESPUESTA,
      teclado: comp(CHOP, CH),
      bajo: bass(HOP, BS),
      guiro: [rep(GUIRO_FULL, 7), FILL].join(' | '),
    },
    tema_alto: {
      organo: up(TEMA, 12),
      segunda: TEMA,
      teclado: comp('..x.x.x...x.x.x.', CH),
      bajo: bass('r-.fr-.fr-.fr-.o', BS),
      guiro: [rep(GUIRO_FULL, 7), FILL].join(' | '),
    },
    solo: {
      organo: SOLO,
      segunda: dia(SOLO, -2),
      teclado: comp(CHOP, CH),
      bajo: bass(HOP, BS),
      guiro: [rep(GUIRO_FULL, 7), FILL].join(' | '),
    },
  },
  intro: ['intro'],
  flow: [['tema'], ['pregon'], ['tema_alto', 'tema'], ['solo'], ['pregon', 'tema_alto']],
};
