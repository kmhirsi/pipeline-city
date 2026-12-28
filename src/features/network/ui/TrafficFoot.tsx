// The line at the bottom of the Traffic window: how it works in the way that is set, or the parts that keep a machine from some clients, with the way to them.

import type { JSX } from 'preact';
import { removeBalancer } from '@/app/commands';
import { goTo } from '@/features/jobs/ui/window/goTo';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { portRows } from './portTableModel';
import { closePorts } from './portTableState';
import { byHand, footLine, lackLine } from './trafficModel';

function Lack({ lack: { text, name, machine, kind } }: { lack: NonNullable<ReturnType<typeof lackLine>> }) {
  return (
    <>
      <span>{text}</span>
      <button
        type="button"
        class="k-link"
        data-cue="ui_click"
        onClick={() => {
          closePorts();
          goTo({ goal: { to: 'shop', kind }, machine });
        }}
      >
        Show parts for {name}
      </button>
    </>
  );
}

export function TrafficFoot({ s, machines }: { s: Snapshot; machines: readonly MachineSummary[] }): JSX.Element {
  const lack = byHand(s) ? null : lackLine(portRows(machines), machines),
    spare = !byHand(s) && (s.rackNet?.balancer?.machine ?? null) !== null;
  return (
    <footer class="k-foot pt-foot">
      {lack ? <Lack lack={lack} /> : <span>{footLine(s)}</span>}
      {spare && (
        <span class="tr-spare">
          The load balancer has no work while the router shares.{' '}
          <button type="button" class="k-link" data-cue="ui_click" onClick={removeBalancer}>
            Take it off
          </button>
        </span>
      )}
    </footer>
  );
}
