// The battery supply of a rack: how full its cells are, how long they carry what hangs on it, and what that is.
import type { JSX } from 'preact';
import { fmtTicks } from '@/core/ui/logic';
import type { SnapBattery } from '../sim/snapTypes';
import { batteryName, batteryState } from './batteryModel';
import { LoadList } from './LoadList';
import { fmtWatts } from './roomWords';
import { Watts } from './Watts';

/** From here on the exact time says nothing. */
const LONG_TICKS = 3 * 3600;

function lasts(ticks: number | null): string {
  if (ticks === null) {
    return 'nothing to carry';
  }
  return ticks > LONG_TICKS ? 'carries this load for hours' : `carries this load ${fmtTicks(ticks)}`;
}

const percent = (share: number): string => `${Math.round(share * 100)}%`;

export function BatteryCard({ b }: { b: SnapBattery }): JSX.Element {
  const state = batteryState(b);
  return (
    <section class="rp-card" aria-label={batteryName(b)}>
      <header class="rp-head">
        <h3>{batteryName(b)}</h3>
        <span class="rp-state" data-tone={state.tone}>
          <i class={`k-led ${state.tone}`} aria-hidden="true" />
          {state.word}
        </span>
      </header>
      <div class="rp-now">
        <Watts w={b.watts} />
        <span data-tone={state.tone}>{state.say}</span>
      </div>
      <div class="rp-cells" data-tone={state.tone}>
        <i class="rp-thin" aria-hidden="true">
          <i style={{ width: percent(b.charge) }} />
        </i>
        <span>{percent(b.charge)} full</span>
        <span>{lasts(b.leftIn)}</span>
        <span>{fmtWatts(b.maxW)} at the most</span>
        {b.health < 0.995 && <span>cells hold {percent(b.health)} of new</span>}
      </div>
      <LoadList here="battery" loads={b.loads} />
    </section>
  );
}
