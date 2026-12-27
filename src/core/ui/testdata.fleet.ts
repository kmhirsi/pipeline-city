// The short account of a machine, for the UI tests: a PC that runs, with nothing wrong and no clients.
import type { MachineSummary } from '../../worker/protocol';

export const machineAccount = (over: Partial<MachineSummary> = {}): MachineSummary => ({
  id: 1,
  kind: 'pc',
  name: `PC ${over.id ?? 1}`,
  powered: true,
  phase: 'running-os',
  programsPerMinute: 0,
  incomePerMinute: 0,
  load: 0,
  wallW: 0,
  clients: [],
  offline: null,
  lacks: {},
  slow: [],
  warnings: [],
  ...over,
});
