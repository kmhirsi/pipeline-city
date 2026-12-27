// One circuit of the room: its breaker with the switch, the bar of what is on it, and each thing with its watts, the hungriest first.
import type { JSX } from 'preact';
import { setBreaker } from '@/app/commands';
import type { SnapCircuit } from '../sim/snapTypes';
import { LoadList } from './LoadList';
import * as model from './roomPowerModel';
import { fmtWatts } from './roomWords';
import type * as words from './roomWords';
import { ShopWay } from './ShopWay';
import { Watts } from './Watts';

const percent = (share: number): string => `${(share * 100).toFixed(2)}%`;

function Bar({ c, tone }: { c: SnapCircuit; tone: words.Tone }): JSX.Element {
  const { segments, continuous, rated } = model.barOf(c);
  return (
    <div class="rp-gauge" data-tone={tone}>
      <div
        class="rp-bar"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a bar of boxes: an img element holds no parts
        role="img"
        aria-label={`${fmtWatts(c.watts)} of ${fmtWatts(c.continuousW)} for all day, ${fmtWatts(c.ratedW)} at the most`}
      >
        <i class="rp-over" style={{ left: percent(continuous), width: percent(rated - continuous) }} />
        {segments.map((s) => (
          <i
            key={s.id}
            class="rp-seg"
            data-kind={s.kind}
            style={{ width: percent(s.share) }}
            title={`${s.name}: ${fmtWatts(s.watts)}`}
          />
        ))}
        <i class="rp-line" style={{ left: percent(continuous) }} />
        <i class="rp-line end" style={{ left: percent(rated) }} />
      </div>
      <div class="rp-scale" aria-hidden="true">
        <span style={{ right: percent(1 - continuous) }}>{fmtWatts(c.continuousW)} all day</span>
        <span style={{ right: percent(1 - rated) }}>{fmtWatts(c.ratedW)}</span>
      </div>
    </div>
  );
}

function Breaker({ c, cut }: { c: SnapCircuit; cut: boolean }): JSX.Element {
  const hot = !c.closed && c.latchIn > 0;
  return (
    <button
      type="button"
      role="switch"
      class="rp-breaker"
      data-cue="ui_click"
      data-tripped={hot}
      aria-checked={c.closed}
      aria-label={`Breaker of the ${c.name.toLowerCase()}`}
      disabled={hot || cut}
      title={c.closed ? 'Switch the breaker off: all that is on it stops' : 'Switch the breaker on'}
      onClick={() => {
        setBreaker(c.id, !c.closed);
      }}
    >
      <i aria-hidden="true" />
      <span>{c.closed ? 'On' : 'Off'}</span>
    </button>
  );
}

export function CircuitCard({ c, cut }: { c: SnapCircuit; cut: boolean }): JSX.Element {
  if (!c.owned) {
    return (
      <section class="rp-card rp-none">
        <h3>{c.name}</h3>
        <p>
          There is one circuit in this room. An electrician can put a second one at the back wall:{' '}
          {fmtWatts(c.continuousW)} more for all day.
        </p>
        <ShopWay id="circuit20" />
      </section>
    );
  }
  const state = model.stateOf(c, cut);
  return (
    <section class="rp-card" aria-label={c.name}>
      <header class="rp-head">
        <h3>{c.name}</h3>
        <span class="rp-amps">{c.amps} A</span>
        <span class="rp-state" data-tone={state.tone}>
          <i class={`k-led ${state.tone}`} aria-hidden="true" />
          {state.word}
        </span>
        <Breaker c={c} cut={cut} />
      </header>
      <div class="rp-now">
        <Watts w={c.watts} />
        <span data-tone={state.tone}>{state.say}</span>
      </div>
      <Bar c={c} tone={state.tone} />
      <LoadList here={c.id} loads={c.loads} />
    </section>
  );
}
