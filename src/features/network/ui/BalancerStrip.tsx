// The load balancer over the port table: the way to buy it, the machine it runs on, how it shares, and what it does now.

import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import * as commands from '@/app/commands';
import type { PickerKind } from '@/features/economy/ui/shop/pickerTypes';
import { goTo } from '@/features/jobs/ui/window/goTo';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import type * as rackNet from '../sim/rackNetTypes';
import * as model from './balancerModel';
import { closePorts } from './portTableState';

interface Props {
  b: rackNet.SnapBalancer;
  s: Snapshot;
  machines: readonly MachineSummary[];
}

function Ways({ b }: { b: rackNet.SnapBalancer }): JSX.Element {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <span class="k-seg" role="radiogroup" aria-label="How it shares">
      {model.HOW.map(({ how, name, text }) => (
        <button
          key={how}
          type="button"
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- the kit's segment is a button
          role="radio"
          class={b.how === how ? 'on' : ''}
          data-cue="ui_tab_switch"
          aria-checked={b.how === how}
          title={text}
          onClick={() => {
            commands.setBalancing(how);
          }}
        >
          {name}
        </button>
      ))}
    </span>
  );
}

/** The way to the part that the machine lacks. */
function Need({ kind, machine }: { kind: PickerKind; machine: number }): JSX.Element {
  return (
    <button
      type="button"
      class="k-link"
      data-cue="ui_click"
      onClick={() => {
        closePorts();
        goTo({ goal: { to: 'shop', kind }, machine });
      }}
    >
      Find it in the shop
    </button>
  );
}

function Host({ b, s, machines }: Props): JSX.Element {
  const [pick, setPick] = useState<number | null>(null);
  const id = pick ?? model.proposed(b, machines),
    m = machines.find((x) => x.id === id);
  const move = m ? model.moveTo(b, { m, money: s.sandbox ? Infinity : s.money }) : null;
  return (
    <>
      <span class="pt-host">
        <label>
          on{' '}
          <select
            value={id}
            onChange={(e) => {
              setPick(Number(e.currentTarget.value));
            }}
          >
            {machines.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        {move && (
          <button
            type="button"
            class="k-btn"
            data-cue="ui_click"
            disabled={!move.can}
            onClick={() => {
              commands.installBalancer(id);
              setPick(null);
            }}
          >
            {move.label}
          </button>
        )}
        {b.machine !== null && !move && <Ways b={b} />}
      </span>
      {move !== null && move.note !== '' && (
        <p class={`pt-note ${move.can ? '' : 'warn'}`}>
          {move.note} {move.need && <Need kind={move.need} machine={id} />}
        </p>
      )}
    </>
  );
}

export function BalancerStrip({ b, s, machines }: Props): JSX.Element {
  const { text, tone } = model.balancerLine(b, machines);
  return (
    <section class="pt-lb" aria-label="Load balancer">
      <b>Load balancer</b>
      <Host b={b} s={s} machines={machines} />
      <p class={tone}>
        {text}{' '}
        {b.machine !== null && (
          <button
            type="button"
            class="k-link"
            data-cue="ui_click"
            title="Each shared type goes to the first of its machines again"
            onClick={commands.removeBalancer}
          >
            Take it off
          </button>
        )}
      </p>
    </section>
  );
}
