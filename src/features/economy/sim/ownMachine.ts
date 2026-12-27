// The clients that a second machine brings (GAME.md "The second PC"): more of the types it takes, and not one more of the types that the first machine
// keeps. (All types twice as often filled the first PC with work: its clients waited, and the reputation fell for the whole business.)

import type { Game } from '@/worker/game/game';
import { demandRate } from './economyPay';
import type { JobClassDef } from './levels';

type Mix = [JobClassDef, number][];

/** A type of client with a second machine of its own comes this many times as often. */
const OWN_MACHINE_MUL = 2;

const times = (g: Game, cls: string): number => (g.biz.hasOwnMachine(cls) ? OWN_MACHINE_MUL : 1);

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
