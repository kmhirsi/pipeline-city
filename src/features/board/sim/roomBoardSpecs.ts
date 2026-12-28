// The boards of HIROBA (docs/BRAND_CHOICE.md section 6): two cards of one kind share the jobs on them, on a board of a known size with no stronger regulator. They stand at the end of
// `BOARD_TIERS`; `form` is the standard board whose size, sockets and drawing they share, so only their card slots, their regulator and their price are their own.

import type { BoardTierSpec, VrmSpec } from './caseBoardSpecs';
import type { RivalMaker } from './specTypes';

/** What sets a board of another maker apart; a board of the standard line has none of it. */
export interface MakerBoard {
  maker?: RivalMaker;
  /** The standard board with the same size and places for its parts (`formOf`). */
  form?: number;
  /** Two cards of one kind share the jobs on it (`game/cardShare.ts`). Absent: only the first card of a kind gets jobs. */
  sharesCards?: true;
}

/** How many big cards of one kind get jobs: the slots of 16 lanes or more on a board where cards share, else the first card only. */
export const cardsAtWork = (b: BoardTierSpec): number =>
  b.sharesCards === true ? b.pcieWidths.filter((w) => w >= 16).length : 1;

const limits = { throttleC: 90, unstableC: 105, damageC: 120 };
const regulator = (phases: number, ampsPerPhase: number, v: Pick<VrmSpec, 'peakEfficiency' | 'ripple'>): VrmSpec => ({
  phases,
  ampsPerPhase,
  ...v,
  mass: phases * 11,
  passive: phases * 0.07,
  ...limits,
});

export const ROOM_BOARD_SPECS: readonly BoardTierSpec[] = [
  // Two cards of 16 lanes in a Mid tower: on the standard line that needs the Enthusiast board and a Full tower.
  {
    tier: 6,
    form: 2,
    maker: 'hiroba',
    sharesCards: true,
    name: 'Plaza',
    price: 7500,
    visual: 'board-plaza',
    pcieWidths: [16, 16, 4],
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
    features: { ethernetMbps: 1000, usbPorts: 3, displayPorts: 2 },
    vrm: regulator(4, 20, { peakEfficiency: 0.88, ripple: 0.25 }),
    ramVrm: regulator(3, 10, { peakEfficiency: 0.86, ripple: 0.25 }),
  },
  // Two cards of 32 lanes: no board of the standard line takes the second one.
  {
    tier: 7,
    form: 3,
    maker: 'hiroba',
    sharesCards: true,
    name: 'Agora',
    price: 14_000,
    visual: 'board-agora',
    pcieWidths: [32, 32, 8, 4],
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
    vrm: regulator(6, 20, { peakEfficiency: 0.92, ripple: 0.1 }),
    ramVrm: regulator(4, 15, { peakEfficiency: 0.9, ripple: 0.1 }),
  },
];
