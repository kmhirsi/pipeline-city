// The memory of a server (docs/SERVER_RACK.md "The ladder of server parts"): registered sticks. A buffer chip in the middle of the stick repeats the commands, so the
// processor drives one chip and not all of them. That costs a tick, and it lets a stick carry two rows of chips (ranks): more bytes and twice the banks.
// BALANCE IS A PLACEHOLDER: every number here is a round, plausible guess to be tuned by playing.

import type { DeviceSpec, RamSpec } from './specTypes';
import { ramThermal } from './specThermal';

type Stick = Omit<
  RamSpec,
  'kind' | 'slot' | 'heatFactor' | 'thermal' | 'rowBytes' | 'burst' | 'ecc' | 'registered' | 'tCL' | 'tRCD' | 'tRP'
>;

const stick = (s: Stick): DeviceSpec => ({
  ...s,
  kind: 'ram',
  slot: 'dimm',
  heatFactor: 1,
  thermal: ramThermal,
  rowBytes: 256,
  tCL: 2,
  tRCD: 3,
  tRP: 2,
  burst: 1,
  ecc: true,
  registered: true,
});

export const SERVER_RAM_SPECS: DeviceSpec[] = [
  stick({
    id: 'rams1',
    tier: 7,
    gen: 'DDR4',
    name: 'DDR4 RDIMM 256K',
    price: 13_000,
    idleW: 3,
    loadW: 7,
    clock: { min: 2, base: 3, max: 4 },
    visual: 'dimm-rdimm4',
    sizeBytes: 256 * 1024,
    latency: 6,
    banks: 32,
    bankGroups: 4,
  }),
  stick({
    id: 'rams2',
    tier: 8,
    gen: 'DDR5',
    name: 'DDR5 RDIMM 512K',
    price: 24_000,
    idleW: 4,
    loadW: 9,
    clock: { min: 3, base: 4, max: 5.5 },
    visual: 'dimm-rdimm5',
    subChannels: 2,
    sizeBytes: 512 * 1024,
    latency: 5,
    banks: 64,
    bankGroups: 8,
  }),
  // The buffer reads both ranks at once and sends them one after the other at twice the rate: one stick fills the four channels of a processor.
  stick({
    id: 'rams3',
    tier: 9,
    gen: 'DDR5',
    name: 'DDR5 MRDIMM 1M',
    price: 27_500,
    idleW: 5,
    loadW: 12,
    clock: { min: 3, base: 4.5, max: 6 },
    visual: 'dimm-mrdimm',
    subChannels: 4,
    sizeBytes: 1024 * 1024,
    latency: 5,
    banks: 64,
    bankGroups: 8,
  }),
];
