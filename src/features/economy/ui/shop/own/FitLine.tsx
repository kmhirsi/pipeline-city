import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import type { Snapshot } from '@/worker/game/game';
import { FitButton } from './FitButton';
import { fitPlan } from './own';
import type * as own from './own';

/** The next step of a part that lies in Parts: one press fits it, or the reason why it cannot go in. */
export function FitLine({ s, spare }: { s: Snapshot; spare: own.Own['spare'] }): JSX.Element | null {
  const plan = fitPlan(s, spare),
    [first] = spare;
  if (first === undefined) {
    return null;
  }
  if (plan === null) {
    const queued = s.pendingSwaps.some((p) => spare.some((x) => x.id === p.invId));
    return (
      <p class="bb-why">
        <Icon name={queued ? 'clock' : 'lock'} size={12} />
        {queued ? 'It goes in when the job is done' : (first.reason ?? 'No free place for it in this machine')}
      </p>
    );
  }
  return <FitButton plan={plan} kind="k-btn" />;
}
