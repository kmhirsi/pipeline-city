// The first page of the Jobs window: where the jobs are now, what holds them up, and what clients offer.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { Contracts, Offers } from '@/features/economy/ui/progress/Deals';
import type { Snapshot } from '@/worker/protocol';
import { causeOf } from './cause';
import type * as causes from './cause';
import { goTo, nextIn } from './goTo';
import { useKeepsHeight } from './keepsHeight';
import { Stages } from './Stages';
import { wayOf } from './way';
import type * as way from './way';

const ICON = { shop: 'shop', network: 'net', room: 'home', past: 'clock' } as const;

/** The strip that hangs under the slow step: what is wrong, and the one thing to do. */
function Say({ cause, at }: { cause: causes.Cause | null; at: way.StageId | null }): JSX.Element {
  if (cause === null) {
    return (
      <p class="jw-say calm">
        <Icon name="check" size={20} />
        <span>No job waits. New clients come by themselves.</span>
      </p>
    );
  }
  return (
    <p class={`jw-say at-${at ?? 'door'}`}>
      <Icon name="warn" size={20} />
      <span>
        <b>{cause.head}</b> {cause.text}
      </span>
      <button
        type="button"
        class="k-btn primary"
        onClick={() => {
          goTo(cause);
        }}
      >
        <Icon name={ICON[cause.goal.to]} size={16} /> {cause.label}
      </button>
    </p>
  );
}

export function Now({ s, scope }: { s: Snapshot; scope: Omit<way.Scope, 's'> }): JSX.Element {
  const w = wayOf({ s, ...scope }),
    cause = causeOf({ s, ...scope, w, next: nextIn(s) }),
    stagesRef = useKeepsHeight();
  return (
    <div class="jw-now">
      <div ref={stagesRef}>
        <Stages w={w} />
      </div>
      <Say cause={cause} at={w.slow} />
      <Contracts s={s} />
      <Offers s={s} />
    </div>
  );
}
