// What the Traffic window holds: its two ways, and the machines of each type of client in the way that is set. By hand: the load balancer, the suggested split and
// the table to fill in, one machine for each type, or several with the load balancer.

import type { JSX } from 'preact';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { BalancerStrip } from './BalancerStrip';
import { PortRows } from './PortRows';
import { portRows } from './portTableModel';
import { ShareRows } from './ShareRows';
import { byHand, splitAdvice } from './trafficModel';
import { SplitStrip, TrafficWays } from './TrafficWays';

interface Props {
  s: Snapshot;
  machines: readonly MachineSummary[];
}

function ByHand({ s, machines }: Props): JSX.Element {
  const balancer = s.rackNet?.balancer,
    rows = portRows(machines, balancer?.out),
    split = s.sharing?.split;
  return (
    <>
      {balancer && <BalancerStrip b={balancer} s={s} machines={machines} />}
      {split && <SplitStrip advice={splitAdvice(split, rows, machines)} />}
      <PortRows rows={rows} machines={machines} shared={(balancer?.machine ?? null) !== null} split={split} />
    </>
  );
}

export function TrafficBody({ s, machines }: Props): JSX.Element {
  const hand = byHand(s);
  return (
    <div class="k-win-body pt-body">
      <TrafficWays hand={hand} />
      {hand ? <ByHand s={s} machines={machines} /> : <ShareRows machines={machines} />}
    </div>
  );
}
