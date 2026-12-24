// The radio's songs: one station per zone, plus the menus' tune (user 2026-12-24: all of them first, then into the game).
import type { Song } from '../song.ts';
import { BAMBA } from './bamba.ts';
import { CUCARACHA } from './cucaracha.ts';
import { JARABE } from './jarabe.ts';
import { MAMBO } from './mambo.ts';
import { CUMBIA } from './cumbia.ts';
import { ELECTRO } from './electro.ts';
import { SURF } from './surf.ts';
import { SKA } from './ska.ts';
import { OLA } from './ola.ts';
import { COCHERA } from './cochera.ts';

export const SONGS: Song[] = [BAMBA, CUCARACHA, JARABE, MAMBO, CUMBIA, ELECTRO, SURF, SKA, OLA, COCHERA];
