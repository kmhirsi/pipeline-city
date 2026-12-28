// Game feature: the last thing the player bought or sold, and the parts that just came out of a machine. Both are news for the player: he can take a wrong
// press back, and the part that he replaced can be sold at once. Neither is saved. Every function is a `Game` method (see game.ts).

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
const isQueued = (g: Game, invId: string): boolean =>
  g.biz.machines.some((m) => m.pendingSwaps.some((p) => p.invId === invId));

/** Remembers the deal that was just made, in place of the one before it. */
export function noteDeal(this: Game, deal: Pick<Deal, 'kind' | 'name' | 'money' | 'items'>): void {
  this.biz.dealSeq += 1;
  this.biz.deal = { ...deal, seq: this.biz.dealSeq, tick: this.baseTick };
}

/** The deal, while it can still be taken back: what was bought lies untouched in Parts, or the money for what was sold is still there. */
function openDeal(g: Game): Deal | null {
  const { deal } = g.biz;
  if (deal === null || !isNew(g, deal)) {
    return null;
  }
  const open =
    deal.kind === 'sell'
      ? g.money >= deal.money
      : deal.items.every((x) => g.inventory.some((i) => i.id === x.id) && !isQueued(g, x.id));
  return open ? deal : null;
}

/** Takes the last purchase or sale back, at the price it was made. */
export function undoDeal(this: Game): Result {
  const deal = openDeal(this);
  if (deal === null) {
    return { ok: false, reason: 'there is nothing to undo any more' };
  }
  const { kind, items, money, name } = deal;
  if (kind === 'buy') {
    this.inventory = this.inventory.filter((i) => !items.some((x) => x.id === i.id));
    this.money += money;
    this.tradeBuy(name, -money);
  } else {
    this.inventory.push(...items);
    this.money -= money;
    this.tradeBuy(name, money);
  }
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
      : { deal: { kind: deal.kind, name: deal.name, count: deal.items.length, money: deal.money, seq: deal.seq } }),
    ...(lying.length === 0 ? {} : { cameOut: lying }),
  };
}
