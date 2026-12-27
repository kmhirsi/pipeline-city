// The parts that only a server takes (docs/SERVER_RACK.md "The server" and "The ladder of server parts"). It takes some of the PC's memory, drives and cards too.
// BALANCE IS A PLACEHOLDER: every number here is a round, plausible guess to be tuned by playing.

import { SERVER_CARD_SPECS } from './serverCardSpecs';
import { SERVER_COOL_SPECS } from './serverCoolSpecs';
import { SERVER_CPU_SPECS } from './serverCpuSpecs';
import { SERVER_DRIVE_SPECS } from './serverDriveSpecs';
import { SERVER_RAM_SPECS } from './serverMemSpecs';
import type { DeviceSpec, PsuSpec } from './specTypes';
import { inertThermal } from './specThermal';

/** What a supply of a server loses while it gives `loadW`, W: a part of its own, a share of the load, and the heat of its wires by the square of the current. */
export const supplyLoss = (spec: PsuSpec, loadW: number): number =>
  spec.idleW + (spec.loss?.line ?? 0) * loadW + ((spec.loss?.heat ?? 0) * loadW ** 2) / spec.watts;

export const SERVER_SPECS: DeviceSpec[] = [
  ...SERVER_CPU_SPECS,

  // No fan of its own: `coolingPerC` is what it does in the air of the fan wall at full speed (`serverAir.ts`).
  {
    id: 'heats1',
    kind: 'cooler',
    tier: 1,
    name: 'Server heatsink (no fan of its own)',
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
    name: 'Server PSU 500 W (hot-swap)',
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
    name: 'Server PSU 1 kW (hot-swap)',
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
    name: 'Server PSU 1 kW+ (hot-swap, loses the least)',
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
    name: '80 mm server fan (hot-swap)',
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
