// The short account of a machine, for the UI tests: a PC that runs, with nothing wrong and no clients.
import type { SnapSite } from '../../worker/game/typesSite';
import type { MachineSummary } from '../../worker/protocol';

const roomAir = (): SnapSite['climate'] => ({
  airC: 25,
  outsideC: 20,
  heatW: 0,
  heldW: 1450,
  normalC: 25,
  warmingW: 0,
  perMinuteC: 0,
  settlesC: 25,
  airCon: null,
});

/** A room with nothing on its one circuit, and the air at its normal temperature. */
export const roomAccount = (): SnapSite => ({
  racks: [],
  power: { cut: false, circuits: [], batteries: [], strips: {} },
  climate: roomAir(),
});

export const machineAccount = (over: Partial<MachineSummary> = {}): MachineSummary => ({
  id: 1,
  kind: 'pc',
  name: `PC ${over.id ?? 1}`,
  powered: true,
  phase: 'running-os',
  programsPerMinute: 0,
  incomePerMinute: 0,
  work: [],
  freePlaces: 0,
  atOnce: 1,
  load: 0,
  wallW: 0,
  clients: [],
  offline: null,
  lacks: {},
  slow: [],
  warnings: [],
  ...over,
});
