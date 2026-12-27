// What the machine as a whole does, for every part's reading: whether a program runs, and how fast the clocks run.

import { ECONOMY } from '@/features/economy/sim/economy';
import type { Snapshot } from '@/worker/game/game';
import type { PerfState } from './types';
import type { CounterWindow } from './window';

/** The phases in which the machine works for a client: a program runs, or the OS takes a job in. (The boot and the wait for the USB port are nobody's bottleneck.) */
const WORK: ReadonlySet<Snapshot['phase']> = new Set(['running', 'running-os', 'ingesting']);

export const working = (s: Snapshot): boolean => s.powered && WORK.has(s.phase);

/** The machine works and has no second program to go on with while one waits: a wait for a drive or a card is a wait of the whole machine. */
export const alone = (s: Snapshot): boolean =>
  working(s) && (s.os?.queue ?? []).filter((j) => j.state === 'running').length <= 1;

/**
 * How many times faster than their rated clock the parts ran in the window: the firmware and the idle OS run at 12x, the OS boot at 48x, a program at 1x,
 * and a server whose OS is up at one steady rate (`applyBoost`). It is read from the processor's clock (`clock` in the window: the ticks of its clock domain), which gets the same factor as the drives.
 */
export function boostOf(s: Snapshot, w: CounterWindow): number {
  const clock = s.devices.find((d) => d.kind === 'cpu')?.effectiveClock ?? 0;
  const rated = clock * ECONOMY.cpuCyclesPerClock * w.seconds;
  return rated > 0 ? Math.max(1, w.grew('clock') / rated) : 1;
}

/** The state of a part: `busy` when it had something to do in the window. */
export function stateOf(part: { powered: boolean; burnt: boolean; busy: boolean }, w: CounterWindow): PerfState {
  if (part.burnt) {
    return 'dead';
  }
  if (!part.powered) {
    return 'off';
  }
  if (w.seconds === 0) {
    return 'measuring';
  }
  return part.busy ? 'active' : 'idle';
}
