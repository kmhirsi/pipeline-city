// The game's numbers for the Performance overlay: every snapshot of the worker goes in, also while the overlay is off.
import { effect, signal } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { inView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { PerfFeed } from './perfFeed';
import { slowedLine } from './perfModel';

/** The feed of the machine in view, for the Machine window. */
export const feedInView = signal<PerfFeed | null>(null);

/** `slowed`: "Slowed by the RAM", for the tag of the PC; null while the overlay is off or nothing holds the PC back. Another machine in view starts a new feed. */
export function useGameFeed(): { feed: PerfFeed; slowed: string | null } {
  const machine = inView.value;
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- the numbers of one machine: the id asks for a new feed
  const feed = useMemo(() => new PerfFeed(), [machine]);
  useEffect(() => {
    feedInView.value = feed;
    return effect(() => {
      if (snapshot.value) {
        feed.feed(snapshot.value);
      }
    });
  }, [feed]);
  return { feed, slowed: slowedLine(feed.now.value) };
}
