// The Apps tab: the apps on this machine with what they do now, and the ones to get for it (docs: ../../APPS.md). The page stands on its own, so another window can hold it.

import type { JSX } from 'preact';
import { byHand } from '@/features/network/ui/trafficModel';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { balancerOffer } from './appsModel';
import { BalancerCard, BalancerOffer } from './BalancerCard';
import { DrainCard } from './DrainCard';

interface Props {
  /** The snapshot of the machine `m`. */
  s: Snapshot;
  m: MachineSummary;
  machines: readonly MachineSummary[];
}

export function AppsPage({ s, m, machines }: Props): JSX.Element {
  const b = s.rackNet?.balancer ?? null,
    here = b !== null && b.machine === m.id,
    money = s.sandbox ? Infinity : s.money;
  return (
    <div class="apps">
      <section aria-label={`Installed on ${m.name}`}>
        <h3>
          Installed on {m.name}
          <small class="app-count">{here ? '2 apps' : '1 app'}</small>
        </h3>
        {here && <BalancerCard b={b} machines={machines} hand={byHand(s)} />}
        <DrainCard m={m} machines={machines} host={here} />
      </section>
      {!here && (
        <section aria-label="Apps to get">
          <h3>
            {b?.owned === true ? 'Your other apps' : 'Apps to get'}
            <small class="app-count">You buy an app once. It moves to another machine for nothing.</small>
          </h3>
          <BalancerOffer offer={balancerOffer({ b, m, machines, money, level: s.level.level })} machine={m.id} />
        </section>
      )}
    </div>
  );
}
