// The short account of a machine, for the UI tests: a PC that runs, with nothing wrong and no clients.
import type { MachineSummary, SnapSite } from '../../worker/protocol';

/** A room with nothing on its one circuit, and the air at its normal temperature. */
export const roomAccount = (): SnapSite => ({
  power: { cut: false, circuits: [] },
  climate: { airC: 25, outsideC: 20, heatW: 0, heldW: 1450, normalC: 25, airCon: null },
});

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
