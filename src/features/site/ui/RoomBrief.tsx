// The room's circuits in short, for the Power tab of the Machine drawer: a line for each, and the button that opens the Room power window.
import type { JSX } from 'preact';
import { siteView } from '@/app/siteView';
import { roomPowerOpen } from '@/core/ui/state';
import { batteryName, batteryState } from './batteryModel';
import * as model from './roomPowerModel';
import { fmtWatts } from './roomWords';
import type * as words from './roomWords';

/** One thing that gives power: what it carries of what it can, and what is wrong with it. */
function Row({ name, now, state }: { name: string; now: string; state: words.State }): JSX.Element {
  return (
    <div class="rp-row">
      <i class={`k-led ${state.tone}`} aria-hidden="true" />
      <span>{name}</span>
      <b>{now}</b>
      {state.tone !== 'ok' && (
        <small>
          {state.word}. {state.say}
        </small>
      )}
    </div>
  );
}

const share = (watts: number, of: number): string => `${fmtWatts(watts)} of ${fmtWatts(of)}`;

export function RoomBrief(): JSX.Element | null {
  const site = siteView.value;
  if (!site) {
    return null;
  }
  return (
    <section class="rp-brief" aria-label="Room power">
      <h3>The circuits of the room</h3>
      {site.power.circuits
        .filter((c) => c.owned)
        .map((c) => (
          <Row
            key={c.id}
            name={`${c.name}, ${c.amps} A`}
            now={share(c.watts, c.continuousW)}
            state={model.stateOf(c, site.power.cut)}
          />
        ))}
      {site.power.batteries.map((b) => (
        <Row key={b.rack} name={batteryName(b)} now={share(b.watts, b.maxW)} state={batteryState(b)} />
      ))}
      <button
        type="button"
        class="k-btn sm"
        data-cue="ui_click"
        onClick={() => {
          roomPowerOpen.value = true;
        }}
      >
        Open Room power
      </button>
    </section>
  );
}
