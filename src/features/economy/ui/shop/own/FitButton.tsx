// The press that fits a part of Parts, the same in the shop, in Parts and on a part's card.
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the buy box, the counts, the news and the tiles' buttons
import './own.css';
import type { JSX } from 'preact';
import { fitOrAsk } from '@/features/os/ui/setup/fitOrAsk';
import { fitWord, fitWordShort } from './own';
import type * as own from './own';
import { keepFromTile } from './keepFromTile';

/** What the press does, for the button's hover text. */
function fitTitle({ parts, out }: own.FitPlan): string {
  if (out !== null) {
    return `It takes the place of ${out}, which goes to Parts`;
  }
  return parts.length === 1 ? 'It goes in its free place' : `They go in ${parts.length} free places`;
}

/** `kind`: the classes of the button (`k-btn` in a part's box, the others on a tile); a part that is no better than the one it replaces is a quiet button. */
export function FitButton({ plan, kind }: { plan: own.FitPlan; kind: string }): JSX.Element {
  return (
    <button
      type="button"
      class={`${kind} ${plan.isDown ? '' : 'primary'}`}
      data-cue="ui_confirm"
      aria-label={fitWord(plan)}
      title={fitTitle(plan)}
      onPointerDown={keepFromTile}
      onClick={(e) => {
        keepFromTile(e);
        fitOrAsk(plan.parts);
      }}
    >
      {kind === 'k-btn' ? fitWord(plan) : fitWordShort(plan)}
    </button>
  );
}
