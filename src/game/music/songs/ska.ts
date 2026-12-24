// Ska del Muelle (ours): one of the two 'cambio' songs (user 2026-12-24: after 2 min in any town the radio swaps
// to Surf or this one for 2 min, then back to the town's; the two alternate). Off-beat guitar skank, a walking
// bass, a two-horn melody, a rimshot beat with speed, an organ bubble with a customer aboard. D G A D / Bm G A A.
import { rep, comp, bass, dia, type Song } from '../song.ts';

const D = 'F#3+A3+D4';
const G = 'G3+B3+D4';
const A = 'E3+A3+C#4';
const Bm = 'F#3+B3+D4';
const LOOP = [D, G, A, D, Bm, G, A, A];
const ROOTS = ['D2', 'G1', 'A1', 'D2', 'B1', 'G1', 'A1', 'A1'];
const SKANK = '..x...x...x...x.';
const WALK = 'r...f...o...f...';
const BEAT = 'k.h.s.h.k.h.s.hh';
const FILL = 'k.h.s.h.s.s.ssss';
const KEY = 2; // D major

const HORNS = [
  'F#5:2 A5:2 .2 A5:2 B5:2 A5:2 F#5:4',
  'G5:2 B5:2 .2 B5:2 D6:4 B5:4',
  'A5:2 C#6:2 .2 C#6:2 E6:2 C#6:2 A5:4',
  'F#5:6 E5:2 D5:8',
  'F#5:2 A5:2 .2 A5:2 B5:2 A5:2 F#5:4',
  'G5:2 B5:2 .2 B5:2 D6:2 E6:2 D6:4',
  'E6:2 C#6:2 A5:2 C#6:2 E6:4 F#6:4',
  'E6:8 .4 A5:2 C#6:2',
].join(' | ');

/** The bridge: short answers between the horns. */
const PUENTE = [
  'B5:2 .2 B5:2 .2 A5:2 B5:2 D6:4',
  'B5:2 .2 B5:2 .2 G5:2 A5:2 B5:4',
  'A5:2 .2 A5:2 .2 G5:2 A5:2 C#6:4',
  'A5:4 E5:4 A5:4 C#6:4',
].join(' | ');

export const SKA: Song = {
  id: 'ska',
  title: 'Ska del Muelle',
  station: 'Muelle',
  bpm: 160,
  tracks: {
    trompeta: { layer: 'base', inst: { wave: 'pulse25', vol: 0.06, a: 0.01, d: 0.12, s: 0.7, r: 0.06, cut: 3000, vib: [5.5, 10], pan: -0.15, echo: 0.25 } },
    trombon: { layer: 'base', inst: { wave: 'saw', vol: 0.035, a: 0.015, d: 0.12, s: 0.7, r: 0.06, cut: 1600, pan: 0.15 } },
    guitarra: { layer: 'drive', inst: { wave: 'pulse50', vol: 0.045, a: 0.002, d: 0.05, s: 0, r: 0.03, cut: 2600, pan: 0.3 } },
    organo: { layer: 'ride', inst: { wave: 'pulse12', vol: 0.035, a: 0.004, d: 0.08, s: 0.2, r: 0.04, cut: 1800, pan: -0.3 } },
    bajo: { layer: 'base', inst: { wave: 'tri', vol: 0.3, a: 0.002, d: 0.1, s: 0.6, r: 0.04 } },
    bateria: { layer: 'drive', inst: { wave: 'drums', vol: 0.4 } },
  },
  sections: {
    intro: {
      guitarra: comp(SKANK, LOOP.slice(4)),
      bajo: bass(WALK, ROOTS.slice(4)),
      bateria: ['.'.repeat(16), '.'.repeat(16), BEAT, FILL].join(' | '),
    },
    tema: {
      trompeta: HORNS,
      trombon: dia(HORNS, -2, KEY).replace(/([A-G][#b]?)(\d)/g, (_, n, o) => n + (Number(o) - 1)),
      guitarra: comp(SKANK, LOOP),
      organo: comp('.x.x.x.x.x.x.x.x', LOOP),
      bajo: bass(WALK, ROOTS),
      bateria: [rep(BEAT, 7), FILL].join(' | '),
    },
    puente: {
      trompeta: PUENTE + ' | ' + PUENTE,
      guitarra: comp(SKANK, [Bm, G, A, A, Bm, G, A, A]),
      organo: comp('.x.x.x.x.x.x.x.x', [Bm, G, A, A, Bm, G, A, A]),
      bajo: bass('r.r.f.f.o.o.f.f.', ['B1', 'G1', 'A1', 'A1', 'B1', 'G1', 'A1', 'A1']),
      bateria: [rep('k.hhs.hhk.hhs.hh', 7), FILL].join(' | '),
    },
    ritmo: {
      guitarra: comp(SKANK, LOOP),
      organo: comp('.x.x.x.x.x.x.x.x', LOOP),
      bajo: bass('r.o.f.o.r.o.f.o.', ROOTS),
      bateria: [rep('k...s...k.k.s...', 7), FILL].join(' | '),
    },
  },
  intro: ['intro'],
  flow: [['tema'], ['puente'], ['tema'], ['ritmo', 'puente'], ['tema']],
};
