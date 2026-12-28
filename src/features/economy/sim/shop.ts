/* oxlint-disable import/max-dependencies -- the shop sells what every feature offers */
// Game feature: the shop. Buying, selling, what things cost and the level gate on them. Every export is a `Game` method (see game.ts).

import { getIspSpec, ISP_SPECS, ROUTER_SPECS } from '../../network/sim';
import { OS_SPECS } from '../../os/sim';
import { catalog, SELL_RATE, spareValue } from './economy';
import type { Game } from '@/worker/game/game';
import { lockText } from '@/worker/game/internal';
import { levelDef, unlockLevelOf } from './levels';
import { SECOND_PC } from './machineOffers';
import { deliverSite, replacedBy, siteOffersFor } from '../../site/sim/siteOffers';
import { caseFor } from '../../board/sim/specs';
import { noRoomFor } from '@/worker/game/site/placeGame';
import type { PurchaseSnap, Result } from '@/worker/game/types';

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

/** Puts a paid offer where it goes. Returns its id on the shelf, or '' for what does not lie there. */
function deliver(g: Game, offer: PurchaseSnap): string {
  const isp = getIspSpec(offer.id);
  if (isp) {
    // An ISP plan is an account purchase: it applies at once (no inventory item) and a higher plan replaces it.
    g.ispTier = isp.tier;
    g.progress.ispBought = true;
    return '';
  }
  if (offer.kind === 'pc') {
    g.addPc(SECOND_PC);
    return '';
  }
  if (offer.kind === 'rack') {
    g.deliverRack(offer.id);
    return '';
  }
  if (offer.kind === 'room') {
    takeBack(g, replacedBy(g.biz.site, offer.id));
    deliverSite(g.biz.site, offer.id);
    return '';
  }
  const invId = `inv${g.nextInvId++}`;
  g.inventory.push({ id: invId, spec: offer.id });
  return invId;
}

/** The most of one part that one order takes. */
const MOST = 99;
/** What is sold whole, or applies at once, comes one at a time. */
const ONE_ONLY: ReadonlySet<string> = new Set(['pc', 'rack', 'room', 'isp']);

/** What the shop has under this id, with the player's price, or null. */
function offerFor(g: Game, itemId: string): PurchaseSnap | null {
  const extra = g.extraOffers().find((o) => o.id === itemId);
  if (extra) {
    return extra;
  }
  const cand = catalog().find((x) => x.id === itemId);
  if (!cand) {
    return null;
  }
  const price = g.cost(cand.price);
  return { id: itemId, name: cand.name, kind: cand.kind, price, affordable: g.money >= price };
}

/** Why the shop does not sell so many of them now, or null. */
function refusal(g: Game, offer: PurchaseSnap, n: number): string | null {
  const lock = g.levelLock(offer.id);
  if (lock) {
    return lockText(lock);
  }
  if (offer.blocked !== undefined && offer.blocked !== '') {
    return offer.blocked;
  }
  if (!Number.isInteger(n) || n < 1 || n > MOST || (n > 1 && ONE_ONLY.has(offer.kind))) {
    return `${offer.name}: not ${n} in one order`;
  }
  const total = offer.price * n;
  return g.money < total ? `needs $${total}, have $${g.money}` : null;
}

/**
 * Buy an item (a device spec id, a board or case tier id, an OS, a router or an internet plan), or `n` of it: money is spent now and the
 * parts go to the inventory, not into the machine. All of them or none. Everything is for sale, any tier and any number (spares,
 * downgrades, a second machine); only the player level gates it. Whether a part fits is the inventory's business (`reason`), not the shop's.
 * Returns the id of the first one. The player can take the order back for some seconds (`undoDeal`).
 */
export function purchase(this: Game, itemId: string, n = 1): Result<{ invId: string }> {
  const offer = offerFor(this, itemId);
  if (!offer) {
    return { ok: false, reason: `"${itemId}" is not for sale` };
  }
  const why = refusal(this, offer, n);
  if (why !== null) {
    return { ok: false, reason: why };
  }
  const total = offer.price * n,
    name = n === 1 ? offer.name : `${n} x ${offer.name}`;
  this.money -= total;
  this.tradeBuy(name, total);
  this.progress.firstPurchase = true;
  this.note('purchase', `bought ${name} ${this.priceText(total)}`);
  const ids = Array.from({ length: n }, () => deliver(this, offer)),
    items = this.inventory.filter((i) => ids.includes(i.id));
  if (items.length === n) {
    this.noteDeal({ kind: 'buy', name: offer.name, money: total, items });
  } else {
    this.biz.deal = null; // a PC, a rack or a thing of the room is not in Parts: it stays bought
  }
  return { ok: true, invId: ids[0] ?? '' };
}

/** Why a part of Parts cannot be sold now, or null. */
function unsold(g: Game, invId: string): string | null {
  if (!g.inventory.some((i) => i.id === invId)) {
    return `no inventory item "${invId}"`;
  }
  const waits = g.biz.machines.some((m) => m.pendingSwaps.some((p) => p.invId === invId));
  return waits ? 'this part is waiting to be fitted: wait for the swap' : null;
}

/**
 * Sell a spare from the inventory for `SELL_RATE` of its price, or several of a kind (`more`): all of them or none. Not a part that a queued
 * swap is waiting to fit; nothing in the sandbox. The player can take the sale back for some seconds (`undoDeal`).
 */
export function sell(this: Game, invId: string, more: readonly string[] = []): Result<{ money: number }> {
  if (this.sandbox) {
    return { ok: false, reason: 'the sandbox has no money: nothing to sell for' };
  }
  const ids = [...new Set([invId, ...more])],
    why = ids.map((id) => unsold(this, id)).find((x) => x !== null);
  if (why !== undefined) {
    return { ok: false, reason: why };
  }
  const items = this.inventory.filter((i) => ids.includes(i.id)),
    value = items.reduce((sum, x) => sum + spareValue(x), 0),
    one = this.inventorySnap().find((i) => i.id === invId)?.name ?? invId,
    name = items.length === 1 ? one : `${items.length} x ${one}`;
  this.inventory = this.inventory.filter((i) => !ids.includes(i.id));
  this.money += value;
  this.tradeBuy(name, -value);
  this.note('purchase', `sold ${name} for $${value}`);
  this.noteDeal({ kind: 'sell', name: one, money: value, items });
  return { ok: true, money: value };
}

/** Level gate (docs/PROGRESSION.md "Unlock table"): null when the item is open now, always in the sandbox. */
export function levelLock(this: Game, id: string): { level: number; name: string } | null {
  if (this.sandbox || !this.cfg.levelGating) {
    return null;
  }
  const need = unlockLevelOf(id);
  return need > this.lvl ? { level: need, name: levelDef(need).name } : null;
}

/** What a list price costs the player: nothing in the sandbox. */
export function cost(this: Game, listPrice: number): number {
  return this.sandbox ? 0 : listPrice;
}

export function priceText(this: Game, price: number): string {
  return this.sandbox ? '(sandbox: free)' : `for $${price}`;
}

/** What the room itself can still take: a second circuit, an air conditioner (features/site/SITE.md "The shop"). */
const roomOffers = (g: Game): PurchaseSnap[] =>
  siteOffersFor(g.biz.site).map(({ id, name, description, price: list }) => {
    const price = g.cost(list);
    return { id, name, kind: 'room', price, affordable: g.money >= price, description };
  });

/** One more PC, for as long as the room has a place for it. */
function pcOffer(g: Game): PurchaseSnap {
  const { id, name, description, board, price: list } = SECOND_PC,
    price = g.cost(list),
    blocked = noRoomFor(g.biz, { kind: 'pc', caseTier: caseFor(board) }),
    snap: PurchaseSnap = { id, name, kind: 'pc', price, affordable: g.money >= price, description };
  return blocked === null ? snap : { ...snap, blocked };
}

/**
 * Operating systems, routers and internet plans for sale: every tier, as many as you like (a plan applies at once, so the one you are on is not offered
 * again). A whole PC stands first, then the racks and their servers.
 */
export function extraOffers(this: Game): PurchaseSnap[] {
  const out: PurchaseSnap[] = [pcOffer(this), ...this.rackOffers()];
  for (const os of OS_SPECS) {
    const o: PurchaseSnap = {
      id: os.id,
      name: os.name,
      kind: 'os',
      price: this.cost(os.price),
      affordable: this.money >= this.cost(os.price),
      description: `${os.gain} ${os.description}`,
      ...(os.later === true ? { later: true } : {}),
    };
    if (os.later === true) {
      o.blocked = 'planned: not available yet';
    }
    out.push(o);
  }
  // Routers (installed from the inventory into the router spot) and ISP plans (applied at purchase).
  for (const r of ROUTER_SPECS) {
    out.push({
      id: r.id,
      name: r.name,
      kind: 'router',
      price: this.cost(r.price),
      affordable: this.money >= this.cost(r.price),
      description: `External router: ${r.mbps} Mbit/s, ${r.clients} clients at once. Own power; goes on the shelf above the monitor.`,
    });
  }
  for (const p of ISP_SPECS) {
    if (!this.sandbox && p.tier === this.ispTier) {
      continue;
    }
    out.push({
      id: p.id,
      name: `${p.name} plan`,
      kind: 'isp',
      price: this.cost(p.price),
      affordable: this.money >= this.cost(p.price),
      description: `ISP plan: ${p.downMbps} down / ${p.upMbps} up Mbit/s, ${p.clients} clients at once. You pay the price once, then a fee each minute.`,
    });
  }
  return [...out, ...roomOffers(this)];
}
