// The air conditioner in the Air card: its switch, its target, what it moves for what it takes, and its circuit.
import type { JSX } from 'preact';
import { setAirCon } from '@/app/commands';
import { Icon } from '@/core/ui/kit/Icons';
import { CIRCUITS } from '../sim/circuits';
import type { SnapAirCon, SnapClimate } from '../sim/snapTypes';
import { gainText } from './airModel';
import { fmtWatts } from './roomWords';
import { TargetPicker } from './TargetPicker';
import { Watts } from './Watts';

/** Which circuit gives it power: a choice once there are two. */
function Outlet({ air }: { air: SnapAirCon }): JSX.Element {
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

function Head({ air }: { air: SnapAirCon }): JSX.Element {
  return (
    <header>
      <Icon name="fan" size={17} />
      <h4>{air.name}</h4>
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
  );
}

/** `wall`: the room has its second circuit. */
export function AirUnitBox({
  climate,
  air,
  wall,
}: {
  climate: SnapClimate;
  air: SnapAirCon;
  wall: boolean;
}): JSX.Element {
  return (
    <div class="rp-ac">
      <Head air={air} />
      <TargetPicker climate={climate} air={air} />
      <dl class="rp-facts">
        <dt>Heat it moves out</dt>
        <dd>
          <Watts w={air.coolingW} /> <small>of {fmtWatts(air.maxW)}</small>
        </dd>
        <dt>Power it takes</dt>
        <dd>
          <Watts w={air.drawW} />
        </dd>
        <dt>It moves</dt>
        <dd>{gainText(air.gain)}</dd>
      </dl>
      {wall && <Outlet air={air} />}
    </div>
  );
}
