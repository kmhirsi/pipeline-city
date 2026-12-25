// The game's numbers for the Performance overlay: every snapshot of the worker goes in, also while the overlay is off.
import { effect } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { snapshot } from '@/app/store';
import { PerfFeed } from './perfFeed';
import { slowedLine } from './perfModel';

/** `slowed`: "Slowed by the RAM", for the tag of the PC; null while the overlay is off or nothing holds the PC back. */
export function useGameFeed(): { feed: PerfFeed; slowed: string | null } {
  const feed = useMemo(() => new PerfFeed(), []);
  useEffect(
    () =>
      effect(() => {
        if (snapshot.value) {
          feed.feed(snapshot.value);
        }
      }),
    [feed],
  );
  return { feed, slowed: slowedLine(feed.now.value) };
}
