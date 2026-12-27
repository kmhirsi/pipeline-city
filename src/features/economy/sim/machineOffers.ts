// The machines the shop sells (GAME.md "The second PC"). Data only: `shop.ts` sells one, `levelsTable.ts` says at which level.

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
  price: 65_000,
  board: 1,
  kit: ['cpu2', 'psu1', 'ram2', 'cooler1', 'fan120'],
  description:
    'One more PC on the desk, with clients of its own. You get a Micro tower with a Basic board, two fans and a starter kit of parts. You build it.',
};
