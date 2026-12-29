// The first page of the Jobs window: where the jobs are now, what holds them up, and what clients offer.
import type { JSX } from 'preact';
import { Contracts, Offers } from '@/features/economy/ui/progress/Deals';
import type { Snapshot } from '@/worker/protocol';
import { causeOf } from './cause';
import { nextIn } from './goTo';
import { useKeepsHeight } from './keepsHeight';
import { Say } from './Say';
import { Stages } from './Stages';
import { wayOf } from './way';
import type * as way from './way';

export function Now({ s, scope }: { s: Snapshot; scope: Omit<way.Scope, 's'> }): JSX.Element {
  const w = wayOf({ s, ...scope }),
    cause = causeOf({ s, ...scope, w, next: (kind) => nextIn(s)(kind) === 'now' }),
    stagesRef = useKeepsHeight();
  return (
    <div class="jw-now">
      <div ref={stagesRef}>
        <Stages w={w} />
      </div>
      <Say cause={cause} at={w.slow} only={scope.only} />
      <Contracts s={s} />
      <Offers s={s} />
    </div>
  );
}
