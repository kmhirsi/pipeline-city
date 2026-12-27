// The board part specs, split by responsibility (one module each); this file keeps the old import path for its many importers.
// Types: `specTypes.ts`; thermal constants: `specThermal.ts`. The part lists: `cpuSpecs.ts`, `cpuBranchSpecs.ts`, `memPowerSpecs.ts`, `coolingSpecs.ts`, `fanSpecs.ts`,
// `storageNicSpecs.ts`, `cardSpecs.ts`. The list and its lookups: `catalog.ts`. Boards and cases: `caseBoardSpecs.ts`.

export type { BoardFeatures, VrmSpec } from './caseBoardSpecs';
export {
  ALL_PC_BOARDS,
  BOARD_TIERS,
  CASE_TIERS,
  DEEP_CHASSIS,
  PC_BOARDS,
  PC_CASES,
  SERVER_BOARD,
  SHORT_CHASSIS,
  serverDepth,
  caseFor,
  caseMounts,
  caseTakes,
  formOf,
  pcieLabel,
} from './caseBoardSpecs';
export {
  DEVICE_SPECS,
  allOfKind,
  basicFan,
  fanShare,
  getSpec,
  isServerPart,
  rivalOf,
  specList,
  specsOfKind,
  standardOfKind,
} from './catalog';
export { cardsAtWork } from './roomBoardSpecs';
export { SERVER_SPECS, supplyLoss } from './serverSpecs';
export type {
  CardSpec,
  CoolerSpec,
  CpuSpec,
  DeviceKind,
  DeviceSpec,
  FanSize,
  FanSpec,
  FanSpots,
  HelperSpec,
  NicSpec,
  PsuSpec,
  RamSpec,
  RivalMaker,
  SlotType,
  StorageSpec,
  TpmSpec,
} from './specTypes';
export { PCIE_POWER_MIN_TIER, PCIE_SLOT_W, cardLeads } from './specTypes';
export { AMBIENT_C, DAMAGE_TICKS } from './specThermal';
