// One circuit of the room: its breaker with the switch, the bar of what is on it, and each thing with its watts, the hungriest first.
import type { JSX } from 'preact';
import { powerButtonAt, setBreaker, setFeed } from '@/app/commands';
import { machinesView } from '@/app/machinesView';
import { Icon } from '@/core/ui/kit/Icons';
import { nameOfCircuit } from '../sim/circuits';
import * as model from './roomPowerModel';
import { ShopWay } from './ShopWay';
import { Watts } from './Watts';

type Circuit = model.SnapCircuit;
type Row = ReturnType<typeof model.rowsOf>[number];

const percent = (share: number): string => `${(share * 100).toFixed(2)}%`;

function Bar({ c, tone }: { c: Circuit; tone: model.Tone }): JSX.Element {
  const { segments, continuous, rated } = model.barOf(c);
  return (
    <div class="rp-gauge" data-tone={tone}>
      <div
        class="rp-bar"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a bar of boxes: an img element holds no parts
        role="img"
        aria-label={`${model.fmtWatts(c.watts)} of ${model.fmtWatts(c.continuousW)} for all day, ${model.fmtWatts(c.ratedW)} at the most`}
      >
        <i class="rp-over" style={{ left: percent(continuous), width: percent(rated - continuous) }} />
        {segments.map((s) => (
          <i
            key={s.id}
            class="rp-seg"
            data-kind={s.kind}
            style={{ width: percent(s.share) }}
            title={`${s.name}: ${model.fmtWatts(s.watts)}`}
          />
        ))}
        <i class="rp-line" style={{ left: percent(continuous) }} />
        <i class="rp-line end" style={{ left: percent(rated) }} />
      </div>
      <div class="rp-scale" aria-hidden="true">
        <span style={{ right: percent(1 - continuous) }}>{model.fmtWatts(c.continuousW)} all day</span>
        <span style={{ right: percent(1 - rated) }}>{model.fmtWatts(c.ratedW)}</span>
      </div>
    </div>
  );
}

const ICON = { machine: 'pc', gear: 'bolt', air: 'fan' } as const;

/** Moves the cord to the other circuit, where there is an outlet of it. */
function MoveButton({ c, l }: { c: Circuit; l: model.SnapLoad }): JSX.Element | null {
  const to = model.otherOutlet(c, l);
  const { machine, supply } = l;
  if (to === null || machine === undefined || supply === undefined) {
    return null;
  }
  return (
    <button
      type="button"
      class="k-link"
      data-cue="ui_click"
      title={`Move this cord to the ${nameOfCircuit(to).toLowerCase()}`}
      onClick={() => {
        setFeed(machine, supply, to);
      }}
    >
      to {nameOfCircuit(to).toLowerCase()}
    </button>
  );
}

function PowerButton({ machine }: { machine: number }): JSX.Element | null {
  const m = machinesView.value.machines.find((x) => x.id === machine);
  if (!m) {
    return null;
  }
  const word = `Switch ${m.name} ${m.powered ? 'off' : 'on'}`;
  return (
    <button
      type="button"
      class={`k-ibtn rp-power ${m.powered ? 'on' : ''}`}
      data-cue="ui_click"
      aria-label={word}
      aria-pressed={m.powered}
      title={word}
      onClick={() => {
        powerButtonAt(machine);
      }}
    >
      <Icon name="power" size={14} />
    </button>
  );
}

function LoadRow({ c, l }: { c: Circuit; l: Row }): JSX.Element {
  return (
    <li class={l.watts > 0 ? '' : 'idle'} title={l.parts}>
      <i class="rp-key" data-kind={l.kind} aria-hidden="true" />
      <Icon name={ICON[l.kind]} size={15} />
      <span class="rp-name">
        {l.name}
        {l.parts !== undefined && <small>{l.parts}</small>}
      </span>
      <MoveButton c={c} l={l} />
      <Watts w={l.watts} />
      {l.machine === undefined ? <span class="rp-power" /> : <PowerButton machine={l.machine} />}
    </li>
  );
}

function Breaker({ c, cut }: { c: Circuit; cut: boolean }): JSX.Element {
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

export function CircuitCard({ c, cut }: { c: Circuit; cut: boolean }): JSX.Element {
  if (!c.owned) {
    return (
      <section class="rp-card rp-none">
        <h3>{c.name}</h3>
        <p>
          There is one circuit in this room. An electrician can put a second one at the back wall:{' '}
          {model.fmtWatts(c.continuousW)} more for all day.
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
      <ul class="rp-loads">
        {model.rowsOf(c).map((l) => (
          <LoadRow key={l.id} c={c} l={l} />
        ))}
      </ul>
      {c.loads.length === 0 && <p class="rp-empty">Nothing is on it.</p>}
    </section>
  );
}
