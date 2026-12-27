// How a second-hand part wears (`usedSpecs.ts`): evenly with the time that the machine is on, never by chance. It never stops, burns or loses a job: at its end it runs at
// half speed. A part without a `condition` that is second-hand has just been bought; any other part is new and stays so. Pure.

import { getSpec } from './specs';

/** What a part and a spare have in common. */
interface Owned {
  spec: string;
  condition?: number | undefined;
}

/** The condition in which every second-hand part is sold, of 1 for a new one. */
const SOLD_AT = 0.4;
/** From here on it shows its wear: the seam on the model has no light. */
export const DIM_AT = 0.25;
/** The message comes with this many ticks left (20 minutes of game time, 5 at 1x). */
const LAST_TICKS = 1200;
/** The speed of a part that is worn out. */
const WORN_SPEED = 0.5;
const MINUTE = 60;

const lifeOf = (spec: string): number | undefined => getSpec(spec)?.used?.ticks;

/** 0 to `SOLD_AT`, or null for a part that was bought new. */
export const conditionOf = (d: Owned): number | null =>
  lifeOf(d.spec) === undefined ? null : (d.condition ?? SOLD_AT);

/** Ticks with power that a second-hand part still works, or null for a part that was bought new. */
export function ticksLeft(d: Owned): number | null {
  const life = lifeOf(d.spec);
  return life === undefined ? null : Math.round(((d.condition ?? SOLD_AT) / SOLD_AT) * life);
}

/** Whole minutes of game time for ticks: a part that still works has one at least. */
export const minutesOf = (ticks: number): number => Math.ceil(ticks / MINUTE);

/** One more tick with power. Returns true when that was its last one. */
export function wearDown(d: Owned): boolean {
  const left = ticksLeft(d),
    life = lifeOf(d.spec);
  if (left === null || left <= 0 || life === undefined) {
    return false;
  }
  d.condition = (SOLD_AT * (left - 1)) / life;
  return left === 1;
}

/** The share of its clock that a part still runs at. */
export const speedLeft = (d: Owned): number => (d.condition === 0 && lifeOf(d.spec) !== undefined ? WORN_SPEED : 1);

/** The share of its price that a second-hand part is still worth: 1 when it has just been bought, and for a new one. */
export const worthLeft = (d: Owned): number => (conditionOf(d) ?? SOLD_AT) / SOLD_AT;

/** What the page is told of a second-hand part: 0 to `SOLD_AT`, and the ticks with power that it still works. */
export interface UsedSnap {
  condition: number;
  ticks: number;
}

export function usedSnap(d: Owned): UsedSnap | undefined {
  const condition = conditionOf(d),
    ticks = ticksLeft(d);
  return condition === null || ticks === null ? undefined : { condition, ticks };
}

/** Is its end so near that the player should act? */
export const isLate = (u: UsedSnap): boolean => u.ticks <= LAST_TICKS;
