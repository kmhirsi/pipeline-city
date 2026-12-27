// The clients that a second machine brings (GAME.md "The second PC"): more of the types it takes, and not one more of the types that the first machine
// keeps. (All types twice as often filled the first PC with work: its clients waited, and the reputation fell for the whole business.)

import type { Game } from '@/worker/game/game';
import type { JobClassDef } from './levels';

type Mix = [JobClassDef, number][];

/** A type of client with a second machine of its own comes this many times as often. */
const OWN_MACHINE_MUL = 2;

/** The mix with more of the types that have a machine of their own. */
export const moreOfOwn = (g: Game, mix: Mix): Mix =>
  mix.map(([c, w]) => [c, g.biz.hasOwnMachine(c.id) ? OWN_MACHINE_MUL * w : w]);

const total = (mix: Mix): number => mix.reduce((s, [, w]) => s + w, 0);

/** What the other machines add to the demand, as a factor. 1 with one machine. */
export function ownMachineDemand(g: Game): number {
  if (g.biz.machines.length === 1 || g.cfg.mix) {
    return 1;
  }
  const mix = g.arrivalMix();
  return mix.length === 0 ? 1 : total(moreOfOwn(g, mix)) / total(mix);
}
