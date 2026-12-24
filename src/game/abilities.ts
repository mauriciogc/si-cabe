// The vans' passive abilities (docs/camionetas.md → "Habilidades pasivas", no new button). Stepped by game.ts once
// per fixed step before the car: it reads the van's state and hands car.ts this step's multipliers (`car.boost`);
// the tuning itself is never touched. Also the sand (user 2026-12-22): it slows every van a little but La Roca.
//  · La Chiquita, Buen servicio: +10 % tips on a ride with no crash (job.ts, at the payout).
//  · La Chispa, Arranque relámpago: stopped ≥ 1 s, then off → +20 % acceleration for 1.2 s (6 s cooldown; never past
//    her top speed); a yellow puff at the rear wheels and a tick.
//  · La Centella, Viento a favor: over 85 % of her top speed, almost straight, for 4 s → top speed +11 %, acceleration
//    +15 % and a touch of FOV until a brake, a crash or a hard turn.
//  · La Trompo, Derrape turbo: a handbrake drift (≥ 30 km/h, really sliding, wheels down) charges 3 levels at
//    0.7 / 1.5 / 2.5 s; letting go fires +10 % / 0.6 s, +18 % / 1 s, +25 % / 1.4 s; a crash loses the charge; no charging
//    while a boost runs. Her drift smoke turns sun yellow → coral → pink with the level (the same smoke, no more of it).
//  · La Roca, Todo terreno: sand doesn't slow her (and her tuning keeps her pull up hills, sim/vans.ts).
// Las trabajadoras (docs/camionetas-2.md):
//  · La Carguera, Motor de trabajo: the load's weight penalty (below) cut by 80 %.
//  · La Ligera, Caja vacía: empty +20 % top speed and acceleration, a light load +10 %, a medium one +5 %, heavy 0;
//    eased in/out over about a second when loading or unloading.
//  · La Larga, Caja extendida, and every trabajadora's hold on the load: the doll (vans.ts `cargoHold`, `bedSpot`).
//  · La Serrana, Fuerza serrana: in her tuning (full pull uphill, more engine braking downhill, hill hold).
// The load (user 2026-12-22, every van, small; 2026-12-24 "que se sienta al manejar", ligeramente): a heavy load takes up
// to 12 % of the acceleration (piano and statue −12 %, fridge −10.5 %, the bear nothing), 3 % of the top speed, 10 % of
// the brakes and 8 % of how fast the yaw follows the wheel; a tall load (props.cog) adds up to 6 % to that laziness,
// by its weight. Fragile does nothing here (user: nothing breaks). Eased in the same way.
import type { VanId } from '../sim/vans.ts';
import type { ItemProps } from '../sim/item-props.ts';
import type { CarInput } from '../sim/car.ts';

/** On sand (not La Roca): × top speed, × acceleration. On el Parque de las Jacarandas' grass a little less (brief
 *  2026-12-22: "reducir moderadamente la velocidad sobre el pasto"; the way across stays normal). */
const SAND = { top: 0.75, accel: 0.8 };
const GRASS = { top: 0.85, accel: 0.85 };
const CHISPA = { still: 1, time: 1.2, accel: 1.2, cool: 6 };
const CENTELLA = { frac: 0.85, steer: 0.25, time: 4, top: 1.11, accel: 1.15, dropSteer: 0.6, dropFrac: 0.6 };
const WEIGHT = { max: 0.12, top: 0.03, brake: 0.1, steer: 0.08, tall: 0.06, from: 2, carguera: 0.2 };
const LIGERA = { empty: 0.2, light: 0.1, medium: 0.05 };
/** 0 (light or nothing) … 1 (piano, statue) */
const heft = (p: ItemProps | null) => (p ? Math.min(1, Math.max(0, (p.weight - WEIGHT.from) / (10 - WEIGHT.from))) : 0);
/** 0 … 1: how much a tall heavy load leans on the turns */
const tall = (p: ItemProps | null) => (p ? heft(p) * Math.min(1, Math.max(0, (p.cog - 5) / 5)) : 0);
/** La Ligera's Caja vacía for a load */
export const ligeraBonus = (p: ItemProps | null) => (!p ? LIGERA.empty : p.weight <= 3 ? LIGERA.light : p.weight <= 6 ? LIGERA.medium : 0);
const TROMPO = { minSpeed: 30 / 3.6, slip: 0.2, levels: [0.7, 1.5, 2.5], boost: [0.1, 0.18, 0.25], time: [0.6, 1, 1.4] };
/** Drift smoke per charge level (× the smoke's cream). */
export const TURBO_TINT = [0xffd34d, 0xff8a5c, 0xff5fa8];

export type AbilityEvent = { kind: 'chispa' } | { kind: 'wind' } | { kind: 'charge'; level: number } | { kind: 'turbo'; level: number; kick: number };

interface CarView {
  speed(): number;
  grounded: number;
  slip: number;
  tuning: { topSpeed: number };
}

export class Abilities {
  van: VanId = 'chiquita';
  onEvent?: (e: AbilityEvent) => void;
  // La Chispa
  private stillT = 0;
  private chispaT = 0;
  private chispaCool = 0;
  // La Centella
  private windT = 0;
  windOn = false;
  // La Trompo
  private charge = 0;
  private turboT = 0;
  private turboP = 0;
  private crashed = false;
  // the load's eased effects (weight penalty, La Ligera's bonus)
  private heft = 0;
  private tall = 0;
  private bonus = -1;

  /** Drift smoke tint while La Trompo charges (null: the usual cream). */
  get smokeTint(): number | null {
    const l = this.level();
    return l > 0 ? TURBO_TINT[l - 1] : null;
  }

  private level(): number {
    let l = 0;
    for (const t of TROMPO.levels) if (this.charge >= t) l++;
    return l;
  }

  onCrash(): void {
    this.crashed = true;
  }

  /** A new van (or back at the start): every state cleared. */
  reset(van: VanId): void {
    this.van = van;
    this.stillT = this.chispaT = this.chispaCool = this.windT = this.charge = this.turboT = this.turboP = 0;
    this.windOn = false;
    this.heft = this.tall = 0;
    this.bonus = -1;
  }

  /** This step's multipliers for car.ts. */
  step(dt: number, car: CarView, input: CarInput, ground: 'sand' | 'grass' | null, load: ItemProps | null): { top: number; accel: number; brake: number; steer: number } {
    let top = 1, accel = 1;
    const ease = Math.min(1, dt * 1.5), k = this.van === 'carguera' ? WEIGHT.carguera : 1;
    this.heft += (heft(load) * k - this.heft) * ease;
    this.tall += (tall(load) * k - this.tall) * ease;
    accel *= 1 - WEIGHT.max * this.heft;
    top *= 1 - WEIGHT.top * this.heft;
    const brake = 1 - WEIGHT.brake * this.heft, steer = 1 - WEIGHT.steer * this.heft - WEIGHT.tall * this.tall;
    if (this.van === 'ligera') {
      const b = ligeraBonus(load);
      this.bonus = this.bonus < 0 ? b : this.bonus + (b - this.bonus) * ease;
      (top *= 1 + this.bonus), (accel *= 1 + this.bonus);
    }
    const speed = car.speed(), grounded = car.grounded >= 3, crashed = this.crashed;
    this.crashed = false;
    const soft = ground === 'sand' ? SAND : ground === 'grass' ? GRASS : null;
    if (soft && this.van !== 'roca') (top *= soft.top), (accel *= soft.accel);

    if (this.van === 'chispa') {
      this.chispaCool = Math.max(0, this.chispaCool - dt);
      if (Math.abs(speed) < 0.5 && grounded) this.stillT += dt;
      else if (Math.abs(speed) > 2) this.stillT = 0;
      if (this.stillT >= CHISPA.still && input.throttle > 0.3 && this.chispaCool <= 0) {
        this.chispaT = CHISPA.time;
        this.chispaCool = CHISPA.cool;
        this.stillT = 0;
        this.onEvent?.({ kind: 'chispa' });
      }
      if (this.chispaT > 0) {
        this.chispaT -= dt;
        accel *= CHISPA.accel;
      }
    } else if (this.van === 'centella') {
      const vmax = car.tuning.topSpeed;
      if (this.windOn) {
        if (crashed || input.throttle < 0 || input.handbrake || Math.abs(input.steer) > CENTELLA.dropSteer || speed < vmax * CENTELLA.dropFrac) {
          this.windOn = false;
          this.windT = 0;
        } else (top *= CENTELLA.top), (accel *= CENTELLA.accel);
      } else if (grounded && input.throttle > 0 && speed > vmax * CENTELLA.frac && Math.abs(input.steer) < CENTELLA.steer) {
        this.windT += dt;
        if (this.windT >= CENTELLA.time) {
          this.windOn = true;
          this.onEvent?.({ kind: 'wind' });
        }
      } else this.windT = 0;
    } else if (this.van === 'trompo') {
      if (crashed) this.charge = 0;
      if (this.turboT > 0) {
        this.turboT -= dt;
        top *= 1 + this.turboP;
        accel *= 1 + this.turboP * 2;
      } else if (input.handbrake) {
        if (grounded && speed > TROMPO.minSpeed && car.slip > TROMPO.slip) {
          const before = this.level();
          this.charge += dt;
          const l = this.level();
          if (l > before) this.onEvent?.({ kind: 'charge', level: l });
        }
      } else if (this.charge > 0) {
        const l = this.level();
        this.charge = 0;
        if (l > 0) {
          this.turboP = TROMPO.boost[l - 1];
          this.turboT = TROMPO.time[l - 1];
          this.onEvent?.({ kind: 'turbo', level: l, kick: Math.max(0, speed) * this.turboP * 0.5 });
        }
      }
    }
    return { top, accel, brake, steer };
  }
}
