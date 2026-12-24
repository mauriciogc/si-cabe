// Mi cochera's save (docs/camionetas.md → "Desbloqueo y cochera", user 2026-12-22): every van but La Chiquita has a
// challenge (progress adds up across shifts, recorded from now on even before the garage opens) and then a price paid
// from the wallet. Independent: any order. States: 'covered' (challenge not done), 'ready' (done, not paid: still
// under the tarp, nothing of it known until bought; user 2026-12-22: no peek, no free trial), 'owned'. Las
// trabajadoras' challenges (docs/camionetas-2.md) have two parts; a 'crash' is only a head-on hit (game.ts HEAD_ON).
// Pure (no DOM): the storage is passed in.
import type { VanId } from './vans.ts';
import { isBulky, isHeavy, isLight, type ItemProps } from './item-props.ts';

export type Stat =
  | 'rides' | 'longRides' | 'drifts' | 'cleanRides'
  | 'heavyRides' | 'lightRides' | 'bulkyRides' | 'faroRides' | 'miradorRides'
  /** the best run so far of rides in a row with no crash / of sofas in a row with no crash */
  | 'bestClean' | 'bestSofas'
  /** the current runs (not goals themselves) */
  | 'cleanRun' | 'sofaRun';
export interface Need {
  stat: Stat;
  goal: number;
  /** the progress line: "18 de 30 entregas sin choques" */
  what: string;
}
export interface Unlock {
  need: Need[];
  price: number;
}
/** A long ride for La Centella's challenge (the spec's > 1800 m by the streets). */
export const LONG_RIDE = 1800;
/** A drift for La Trompo's: held this long without crashing. */
export const DRIFT_MIN = 1.5;

export const UNLOCKS: Record<Exclude<VanId, 'chiquita'>, Unlock> = {
  chispa: { need: [{ stat: 'rides', goal: 15, what: 'entregas' }], price: 2000 },
  centella: { need: [{ stat: 'longRides', goal: 15, what: 'entregas largas' }], price: 4000 },
  trompo: { need: [{ stat: 'drifts', goal: 40, what: 'derrapes largos sin chocar' }], price: 6000 },
  roca: { need: [{ stat: 'cleanRides', goal: 30, what: 'entregas sin choques' }], price: 8500 },
  carguera: { need: [{ stat: 'heavyRides', goal: 30, what: 'entregas de objetos pesados' }], price: 9000 },
  ligera: { need: [{ stat: 'lightRides', goal: 15, what: 'entregas de objetos ligeros' }, { stat: 'bestClean', goal: 5, what: 'entregas seguidas sin chocar' }], price: 8000 },
  larga: { need: [{ stat: 'bulkyRides', goal: 25, what: 'entregas de muebles largos' }, { stat: 'bestSofas', goal: 5, what: 'sofás seguidos sin chocar' }], price: 11000 },
  serrana: { need: [{ stat: 'faroRides', goal: 10, what: 'entregas en el Faro' }, { stat: 'miradorRides', goal: 10, what: 'entregas en el Mirador' }], price: 13000 },
};

/** A paid delivery, as the challenges see it. */
export interface RideRecord {
  dist: number;
  crashed: boolean;
  item: string;
  props: ItemProps;
  /** where it was dropped: on el Faro's hill / in el Mirador's town */
  place: 'faro' | 'mirador' | null;
}

export type VanState = 'covered' | 'ready' | 'owned';
export interface GarageSave {
  stats: Record<Stat, number>;
  owned: VanId[];
  equipped: VanId;
}

export const GARAGE_KEY = 'jalon.garage.v1';
interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

const ZERO: Record<Stat, number> = {
  rides: 0, longRides: 0, drifts: 0, cleanRides: 0, heavyRides: 0, lightRides: 0, bulkyRides: 0, faroRides: 0, miradorRides: 0,
  bestClean: 0, bestSofas: 0, cleanRun: 0, sofaRun: 0,
};

export class Garage {
  save: GarageSave;
  private store: Store;
  constructor(store: Store) {
    this.store = store;
    const fresh: GarageSave = { stats: { ...ZERO }, owned: ['chiquita'], equipped: 'chiquita' };
    let s: Partial<GarageSave> = {};
    try {
      s = JSON.parse(store.getItem(GARAGE_KEY) ?? '{}');
    } catch { /* a broken save starts fresh */ }
    this.save = { ...fresh, ...s, stats: { ...fresh.stats, ...s.stats } };
    if (!this.save.owned.includes('chiquita')) this.save.owned.unshift('chiquita');
    if (!this.save.owned.includes(this.save.equipped)) this.save.equipped = 'chiquita';
  }

  write(): void {
    this.store.setItem(GARAGE_KEY, JSON.stringify(this.save));
  }

  state(id: VanId): VanState {
    if (this.save.owned.includes(id)) return 'owned';
    const u = UNLOCKS[id as keyof typeof UNLOCKS];
    return u.need.every((n) => this.save.stats[n.stat] >= n.goal) ? 'ready' : 'covered';
  }

  /** A delivery paid: returns the vans whose challenge it just completed (for the "¡ya está lista!" line). */
  rideDone(r: RideRecord): VanId[] {
    return this.add((s) => {
      s.rides++;
      if (r.dist > LONG_RIDE) s.longRides++;
      if (!r.crashed) s.cleanRides++;
      if (isHeavy(r.props)) s.heavyRides++;
      if (isLight(r.props)) s.lightRides++;
      if (isBulky(r.props)) s.bulkyRides++;
      if (r.place === 'faro') s.faroRides++;
      if (r.place === 'mirador') s.miradorRides++;
      s.cleanRun = r.crashed ? 0 : s.cleanRun + 1;
      s.bestClean = Math.max(s.bestClean, s.cleanRun);
      // (other items in between don't break the sofas' run; a crash with a sofa does)
      if (r.item === 'sofa') s.sofaRun = r.crashed ? 0 : s.sofaRun + 1;
      s.bestSofas = Math.max(s.bestSofas, s.sofaRun);
    });
  }

  /** A drift ended after `seconds` (counted when long enough and no crash in it). */
  driftDone(seconds: number, crashed: boolean): VanId[] {
    if (seconds < DRIFT_MIN || crashed) return [];
    return this.add((s) => s.drifts++);
  }

  private add(f: (s: Record<Stat, number>) => void): VanId[] {
    const before = (Object.keys(UNLOCKS) as (keyof typeof UNLOCKS)[]).filter((id) => this.state(id) === 'covered');
    f(this.save.stats);
    this.write();
    return before.filter((id) => this.state(id) === 'ready');
  }

  /** Pays from the wallet (returns the new balance, or null when it isn't ready or can't be afforded). */
  buy(id: VanId, wallet: number): number | null {
    if (this.state(id) !== 'ready') return null;
    const price = UNLOCKS[id as keyof typeof UNLOCKS].price;
    if (wallet < price) return null;
    this.save.owned.push(id);
    this.write();
    return wallet - price;
  }

  equip(id: VanId): boolean {
    if (this.state(id) !== 'owned') return false;
    this.save.equipped = id;
    this.write();
    return true;
  }

  /** One line and bar per part of the challenge. */
  progress(id: Exclude<VanId, 'chiquita'>): { have: number; goal: number; line: string }[] {
    return UNLOCKS[id].need.map((n) => {
      const have = Math.min(n.goal, this.save.stats[n.stat]);
      return { have, goal: n.goal, line: `${have} de ${n.goal} ${n.what}` };
    });
  }
}
