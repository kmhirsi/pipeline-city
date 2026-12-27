// The air of the room: its temperature, the heat against what the building takes out, and the air conditioner with its target.
import type { JSX } from 'preact';
import { setAirCon } from '@/app/commands';
import { Icon } from '@/core/ui/kit/Icons';
import { CIRCUITS } from '../sim/circuits';
import { TARGET_MAX_C, TARGET_MIN_C } from '../sim/climate';
import type { SnapClimate } from '../sim/snapTypes';
import * as model from './roomPowerModel';
import { fmtWatts } from './roomWords';
import { ShopWay } from './ShopWay';
import { Watts } from './Watts';

type AirCon = NonNullable<SnapClimate['airCon']>;

function Step({ by, air }: { by: 1 | -1; air: AirCon }): JSX.Element {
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

/** Which circuit gives it power: a choice once there are two. */
function Outlet({ air }: { air: AirCon }): JSX.Element {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <div class="k-seg" role="group" aria-label="Circuit of the air conditioner">
      {CIRCUITS.map((c) => (
        <button
          type="button"
          key={c.id}
          class={c.id === air.circuit ? 'on' : ''}
          data-cue="ui_tab_switch"
          aria-pressed={c.id === air.circuit}
          onClick={() => {
            setAirCon({ circuit: c.id });
          }}
        >
          {c.name}
        </button>
      ))}
    </div>
  );
}

function AirConditioner({ air, wall }: { air: AirCon; wall: boolean }): JSX.Element {
  return (
    <div class="rp-ac">
      <header>
        <Icon name="fan" size={17} />
        <h4>Air conditioner</h4>
        <button
          type="button"
          role="switch"
          class="rp-breaker"
          data-cue="ui_click"
          aria-checked={air.on}
          aria-label="Air conditioner"
          onClick={() => {
            setAirCon({ on: !air.on });
          }}
        >
          <i aria-hidden="true" />
          <span>{air.on ? 'On' : 'Off'}</span>
        </button>
      </header>
      <div class="rp-target">
        <span>Holds</span>
        <Step by={-1} air={air} />
        <b>
          {air.targetC}
          <small>°C</small>
        </b>
        <Step by={1} air={air} />
      </div>
      <dl class="rp-facts">
        <dt>Heat it moves out</dt>
        <dd>
          <Watts w={air.coolingW} /> <small>of {fmtWatts(air.maxW)}</small>
        </dd>
        <dt>Power it takes</dt>
        <dd>
          <Watts w={air.drawW} />
        </dd>
      </dl>
      {wall && <Outlet air={air} />}
    </div>
  );
}

export function AirCard({ climate, wall }: { climate: SnapClimate; wall: boolean }): JSX.Element {
  const { airC, heatW, heldW, airCon } = climate;
  const state = model.airState(climate);
  const share = Math.min(1, heatW / heldW);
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
      <div class="rp-heat" data-tone={heatW > heldW ? 'warn' : 'ok'}>
        <span>
          <Watts w={heatW} /> of heat comes in
        </span>
        <i class="rp-thin" aria-hidden="true">
          <i style={{ width: `${(share * 100).toFixed(1)}%` }} />
        </i>
        <span>The building takes {fmtWatts(heldW)} out by itself</span>
      </div>
      {airCon ? (
        <AirConditioner air={airCon} wall={wall} />
      ) : (
        <div class="rp-ac rp-none">
          <p>All the power you use becomes heat. An air conditioner moves it out, and takes power for it.</p>
          <ShopWay id="aircon1" />
        </div>
      )}
    </section>
  );
}
