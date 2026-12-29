// The line at the bottom of the Traffic window: how it works in the way that is set, or the parts that keep a machine from some clients, with the way to them.

import type { JSX } from 'preact';
import { openContracts } from '@/features/economy/ui/contracts/contractsState';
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

/** Storage has no line in the table: a contract goes to the drive that the player chooses for it. */
const Storage = (): JSX.Element => (
  <>
    <span>Storage: you choose a drive for each contract.</span>
    <button
      type="button"
      class="k-link"
      data-cue="ui_click"
      onClick={() => {
        closePorts();
        openContracts();
      }}
    >
      Open contracts
    </button>
  </>
);

export function TrafficFoot({ s, machines }: { s: Snapshot; machines: readonly MachineSummary[] }): JSX.Element {
  const lack = byHand(s) ? null : lackLine(portRows(machines), machines);
  return (
    <footer class="k-foot pt-foot">
      {lack ? <Lack lack={lack} /> : <span>{footLine(s)}</span>}
      {s.contracts?.open === true && <Storage />}
    </footer>
  );
}
