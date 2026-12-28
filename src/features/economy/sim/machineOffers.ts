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
 * One more PC, the second one or any after it: as many as the room has places for. Its board has a network jack (the Starter board has none), and a kit comes with it: a player who spent his last dollar on it can still
 * build it and switch it on. The processor and the memory are good ones, so that the gain shows at once: with weak parts the new PC is too slow for two types
 * of client of level 10, and two PCs earn hardly more than one (GAME.md "The second PC").
 */
export const SECOND_PC: MachineOffer = {
  id: 'pc2',
  name: 'New PC',
  price: 900,
  board: 1,
  kit: ['cpu2', 'psu1', 'ram2', 'cooler1', 'fan120'],
  description:
    'One more PC, with clients of its own. You get a Micro tower with a Basic board, two fans and a starter kit of parts. It waits in Parts: you choose its place in the room, then you build it.',
};

export interface RackOffer {
  /** The id in the shop and in the unlock table. */
  id: string;
  name: string;
  price: number;
  /** The rack that it brings, or the smallest one that takes its server. */
  rack: RackKind;
  /** For sale only until the player has a half rack (true), or only after that (false). Absent: always. */
  first?: boolean;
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
    // Less than its rack, its server and its parts alone: it is what the player saves for with two PCs, and a high price made that time long.
    price: 5900,
    rack: 'half',
    first: true,
    brings: { rack: true, gear: ['patch', 'switch'], chassis: SHORT_CHASSIS },
    kit: [...SERVER_KIT, 'psus1', 'ram3', 'ram3', 'ssd1', 'os3'],
    description:
      'A rack of 9 units with a patch panel, a switch and a server in it, at a price for new customers. It waits in Parts until you choose its place. The parts of the server are there too, with an OS.',
  },
  {
    id: 'server1',
    name: 'Short server',
    price: 5400,
    rack: 'half',
    brings: { chassis: SHORT_CHASSIS },
    kit: SERVER_KIT,
    description:
      'One more server, for any of your racks, 400 mm deep, with a processor, a power supply and its fans. You add memory, a drive and an OS. It takes a network card, but no graphics card.',
  },
  {
    // (the first one costs less than this rack, its server and its parts bought alone: there is one such offer only)
    id: 'rack1b',
    name: 'Empty half rack',
    price: 500,
    rack: 'half',
    first: false,
    brings: { rack: true, gear: ['patch', 'switch'] },
    kit: [],
    description:
      'One more rack of 9 units, with a patch panel and a switch. It stands under the desk or at the foot of a shelf. It waits in Parts until you choose its place.',
  },
  {
    id: 'rack2',
    name: 'Full rack',
    price: 1200,
    rack: 'full',
    brings: { rack: true, gear: ['patch', 'switch'] },
    kit: [],
    description:
      'A rack of 36 units for the back wall, with a patch panel and a switch. It takes the deep servers, which hold graphics cards. It waits in Parts until you choose its place.',
  },
  {
    id: 'server2',
    name: 'Deep server',
    price: 7000,
    rack: 'full',
    brings: { chassis: DEEP_CHASSIS },
    kit: SERVER_KIT,
    description:
      'A server for a full rack, 610 mm deep, with a processor, a power supply and its fans. Its three card slots take graphics cards. You add memory, a drive and an OS.',
  },
];
