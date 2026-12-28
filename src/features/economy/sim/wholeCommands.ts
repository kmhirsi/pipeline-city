// The commands on a whole machine or a rack that come from the page: one more like it, and its sale (GAME.md "Selling a whole machine").
import type { Game } from '@/worker/game/game';
import type { RackId } from '@/worker/game/site/racks';
import type { Result } from '@/worker/game/types';
import { copyMachine } from './copyMachine';
import { sellMachine, sellRack } from './whole';

export const copyWhole = (g: Game): Result => copyMachine(g);

/** The rack that it names, or the machine itself. */
export const sellWhole = (g: Game, { rack, keep }: { rack?: RackId | undefined; keep: boolean }): Result =>
  rack === undefined ? sellMachine(g, keep) : sellRack(g.biz, rack, keep);
