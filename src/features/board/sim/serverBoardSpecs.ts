// The two server boards (docs/SERVER_RACK.md "The ladder of server parts"), at the end of `BOARD_TIERS`. The supplies, the fans and the drives are the chassis's
// (`rack.bays`). BALANCE IS A PLACEHOLDER: every number here is a round, plausible guess to be tuned by playing.

import type { BoardTierSpec } from './caseBoardSpecs';

const vrmTemps = { throttleC: 90, unstableC: 105, damageC: 120 };
/** What the two share. One regulator feeds both sockets. */
const common = {
  server: true,
  slots: { 'socket-s': 2, 'heatsink-s': 2, dimm: 8, pcie: 3, tpm: 1 },
  features: { ethernetMbps: 1000, usbPorts: 0, displayPorts: 0 },
} as const;

export const SERVER_BOARD_SPECS: readonly BoardTierSpec[] = [
  {
    ...common,
    tier: 4,
    name: 'Server board',
    price: 24_000,
    visual: 'board-server',
    ownW: 45,
    memory: 'DDR4',
    pcieWidths: [32, 16, 16],
    vrm: { phases: 16, ampsPerPhase: 25, peakEfficiency: 0.94, ripple: 0.05, mass: 120, passive: 0.8, ...vrmTemps },
    ramVrm: { phases: 6, ampsPerPhase: 15, peakEfficiency: 0.92, ripple: 0.05, mass: 60, passive: 0.6, ...vrmTemps },
  },
  // One chip in place of three, and a regulator that switches faster: it takes less for itself. Every card slot is as fast as the first one of the board before.
  {
    ...common,
    tier: 5,
    name: 'Server G2',
    price: 27_500,
    visual: 'board-server-2',
    ownW: 34,
    memory: 'DDR5',
    postShare: 0.5,
    pcieWidths: [32, 32, 32],
    vrm: { phases: 20, ampsPerPhase: 25, peakEfficiency: 0.96, ripple: 0.03, mass: 130, passive: 0.9, ...vrmTemps },
    ramVrm: { phases: 8, ampsPerPhase: 15, peakEfficiency: 0.95, ripple: 0.03, mass: 70, passive: 0.7, ...vrmTemps },
  },
];
