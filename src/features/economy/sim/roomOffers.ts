// The shop's side of what the room itself can take: a second circuit, an air conditioner, a small switch for a shelf (features/site/SITE.md "The shop"). Plain
// functions, not `Game` methods: `shop.ts` calls them.

import { cablesNow } from '../../network/sim/cabling';
import { deliverSite, replacedBy, siteOffersFor, SMALL_SWITCH_OFFER } from '../../site/sim/siteOffers';
import type { Game } from '@/worker/game/game';
import { bareShelves, hangSmall } from '@/worker/game/site/smallSwitch';
import type { PurchaseSnap } from '@/worker/game/types';
import { SELL_RATE } from './economy';

/** The shop takes the thing of the room that a new one replaces, and pays what it pays for a spare: nothing in the sandbox. */
function takeBack(g: Game, old: { name: string; price: number } | null): void {
  if (!old || g.sandbox) {
    return;
  }
  const value = Math.floor(old.price * SELL_RATE);
  g.money += value;
  g.tradeBuy(old.name, -value);
  g.note('purchase', `the shop took the old ${old.name.toLowerCase()} back for $${value}`);
}

/** Puts a paid thing in the room. */
export function deliverRoom(g: Game, id: string): void {
  takeBack(g, replacedBy(g.biz.site, id));
  deliverSite(g.biz.site, id);
  hangSmall(g.biz);
}

/** A small switch is of use from the moment the router is full, on a shelf that has none. */
function wantsSmall({ biz }: Game): boolean {
  if (biz.site.small.spare > 0 || bareShelves(biz).length === 0) {
    return false;
  }
  const { used, ports } = cablesNow(biz).router;
  return ports > 0 && used >= ports;
}

export const roomOffers = (g: Game): PurchaseSnap[] =>
  siteOffersFor(g.biz.site)
    .filter((o) => o.id !== SMALL_SWITCH_OFFER.id || wantsSmall(g))
    .map(({ id, name, description, price: list }) => {
      const price = g.cost(list);
      return { id, name, kind: 'room', price, affordable: g.money >= price, description };
    });
