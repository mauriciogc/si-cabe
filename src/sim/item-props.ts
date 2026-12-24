// What an item is like to carry (docs/camionetas-2.md → "Propiedades"): pure data the sim reads (vans' passives,
// the weight penalty, the garage's challenges). Each item's values live in game/items.ts and items-2.ts.

/** 1–10 each. weight: light → heavy · volume: small → bulky/long · fragile: sturdy → breaks if you look at it ·
 *  cog: centre of gravity, low → top-heavy. */
export interface ItemProps {
  weight: number;
  volume: number;
  fragile: number;
  cog: number;
}

/** Heavy (La Carguera's challenge), light (La Ligera's), long/bulky furniture (La Larga's). */
export const isHeavy = (p: ItemProps) => p.weight >= 7;
export const isLight = (p: ItemProps) => p.weight <= 3;
export const isBulky = (p: ItemProps) => p.volume >= 8;
