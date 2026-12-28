// The one more line of the tag: what a change of parts did, else in the room what slows the machine (from the Performance overlay).
import { effect } from '@preact/signals';
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { useGameFeed } from '../perf/gameFeed';
import { feedChange, partChange } from './changeFeed';
import { ChangeNote } from './ChangeNote';
import { statusView } from './statusView';

/** `feed`: the numbers of the Performance overlay, which one of the two lines reads. */
export function useTagNote(): { feed: ReturnType<typeof useGameFeed>['feed']; note: JSX.Element | null } {
  const { feed, slowed } = useGameFeed(),
    change = partChange.value;
  useEffect(() => effect(feedChange), []);
  if (change) {
    return { feed, note: <ChangeNote change={change} /> };
  }
  return {
    feed,
    note: statusView.value === 'room' && slowed !== null ? <span class="pf-slowed">{slowed}</span> : null,
  };
}
