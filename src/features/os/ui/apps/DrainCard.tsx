// "Take no clients" on the Apps tab: a part of every OS, so it costs nothing and is always there.

import type { JSX } from 'preact';
import { setDrain } from '@/app/commands';
import { drainSay } from '@/features/network/ui/drainModel';
import type { MachineSummary } from '@/worker/protocol';
import { AppCard, AppState } from './AppCard';

interface Props {
  m: MachineSummary;
  machines: readonly MachineSummary[];
  /** The load balancer runs here. */
  host: boolean;
}

export function DrainCard({ m, machines, host }: Props): JSX.Element {
  const say = drainSay(m, machines);
  return (
    <AppCard
      icon="eject"
      name="Drain"
      text="No new client comes to this machine, and it ends the jobs that it has. Then you change a part with no lost job. It takes clients again when it starts."
      on
      acts={
        <button
          type="button"
          class="k-btn"
          data-cue="ui_click"
          onClick={() => {
            setDrain(m.id, m.drain === undefined);
          }}
        >
          {say.button}
        </button>
      }
    >
      <AppState line={say} />
      {host && m.drain && (
        <p class="app-needs">The load balancer runs here. While this machine is off, the router shares in turn.</p>
      )}
    </AppCard>
  );
}
