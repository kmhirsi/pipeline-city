// The strip that hangs under the slow step: what is wrong, and the one thing to do. The next step (`economy/ui/progress/next`) says it when it has something.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { FixButton } from '@/features/economy/ui/progress/next/FixButton';
import { adviceAt } from '@/features/economy/ui/progress/next/nextNow';
import type * as causes from './cause';
import { goTo } from './goTo';
import type * as way from './way';

const ICON = { network: 'net', room: 'home', past: 'clock' } as const;

/** The button of a cause that has no advice: it shows more of it. A part is named by the adviser alone, so the shop has none here. */
function look({ goal, machine, label }: causes.Cause): {
  goal: Exclude<causes.Cause['goal'], { to: 'shop' }>;
  machine: number | null;
  label: string;
} {
  return goal.to === 'shop'
    ? { goal: { to: 'past' }, machine: null, label: 'See where time goes' }
    : { goal, machine, label };
}

/** `only`: the machine that the window speaks of; null: all. */
export function Say({
  cause,
  at,
  only,
}: {
  cause: causes.Cause | null;
  at: way.StageId | null;
  only: number | null;
}): JSX.Element {
  const advice = adviceAt(only);
  if (advice) {
    return (
      <p class={`jw-say at-${at ?? 'door'}`}>
        <Icon name="warn" size={20} />
        <span>
          <b>{advice.head}.</b> {advice.why}
        </span>
        <FixButton advice={advice} />
      </p>
    );
  }
  if (cause === null) {
    return (
      <p class="jw-say calm">
        <Icon name="check" size={20} />
        <span>No job waits. New clients come by themselves.</span>
      </p>
    );
  }
  const go = look(cause);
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
          goTo(go);
        }}
      >
        <Icon name={ICON[go.goal.to]} size={16} /> {go.label}
      </button>
    </p>
  );
}
