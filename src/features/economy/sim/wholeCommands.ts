// The commands on a whole machine or a rack that come from the page: one more like it, a new PC and its place, and the sale (GAME.md "The second PC", "Selling a whole machine").
import type { Game } from '@/worker/game/game';
import type { PlaceId } from '@/worker/game/site/places';
import type { RackId } from '@/worker/game/site/racks';
import type { Result } from '@/worker/game/types';
import { newPc } from './newPc/newPc';
import type * as orders from './newPc/newPc';
import { settlePc } from './newPc/settlePc';
import { oneMore } from './oneMore';
import { sellMachine, sellRack } from './whole';

export const copyWhole = (g: Game): Result => oneMore(g);

export const wantPc = (g: Game, order: orders.PcOrder): Result => newPc(g, order);
export const putPc = (g: Game, place: PlaceId | null): Result => settlePc(g, place);

/** The rack that it names, or the machine itself. */
export const sellWhole = (g: Game, { rack, keep }: { rack?: RackId | undefined; keep: boolean }): Result =>
  rack === undefined ? sellMachine(g, keep) : sellRack(g.biz, rack, keep);
