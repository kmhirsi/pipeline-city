// The cards that only a server takes (docs/SERVER_RACK.md "The ladder of server parts"): network cards with two ports, and graphics and neural cards with no fan of
// their own. All of them are cooled by the fan wall: `windPerC` is what their fins do in its air (`serverAir.ts`). Behind a weak wall they throttle.
// BALANCE IS A PLACEHOLDER: every number here is a round, plausible guess to be tuned by playing.

import type { CardSpec, DeviceSpec, NicSpec } from './specTypes';

const nic = (
  s: Pick<NicSpec, 'id' | 'tier' | 'name' | 'pcieWidth' | 'price' | 'idleW' | 'loadW' | 'mbps'>,
): DeviceSpec => ({
  ...s,
  kind: 'nic',
  slot: 'pcie',
  heatFactor: 1,
  thermal: { passive: 0.2, windPerC: 1.2, mass: 20, throttleC: 75, unstableC: 90, damageC: 105 },
  visual: `nic-server-${s.mbps / 1000}g`,
  ports: 2,
});

type Card = Pick<
  CardSpec,
  'id' | 'kind' | 'tier' | 'name' | 'pcieWidth' | 'price' | 'idleW' | 'loadW' | 'visual' | 'gpu' | 'npu'
>;

const card = ({ clock, windPerC, ...rest }: Card & { clock: number; windPerC: number }): DeviceSpec => ({
  ...rest,
  slot: 'pcie',
  heatFactor: 1,
  clock: { min: clock / 2, base: clock, max: clock * 1.25 },
  thermal: { passive: 0.3, windPerC, mass: 70, throttleC: 85, unstableC: 97, damageC: 110 },
});

export const SERVER_CARD_SPECS: DeviceSpec[] = [
  nic({
    id: 'nics1',
    tier: 4,
    name: 'Dual 10GbE card (server, two ports)',
    pcieWidth: 4,
    price: 9000,
    idleW: 5,
    loadW: 8,
    mbps: 10_000,
  }),
  nic({
    id: 'nics2',
    tier: 5,
    name: 'Dual 25GbE card (server, two ports)',
    pcieWidth: 8,
    price: 14_000,
    idleW: 7,
    loadW: 12,
    mbps: 25_000,
  }),
  nic({
    id: 'nics3',
    tier: 6,
    name: 'Dual 100GbE card (server, two ports)',
    pcieWidth: 16,
    price: 26_000,
    idleW: 12,
    loadW: 21,
    mbps: 100_000,
  }),
  // As fast as the PC's biggest card, at two thirds of its power: a wide chip at a low voltage, and no fans to drive.
  card({
    id: 'gpus1',
    kind: 'gpu',
    tier: 4,
    name: 'Server GPU (32 lanes)',
    pcieWidth: 16,
    price: 42_000,
    idleW: 14,
    loadW: 120,
    clock: 4,
    windPerC: 3,
    visual: 'gpu-server-1',
    gpu: {
      kind: 'multi',
      lanes: 32,
      sms: 2,
      warps: 2,
      memBytes: 128 * 1024,
      banks: 8,
      lineWords: 8,
      globalLatency: 6,
      l1Lines: 32,
      l1Hit: 2,
      l2Lines: 128,
      l2Hit: 4,
    },
  }),
  card({
    id: 'gpus2',
    kind: 'gpu',
    tier: 5,
    name: 'Server GPU HBM (32 lanes, stacked memory)',
    pcieWidth: 32,
    price: 50_000,
    idleW: 12,
    loadW: 140,
    clock: 6,
    windPerC: 4.2,
    visual: 'gpu-server-2',
    gpu: {
      kind: 'multi',
      lanes: 32,
      sms: 4,
      warps: 2,
      memBytes: 128 * 1024,
      banks: 8,
      lineWords: 8,
      globalLatency: 4,
      l1Lines: 32,
      l1Hit: 1,
      l2Lines: 256,
      l2Hit: 3,
    },
  }),
  card({
    id: 'npus1',
    kind: 'npu',
    tier: 3,
    name: 'Server NPU (8x8)',
    pcieWidth: 8,
    price: 20_000,
    idleW: 3,
    loadW: 28,
    clock: 4,
    windPerC: 1.4,
    visual: 'npu-server-1',
    npu: { grid: 8, memBytes: 32 * 1024 },
  }),
  card({
    id: 'npus2',
    kind: 'npu',
    tier: 4,
    name: 'Server NPU HBM (8x8, stacked memory)',
    pcieWidth: 16,
    price: 28_000,
    idleW: 4,
    loadW: 42,
    clock: 6.5,
    windPerC: 2,
    visual: 'npu-server-2',
    npu: { grid: 8, memBytes: 64 * 1024 },
  }),
];
