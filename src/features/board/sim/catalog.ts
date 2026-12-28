/* oxlint-disable import/max-dependencies -- the catalog joins the list of each kind of part */
// The device catalog: every part spec in one list, and the lookups over it.

import { BOARD_TIERS } from './caseBoardSpecs';
import { CARD_SPECS, DISPLAY_SPECS } from './cardSpecs';
import { COOLING_SPECS } from './coolingSpecs';
import { CPU_BRANCH_SPECS } from './cpuBranchSpecs';
import { CPU_SPECS } from './cpuSpecs';
import { FAN_SPECS } from './fanSpecs';
import { HELPER_SPECS } from './helperSpecs';
import { MAKER_SPECS } from './makerSpecs';
import { PSU_SPECS, RAM_SPECS } from './memPowerSpecs';
import { SERVER_SPECS } from './serverSpecs';
import type { DeviceKind, DeviceSpec, FanSize, FanSpec, RivalMaker } from './specTypes';
import { NIC_SPECS, STORAGE_SPECS } from './storageNicSpecs';
import { USED_SPECS } from './usedSpecs';

export const specList: DeviceSpec[] = [
  ...CPU_SPECS,
  ...CPU_BRANCH_SPECS,
  ...RAM_SPECS,
  ...PSU_SPECS,
  ...COOLING_SPECS,
  ...FAN_SPECS,
  ...STORAGE_SPECS,
  ...NIC_SPECS,
  ...CARD_SPECS,
  ...HELPER_SPECS,
  ...DISPLAY_SPECS,
  ...SERVER_SPECS,
  ...MAKER_SPECS,
  ...USED_SPECS,
];

const forServer: ReadonlySet<DeviceSpec> = new Set(SERVER_SPECS);

/** A part that only a server takes (its socket and its bays have a form of their own). */
export const isServerPart = (spec: DeviceSpec): boolean => forServer.has(spec);

export const DEVICE_SPECS: Readonly<Record<string, DeviceSpec>> = Object.fromEntries(specList.map((s) => [s.id, s]));

export function getSpec(id: string): DeviceSpec | undefined {
  return DEVICE_SPECS[id];
}

/** Every part of one kind, the PC's and a server's own, ordered by tier: for what a model or a plan looks up by the part's `visual` key. */
export const allOfKind = <K extends DeviceKind>(kind: K): (DeviceSpec & { kind: K })[] =>
  specList.filter((s): s is DeviceSpec & { kind: K } => s.kind === kind).toSorted((a, b) => a.tier - b.tier);

/** The PC parts of one kind ordered by tier (the per-device upgrade ladder); a server's own parts are in `SERVER_SPECS`. */
export const specsOfKind = <K extends DeviceKind>(kind: K): (DeviceSpec & { kind: K })[] =>
  allOfKind(kind).filter((s) => !isServerPart(s));

const basicFans: ReadonlyMap<FanSize, FanSpec> = new Map(
  allOfKind('fan')
    .filter((s) => s.tier === 0)
    .toReversed()
    .map((s) => [s.size, s]),
);

/** The maker that stands against the standard line, by the id of a part or a board; undefined for the standard line and for all else. */
export const rivalOf = (id: string): RivalMaker | undefined =>
  getSpec(id)?.maker ?? BOARD_TIERS.find((b) => id === `board${b.tier}`)?.maker;

/** The ladder of one kind with the standard line alone: what a machine that the game builds by itself takes. */
export const standardOfKind = <K extends DeviceKind>(kind: K): (DeviceSpec & { kind: K })[] =>
  specsOfKind(kind).filter((s) => s.maker === undefined);

/** The basic fan of a size (the one a migrated save and the starting machine get). */
export const basicFan = (size: FanSize): FanSpec => {
  const fan = basicFans.get(size);
  if (fan === undefined) {
    throw new Error(`No tier 0 fan of size ${size} in the catalog`);
  }
  return fan;
};

/**
 * The share of a heatsink's rated cooling it gives with `air` of fans turning on it (the summed `airflow`): `bare` with none, 1 with one basic fan, and a
 * little more for each fan or grade beyond (the gain flattens: two fans give about a fifth more, not twice).
 */
export const fanShare = (bare: number, air: number): number => bare + (1 - bare) * Math.max(0, air) ** 0.35;
