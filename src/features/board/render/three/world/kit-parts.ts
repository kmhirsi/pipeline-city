// The parts of the kit (`part-kit.ts`): a few whose looks cover the catalog's.
import type { DeviceKind } from '@/features/board/sim';
import type { DeviceSnap } from '@/worker/game/types';

/** Each part with the start of the id of a slot it fits. */
const KIT: readonly (readonly [spec: string, kind: DeviceKind, slot: string])[] = [
  ['cpu0', 'cpu', 'cpu'],
  ['ram0', 'ram', 'dimm'],
  ['ram3', 'ram', 'dimm'],
  ['psu0', 'psu', 'atx'],
  ['psu2', 'psu', 'atx'],
  ['cooler0', 'cooler', 'cooler'],
  ['cooler1', 'cooler', 'cooler'],
  ['cooler2', 'cooler', 'cooler'],
  ['rad1', 'radiator', 'rad-'],
  ['vsink2', 'vrm-sink', 'vrm-sink'],
  ['fan40', 'fan', 'front'],
  ['hdd0', 'storage', 'sata'],
  ['ssd1', 'storage', 'sata'],
  ['nvme2', 'storage', 'm2'],
  ['nic1', 'nic', 'pcie'],
  ['gpu1', 'gpu', 'pcie'],
  ['npu1', 'npu', 'pcie'],
  ['tpm1', 'tpm', 'tpm'],
  ['fpu1', 'helper', 'helper'],
];

const device = (spec: string, kind: DeviceKind, slot: string): DeviceSnap => ({
  id: `kit-${spec}`,
  spec,
  kind,
  name: spec,
  slot,
  burnt: false,
  requestedClock: null,
  effectiveClock: 0,
  tempC: 0,
  powerW: 0,
  throttle: 1,
  unstable: false,
  fan: 0,
});

/** The kit's parts, each in the first of the `slots` (ids) it fits: none for a slot that the board and the case have not. */
export const kitFor = (slots: readonly string[]): DeviceSnap[] =>
  KIT.flatMap(([spec, kind, start]) => {
    const slot = slots.find((id) => id.startsWith(start));
    return slot === undefined ? [] : [device(spec, kind, slot)];
  });
