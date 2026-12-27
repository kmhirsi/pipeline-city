// The air of the room: its temperature, the heat against what the building takes out, and the air conditioner with its target.
import type { JSX } from 'preact';
import { machinesView } from '@/app/machinesView';
import type { SnapClimate } from '../sim/snapTypes';
import { airState, slowedText } from './airModel';
import { AirUnitBox } from './AirUnitBox';
import { HeatBalance } from './HeatBalance';
import { ShopWay } from './ShopWay';

export function AirCard({ climate, wall }: { climate: SnapClimate; wall: boolean }): JSX.Element {
  const { airC, airCon } = climate;
  const state = airState(climate);
  const slowed = slowedText(climate, machinesView.value.machines);
  return (
    <section class="rp-card" aria-label="Air">
      <header class="rp-head">
        <h3>Air</h3>
        <span class="rp-state" data-tone={state.tone}>
          <i class={`k-led ${state.tone}`} aria-hidden="true" />
          {state.word}
        </span>
      </header>
      <div class="rp-now rp-temp">
        <b>
          {airC.toFixed(1)}
          <small>°C</small>
        </b>
        <span data-tone={state.tone}>{state.say}</span>
      </div>
      {slowed !== null && <p class="rp-slowed">{slowed}</p>}
      <HeatBalance climate={climate} />
      {airCon ? (
        <AirUnitBox climate={climate} air={airCon} wall={wall} />
      ) : (
        <div class="rp-ac rp-none">
          <p>All the power you use becomes heat. An air conditioner moves it out, and takes power for it.</p>
          <ShopWay id="aircon1" />
        </div>
      )}
    </section>
  );
}
