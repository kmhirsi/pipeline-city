// The load balancer over the port table: the way to buy it, the machine it runs on, how it shares, and what it does now.

import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import * as commands from '@/app/commands';
import { ShopLink } from '@/features/economy/ui/shop/ShopLink';
import { openApps } from '@/features/os/ui/apps/openApps';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import type * as rackNet from '../sim/rackNetTypes';
import * as model from './balancerModel';
import { BalancerWays } from './BalancerWays';
import { closePorts } from './portTableState';

interface Props {
  b: rackNet.SnapBalancer;
  s: Snapshot;
  machines: readonly MachineSummary[];
  /** The player splits the clients by hand. */
  hand: boolean;
}

function Host({ b, s, machines }: Omit<Props, 'hand'>): JSX.Element {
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
        {b.machine !== null && !move && <BalancerWays b={b} />}
      </span>
      {move !== null && move.note !== '' && (
        <p class={`pt-note ${move.can ? '' : 'warn'}`}>
          {move.note} {move.need && <ShopLink kind={move.need} machine={id} before={closePorts} />}
        </p>
      )}
    </>
  );
}

export function BalancerStrip({ b, s, machines, hand }: Props): JSX.Element {
  const { word, text, tone } = model.balancerLine(b, machines, hand);
  return (
    <section class="pt-lb" aria-label="Load balancer">
      <b>Load balancer</b>
      <Host b={b} s={s} machines={machines} />
      <p>
        <b class={`app-word ${tone}`}>{word}</b> {text} {model.gainLine(b)}{' '}
        {b.machine !== null && b.off && (
          <button
            type="button"
            class="k-link"
            data-cue="ui_click"
            onClick={() => {
              commands.switchBalancer(true);
            }}
          >
            Switch on
          </button>
        )}{' '}
        {b.machine !== null && (
          <button
            type="button"
            class="k-link"
            data-cue="ui_click"
            onClick={() => {
              closePorts();
              openApps(b.machine);
            }}
          >
            Open Apps
          </button>
        )}
      </p>
    </section>
  );
}
