// A thermal-magnetic breaker, as a home has it (SITE.md "The breaker"). A strip of two metals warms with the square of the current and lets go when it is
// hot; a coil lets go at once in a short circuit (characteristic B). Pure numbers: 1 is the rating.

import type { Breaker } from './types';

/** The strip follows the load over this many ticks (a tick is a second). */
const TAU = 190;
/** It lets go here: the rating holds for ever, 130 % takes about 3 minutes, 200 % less than one. */
const TRIP_HEAT = 1.05;
/** What 80 % of the rating brings it to in the end: over it, the wire carries more than it is made for all day. */
export const WARM_HEAT = 0.64;
/** The wire counts as cool again under this. */
export const COOL_HEAT = 0.55;
/** The coil lets go at once at this many times the rating: characteristic B does it somewhere from 3 to 5. */
const MAGNETIC = 5;
/** A strip that has let go must cool to this before the switch holds. */
const LATCH_HEAT = 0.9;

/** The share of the rating that a wire may carry all day. */
export const CONTINUOUS = 0.8;

export const newBreaker = (): Breaker => ({ closed: true, heat: 0 });

/** One tick at `load` times the rating. True when it lets go now. */
export function stepBreaker(b: Breaker, load: number): boolean {
  const end = b.closed ? load * load : 0;
  b.heat = end + (b.heat - end) * Math.exp(-1 / TAU);
  if (!b.closed || (b.heat < TRIP_HEAT && load < MAGNETIC)) {
    return false;
  }
  b.closed = false;
  return true;
}

/** In how many ticks it lets go if the load stays as it is, or null when it holds. */
export function ticksToTrip(b: Breaker, load: number): number | null {
  const end = load * load;
  return b.closed && end > TRIP_HEAT
    ? Math.max(1, Math.ceil(TAU * Math.log((end - b.heat) / (end - TRIP_HEAT))))
    : null;
}

/** Ticks until the switch of a breaker that let go holds again: 0 when it does. */
export const ticksToLatch = (b: Breaker): number =>
  b.closed || b.heat <= LATCH_HEAT ? 0 : Math.ceil(TAU * Math.log(b.heat / LATCH_HEAT));

/** How near it is to letting go, 0 cold to 1. */
export const strain = (b: Breaker): number => Math.min(1, b.heat / TRIP_HEAT);
