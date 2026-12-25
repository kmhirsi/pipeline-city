// The overlay's content now: the parts in the player's words, and what slows the PC. Pure.
import type { PerfNow } from './perfFeed';
import * as words from './perfItems';
import { casePills } from './perfPick';
import { grouped } from './perfRest';

type PerfItem = words.PerfItem;

export interface PerfModel {
  powered: boolean;
  /** Each part. */
  items: PerfItem[];
  /** The board's: each part, and those of a kind that rest as one. */
  cards: PerfItem[];
  /** All of these and the drives together, by id. */
  byId: ReadonlyMap<string, PerfItem>;
  /** The spec of the processor, for its die. */
  cpu: string | null;
  /** The case's pills, the best first; `shown`: the ids on screen now. */
  pills: (shown: ReadonlySet<string>) => PerfItem[];
}

export function modelOf(now: PerfNow): PerfModel {
  const { readings, bottleneck, aiCards } = now,
    items = words.itemsOf(readings, bottleneck, aiCards),
    cards = grouped(items),
    drives = words.drivesOf(readings, items);
  return {
    powered: now.powered,
    items,
    cards,
    byId: new Map([...items, ...cards, ...(drives ? [drives] : [])].map((it) => [it.id, it])),
    cpu: now.cpu,
    pills: (shown) => casePills(readings, items, shown),
  };
}

/** "Slowed by the RAM", for the tag of the PC in the room; null: nothing holds it back. */
export const slowedLine = (now: PerfNow | null): string | null =>
  now === null ? null : words.slowedBy(now.bottleneck, words.itemsOf(now.readings, now.bottleneck, now.aiCards));
