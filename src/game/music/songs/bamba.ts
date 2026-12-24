// Son del Malecón, el Malecón's station: after La Bamba (traditional son jarocho), the melody written from memory and
// left as it is (user 2026-12-24: "suena bien"), so it goes by its own name. 16-bit arrangement: the sung
// melody, a jarocho harp in fast arpeggios, the jarana's strum, a bouncing bass. Every bar: C (beat 1), F (2), G (3-4).
// The intro riff and the requinto solo are ours (not any recording's).
import { rep, up, type Song } from '../song.ts';

const C = 'C4+E4+G4';
const F = 'C4+F4+A4';
const G = 'B3+D4+G4';
const STRUM = `${C} .1 ${C} ${C} ${F} .1 ${F} ${F} ${G} .1 ${G} ${G} ${G} .1 ${G} ${G}`;
const BASS = 'C3:2 .2 F2:2 .2 G2:2 .2 D3:2 B2:2';
const HARP = 'C5 E5 G5 E5 F5 A5 C6 A5 G5 B5 D6 B5 G6 D6 B5 D6';
const HARP2 = 'G5 E5 C5 E5 A5 F5 C5 F5 B5 G5 D5 G5 B5 D6 G6 D6';
const HARP_SOFT = 'C5:2 .2 A4:2 .2 B4:2 .2 D5:2 .2';
const BEAT = 'k.hks.h.k.hks.hh';
const FILL = 'k.hks.h.s.ssssss';
const PAD_LOW = 'E4:4 F4:4 D4:8';
const PAD_HIGH = 'G4:4 A4:4 B4:8';
const REST = '.16';

/** The verse: "Para bailar la bamba / se necesita una poca de gracia…" */
const VERSE = [
  '.12 G4:2 G4:2',
  'C5:2 C5:4 C5:2 D5:4 B4:4',
  '.12 G4:2 G4:2',
  'C5:2 C5:4 C5:2 D5:4 B4:2 G4:2',
  'E5:2 E5:2 E5:2 E5:2 F5:2 E5:2 D5:2 C5:2',
  'E5:4 C5:4 B4:2 B4:2 B4:2 C5:2',
  'E5:4 C5:4 .2 G4:2 A4:2 B4:2',
  'C5:4 C5:2 A4:2 B4:4 G4:4',
].join(' | ');

/** The chorus: "Bamba, bamba…" */
const CHORUS = [
  'E5:4 F5:4 D5:6 .2',
  'B4:4 C5:4 D5:8',
  'E5:4 F5:4 G5:6 F5:2',
  'E5:4 C5:4 D5:4 B4:4',
  'E5:4 F5:4 D5:6 .2',
  'B4:4 C5:4 D5:8',
  'E5:2 E5:2 F5:2 F5:2 G5:4 A5:2 G5:2',
  'E5:4 C5:4 B4:4 G4:4',
].join(' | ');

/** The requinto's turn (ours). */
const SOLO = [
  'G5 E5 C5 E5 G5 A5 G5 E5 D5:2 G5:2 B5:2 G5:2',
  'C6:2 B5 A5 G5:2 E5:2 D5:4 .4',
  'E5 G5 C6 G5 F5 A5 C6 A5 G5:2 B5:2 D6:4',
  'C6:4 A5:2 F5:2 G5:4 .4',
  'G5 E5 C5 E5 G5 A5 G5 E5 D5:2 G5:2 B5:2 G5:2',
  'C6:2 D6:2 E6:2 C6:2 B5:4 G5:4',
  'A5:2 G5:2 E5:2 C5:2 D5:2 E5:2 F5:2 D5:2',
  'C5:4 .12',
].join(' | ');

/** Intro (ours): the harp alone climbs in, then the strum and the bass. */
const INTRO_HARP = [HARP_SOFT, HARP_SOFT, HARP, HARP2].join(' | ');

export const BAMBA: Song = {
  id: 'bamba',
  title: 'Son del Malecón',
  station: 'Malecón',
  bpm: 150,
  swing: 0.12,
  tracks: {
    lead: { layer: 'base', inst: { wave: 'pulse25', vol: 0.15, a: 0.005, d: 0.12, s: 0.6, r: 0.08, vib: [5.5, 14], echo: 0.25 } },
    harp: { layer: 'drive', inst: { wave: 'pulse12', vol: 0.07, a: 0.002, d: 0.09, s: 0, r: 0.05, pan: -0.35, echo: 0.3 } },
    jarana: { layer: 'base', inst: { wave: 'pulse50', vol: 0.045, a: 0.002, d: 0.06, s: 0.1, r: 0.04, cut: 2400, pan: 0.35 } },
    bass: { layer: 'base', inst: { wave: 'tri', vol: 0.32, a: 0.003, d: 0.15, s: 0.7, r: 0.05 } },
    drums: { layer: 'drive', inst: { wave: 'drums', vol: 0.4 } },
    pad: { layer: 'ride', inst: { wave: 'pulse50', vol: 0.04, a: 0.05, d: 0.3, s: 0.7, r: 0.2, cut: 1600, vib: [4.5, 8] } },
  },
  sections: {
    intro: {
      lead: rep(REST, 4),
      harp: INTRO_HARP,
      jarana: [REST, REST, STRUM, STRUM].join(' | '),
      bass: [REST, REST, BASS, BASS].join(' | '),
      drums: [rep('.'.repeat(16), 3), 'k...s...k.s.ssss'].join(' | '),
    },
    verso: {
      lead: VERSE,
      harp: rep(HARP, 8),
      jarana: rep(STRUM, 8),
      bass: rep(BASS, 8),
      drums: rep(BEAT, 8),
      pad: rep(PAD_LOW, 8),
    },
    verso_alto: {
      lead: up(VERSE, 12),
      harp: rep(HARP2, 8),
      jarana: rep(STRUM, 8),
      bass: rep(BASS, 8),
      drums: [rep(BEAT, 7), FILL].join(' | '),
      pad: rep(PAD_HIGH, 8),
    },
    coro: {
      lead: CHORUS,
      harp: rep(HARP, 8),
      jarana: rep(STRUM, 8),
      bass: rep(BASS, 8),
      drums: [rep(BEAT, 7), FILL].join(' | '),
      pad: rep(PAD_HIGH, 8),
    },
    coro_b: {
      lead: CHORUS,
      harp: rep(HARP2, 8),
      jarana: rep(STRUM, 8),
      bass: rep('C3:2 G2:2 F2:2 C3:2 G2:2 D3:2 G2:2 B2:2', 8),
      drums: [rep(BEAT, 7), FILL].join(' | '),
      pad: rep(PAD_LOW, 8),
    },
    requinto: {
      lead: SOLO,
      harp: rep(HARP_SOFT, 8),
      jarana: rep(STRUM, 8),
      bass: rep(BASS, 8),
      drums: [rep(BEAT, 7), FILL].join(' | '),
      pad: rep(PAD_HIGH, 8),
    },
  },
  intro: ['intro'],
  flow: [['verso'], ['coro'], ['verso', 'verso_alto'], ['requinto'], ['coro', 'coro_b']],
};
