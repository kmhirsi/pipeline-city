// The parts that only a server takes (docs/SERVER_RACK.md "The server" and "The ladder of server parts"). It takes some of the PC's memory, drives and cards too.
// BALANCE IS A PLACEHOLDER: every number here is a round, plausible guess to be tuned by playing.

import { SERVER_CARD_SPECS } from './serverCardSpecs';
import { SERVER_COOL_SPECS } from './serverCoolSpecs';
import { SERVER_DRIVE_SPECS } from './serverDriveSpecs';
import { SERVER_RAM_SPECS } from './serverMemSpecs';
import type { DeviceSpec } from './specTypes';
import { cpuThermal, inertThermal } from './specThermal';

export const SERVER_SPECS: DeviceSpec[] = [
  // Many cores at a lower clock than a desktop part, and a larger shared cache.
  {
    id: 'cpus1',
    kind: 'cpu',
    tier: 1,
    name: 'Tiny-S4 (server, 4 cores, 8 threads)',
    slot: 'socket-s',
    memory: { channels: 4, policy: 'adaptive' },
    mmu: { tlb: 16 },
    cores: 4,
    threads: 2,
    price: 30_000,
    idleW: 20,
    loadW: 95,
    heatFactor: 1,
    clock: { min: 1, base: 2.5, max: 3 },
    thermal: cpuThermal,
    visual: 'cpu-server',
    engine: { kind: 'inorder', forwarding: true, cacheLines: 16, l2Lines: 128, redirectPenalty: 2 },
  },

  // No fan of its own: `coolingPerC` is what it does in the air of the fan wall at full speed (`serverAir.ts`).
  {
    id: 'heats1',
    kind: 'cooler',
    tier: 1,
    name: 'Passive server heatsink',
    slot: 'heatsink-s',
    price: 3500,
    idleW: 0,
    loadW: 0,
    heatFactor: 0,
    thermal: inertThermal,
    visual: 'heatsink-server',
    coolingPerC: 3.2,
    vrmAirPerC: 0,
  },

  // Hot-swap supplies: `idleW` is what a supply takes for itself while it has power, `loss` what it loses of what it gives (about 9, 7 and 4 % at half load). The
  // graphics leads come from the chassis's power board.
  {
    id: 'psus1',
    kind: 'psu',
    tier: 1,
    name: 'Hot-swap supply 500 W',
    slot: 'psu-bay',
    price: 5000,
    idleW: 8,
    loadW: 8,
    heatFactor: 1,
    thermal: inertThermal,
    visual: 'psu-server',
    watts: 500,
    pcieLeads: 0,
    fan: true,
    loss: { line: 0.04, heat: 0.06 },
  },
  {
    id: 'psus2',
    kind: 'psu',
    tier: 2,
    name: 'Hot-swap supply 1 kW',
    slot: 'psu-bay',
    price: 11_000,
    idleW: 12,
    loadW: 12,
    heatFactor: 1,
    thermal: inertThermal,
    visual: 'psu-server-2',
    watts: 1000,
    pcieLeads: 0,
    fan: true,
    loss: { line: 0.025, heat: 0.04 },
  },
  {
    id: 'psus3',
    kind: 'psu',
    tier: 3,
    name: 'High-efficiency hot-swap supply 1 kW',
    slot: 'psu-bay',
    price: 17_000,
    idleW: 6,
    loadW: 6,
    heatFactor: 1,
    thermal: inertThermal,
    visual: 'psu-server-3',
    watts: 1000,
    pcieLeads: 0,
    fan: true,
    loss: { line: 0.015, heat: 0.025 },
  },

  // `loadW` is its power at full speed: it goes with the cube of the speed.
  {
    id: 'fan80s',
    kind: 'fan',
    tier: 0,
    name: '80 mm hot-swap server fan',
    slot: 'fan-bay',
    price: 300,
    idleW: 2.5,
    loadW: 12,
    heatFactor: 0,
    thermal: inertThermal,
    visual: 'fan-server',
    size: 80,
    airflow: 1,
  },
  ...SERVER_COOL_SPECS,
  ...SERVER_RAM_SPECS,
  ...SERVER_DRIVE_SPECS,
  ...SERVER_CARD_SPECS,
];
