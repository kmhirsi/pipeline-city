// Which parts the Performance overlay shows at a level, the most useful first. Pure.
import type { PerfReading } from '../../render/perf/types';
import * as words from './perfItems';
import { grouped } from './perfRest';

type PerfItem = words.PerfItem;

/** The most pills on the case, and cards on the board: more would hide the machine. */
const MAX_CASE = 5;
const MAX_BOARD = 8;
/** What a part that shows now is worth more than one that does not: two parts of the same use do not change places. */
const STAY = 0.15;

/** The bottleneck first, then the processor and the RAM (the player looks for them), then the most used. */
function worth(it: PerfItem, shown: ReadonlySet<string>): number {
  const core = it.kind === 'cpu' || it.kind === 'ram' ? 1 : 0,
    slow = it.why === null ? 0 : 4;
  return slow + core + (it.bar ?? -0.2) + (shown.has(it.id) ? STAY : 0);
}

const top = (items: PerfItem[], shown: ReadonlySet<string>, max: number): PerfItem[] =>
  items
    .filter((it) => !it.spare && it.state !== 'off')
    .toSorted((a, b) => worth(b, shown) - worth(a, shown))
    .slice(0, max);

/** The pills of the case view: the drives are one. `shown`: the ids on screen now. */
export function casePills(
  readings: readonly PerfReading[],
  items: readonly PerfItem[],
  shown: ReadonlySet<string>,
): PerfItem[] {
  const drives = words.drivesOf(readings, items),
    others = items.filter((it) => it.kind !== 'storage');
  return top(grouped(drives ? [...others, drives] : others), shown, MAX_CASE);
}

/** The cards of the board view, of the parts that are in view. */
export const boardCards = (items: readonly PerfItem[], shown: ReadonlySet<string>): PerfItem[] =>
  top([...items], shown, MAX_BOARD);
