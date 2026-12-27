// Game feature: the shop. Buying, selling, what things cost and the level gate on them. Every export is a `Game` method (see game.ts).

import { getIspSpec, ISP_SPECS, ROUTER_SPECS } from '../../network/sim';
import { OS_SPECS } from '../../os/sim';
import { catalog, SELL_RATE, sellValue } from './economy';
import type { Game } from '@/worker/game/game';
import { lockText } from '@/worker/game/internal';
import { levelDef, unlockLevelOf } from './levels';
import { SECOND_PC } from './machineOffers';
import { deliverSite, replacedBy, siteOffersFor } from '../../site/sim/siteOffers';
import { MACHINE_PLACES } from '@/worker/game/machineKinds';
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

/**
 * Buy an item (a device spec id, a board or case tier id, an OS, a router or an internet plan): money is spent now and the part
 * goes to the inventory, not into the machine. Everything is for sale, any tier and any number (spares, downgrades, a second
 * machine); only the player level gates it. Whether a part fits is the inventory's business (`reason`), not the shop's.
 */
export function purchase(this: Game, itemId: string): Result<{ invId: string }> {
  const extra = this.extraOffers().find((o) => o.id === itemId);
  if (extra) {
    const lock = this.levelLock(itemId);
    if (lock) {
      return { ok: false, reason: lockText(lock) };
    }
    if (extra.blocked !== undefined && extra.blocked !== '') {
      return { ok: false, reason: extra.blocked };
    }
    if (this.money < extra.price) {
      return { ok: false, reason: `needs $${extra.price}, have $${this.money}` };
    }
    this.money -= extra.price;
    this.tradeBuy(extra.name, extra.price);
    this.progress.firstPurchase = true;
    this.note('purchase', `bought ${extra.name} ${this.priceText(extra.price)}`);
    return { ok: true, invId: deliver(this, extra) };
  }
  const cand = catalog().find((s) => s.id === itemId);
  if (!cand) {
    return { ok: false, reason: `"${itemId}" is not for sale` };
  }
  const lock = this.levelLock(itemId);
  if (lock) {
    return { ok: false, reason: lockText(lock) };
  }
  const price = this.cost(cand.price);
  if (this.money < price) {
    return { ok: false, reason: `needs $${price}, have $${this.money}` };
  }
  this.money -= price;
  this.tradeBuy(cand.name, price);
  const invId = `inv${this.nextInvId++}`;
  this.inventory.push({ id: invId, spec: itemId });
  this.progress.firstPurchase = true;
  this.note('purchase', `bought ${cand.name} ${this.priceText(price)}`);
  return { ok: true, invId };
}

/** Sell a spare from the inventory for `SELL_RATE` of its price. Not the part a queued swap is waiting to fit; nothing in the sandbox. */
export function sell(this: Game, invId: string): Result<{ money: number }> {
  if (this.sandbox) {
    return { ok: false, reason: 'the sandbox has no money: nothing to sell for' };
  }
  const it = this.inventory.find((i) => i.id === invId);
  if (!it) {
    return { ok: false, reason: `no inventory item "${invId}"` };
  }
  if (this.biz.machines.some((g) => g.pendingSwaps.some((p) => p.invId === invId))) {
    return { ok: false, reason: 'this part is waiting to be fitted: wait for the swap' };
  }
  const value = sellValue(it.spec);
  const name = this.inventorySnap().find((i) => i.id === invId)?.name ?? it.spec;
  this.inventory = this.inventory.filter((i) => i.id !== invId);
  this.money += value;
  this.tradeBuy(name, -value);
  this.note('purchase', `sold ${name} for $${value}`);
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

/**
 * Operating systems, routers and internet plans for sale: every tier, as many as you like (a plan applies at once, so the one you are on is not offered
 * again). The second PC stands first, for as long as the room has a place for one, then the racks and their servers.
 */
export function extraOffers(this: Game): PurchaseSnap[] {
  const out: PurchaseSnap[] = [];
  if (this.biz.machines.filter((g) => g.kind === 'pc').length < MACHINE_PLACES.pc) {
    const price = this.cost(SECOND_PC.price);
    const { id, name, description } = SECOND_PC;
    out.push({ id, name, kind: 'pc', price, affordable: this.money >= price, description });
  }
  out.push(...this.rackOffers());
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
