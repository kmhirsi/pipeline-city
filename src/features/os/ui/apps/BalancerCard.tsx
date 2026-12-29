// The load balancer on the Apps tab: at work on this machine, or to get for it.

import type { JSX } from 'preact';
import * as commands from '@/app/commands';
import { openPorts } from '@/features/network/ui/portTableState';
import * as model from '@/features/network/ui/balancerModel';
import { BalancerWays } from '@/features/network/ui/BalancerWays';
import type * as rackNet from '@/features/network/sim/rackNetTypes';
import { ShopLink } from '@/features/economy/ui/shop/ShopLink';
import type { MachineSummary } from '@/worker/protocol';
import { AppCard, AppState } from './AppCard';
import { GAIN } from './appsModel';
import type * as appsModel from './appsModel';

function Loads({ b, machines }: { b: rackNet.SnapBalancer; machines: readonly MachineSummary[] }): JSX.Element {
  return (
    <ul class="app-loads" aria-label="Jobs on each machine">
      {model.openJobs(b, machines).map(({ id, name, jobs, full, note }) => (
        <li key={id}>
          <span>{name}</span>
          <span class="tr-bar" aria-hidden="true">
            <i style={{ width: `${Math.round(full * 100)}%` }} />
          </span>
          <span>
            <b class="app-jobs">{jobs}</b> {jobs === 1 ? 'job' : 'jobs'}
            {note === '' ? '' : `, ${note}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Acts({ b }: { b: rackNet.SnapBalancer }): JSX.Element {
  return (
    <>
      <button
        type="button"
        class="k-btn"
        data-cue="ui_click"
        aria-pressed={!b.off}
        onClick={() => {
          commands.switchBalancer(b.off);
        }}
      >
        {b.off ? 'Switch on' : 'Switch off'}
      </button>
      <button type="button" class="k-link" data-cue="ui_click" onClick={openPorts}>
        Traffic
      </button>
      <button
        type="button"
        class="k-link"
        data-cue="ui_click"
        title="This restarts the machine. The app stays yours."
        onClick={commands.removeBalancer}
      >
        Take it off
      </button>
    </>
  );
}

interface Props {
  b: rackNet.SnapBalancer;
  machines: readonly MachineSummary[];
  /** The player splits the clients by hand. */
  hand: boolean;
}

/** It runs on this machine. */
export function BalancerCard({ b, machines, hand }: Props): JSX.Element {
  const gain = model.gainLine(b);
  return (
    <AppCard
      icon="router"
      name="Load balancer"
      text="Gives each new client to the machine that ends the job first."
      on
      acts={<Acts b={b} />}
    >
      <Loads b={b} machines={machines} />
      <AppState line={model.balancerLine(b, machines, hand)} />
      {gain !== '' && <p class="app-gain">{gain}</p>}
      <p class="app-needs">{model.costLine(b)}</p>
      <BalancerWays b={b} />
    </AppCard>
  );
}

/** It does not run on this machine. */
export function BalancerOffer({ offer, machine }: { offer: appsModel.Offer; machine: number }): JSX.Element {
  const { button, can, price, needs, note, tone, need } = offer;
  return (
    <AppCard
      icon="router"
      name="Load balancer"
      text={GAIN}
      on={false}
      acts={
        <>
          <span class="app-price">{price}</span>
          <button
            type="button"
            class={`k-btn ${can ? 'primary' : ''}`}
            data-cue="ui_click"
            disabled={!can}
            onClick={() => {
              commands.installBalancer(machine);
            }}
          >
            {button}
          </button>
        </>
      }
    >
      <p class="app-needs">{needs}</p>
      {note !== '' && (
        <p class={`app-note ${tone}`}>
          {note} {need && <ShopLink kind={need} machine={machine} />}
        </p>
      )}
    </AppCard>
  );
}
