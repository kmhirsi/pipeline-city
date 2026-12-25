// The one rule for the light of the power rails, on the motherboard and on every card: a rail lights only in the power view (`powerLens`). Everywhere else,
// the boot and the other views too, it is plain copper. The light fades in and out on the switch.
import { powerLens } from '@/app/hover';

/** How long the rails take to light or go dark on the switch (ms). */
export const RAIL_FADE_MS = 250;

let to = 0,
  from = 0,
  since = -Infinity;

const at = (now: number): number => from + (to - from) * Math.min(1, Math.max(0, (now - since) / RAIL_FADE_MS));

/** How lit the power rails are at `now` (real ms, `performance.now()`), 0 to 1. At 0 the caller does no work for them. */
export function railLight(now: number): number {
  const want = Number(powerLens.peek());
  if (want !== to) {
    from = at(now);
    to = want;
    since = now;
  }
  return at(now);
}
