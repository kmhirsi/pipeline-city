// The button under an advice of the Airflow overlay.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { fmtMoney } from '@/core/ui/logic';
import type { HeatAdvice, HeatFix as Fix, HeatKind } from '../../sim/heat/types';
import { getSpec } from '../../sim/specs';
import { fixLabel } from './heatWords';

/** What a click does; null: this world has no way to do it (no button then). */
export type OnFix = (fix: Fix, machine: number) => (() => void) | null;

interface FixProps {
  advice: HeatAdvice;
  kind: HeatKind;
  /** The whole width of the card, with the price. */
  wide?: boolean;
  go: (() => void) | null;
}

export function HeatFixButton({ advice, kind, wide = false, go }: FixProps): JSX.Element | null {
  const label = fixLabel(advice, kind),
    price = advice.fix?.do === 'shop' ? getSpec(advice.fix.id)?.price : undefined;
  return label === null || !go ? null : (
    <button type="button" class={`ht-fix ${wide ? 'wide' : ''}`} data-cue="ui_click" onClick={go}>
      <span>{label}</span>
      <span class="ht-go">
        {wide && price !== undefined && <span class="ht-price">{fmtMoney(price)}</span>}
        <Icon name="next" size={15} />
      </span>
    </button>
  );
}
