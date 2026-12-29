// Game feature: the last thing the player bought or sold, and the parts that just came out of a machine. Both are news for the player: he can take a wrong
// press back, and the part that he replaced can be sold at once. Neither is saved. Every function is a `Game` method (see game.ts).

import { waitsFor } from '@/features/board/sim/game/swapHelp';
import type { Game } from '@/worker/game/game';
import type { InvItem } from '@/worker/game/internal';
import type { Result } from '@/worker/game/types';
import type { NewsSnap } from '@/worker/game/typesBoard';

/** How long a deal can be taken back, in ticks: 20 s at the fastest speed. The screen shows it for a shorter time (news.ts). */
export const NEWS_TICKS = 240;

/** What was bought or sold, as it lies (or lay) in Parts, and the money that changed hands. */
export interface Deal {
  kind: 'buy' | 'sell';
  name: string;
  money: number;
  items: InvItem[];
  /** A whole PC, server or rack: how it goes back, and whether it still can. */
  whole?: { back: () => void; open?: () => boolean };
  /** Why the machine that was bought could not start. */
  off?: string;
  /** Tells this deal from the one before it. */
  seq: number;
  tick: number;
}

/** The parts that came out of a machine in one tick, as other parts took their place. */
export interface CameOut {
  ids: string[];
  tick: number;
}

const isNew = (g: Game, x: { tick: number } | null): boolean => x !== null && g.baseTick - x.tick < NEWS_TICKS;
const isQueued = (g: Game, invId: string): boolean => g.biz.machines.some((m) => waitsFor(m, invId));

/** Remembers the deal that was just made, in place of the one before it. */
export function noteDeal(this: Game, deal: Omit<Deal, 'seq' | 'tick'>): void {
  this.biz.dealSeq += 1;
  this.biz.deal = { ...deal, seq: this.biz.dealSeq, tick: this.baseTick };
}

/**
 * The deal, while it can still be taken back: what it put in Parts lies there untouched, the money for what was sold is still there, and a whole machine
 * is as it came.
 */
function openDeal(g: Game): Deal | null {
  const { deal } = g.biz;
  if (deal === null) {
    return null;
  }
  if (!isNew(g, deal)) {
    g.biz.deal = null; // (a machine that was sold is big: it goes now)
    return null;
  }
  const { kind, money, items, whole } = deal,
    lies = kind === 'buy' || whole !== undefined,
    open =
      (kind === 'buy' || g.money >= money) &&
      (!lies || items.every((x) => g.inventory.some((i) => i.id === x.id) && !isQueued(g, x.id))) &&
      whole?.open?.() !== false;
  return open ? deal : null;
}

/** Takes the last purchase or sale back, at the price it was made. */
export function undoDeal(this: Game): Result {
  const deal = openDeal(this);
  if (deal === null) {
    return { ok: false, reason: 'there is nothing to undo any more' };
  }
  const { kind, items, money, name, whole } = deal,
    paid = kind === 'buy' ? money : -money;
  if (kind === 'buy' || whole) {
    this.inventory = this.inventory.filter((i) => !items.some((x) => x.id === i.id));
  } else {
    this.inventory.push(...items);
  }
  whole?.back();
  this.money += paid;
  this.tradeBuy(name, -paid);
  this.biz.deal = null;
  this.note('purchase', kind === 'buy' ? `${name} went back to the shop` : `${name} came back from the shop`);
  return { ok: true };
}

/** A part that came out as another one took its place (null: it was scrapped). */
export function noteOut(this: Game, invId: string | null): void {
  if (invId === null) {
    return;
  }
  const { cameOut } = this.biz,
    before = cameOut?.tick === this.baseTick ? cameOut.ids : [];
  this.biz.cameOut = { ids: [...before, invId], tick: this.baseTick };
}

/** The news for the screen; nothing when there is none. */
export function dealSnap(this: Game): NewsSnap {
  const deal = openDeal(this),
    { cameOut } = this.biz,
    ids = cameOut !== null && isNew(this, cameOut) ? cameOut.ids : [],
    lying = ids.filter((id) => this.inventory.some((i) => i.id === id));
  return {
    ...(deal === null
      ? {}
      : {
          deal: {
            kind: deal.kind,
            name: deal.name,
            count: deal.whole ? 1 : deal.items.length,
            money: deal.money,
            seq: deal.seq,
            ...(deal.whole ? { whole: true, kept: deal.kind === 'sell' ? deal.items.length : 0 } : {}),
            ...(deal.off === undefined ? {} : { off: deal.off }),
          },
        }),
    ...(lying.length === 0 ? {} : { cameOut: lying }),
  };
}
