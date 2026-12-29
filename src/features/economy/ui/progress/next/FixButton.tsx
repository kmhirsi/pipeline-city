// The button of an advice, the same on every screen: what it does, and what it costs.
import type { JSX } from 'preact';
import { fmtMoney } from '@/core/ui/logic';
import type { Advice, Fix } from './advice';
import { press } from './nextGo';

/** What it costs, on the button: a free fix says so. A button that only leads somewhere costs nothing by itself. */
function costOf({ price, act }: Fix): string {
  if (price !== undefined) {
    return fmtMoney(price);
  }
  return 'send' in act ? 'free' : '';
}

export function FixButton({ advice, small = false }: { advice: Advice; small?: boolean }): JSX.Element | null {
  const { fix, head } = advice;
  if (!fix) {
    return null;
  }
  const cost = costOf(fix);
  return (
    <button
      type="button"
      class={`k-btn ${small ? 'sm' : 'primary'}`}
      data-cue="ui_click"
      aria-label={`${fix.label}${cost === '' ? '' : `, ${cost}`}: ${head}`}
      onClick={() => {
        press(advice);
      }}
    >
      {fix.label}
      {cost !== '' && <span class="nl-cost">{cost}</span>}
    </button>
  );
}
