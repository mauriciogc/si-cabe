// Electro de los Residenciales (ours), los Residenciales' station (user 2026-12-24: the bossa was too sleepy, and
// the surf's "muy electrónica" was liked): a chip dance track. Four on the floor, an octave-jumping synth bass,
// a 16th arpeggiator with speed, a saw lead with echo, a build-up and a drop. Am F C G.
import { rep, up, comp, bass, type Song } from '../song.ts';

const Am = 'A3+C4+E4';
const F = 'A3+C4+F4';
const C = 'G3+C4+E4';
const G = 'G3+B3+D4';
const LOOP = [Am, F, C, G];
const ROOTS = ['A1', 'F1', 'C2', 'G1'];
const x2 = <T>(a: T[]): T[] => [...a, ...a];
const OCTAVES = 'r.o.r.o.r.o.r.o.';
const FLOOR = 'khohxhohkhohxhoh';
const BUILD = 'k.s.k.s.ksksssss';
const STAB = 'x..x..x...x..x..';

/** 16 sixteenths through one chord, up and down two octaves. */
const arp = (a: string, b: string, c: string): string => [a, b, c, up(a, 12), up(b, 12), up(c, 12), up(b, 12), up(a, 12), c, b, a, b, c, up(a, 12), c, b].join(' ');
const ARP = [arp('A4', 'C5', 'E5'), arp('F4', 'A4', 'C5'), arp('C5', 'E5', 'G5'), arp('G4', 'B4', 'D5')].join(' | ');

const HOOK = [
  'E5:2 E5:2 A5:2 E5:2 G5:2 E5:2 D5:2 C5:2',
  'C5:2 C5:2 F5:2 C5:2 E5:4 D5:4',
  'E5:2 E5:2 G5:2 E5:2 C6:4 B5:2 G5:2',
  'B5:4 A5:2 G5:2 D5:8',
  'E5:2 E5:2 A5:2 E5:2 G5:2 E5:2 D5:2 C5:2',
  'C6:2 A5:2 F5:2 A5:2 C6:4 D6:4',
  'E6:2 D6:2 C6:2 G5:2 E5:4 G5:4',
  'D6:4 B5:4 G5:8',
].join(' | ');

/** The drop's chant: short and repeated. */
const DROP = rep('A5:2 .2 A5:2 C6:2 .2 A5:2 G5:2 E5:2', 2) + ' | ' + rep('G5:2 .2 G5:2 B5:2 .2 G5:2 D6:2 B5:2', 2);

export const ELECTRO: Song = {
  id: 'electro',
  title: 'Electro de los Residenciales',
  station: 'Residenciales',
  bpm: 128,
  tracks: {
    lead: { layer: 'base', inst: { wave: 'saw', vol: 0.07, a: 0.004, d: 0.12, s: 0.6, r: 0.06, cut: 3600, vib: [5.5, 8], echo: 0.4 } },
    arp: { layer: 'drive', inst: { wave: 'pulse12', vol: 0.05, a: 0.002, d: 0.07, s: 0, r: 0.04, pan: -0.3, echo: 0.35 } },
    pad: { layer: 'ride', inst: { wave: 'pulse25', vol: 0.035, a: 0.15, d: 0.4, s: 0.8, r: 0.3, cut: 1400, vib: [3, 10], pan: 0.3 } },
    stab: { layer: 'base', inst: { wave: 'pulse50', vol: 0.04, a: 0.002, d: 0.08, s: 0.2, r: 0.04, cut: 2400, pan: 0.2 } },
    bajo: { layer: 'base', inst: { wave: 'saw', vol: 0.12, a: 0.002, d: 0.1, s: 0.5, r: 0.03, cut: 700 } },
    bateria: { layer: 'drive', inst: { wave: 'drums', vol: 0.42 } },
  },
  sections: {
    intro: {
      arp: ARP,
      bajo: '.16 | .16 | ' + bass(OCTAVES, ROOTS.slice(2)),
      bateria: ['k...k...k...k...', 'k...k...k...k...', FLOOR, BUILD].join(' | '),
    },
    tema: {
      lead: HOOK,
      arp: rep(ARP, 2),
      pad: comp('x---------------', x2(LOOP)),
      stab: comp(STAB, x2(LOOP)),
      bajo: bass(OCTAVES, x2(ROOTS)),
      bateria: rep(FLOOR, 8),
    },
    subida: {
      arp: rep(ARP, 2),
      pad: comp('x---------------', x2(LOOP)),
      stab: comp('x.x.x.x.x.x.x.x.', x2(LOOP)),
      bajo: bass('r.r.r.r.r.r.r.r.', x2(ROOTS)),
      bateria: [rep('k...k...k...k...', 4), 'k.s.k.s.k.s.k.s.', 'k.s.k.s.k.s.k.s.', BUILD, 'ssssssssssssssss'].join(' | '),
    },
    caida: {
      lead: DROP + ' | ' + DROP,
      arp: rep(ARP, 2),
      pad: comp('x-------x-------', x2(LOOP)),
      stab: comp(STAB, x2(LOOP)),
      bajo: bass('rorororororororo', x2(ROOTS)),
      bateria: [rep(FLOOR, 7), BUILD].join(' | '),
    },
    tema_alto: {
      lead: up(HOOK, 12),
      arp: rep(ARP, 2),
      pad: comp('x---------------', x2(LOOP)),
      stab: comp(STAB, x2(LOOP)),
      bajo: bass(OCTAVES, x2(ROOTS)),
      bateria: [rep(FLOOR, 7), BUILD].join(' | '),
    },
  },
  intro: ['intro'],
  flow: [['tema'], ['subida'], ['caida'], ['tema', 'tema_alto'], ['subida'], ['caida']],
};
