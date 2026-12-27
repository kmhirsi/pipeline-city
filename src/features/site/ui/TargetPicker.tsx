// The target of the air conditioner, and what each target costs: a bar for each degree, as high as the watts that it takes to hold it with the heat of now.
import type { JSX } from 'preact';
import { setAirCon } from '@/app/commands';
import { TARGET_MAX_C, TARGET_MIN_C } from '../sim/climate';
import type { SnapAirCon, SnapClimate } from '../sim/snapTypes';
import { targetCosts, tradeText } from './airModel';
import { fmtWatts } from './roomWords';

function Step({ by, air }: { by: 1 | -1; air: SnapAirCon }): JSX.Element {
  const to = air.targetC + by;
  return (
    <button
      type="button"
      class="k-ibtn rp-step"
      data-cue="ui_click"
      aria-label={by > 0 ? 'One degree warmer' : 'One degree cooler'}
      disabled={to < TARGET_MIN_C || to > TARGET_MAX_C}
      onClick={() => {
        setAirCon({ targetC: to });
      }}
    >
      {by > 0 ? '+' : '\u2212'}
    </button>
  );
}

export function TargetPicker({ climate, air }: { climate: SnapClimate; air: SnapAirCon }): JSX.Element {
  const costs = targetCosts(climate, air);
  return (
    <>
      <div class="rp-target">
        <span>Holds</span>
        <Step by={-1} air={air} />
        <b>
          {air.targetC}
          <small>°C</small>
        </b>
        <Step by={1} air={air} />
      </div>
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles */}
      <div class="rp-costs" role="group" aria-label="What each temperature costs">
        {costs.map((c) => (
          <button
            type="button"
            key={c.targetC}
            data-cue="ui_click"
            data-kind={c.kind}
            aria-pressed={c.targetC === air.targetC}
            aria-label={`${c.targetC} °C, ${c.kind === 'over' ? 'too much heat for this unit' : fmtWatts(c.drawW)}`}
            onClick={() => {
              setAirCon({ targetC: c.targetC });
            }}
          >
            <i style={{ height: `${(c.share * 100).toFixed(1)}%` }} />
            <span>{c.targetC}</span>
          </button>
        ))}
      </div>
      <p class="rp-trade">{tradeText(costs, air.targetC)}</p>
    </>
  );
}
