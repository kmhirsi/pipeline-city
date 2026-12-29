// The advice as the player reads it: it does not jump (docs/UI.md "The next step"). A problem must stand for some readings before it shows, and be away for some before it
// goes; the one that shows keeps its place until a worse kind comes. What stops a machine, and a thing that the player did, count at once. Pure.
import * as advices from './advice';

/** Readings (`nextNow.ts` takes two in a second) that a problem must stand before it shows. */
const STAND = 6;
/** And that it must be away before it goes: jobs come and go, and the button must not leave under the pointer. */
const GONE = 16;

type Advice = advices.Advice;

interface Seen {
  advice: Advice;
  /** In how many readings it was there, and how many it is away. */
  there: number;
  away: number;
}

export interface Steady {
  /** What shows, the first line first. */
  list: readonly Advice[];
  seen: readonly Seen[];
  /** What the player has done so far. */
  deeds: string;
}

export const NOTHING: Steady = { list: [], seen: [], deeds: '' };

const isUrgent = ({ weight }: Advice): boolean => weight === 'stopped';

/** What shows now, from what showed and the advice of this moment. */
export function settle(was: Steady, now: readonly Advice[], deeds: string): Steady {
  const isDeed = deeds !== was.deeds,
    kept = was.seen
      .filter((x) => now.every((a) => a.id !== x.advice.id))
      .map(({ advice, there, away }) => ({ advice, there, away: away + 1 })),
    here = now.map((advice) => ({
      advice,
      there: isDeed ? STAND : (was.seen.find((x) => x.advice.id === advice.id)?.there ?? 0) + 1,
      away: 0,
    })),
    // (what is away for a moment keeps its last words; a deed or a machine that runs again ends it at once)
    seen = [...here, ...kept.filter((x) => !isDeed && !isUrgent(x.advice) && x.away < GONE)],
    list = advices.ranked(seen.filter((x) => x.there >= STAND || isUrgent(x.advice)).map((x) => x.advice)),
    [best] = list,
    first = list.find((x) => x.id === was.list[0]?.id);
  return {
    list:
      best && first && advices.classOf(first) === advices.classOf(best)
        ? [first, ...list.filter((x) => x !== first)]
        : list,
    seen,
    deeds,
  };
}
