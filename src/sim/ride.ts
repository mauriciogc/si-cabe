// One delivery: wait → board → ride (against the clock) → drop → paid, or the customer bails.
// Pure logic, no rendering.
import { SPOTS, ROADS, PASSENGER_NAMES, routeDist, inZone, surfaceY, type SpotDef } from './level.ts';

/** Where the pickup ring goes. A place whose customer waits far from its street point (the beaches' stops on the sand
 *  track, la Central de Autobuses, el Estadio…: user 2026-12-24, the GPS dotted the beach and the ring sat on the
 *  street) has it at the place, between its zone and the customer; elsewhere it is the street point itself. */
const PICK_FAR = 15;
const pickMemo = new Map<SpotDef, { x: number; y: number; z: number }>();
export function pickupAt(s: SpotDef): { x: number; y: number; z: number } {
  let p = pickMemo.get(s);
  if (!p) {
    if (Math.hypot(s.curb.x - s.x, s.curb.z - s.z) < PICK_FAR) p = { x: s.x, y: s.y, z: s.z };
    else {
      // (a customer standing in their zone's middle: the ring 5 m off them, toward the street)
      const gz = Math.hypot(s.curb.x - s.zone.x, s.curb.z - s.zone.z), gs = Math.hypot(s.x - s.curb.x, s.z - s.curb.z);
      const x = gz > 1 ? s.zone.x + (s.curb.x - s.zone.x) * 0.4 : s.curb.x + ((s.x - s.curb.x) / gs) * 5;
      const z = gz > 1 ? s.zone.z + (s.curb.z - s.zone.z) * 0.4 : s.curb.z + ((s.z - s.curb.z) / gs) * 5;
      p = { x, y: surfaceY(x, z), z };
    }
    pickMemo.set(s, p);
  }
  return p;
}

export type RideState = 'waiting' | 'boarding' | 'riding' | 'dropping' | 'bailing' | 'done';
export type RideEvent =
  | 'board-start'
  | 'boarded'
  | 'near' // close to the destination
  | 'overshot' // was close, drove away without stopping
  | 'late-warn' // a few seconds before the limit
  | 'late' // limit reached
  | 'bail' // too late: they jump out
  | 'bailed'
  | 'drop-start'
  | 'paid';

export type Mood = 'early' | 'ontime' | 'late';
export type TipKind = 'air' | 'drift' | 'near';

export const STOP_RADIUS = 7.5; // how close you must stop
/** the road right beside a zone counts as arriving (m) */
export const DROP_MARGIN = 3;
export const STOP_SPEED = 4.5; // m/s, "stopped enough"
export const BOARD_TIME = 1.25; // item thrown in the bed, then the customer hops in the cab
export const DROP_TIME = 1.05;
export const BAIL_TIME = 1.2;

/** The mode, read when a ride / shift starts. Free (user, 2026-12-18): no clocks at all, deliver at your own pace and
 *  explore. Arcade (user 2026-12-23): no fixed length, every pickup buys time back (shift.ts `ARCADE`). */
export type ModeKind = 'shift' | 'arcade' | 'free';
export const MODE = { free: false, arcade: false };

export const TIME = {
  parSpeed: 13, // m/s average that counts as "on time" (calibrated vs the lab bot, la Ciudad v2)
  slack: 6, // extra seconds
  earlyFrac: 0.55, // arrive before this fraction of the limit = early
  warnBefore: 5, // seconds before the limit they start complaining
  lateGrace: 20, // seconds after the limit before they bail
};

export const PAY = {
  flag: 10,
  perMeter: 0.15, // la Ciudad's rides are 100-800 m
  earlyBonus: 0.3, // +30% of the base fare
  lateFactor: 0.5, // late arrivals pay half the base fare
  airPerSec: 12,
  nearMiss: 6,
};

/** Drifts (user 2026-12-23): each paid chunk is its seconds × `perSec`, × the mean speed over `refSpeed` (clamped to
 *  `minK`..`maxK`: a slow skid pays half, a flat-out one 1.6×) × a ramp from 1 to `rampMax` over the drift's first
 *  `rampSecs` (holding it pays more and more). */
export const DRIFT = { perSec: 8, refSpeed: 20, minK: 0.5, maxK: 1.6, rampSecs: 3, rampMax: 2 };
/** Where (user 2026-12-23, "puedes farmear ahí"): off the asphalt (grass, sand, plazas: room to circle forever) a
 *  drift pays × `offRoad`; inside el Estadio's stands (its pitch) nothing. */
export const DRIFT_WHERE = { offRoad: 0.5, stadium: 0 };
/** The tip streak (user 2026-12-24: a coin burst every 0.6 s tired): drifts, jumps and near misses chained without a
 *  crash. Each tip goes on the ride when it happens; the chain pays `step` more per extra play (up to `maxK`) when it
 *  ends: `gap` s with no play (not while drifting or in the air) or below `stopSpeed` (before a drop-off's stop, 4.5).
 *  A crash over `crash` loses it. Its pop: a quiet number < `mid`, coins from `mid`, a burst + the customer from `big`
 *  or `bigPlays` plays. */
export const STREAK = { gap: 1.6, stopSpeed: 6, step: 0.25, maxK: 2, crash: 0.15, mid: 15, big: 40, bigPlays: 3 };
export const streakK = (plays: number) => Math.min(STREAK.maxK, 1 + STREAK.step * Math.max(0, plays - 1));
export function driftAmount(secs: number, speed: number, held: number): number {
  const k = Math.min(DRIFT.maxK, Math.max(DRIFT.minK, speed / DRIFT.refSpeed));
  const ramp = 1 + ((DRIFT.rampMax - 1) * Math.min(held, DRIFT.rampSecs)) / DRIFT.rampSecs;
  return secs * k * ramp;
}

/** Passing a car at 110+ (user 2026-12-23): the closest gap decides it. The old pay (18) is now the middle tier;
 *  the old berth (1.8 m) pays less. `gap` = metres between the car's box and the van's side; `amount` × `PAY.nearMiss`. */
export const NEAR_CAR = [
  { gap: 0.35, amount: 4.5 }, // al filo: 27
  { gap: 0.8, amount: 3 }, // cerquita: 18
  { gap: 1.8, amount: 1.3 }, // de lejos: 8
];
export function nearCarTier(gap: number): number {
  return NEAR_CAR.findIndex((t) => gap < t.gap);
}

/** Punctuality (user 2026-12-21, "la puntualidad cuenta"): picking the customer up within `pickupLimit` of taking the
 *  card pays a few coins on top. The limit is the straight distance stretched to the streets, at the ride's par speed. */
export const PUNCTUAL = { streets: 1.35, slack: 8, min: 4, perMeter: 0.02, max: 12 };
export function pickupLimit(d: number): number {
  return Math.round((d * PUNCTUAL.streets) / TIME.parSpeed + PUNCTUAL.slack);
}
export function punctualBonus(d: number): number {
  return Math.min(PUNCTUAL.max, Math.round(PUNCTUAL.min + d * PUNCTUAL.perMeter));
}
export interface Fare {
  base: number;
  /** the punctuality bonus earned at the pickup (0 = late to it, or free mode) */
  punctual: number;
  timeAdj: number; // + early bonus / − late penalty
  tips: number;
  total: number;
  mood: Mood;
}

export function baseFare(dist: number): number {
  return Math.round(PAY.flag + dist * PAY.perMeter);
}

export function timeLimit(dist: number): number {
  return Math.round(dist / TIME.parSpeed + TIME.slack);
}

export function moodAt(time: number, limit: number): Mood {
  if (time <= limit * TIME.earlyFrac) return 'early';
  if (time <= limit) return 'ontime';
  return 'late';
}

/** `limit` = the ride's own (urgency and item stretch it: `Ride.setTerms`); `payK` = its urgency's pay. */
export function settle(dist: number, time: number, tips: number, free = false, punctual = 0, limit = timeLimit(dist), payK = 1): Fare {
  const base = Math.round(baseFare(dist) * payK);
  const mood = free ? 'ontime' : moodAt(time, limit);
  const timeAdj = mood === 'early' ? Math.round(base * PAY.earlyBonus) : mood === 'late' ? -Math.round(base * (1 - PAY.lateFactor)) : 0;
  return { base, punctual, timeAdj, tips, total: base + punctual + timeAdj + tips, mood };
}

export function tipFor(kind: TipKind, amount: number): number {
  if (kind === 'air') return Math.round(amount * PAY.airPerSec);
  if (kind === 'drift') return Math.round(amount * DRIFT.perSec);
  return Math.round(PAY.nearMiss * amount); // (cars: `NEAR_CAR`)
}

/** Ride length: along the streets, not as the crow flies. */
// (memo per pair: places never move, and an offer round measures from its pickup to all ~200 of them)
const SPOT_DIST = new Map<SpotDef, Map<SpotDef, number>>();
export function spotDist(a: SpotDef, b: SpotDef): number {
  let m = SPOT_DIST.get(a);
  if (!m) SPOT_DIST.set(a, (m = new Map()));
  let d = m.get(b);
  if (d === undefined) m.set(b, (d = routeDist(a, b)));
  return d;
}

/** "al Cine" / "a la Panadería" */
export function toPlace(s: SpotDef): string {
  return s.name.startsWith('el ') ? 'al ' + s.name.slice(3) : 'a ' + s.name;
}

/** Arcade v2 (user 2026-12-23): how much of a hurry the customer is in. `limit` × their clock, `pay` × the fare;
 *  `odds` = how often each comes up on a card. Normal is the old ride. */
export type Urgency = 'calm' | 'normal' | 'rush' | 'urgent';
export const URGENCY: Record<Urgency, { limit: number; pay: number; odds: number }> = {
  calm: { limit: 1.25, pay: 1, odds: 0.25 },
  normal: { limit: 1, pay: 1, odds: 0.4 },
  rush: { limit: 0.85, pay: 1.3, odds: 0.25 },
  urgent: { limit: 0.72, pay: 1.6, odds: 0.1 },
};
export function rollUrgency(rnd: () => number = Math.random): Urgency {
  let r = rnd();
  for (const [k, u] of Object.entries(URGENCY) as [Urgency, (typeof URGENCY)[Urgency]][]) if ((r -= u.odds) < 0) return k;
  return 'normal';
}
/** Arcade v2: heavy and fragile things take longer (driven with care): × the customer's clock and the time the pickup
 *  gives. 1 (a teddy bear) to ~1.18 (a piano). */
export function itemTimeK(p: { weight: number; fragile: number }): number {
  return 1 + 0.015 * (p.weight - 1) + 0.006 * (p.fragile - 1);
}

export class Ride {
  state: RideState = 'waiting';
  readonly from: SpotDef;
  readonly to: SpotDef;
  readonly name: string;
  readonly dist: number;
  limit: number;
  /** arcade: their hurry (× clock, × pay); `timeK` = the extra time (the item's, a special place's); a special
   *  place's card pays more (`setTerms`) */
  urgency: Urgency = 'normal';
  timeK = 1;
  special = false;
  /** free mode: no limit, no lateness, nobody bails */
  readonly free = MODE.free;
  time = 0; // seconds riding
  stateT = 0;
  tips = 0;
  fare: Fare | null = null;
  overshoots = 0;
  /** How close you must stop to pick them up (short trips are easy to grab, long ones need precision). */
  pickupRadius = STOP_RADIUS;
  /** Seconds since the card was taken, while going for them; the punctuality window and its bonus (`startPickup`). */
  pickTime = 0;
  pickLimit = Infinity;
  pickBonus = 0;
  /** the bonus actually earned (set when they start boarding) */
  punctual = 0;
  private nearSaid = false;
  private closeArmed = false; // was close to the destination since the last overshoot
  private warned = false;
  private lateSaid = false;

  constructor(from: SpotDef, to: SpotDef, name: string) {
    this.from = from;
    this.to = to;
    this.name = name;
    this.dist = spotDist(from, to);
    this.limit = this.free ? Infinity : timeLimit(this.dist);
  }

  /** Once the card is taken: a special place's card (pays more, every mode); arcade: the customer's hurry and the
   *  item's extra time. */
  setTerms(urgency: Urgency, itemK: number, special: boolean): void {
    this.special = special;
    if (this.free) return;
    this.urgency = special ? 'normal' : urgency;
    this.timeK = itemK * (special ? SPECIAL_RIDE.time : 1);
    this.limit = Math.round(timeLimit(this.dist) * this.timeK * URGENCY[this.urgency].limit);
  }

  /** The card was taken with the van `d` m (straight) from the customer: arms the punctuality bonus (not in free mode). */
  startPickup(d: number): void {
    if (this.free) return;
    this.pickLimit = pickupLimit(d);
    this.pickBonus = punctualBonus(d);
  }
  /** Seconds left to pick them up with the bonus (negative = missed). */
  pickLeft(): number {
    return this.pickLimit - this.pickTime;
  }
  target(): SpotDef {
    return this.state === 'waiting' || this.state === 'boarding' ? this.from : this.to;
  }

  /** Seconds left until the limit (negative = late). */
  timeLeft(): number {
    return this.limit - this.time;
  }

  /** Seconds left before they bail (only meaningful when late). */
  bailLeft(): number {
    return this.limit + TIME.lateGrace - this.time;
  }

  mood(): Mood {
    return this.free ? 'ontime' : moodAt(this.time, this.limit);
  }

  addTip(kind: TipKind, amount: number): number {
    if (this.state !== 'riding') return 0;
    const t = tipFor(kind, amount);
    this.tips += t;
    return t;
  }

  /** A streak's bonus (+) or a crashed streak's tips taken back (−). */
  adjustTips(n: number): void {
    if (this.state === 'riding') this.tips = Math.max(0, this.tips + n);
  }

  update(car: { x: number; z: number; speed: number; airborne: boolean }, dt: number): RideEvent[] {
    this.stateT += dt;
    const ev: RideEvent[] = [];
    const distTo = (s: { x: number; z: number }) => Math.hypot(car.x - s.x, car.z - s.z);
    const stopped = Math.abs(car.speed) < STOP_SPEED && !car.airborne;
    switch (this.state) {
      case 'waiting':
        this.pickTime += dt;
        if (distTo(pickupAt(this.from)) < this.pickupRadius && stopped) {
          if (this.pickLeft() >= 0) this.punctual = this.pickBonus;
          this.go('boarding', ev, 'board-start');
        }
        break;
      case 'boarding':
        if (this.stateT >= BOARD_TIME) this.go('riding', ev, 'boarded');
        break;
      case 'riding': {
        this.time += dt;
        const d = distTo(this.to);
        if (!this.nearSaid && d < 30) {
          this.nearSaid = true;
          ev.push('near');
        }
        if (inZone(this.to, car.x, car.z, DROP_MARGIN + 2)) this.closeArmed = true;
        if (this.closeArmed && d > 30) {
          this.closeArmed = false;
          this.overshoots++;
          ev.push('overshot');
        }
        if (!this.free && !this.warned && this.timeLeft() < TIME.warnBefore && this.timeLeft() > 0) {
          this.warned = true;
          ev.push('late-warn');
        }
        if (!this.free && !this.lateSaid && this.timeLeft() <= 0) {
          this.lateSaid = true;
          ev.push('late');
        }
        if (inZone(this.to, car.x, car.z, DROP_MARGIN) && stopped) {
          this.fare = settle(this.dist, this.time, this.tips, this.free, this.punctual, this.limit, URGENCY[this.urgency].pay * (this.special ? SPECIAL_RIDE.pay : 1));
          this.go('dropping', ev, 'drop-start');
        } else if (!this.free && this.bailLeft() <= 0) {
          this.go('bailing', ev, 'bail');
        }
        break;
      }
      case 'dropping':
        if (this.stateT >= DROP_TIME) this.go('done', ev, 'paid');
        break;
      case 'bailing':
        if (this.stateT >= BAIL_TIME) this.go('done', ev, 'bailed');
        break;
    }
    return ev;
  }

  private go(s: RideState, ev: RideEvent[], e: RideEvent): void {
    this.state = s;
    this.stateT = 0;
    ev.push(e);
  }
}

/** Shortest trip worth offering (m along the roads). */
export const MIN_RIDE = 120;

/** Trip lengths along the roads (user 2026-12-23, five colours, was four): around the block · in town · across the
 *  island · to another island · end to end. Each offer card is in a band other than the last one's. */
export const RIDE_BANDS: [number, number][] = [[0, 450], [450, 1000], [1000, 1700], [1700, 2600], [2600, Infinity]];
/** A special place's card (gold, every `every` cards ± `jitter`) pays × `pay`. They're slower to reach (el Faro's and
 *  el Mirador's climbs, the piers' boards: user 2026-12-23 "justo, pero debe poderse"): × `time` on the customer's
 *  clock and on the arcade pickup's time, and never in a hurry. */
export const SPECIAL_RIDE = { every: 9, jitter: 1, pay: 1.25, time: 1.15 }; // (user 2026-12-23: every 8–10 cards, was 5–7)

/** The special places (to-do 0g a, 2026-12-21: they barely came up among ~160): el Faro, el Mirador, el mirador del
 *  Faro, el Puerto and every zone on a pier, Estadio Bahía's, el Hotel Brisa. Matched on the laid-out name (`key`). */
// (+ el Parque de las Jacarandas' five, 2026-12-22: the brief makes it the town's emblematic park)
const SPECIAL_KEYS = new Set(['el Faro', 'el Mirador', 'el Puerto', 'el Hotel Brisa', 'la Torre de la Bahía', 'el Lago', 'el Kiosco del Parque', 'los Helados', 'los Juegos', 'el Picnic', 'los Columpios', 'el Kiosco de la Loma', 'los Elotes']);
const specialOf = new Map<SpotDef, boolean>();
export function isSpecial(s: SpotDef): boolean {
  let v = specialOf.get(s);
  if (v === undefined) {
    const z = s.zone;
    // (on a pier's boards even when its ctx isn't 'pier': Muelle Alegría's end lies over two piers)
    v = SPECIAL_KEYS.has(s.key ?? s.name) || s.ctx === 'pier' || s.ctx === 'stadium' || s.ctx === 'beach' ||
      ROADS.some((r) => r.kind === 'pier' && r.dense.some((p) => Math.hypot(p.x - z.x, p.z - z.z) < r.w / 2));
    specialOf.set(s, v);
  }
  return v;
}

/** Next ride: a customer at one of the places nearest the car (not right on top of it), going somewhere far enough.
 *  special: going to a special place (one card per offer round, job.ts), in the wanted length band when one is. */
/** The places a ride offered at (carX, carZ) can start at: the 6 nearest, not right under the van. */
function pickupsNear(carX: number, carZ: number): SpotDef[] {
  return SPOTS.filter((s) => Math.hypot(s.x - carX, s.z - carZ) > 35)
    .sort((a, b) => Math.hypot(a.x - carX, a.z - carZ) - Math.hypot(b.x - carX, b.z - carZ))
    .slice(0, 6);
}

let warmT = 0, warmFrom: SpotDef[] = [];
/** Call every frame: the street distances from the places the next offer round can start at, worked out ahead a few
 * at a time (`budget` places a call), so the round finds them memoized: the first ones from a new place ran its
 * Dijkstra, a 5–9 ms hitch every 10 s (fps-drops session pass 2). */
export function warmRides(carX: number, carZ: number, budget = 30): void {
  if (--warmT <= 0) ((warmT = 30), (warmFrom = pickupsNear(carX, carZ)));
  for (const from of warmFrom) {
    const m = SPOT_DIST.get(from);
    if (m && m.size >= SPOTS.length - 1) continue;
    for (const s of SPOTS) {
      if (s === from || m?.has(s)) continue;
      spotDist(from, s);
      if (--budget <= 0) return;
    }
  }
}

/** `nearest`: the pickup is the closest place (arcade, the clock nearly out: one card you can still make). */
export function nextRide(carX: number, carZ: number, rnd: () => number = Math.random, lastName?: string, want?: number, special = false, nearest = false): Ride {
  const byCar = pickupsNear(carX, carZ);
  const pool = byCar.length ? byCar : SPOTS;
  const from = nearest ? pool[0] : pool[Math.floor(rnd() * pool.length)];
  // (from `from`, once each: routeDist runs its Dijkstra from the first place it's given, and the street distance is
  // the same both ways; with the destination first, the offer rounds ran one from nearly every place in the map,
  // a 7–20 ms hitch every 10 s while driving, fps-drops session 2026-12-22)
  const dist = new Map<SpotDef, number>();
  for (const s of SPOTS) if (s !== from) dist.set(s, spotDist(from, s));
  const dests = SPOTS.filter((s) => s !== from && dist.get(s)! > MIN_RIDE);
  const band = want ?? Math.floor(rnd() * RIDE_BANDS.length);
  const [lo, hi] = RIDE_BANDS[band];
  const inBand = dests.filter((s) => dist.get(s)! >= lo && dist.get(s)! < hi);
  const sp = special ? dests.filter(isSpecial) : [];
  const spIn = sp.filter((s) => inBand.includes(s));
  const list = spIn.length ? spIn : sp.length ? sp : inBand.length ? inBand : dests.length ? dests : SPOTS.filter((s) => s !== from);
  const to = list[Math.floor(rnd() * list.length)];
  const names = PASSENGER_NAMES.filter((n) => n !== lastName);
  return new Ride(from, to, names[Math.floor(rnd() * names.length)]);
}
