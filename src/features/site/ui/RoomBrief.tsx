// The room's circuits in short, for the Power tab of the Machine drawer: a line for each, and the button that opens the Room power window.
import type { JSX } from 'preact';
import { siteView } from '@/app/siteView';
import { roomPowerOpen } from '@/core/ui/state';
import { fmtWatts, stateOf } from './roomPowerModel';

export function RoomBrief(): JSX.Element | null {
  const site = siteView.value;
  if (!site) {
    return null;
  }
  return (
    <section class="rp-brief" aria-label="Room power">
      <h3>Room power</h3>
      {site.power.circuits
        .filter((c) => c.owned)
        .map((c) => {
          const state = stateOf(c, site.power.cut);
          return (
            <div key={c.id} class="rp-row">
              <i class={`k-led ${state.tone}`} aria-hidden="true" />
              <span>
                {c.name}, {c.amps} A
              </span>
              <b>
                {fmtWatts(c.watts)} of {fmtWatts(c.continuousW)}
              </b>
              {state.tone !== 'ok' && (
                <small>
                  {state.word}. {state.say}
                </small>
              )}
            </div>
          );
        })}
      <button
        type="button"
        class="k-btn sm"
        data-cue="ui_click"
        onClick={() => {
          roomPowerOpen.value = true;
        }}
      >
        What is on it, and the air
      </button>
    </section>
  );
}
