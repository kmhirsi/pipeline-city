// The clients that more machines bring (GAME.md "The second PC"): more of the types they take, and not one more of the types that the first machine
// keeps. (All types twice as often filled the first PC with work: its clients waited, and the reputation fell for the whole business.)

import type { Game } from '@/worker/game/game';
import { demandRate } from './economyPay';
import type { JobClassDef } from './levels';

type Mix = [JobClassDef, number][];

/** Each machine that a type of client has beside the first one brings more of it: a second PC once more, a server by its cores (`clientShare.ts`). The city has no
 * more than this many times the clients of one PC. That is about twenty large servers, more than the circuits can feed: the power of the room must end the game, not the clients (SITE.md). */
const MOST = 80;

const times = (g: Game, cls: string): number => Math.min(MOST, 1 + g.biz.ownShares(cls));

/** The mix with more of the types that have a machine of their own (`Game.arrivalMix`). */
export const moreOfOwn = (g: Game, mix: Mix): Mix => mix.map(([c, w]) => [c, w * times(g, c.id)]);

/** What the other machines add to the arrivals, as a factor on their total. 1 with one machine. */
function ownMachineDemand(g: Game): number {
  if (g.biz.machines.length === 1 || g.cfg.mix) {
    return 1;
  }
  const mix = g.arrivalMix();
  const now = mix.reduce((sum, [, w]) => sum + w, 0);
  const alone = mix.reduce((sum, [c, w]) => sum + w / times(g, c.id), 0);
  return alone === 0 ? 1 : now / alone;
}

/** Key arrivals per tick at a reputation, before the market. */
export const arrivalRate = (g: Game, reputation: number): number => demandRate(g.cfg, reputation) * ownMachineDemand(g);
