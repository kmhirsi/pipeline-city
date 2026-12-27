// The second page of the Jobs window: the jobs that ended. The list at the left; at the right the average job, or the one that is picked.
import type { JSX } from 'preact';
import { picked } from '@/core/ui/panels/logState';
import type { Snapshot } from '@/worker/protocol';
import { Average, EndedDeals } from './Average';
import { PastJob } from './PastJob';
import { PastList } from './PastList';
import { endedOf } from './way';

export function Past({ s, only }: { s: Snapshot; only: number | null }): JSX.Element {
  const all = endedOf({ s, only }),
    one = all.find((e) => e.id === picked.value);
  if (all.length === 0) {
    return (
      <div class="jw-none">
        <p>No job has ended yet.</p>
        <EndedDeals s={s} />
      </div>
    );
  }
  return (
    <div class="jw-past">
      <PastList all={all} />
      {one ? <PastJob e={one} /> : <Average all={all} s={s} />}
    </div>
  );
}
