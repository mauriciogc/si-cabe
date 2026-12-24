// What every item shares: the rig contract, the item definition and two small helpers (items.ts, items-2.ts).
import * as THREE from 'three';
import type { DollTuning } from '../sim/doll.ts';
import type { Audio } from './audio.ts';

/** What the cargo controller tells the item rig each frame. */
export interface RigInput {
  dt: number;
  t: number;
  squash: number; // -0.35..0.5, + = pressed down
  arms: number; // "excitement" angle target (bear arms, etc.)
  impact: number; // 0..1, decays after bumps/landings
  sway: THREE.Vector3; // head velocity relative to the van, in item space (x right, z forward)
  up: THREE.Vector3; // the world's up, in item space (water stays level with it)
}

export interface ItemRig {
  root: THREE.Group;
  update(i: RigInput): void;
}

export type LineCat = 'board' | 'air' | 'crash' | 'brake' | 'land' | 'late' | 'chatter' | 'wait' | 'good';

export interface ItemDef {
  id: string;
  label: string; // "oso gigante"
  n: string; // short noun: "oso"
  el: string; // with article: "el oso"
  doll: DollTuning;
  /** Footprint radius on the curb (the customer stands clear of it). */
  r: number;
  /** How much La Chiquita's tail sags with it in the bed, 0..1 (a look, tuned by eye: not `props.weight`). */
  weight: number;
  /** What it is like to carry, 1–10 (docs/camionetas-2.md → "Propiedades"): for the vans' passives, challenges and the
   *  weight penalty on acceleration (abilities.ts). */
  props: ItemProps;
  rope: { x: number; y: number }; // waist tie point in item space
  build(): ItemRig;
  lines: Partial<Record<LineCat, string[]>>;
  /** The item's own sound for a moment of the ride (strength 0..1). */
  sfx(a: Audio, kind: SfxKind, strength: number): void;
}

export type { ItemProps } from '../sim/item-props.ts';
import type { ItemProps } from '../sim/item-props.ts';

export type SfxKind = 'hit' | 'land' | 'board' | 'air';

export const mat = (c: number, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
export const pickC = (a: number[]) => a[Math.floor(Math.random() * a.length)];

