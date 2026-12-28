// One more machine like this one, in the foot of the Machine drawer: a press buys it, builds it, puts it in the room and starts it. The drawer stays, on the new
// machine, so the next one is one more press. The small button shows what is in it. Nothing shows while there is nothing to copy (`canCopy`).
import type { JSX } from 'preact';
import { copyMachine } from '@/app/commands';
import { Icon } from '@/core/ui/kit/Icons';
import { fmtMoney } from '@/core/ui/logic';
import { copyOpen } from '@/core/ui/state';
import { canCopy, copyPlan, copyTitle } from './copyView';
import { PowerShort } from './PowerShort';

/** `before` runs first: on a phone the drawer would lie over the window. */
export function CopyFootButton({ before }: { before: () => void }): JSX.Element | null {
  const plan = canCopy.value ? copyPlan.value : null,
    look = (): void => {
      before();
      copyOpen.value = true;
    };
  return (
    plan && (
      <>
        {plan.why === null && <PowerShort id="copy" />}
        <span class="cw-more">
          <button
            type="button"
            class={`k-btn ${plan.why === null ? 'primary' : ''}`}
            data-cue="ui_confirm"
            title={
              plan.why === null
                ? `${copyTitle.value}: bought, built, put in the room and started`
                : `Not now: ${plan.why}. Press to see its parts`
            }
            onClick={plan.why === null ? () => copyMachine() : look}
          >
            <Icon name={plan.why === null ? 'copy' : 'lock'} size={15} />
            One more <b>{fmtMoney(plan.total)}</b>
          </button>
          <button
            type="button"
            class="k-btn"
            data-cue="ui_click"
            aria-label="What is in it"
            title="Its parts, and what each one costs"
            onClick={look}
          >
            <Icon name="list" size={15} />
          </button>
        </span>
      </>
    )
  );
}
