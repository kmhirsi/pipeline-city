// The drives of a server's front bays (docs/SERVER_RACK.md "The ladder of server parts"), all 2.5-inch in a caddy: a fast disk for much room, a SATA drive that takes
// writes for years, an NVMe drive for speed. BALANCE IS A PLACEHOLDER: every number here is a round, plausible guess to be tuned by playing.

import type { DeviceSpec } from './specTypes';
import { storageThermal } from './specThermal';

const common = { kind: 'storage', slot: 'drive-bay', heatFactor: 1, thermal: storageThermal } as const;

export const SERVER_DRIVE_SPECS: DeviceSpec[] = [
  // Small platters that turn at twice a desktop disk's speed: the head waits half as long.
  {
    ...common,
    id: 'hdds1',
    tier: 0,
    name: 'Server disk 384K',
    price: 3500,
    idleW: 3,
    loadW: 6.5,
    clock: { min: 0.5, base: 1, max: 1.25 },
    visual: 'hdd-server',
    bus: 'SAS',
    capacityBytes: 384 * 1024,
    latencyTicks: 360,
    blockTicks: 40,
    enduranceBlocks: 200_000,
    queueDepth: 16,
    seekByDistance: true,
    mechBadRate: 5e-5,
  },
  {
    ...common,
    id: 'ssds1',
    tier: 1,
    name: 'Server SATA 192K',
    price: 6500,
    idleW: 1.2,
    loadW: 3.5,
    clock: { min: 1, base: 2, max: 3 },
    visual: 'ssd-server',
    bus: 'SATA',
    capacityBytes: 192 * 1024,
    latencyTicks: 60,
    blockTicks: 30,
    enduranceBlocks: 60_000,
    queueDepth: 32,
  },
  // KAME, made to last (docs/BRAND_CHOICE.md): more cells than it says, a little slower, and it wears out a quarter as often.
  {
    ...common,
    id: 'ssds2k',
    maker: 'kame',
    life: 4,
    tier: 1,
    name: 'Shell S 256K (server SATA, long life)',
    price: 9500,
    idleW: 1.2,
    loadW: 3.5,
    clock: { min: 1, base: 2, max: 3 },
    visual: 'ssd-shell',
    bus: 'SATA',
    capacityBytes: 256 * 1024,
    latencyTicks: 72,
    blockTicks: 36,
    enduranceBlocks: 400_000,
    queueDepth: 32,
  },
  {
    ...common,
    id: 'nvmes1',
    tier: 2,
    name: 'Server NVMe 256K',
    price: 15_000,
    idleW: 4,
    loadW: 13,
    clock: { min: 2, base: 4, max: 6 },
    visual: 'nvme-server',
    bus: 'NVMe',
    capacityBytes: 256 * 1024,
    latencyTicks: 10,
    blockTicks: 8,
    enduranceBlocks: 200_000,
    queueDepth: 64,
  },
];
