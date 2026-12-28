// Board and case tiers: the motherboards with their slots and VRMs, and the PC cases with their fan mounts.
// BALANCE IS A PLACEHOLDER: every number here is a round, plausible guess to be tuned by playing.

import { SERVER_BOARD_SPECS } from './serverBoardSpecs';
import { ROOM_BOARD_SPECS } from './roomBoardSpecs';
import type * as roomBoardTypes from './roomBoardSpecs';
import type { FanSize, SlotType } from './specTypes';

/** A slot's width as a player reads it: no real slot is wider than x16, so the sim's 32 is a x16 connector at twice the rate. */
export const pcieLabel = (width: number): string => (width > 16 ? 'x16 Gen5' : `x${width}`);

/** A voltage regulator on the board (see docs/VRM.md): phases of buck converters feeding the CPU or the memory. */
export interface VrmSpec {
  phases: number;
  ampsPerPhase: number;
  /** Best efficiency (0..1), reached at moderate per-phase load. */
  peakEfficiency: number;
  /** Voltage ripple 0..1 (lower is better quality): raises the error chance when unstable. */
  ripple: number;
  /** Joules per degree C. */
  mass: number;
  /** Passive heat loss to the case, W per degree C above ambient. */
  passive: number;
  throttleC: number;
  unstableC: number;
  damageC: number;
}

/** Board features beyond slots. `ethernetMbps` is the onboard port ("board" uplink of the network). */
export interface BoardFeatures {
  /** Onboard ethernet speed in Mbit/s, 0 = none. */
  ethernetMbps: number;
  usbPorts: number;
  displayPorts: number;
}

/** Board tiers: slot counts by type (a slot a tier lacks is absent), features and the VRM. */
export interface BoardTierSpec extends roomBoardTypes.MakerBoard {
  /** The key of the board: its place in `BOARD_TIERS`, its id (`board2`) and what a save stores. For a board of the standard line it is also its step and its size. */
  tier: number;
  name: string;
  /** Price to buy it (also the price of a replacement of the same tier when the board is burnt). */
  price: number;
  slots: Partial<Record<SlotType, number>>;
  /** Lane width of each `pcie` slot, in slot order (`pcie0`, `pcie1`, ...): a card fits a slot at least as wide as its `pcieWidth`. 32 is the bandwidth of 32 lanes: a real x16 connector at twice the rate (`pcieLabel`). */
  pcieWidths: number[];
  features: BoardFeatures;
  /** The CPU core regulator. */
  vrm: VrmSpec;
  /** The memory regulator (feeds every DIMM). */
  ramVrm: VrmSpec;
  /** A server's board: it goes into a rack chassis only, and takes server processors and memory with error correction only (docs/SERVER_RACK.md). */
  server?: true;
  /** What a server's board takes for itself while it runs, W: its management controller, its chipset and the backplane of the drives. */
  ownW?: number;
  /** The one memory generation that a server's board takes: its sockets have the key of that stick. A PC's board takes any in this game. */
  memory?: 'DDR4' | 'DDR5';
  /** The share of the usual time that its self test takes: a faster management controller tests more parts at once. Absent: all of it. */
  postShare?: number;
  visual: string;
}

/**
 * PC cases: the chassis the board lives in (docs/BOARD.md "Cases"). A case of tier `t` holds boards up to tier `maxBoard` (a form
 * factor: mini-ITX, micro-ATX, ATX, E-ATX), so a bigger board needs a bigger case first. The campaign starts in the Mini tower.
 */
export interface CaseTierSpec {
  tier: number;
  name: string;
  /** Price of the case (placeholder). */
  price: number;
  /** The biggest board tier it holds. */
  maxBoard: number;
  /** The form factor of the biggest board it holds, for the player's eyes. */
  form: string;
  visual: string;
  /** The fan mounts it has: front, top and rear (the Mini tower has a rear grille, no mount), each for a fan of `fanSize`. It comes without fans. The renderer's layout must show the same counts (`layout.test.ts`). */
  fans: { front: number; top: number; rear: boolean };
  /** The size of fan its mounts take, mm. */
  fanSize: FanSize;
  /** A rack chassis: it holds a server board only. */
  rack?: ChassisSpec;
}

/** What a rack chassis has that a PC case has not (docs/SERVER_RACK.md "The server"). */
interface ChassisSpec {
  /** Rack units it takes, and how deep it is, mm: a rack takes no chassis that is too deep for it. */
  units: number;
  depth: number;
  /** Its bays: their parts come out while the server runs. */
  bays: Partial<Record<SlotType, number>>;
  /** The graphics power leads of its power board. */
  pcieLeads: number;
  /** Its riser has the length for graphics and neural cards; without it only a network card fits. */
  longCards: boolean;
}

/** Both chassis have the same bays. */
const SERVER_BAYS: ChassisSpec['bays'] = { 'psu-bay': 2, 'fan-bay': 5, 'drive-bay': 16 };

export const CASE_TIERS: readonly CaseTierSpec[] = [
  {
    tier: 0,
    name: 'Mini tower',
    price: 25,
    maxBoard: 0,
    form: 'mini-ITX',
    visual: 'case-mini',
    fans: { front: 2, top: 0, rear: false },
    fanSize: 92,
  },
  {
    tier: 1,
    name: 'Micro tower',
    price: 70,
    maxBoard: 1,
    form: 'micro-ATX',
    visual: 'case-micro',
    fans: { front: 3, top: 1, rear: true },
    fanSize: 92,
  },
  {
    tier: 2,
    name: 'Mid tower',
    price: 1200,
    maxBoard: 2,
    form: 'ATX',
    visual: 'case-mid',
    fans: { front: 3, top: 2, rear: true },
    fanSize: 120,
  },
  {
    tier: 3,
    name: 'Full tower',
    price: 3500,
    maxBoard: 3,
    form: 'E-ATX',
    visual: 'case-full',
    fans: { front: 3, top: 2, rear: true },
    fanSize: 140,
  },
  // The rack chassis are not for sale on their own: a server comes in one (`machineOffers.ts`).
  {
    tier: 4,
    name: 'Short 2U chassis',
    price: 6000,
    maxBoard: 5,
    form: 'EEB',
    visual: 'case-2u-short',
    fans: { front: 0, top: 0, rear: false },
    fanSize: 80,
    rack: { units: 2, depth: 400, bays: SERVER_BAYS, pcieLeads: 0, longCards: false },
  },
  {
    tier: 5,
    name: 'Deep 2U chassis',
    price: 8000,
    maxBoard: 5,
    form: 'EEB',
    visual: 'case-2u-deep',
    fans: { front: 0, top: 0, rear: false },
    fanSize: 80,
    rack: { units: 2, depth: 610, bays: SERVER_BAYS, pcieLeads: 4, longCards: true },
  },
];

/** The cases for a desk, tier by tier. */
export const PC_CASES: readonly CaseTierSpec[] = CASE_TIERS.filter((c) => c.rack === undefined);

const MOUNTS: readonly (readonly string[])[] = CASE_TIERS.map(({ fans: f }) => [
  ...Array.from({ length: f.front }, (_, k) => `front${k}`),
  ...Array.from({ length: f.top }, (_, k) => `top${k}`),
  ...(f.rear ? ['rear'] : []),
]);

/** The fan mounts of a case tier, ids `front0..`, `top0..` and `rear`: each takes a fan of the case's size, with a cable to the fan hub. */
export const caseMounts = (tier: number): readonly string[] => MOUNTS[tier] ?? [];

const vrmTemps = { throttleC: 90, unstableC: 105, damageC: 120 };

export const BOARD_TIERS: readonly BoardTierSpec[] = [
  {
    tier: 0,
    name: 'Starter',
    price: 40,
    visual: 'board-starter',
    pcieWidths: [16],
    slots: { cpu: 1, dimm: 1, pcie: 1, sata: 2, usb: 1, atx: 1, cooler: 1, display: 1, 'vrm-sink': 1, 'ram-sink': 1 },
    features: { ethernetMbps: 0, usbPorts: 1, displayPorts: 1 },
    vrm: { phases: 2, ampsPerPhase: 12, peakEfficiency: 0.8, ripple: 0.6, mass: 20, passive: 0.15, ...vrmTemps },
    ramVrm: { phases: 2, ampsPerPhase: 6, peakEfficiency: 0.78, ripple: 0.6, mass: 15, passive: 0.15, ...vrmTemps },
  },
  {
    tier: 1,
    name: 'Basic',
    price: 150,
    visual: 'board-basic',
    pcieWidths: [16, 4],
    slots: {
      cpu: 1,
      dimm: 2,
      pcie: 2,
      sata: 3,
      usb: 2,
      helper: 1,
      atx: 1,
      cooler: 1,
      display: 1,
      'vrm-sink': 1,
      'ram-sink': 1,
    },
    features: { ethernetMbps: 100, usbPorts: 2, displayPorts: 1 },
    vrm: { phases: 3, ampsPerPhase: 12, peakEfficiency: 0.84, ripple: 0.45, mass: 30, passive: 0.2, ...vrmTemps },
    ramVrm: { phases: 2, ampsPerPhase: 8, peakEfficiency: 0.82, ripple: 0.45, mass: 22, passive: 0.2, ...vrmTemps },
  },
  {
    tier: 2,
    name: 'Mainstream',
    price: 4000,
    visual: 'board-mainstream',
    pcieWidths: [16, 8, 4],
    slots: {
      cpu: 1,
      dimm: 4,
      pcie: 3,
      sata: 4,
      m2: 2,
      usb: 3,
      tpm: 1,
      helper: 1,
      'atx-plus': 1,
      cooler: 1,
      display: 1,
      'vrm-sink': 1,
      'ram-sink': 1,
    },
    features: { ethernetMbps: 100, usbPorts: 3, displayPorts: 2 },
    vrm: { phases: 4, ampsPerPhase: 15, peakEfficiency: 0.88, ripple: 0.25, mass: 45, passive: 0.3, ...vrmTemps },
    ramVrm: { phases: 3, ampsPerPhase: 10, peakEfficiency: 0.86, ripple: 0.25, mass: 32, passive: 0.3, ...vrmTemps },
  },
  {
    tier: 3,
    name: 'Enthusiast',
    price: 9000,
    visual: 'board-enthusiast',
    pcieWidths: [32, 16, 8, 4],
    slots: {
      cpu: 1,
      dimm: 8,
      pcie: 4,
      sata: 8,
      m2: 3,
      usb: 4,
      tpm: 1,
      'atx-plus': 1,
      cooler: 1,
      display: 1,
      'vrm-sink': 1,
      'ram-sink': 1,
    },
    features: { ethernetMbps: 1000, usbPorts: 4, displayPorts: 2 },
    vrm: { phases: 6, ampsPerPhase: 20, peakEfficiency: 0.92, ripple: 0.1, mass: 60, passive: 0.4, ...vrmTemps },
    ramVrm: { phases: 4, ampsPerPhase: 15, peakEfficiency: 0.9, ripple: 0.1, mass: 45, passive: 0.4, ...vrmTemps },
  },
  ...SERVER_BOARD_SPECS,
  ...ROOM_BOARD_SPECS,
];

/** The standard board tier with the size of this board: what a case, a drawing and a comparison of sizes ask for. */
export const formOf = (boardTier: number): number => BOARD_TIERS[boardTier]?.form ?? boardTier;

/** The smallest case tier that holds a board tier. */
export const caseFor = (boardTier: number): number => CASE_TIERS.findIndex((c) => c.maxBoard >= formOf(boardTier));

/** The tier of a new server's board, and of the two chassis that take one. */
export const SERVER_BOARD = 4;
export const SHORT_CHASSIS = 4;
export const DEEP_CHASSIS = 5;

/** How deep a rack chassis is, mm; 0 for a PC case. */
export const serverDepth = (caseTier: number): number => CASE_TIERS[caseTier]?.rack?.depth ?? 0;

/** The boards of the standard line for a PC, tier by tier: what a machine that the game builds by itself takes. */
export const PC_BOARDS: readonly BoardTierSpec[] = BOARD_TIERS.filter(
  (b) => b.server === undefined && b.maker === undefined,
);

/** Every board for a PC, by size; one of another maker after the standard board of its size. */
export const ALL_PC_BOARDS: readonly BoardTierSpec[] = BOARD_TIERS.filter((b) => b.server === undefined).toSorted(
  (a, b) => formOf(a.tier) - formOf(b.tier),
);

/** Does this case hold a board of this tier? A server board goes into a rack chassis only, and a chassis takes no other. */
export function caseTakes(caseTier: number, boardTier: number): boolean {
  const c = CASE_TIERS[caseTier];
  const server = BOARD_TIERS[boardTier]?.server === true;
  return c !== undefined && c.maxBoard >= formOf(boardTier) && (c.rack !== undefined) === server;
}
