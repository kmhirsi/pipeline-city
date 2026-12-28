// The machines the shop sells (GAME.md "The second PC", docs/SERVER_RACK.md). Data only: `shop.ts` sells one, `levelsTable.ts` says at which level.

import type { GearKind, RackKind } from '@/worker/game/site/racks';
import { DEEP_CHASSIS, SHORT_CHASSIS } from '../../board/sim/specs';

export interface MachineOffer {
  /** The id in the shop and in the unlock table. */
  id: string;
  name: string;
  price: number;
  /** The tier of the board it comes with, in the smallest case that holds it. */
  board: number;
  /** The parts that go on the shelf with it. */
  kit: readonly string[];
  description: string;
}

/**
 * The second PC. Its board has a network jack (the Starter board has none), and a kit comes with it: a player who spent his last dollar on it can still
 * build it and switch it on. The processor and the memory are good ones, so that the gain shows at once: with weak parts the new PC is too slow for two types
 * of client of level 10, and two PCs earn hardly more than one (GAME.md "The second PC").
 */
export const SECOND_PC: MachineOffer = {
  id: 'pc2',
  name: 'Second PC',
  price: 50_000,
  board: 1,
  kit: ['cpu2', 'psu1', 'ram2', 'cooler1', 'fan120'],
  description:
    'One more PC on the desk, with clients of its own. You get a Micro tower with a Basic board, two fans and a starter kit of parts. You build it.',
};

export interface RackOffer {
  /** The id in the shop and in the unlock table. */
  id: string;
  name: string;
  price: number;
  /** The rack that the offer is about: it brings it, or its server goes in it. */
  rack: RackKind;
  /** What comes into the room: the rack itself, gear in it, and a bare server in this chassis (`CASE_TIERS`). */
  brings: { rack?: true; gear?: readonly GearKind[]; chassis?: number };
  /** The parts that go on the shelf with it. */
  kit: readonly string[];
  description: string;
}

/** One of each part that a server cannot start without, and all its fans. */
const SERVER_KIT = ['cpus1', 'heats1', 'psus1', 'fan80s', 'fan80s', 'fan80s', 'fan80s', 'fan80s'];

/**
 * The racks and the servers (docs/SERVER_RACK.md). The first one is enough to serve: its kit has the second supply, the memory that the OS needs, a drive and the
 * OS. The next servers come with less, as the player chooses. PLACEHOLDER PRICES, to be tuned by playing.
 */
export const RACK_OFFERS: readonly RackOffer[] = [
  {
    id: 'rack1',
    name: 'Half rack',
    // Less than the next server alone (`server1`): it is what the player saves for with two PCs, and a high price made that time long.
    price: 120_000,
    rack: 'half',
    brings: { rack: true, gear: ['patch', 'switch'], chassis: SHORT_CHASSIS },
    kit: [...SERVER_KIT, 'psus1', 'ram3', 'ram3', 'ssd1', 'os3'],
    description:
      'A rack of 9 units under the desk, with a patch panel, a switch and your first server, at a price for new customers. The parts to build it are on the shelf, the OS too.',
  },
  {
    id: 'server1',
    name: 'Short server',
    price: 150_000,
    rack: 'half',
    brings: { chassis: SHORT_CHASSIS },
    kit: SERVER_KIT,
    description:
      'One more server for the half rack, 400 mm deep, with a processor, a power supply and its fans. You add memory, a drive and an OS. It takes a network card, but no graphics card.',
  },
  {
    id: 'rack2',
    name: 'Full rack',
    price: 120_000,
    rack: 'full',
    brings: { rack: true, gear: ['patch', 'switch'] },
    kit: [],
    description:
      'A rack of 36 units on the back wall, with a patch panel and a switch. It takes the deep servers, which hold graphics cards. The half rack stays.',
  },
  {
    id: 'server2',
    name: 'Deep server',
    price: 200_000,
    rack: 'full',
    brings: { chassis: DEEP_CHASSIS },
    kit: SERVER_KIT,
    description:
      'A server for the full rack, 610 mm deep, with a processor, a power supply and its fans. Its three card slots take graphics cards. You add memory, a drive and an OS.',
  },
];
