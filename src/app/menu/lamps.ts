// The room's lamps while the main menu shows. They go down behind a screen that stands over the menu, so its words read, and while the room is changed for
// another game: nothing is seen to jump, and no card says "wait". They come up again on the room that is ready.
import { computed, signal } from '@preact/signals';
import { standIn } from '../firstSnapshot';
import { behindMenu, played, snapshot, starting } from '../gameSignals';
import { stillAsked } from './stillTool';

/** One of the menu's screens is open over it (`core/ui/panels/MenuLayer.tsx` sets it). */
export const menuUnder = signal(false);

/** The room behind the menu waits for a game: the player's choice, or the saved one that comes back. (Its room stands already as the page loads: `standIn`.) */
const swaps = computed(() => !snapshot.value && !standIn.value && (starting.value || behindMenu.value));
const down = computed(() => played.value === null && (menuUnder.value || swaps.value));

/** How long the lamps take from full to out, and back (s). */
const DOWN_S = 0.45,
  UP_S = 0.9;
/** The light comes in this many steps: the room sums its baked light again at each. */
const STEPS = 24;

let at = 1;

/** Are the lamps on their way up or down? */
export const lampsMove = (): boolean => at !== (down.peek() ? 0 : 1);

/** `dt` seconds on: how much of their light the lamps give now (1: all). */
export function lampsStep(dt: number): number {
  if (stillAsked()?.dark === true) {
    return 0;
  }
  at = down.peek() ? Math.max(0, at - dt / DOWN_S) : Math.min(1, at + dt / UP_S);
  // (by eye, a lamp that dims evenly gives its light squared)
  return Math.round(at * at * STEPS) / STEPS;
}
