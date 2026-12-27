// A memory stick that holds the others back: all sticks run at the speed of the slowest one (`apply.ts`), so an old stick left in slows the whole machine. Pure.
import { deviceSpec, findDevices } from '../board';
import type { Board, InstalledDevice } from '../index';
import type { Alert } from './types';
import { alertOf } from './words';

/** A stick this many times slower than the best one gets the alert. Sticks one or two generations apart (4 to 6 times) cost little, the first stick (33 times) a lot. */
const MUCH_SLOWER = 8;

/** The time a stick takes to answer: its latency at its clock. */
function answerTime(d: InstalledDevice): number {
  const s = deviceSpec(d);
  return s.kind === 'ram' ? s.latency / (d.clock ?? s.clock.base) : Infinity;
}

export function memoryAlerts(board: Board): Alert[] {
  const sticks = findDevices(board, 'ram').filter((d) => d.burnt !== true),
    [best] = sticks.toSorted((a, b) => answerTime(a) - answerTime(b));
  if (!best) {
    return [];
  }
  return sticks
    .map((d) => ({ d, times: answerTime(d) / answerTime(best) }))
    .filter((x) => x.times >= MUCH_SLOWER)
    .map(({ d, times }) =>
      alertOf({
        id: 'slow-stick',
        level: 'warn',
        title: 'Old memory slows the PC',
        text: `All sticks run at the speed of the slowest one, and ${deviceSpec(d).name} takes ${Math.round(times)} times as long as ${deviceSpec(best).name}.`,
        fix: `Turn the PC off and take ${deviceSpec(d).name} out.`,
        part: d.id,
        at: d.id,
      }),
    );
}
