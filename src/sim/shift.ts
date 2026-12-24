// A work shift: a few minutes of deliveries against three money goals (stars).
// If time runs out mid-ride you finish that last delivery; if you're still choosing, it ends right there.
// Pure logic, no rendering.
import { MODE, TIME, type Fare, type Mood } from './ride.ts';

/** Money goals for ★, ★★, ★★★ in a 3-minute shift (calibrated in the lab: sloppy / normal / pro driver with stunts). */
const STARS_3MIN = [140, 520, 940]; // (2026-12-20, 158 zones: torpe $224, normal $580, pro $949, without stunts $933)
/** Shift lengths the start screen offers (minutes; user 2026-12-21). */
export const SHIFT_MINUTES = [3, 5, 10, 15, 20];

export const SHIFT = {
  minutes: 3,
  length: 180, // seconds
  stars: STARS_3MIN,
};

/** Pick the shift length (from the start screen): the goals grow with it, rounded to $10. */
export function setShiftMinutes(m: number): void {
  SHIFT.minutes = m;
  SHIFT.length = m * 60;
  SHIFT.stars = STARS_3MIN.map((g) => Math.round((g * m) / 3 / 10) * 10);
}

/** Arcade (user 2026-12-23, after Crazy Taxi's clock): a short clock that only lasts as long as you keep delivering.
 *  Picking a customer up adds the ride's estimated drive time (street route at `TIME.parSpeed`) × `back`, which falls
 *  smoothly with the deliveries done (points lerped, no announced levels); dropping them adds a small bonus for the
 *  mood and for no head-on crash, capped at `bonusCap` of that estimate (short rides can't be farmed); clean
 *  deliveries in a row pay `streak` once each. The clock never holds more than `max`; at 0 it's over, mid-ride too. */
export const ARCADE = {
  start: 90,
  max: 95, // (user 2026-12-23, was 150: the first playtest piled up a cushion, $5,804 with 1:30 still left)
  back: [[0, 1], [3, 0.6], [6, 0.42], [10, 0.33]] as const, // (user 2026-12-24, v4: v3 still ran 12:32 / 10 deliveries, aim 6–8 min; v3 was 70 % at 5, 50 % at 10, 40 % at 15, 35 % from 25)
  /** under this on the clock, one card's pickup is the nearest place (and a short ride) */
  lowClock: 15,
  early: 2, // (user 2026-12-24, was 5: a good driver is early almost every time)
  ontime: 2,
  clean: 3,
  bonusCap: 0.25,
  streak: { 3: 3, 5: 5, 10: 8, 15: 10, 20: 12 } as Record<number, number>,
};
/** The share of a ride's drive time the pickup gives back after `n` deliveries. */
export function arcadeBack(n: number): number {
  const b = ARCADE.back;
  for (let i = 1; i < b.length; i++) if (n < b[i][0]) return b[i - 1][1] + ((b[i][1] - b[i - 1][1]) * (n - b[i - 1][0])) / (b[i][0] - b[i - 1][0]);
  return b[b.length - 1][1];
}
const driveTime = (dist: number) => dist / TIME.parSpeed;

export type ShiftState = 'running' | 'last' | 'over';

export class Shift {
  state: ShiftState = 'running';
  time = 0;
  length = SHIFT.length;
  earned = 0;
  deliveries = 0;
  moods: Record<Mood, number> = { early: 0, ontime: 0, late: 0 };
  bailed = 0;
  tips = 0;
  bestAir = 0;
  /** free mode: the clock never runs out */
  readonly free = MODE.free;
  /** arcade: `length` grows with every pickup and delivery bonus */
  readonly arcade = MODE.arcade && !MODE.free;
  /** arcade: clean deliveries in a row (no head-on crash), the best run, the time given at this ride's pickup */
  streak = 0;
  bestStreak = 0;

  constructor() {
    if (this.arcade) this.length = ARCADE.start;
  }

  /** Arcade: add up to `s` seconds, never past `cap` on the clock; returns what was added. */
  private give(s: number, cap = ARCADE.max): number {
    const g = Math.max(0, Math.min(Math.round(s), cap - Math.ceil(this.left())));
    this.length += g;
    return g;
  }

  /** Arcade: the customer is aboard; `timeK` = the ride's extra time (ride.ts `Ride.timeK`: item, special place). */
  pickupTime(dist: number, timeK = 1): number {
    if (!this.arcade) return 0;
    // the cap stops a cushion piling up, never the ride itself: a long one may fill the clock past it (user
    // 2026-12-23: a 3 km ride got 95 s, ~230 s short of what it needs)
    const g = driveTime(dist) * timeK * arcadeBack(this.deliveries);
    return this.give(g, Math.max(ARCADE.max, Math.round(g)));
  }

  /** Arcade: the delivery's bonus (mood + clean, capped) and a streak milestone if this one reached it. Call before
   *  `rideEnded`; a bail is `rideEnded(null)` (it breaks the streak). */
  dropTime(dist: number, mood: Mood, clean: boolean): { bonus: number; streak: number; run: number } {
    if (!this.arcade) return { bonus: 0, streak: 0, run: 0 };
    const raw = (mood === 'early' ? ARCADE.early : mood === 'ontime' ? ARCADE.ontime : 0) + (clean ? ARCADE.clean : 0);
    const bonus = this.give(Math.min(raw, driveTime(dist) * ARCADE.bonusCap));
    this.streak = clean ? this.streak + 1 : 0;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    const m = ARCADE.streak[this.streak];
    return { bonus, streak: m ? this.give(m) : 0, run: this.streak };
  }

  left(): number {
    return Math.max(0, this.length - this.time);
  }

  /** Advance the clock. `carrying` = someone is aboard (or boarding): then you may finish that delivery. */
  update(dt: number, carrying: boolean): 'last' | 'over' | null {
    if (this.state !== 'running') return null;
    this.time += dt;
    if (this.free) return null;
    if (this.time < this.length) return null;
    this.state = carrying && !this.arcade ? 'last' : 'over';
    return this.state;
  }

  /** A delivery ended (paid, or they bailed: fare null). Returns true if that closed the shift. */
  rideEnded(fare: Fare | null): boolean {
    if (fare) {
      this.earned += fare.total;
      this.deliveries++;
      this.moods[fare.mood]++;
      this.tips += fare.tips;
    } else {
      this.bailed++;
      this.streak = 0;
    }
    if (this.state === 'last') {
      this.state = 'over';
      return true;
    }
    return false;
  }

  air(seconds: number): void {
    this.bestAir = Math.max(this.bestAir, seconds);
  }

  stars(): number {
    return SHIFT.stars.filter((g) => this.earned >= g).length;
  }

  /** Next goal not reached yet, or null when all three stars are in. */
  nextGoal(): number | null {
    return SHIFT.stars.find((g) => this.earned < g) ?? null;
  }
}
