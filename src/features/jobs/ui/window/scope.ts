// Which machines the Jobs window shows, and the line under its title.
import { machinesView } from '@/app/machinesView';
import { logMachine, logTab } from '@/core/ui/panels/logState';
import { rowsNow, summaryOf } from '@/features/economy/ui/contracts/contractsState';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { jobsHere } from './jobsHere';

/** The one machine that the player picked, or null: all of them. A machine that is sold leaves the choice. */
export function onlyMachine(): number | null {
  const { machines } = machinesView.value;
  return machines.length > 1 && machines.some((m) => m.id === logMachine.value) ? logMachine.value : null;
}

/** The machines by name, or how many there are of each kind when the names do not fit. */
function namesOf(machines: readonly MachineSummary[]): string {
  if (machines.length <= 3) {
    return machines.map((m) => m.name).join(', ');
  }
  const servers = machines.filter((m) => m.kind === 'server').length,
    pcs = machines.length - servers;
  return [
    ...(pcs > 0 ? [`${pcs} ${pcs === 1 ? 'PC' : 'PCs'}`] : []),
    ...(servers > 0 ? [`${servers} ${servers === 1 ? 'server' : 'servers'}`] : []),
  ].join(' and ');
}

export function subOf(s: Snapshot): string {
  const { machines } = machinesView.value;
  if (logTab.value === 'deals') {
    return summaryOf(rowsNow.value);
  }
  const on = machines.length > 1 ? `, on ${namesOf(machines)}` : '';
  return `${jobsHere(s)} here now, ${s.completed} done${on}`;
}
