/* oxlint-disable import/max-dependencies -- a rack is bought: the offers, the money, the room, the places and the gear meet here */
// Game feature: what the player does with the racks: buys one with its first server, one more server, gear, and moves things. The rules of the places are in
// racks.ts, the offers in features/economy/sim/machineOffers.ts. Every export is a `Game` method (see game.ts).

import { usd } from '../../../core/sim/usd';
import { RACK_OFFERS, SECOND_PC } from '../../../features/economy/sim/machineOffers';
import type * as offers from '../../../features/economy/sim/machineOffers';
import { SELL_RATE } from '../../../features/economy/sim/economyCatalog';
import { rackWorth } from '../../../features/economy/sim/whole';
import { uplinkWorth } from '../../../features/network/sim/uplink';
import { roomSnap } from '../../../features/site/sim/siteSnap';
import { powerShorts } from '../../../features/site/sim/sparePower';
import type * as spare from '../../../features/site/sim/sparePower';
import type { Game } from '../game';
import type { PurchaseSnap, Result } from '../types';
import type { SnapGear, SnapSite } from '../typesSite';
import { serverDepth } from '../../../features/board/sim/specs';
import { noRoomFor } from './placeGame';
import { GEAR, rackName, RACKS } from './racks';
import type * as racksTypes from './racks';
import type { Site } from './site';

const refuse = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });

/** Strip A of a rack hangs on its battery supply (features/site), so a rack has one at the most. */
const secondBattery = ({ racks }: Site, kind: racksTypes.GearKind, rack: racksTypes.RackId): boolean =>
  kind === 'battery' && racks.gearOf(rack).some((g) => g.kind === 'battery');

/** The racks that take a server of this offer by its depth, those that stand in the room first. */
const racksFor = ({ racks }: Site, { brings }: offers.RackOffer): racksTypes.Rack[] =>
  racks.list
    .filter((r) => RACKS[r.kind].depth >= serverDepth(brings.chassis ?? 0))
    .toSorted((a, b) => Number(a.place === null) - Number(b.place === null));

/** The rack that the next server of this offer goes into, or undefined: they are full. */
const rackFor = (site: Site, offer: offers.RackOffer): racksTypes.Rack | undefined =>
  racksFor(site, offer).find((r) => site.racks.spot({ kind: 'server' }, { rack: r.id }).ok);

/** Racks are for sale in any order, and a server from the day the player has a rack that takes it. */
function isOffered({ biz: { site } }: Game, offer: offers.RackOffer): boolean {
  const { first, brings } = offer;
  return brings.rack ? first === undefined || first !== site.racks.has('half') : racksFor(site, offer).length > 0;
}

/** Why it cannot be bought now, or null. */
function blockOf({ biz }: Game, offer: offers.RackOffer): string | null {
  if (offer.brings.rack) {
    return noRoomFor(biz, { kind: offer.rack });
  }
  return rackFor(biz.site, offer) ? null : 'no rack has a free place for it (2 units)';
}

function offerFor(g: Game, offer: offers.RackOffer): PurchaseSnap {
  const { id, name, description } = offer,
    price = g.cost(offer.price),
    blocked = blockOf(g, offer),
    snap: PurchaseSnap = { id, name, kind: 'rack', price, affordable: g.money >= price, description };
  return blocked === null ? snap : { ...snap, blocked };
}

/** The racks and the servers for sale now. A server that has no place is there, and says why it cannot be bought. */
export function rackOffers(this: Game): PurchaseSnap[] {
  return RACK_OFFERS.filter((o) => isOffered(this, o)).map((o) => offerFor(this, o));
}

/** Delivers what was bought: the rack with its gear in Parts, the server in the first rack with a place (off and bare), the kit on the shelf. The view stays where it is. */
export function deliverRack(this: Game, offerId: string): void {
  const offer = RACK_OFFERS.find((o) => o.id === offerId);
  if (!offer) {
    return;
  }
  const { site } = this.biz,
    { brings, kit } = offer,
    rack = brings.rack ? site.racks.place(offer.rack, null) : rackFor(site, offer);
  if (!rack) {
    return;
  }
  const at = { rack: rack.id };
  for (const kind of brings.gear ?? []) {
    site.racks.add({ kind }, at);
  }
  if (brings.chassis !== undefined) {
    site.racks.add({ kind: 'server', machine: this.addServer(brings.chassis).id }, at);
  }
  this.inventory.push(...kit.map((spec) => ({ id: `inv${this.nextInvId++}`, spec })));
}

/** Buys a piece of gear and puts it in a rack: at `unit`, or in the first free place. */
export function rackAdd(
  this: Game,
  kind: racksTypes.GearKind,
  place: racksTypes.GearPlace,
): Result<{ id: number; unit: number }> {
  if (kind === 'server') {
    return refuse('a server comes from the shop');
  }
  if (secondBattery(this.biz.site, kind, place.rack)) {
    return refuse(`the ${rackName(place.rack)} has a battery supply`);
  }
  const { racks } = this.biz.site,
    { name, price: listed } = GEAR[kind],
    price = this.cost(listed),
    spot = racks.spot({ kind }, place);
  if (!spot.ok) {
    return spot;
  }
  if (this.money < price) {
    return refuse(`needs ${usd(price)}, have ${usd(this.money)}`);
  }
  const put = racks.add({ kind }, place);
  if (put.ok) {
    this.money -= price;
    this.tradeBuy(name, price);
    this.note('purchase', `bought ${name} ${this.priceText(price)}`);
  }
  return put;
}

/** Moves gear to another unit, or to the other rack. A server must be off: its cords and its cable come out with it. */
export function rackMove(this: Game, id: number, place: racksTypes.GearPlace): Result<{ unit: number }> {
  const { site, machines } = this.biz,
    from = site.racks.where(id),
    server = machines.find((g) => g.id === from?.gear.machine);
  if (from && from.rack !== place.rack && secondBattery(site, from.gear.kind, place.rack)) {
    return refuse(`the ${rackName(place.rack)} has a battery supply`);
  }
  if (server?.powered === true) {
    return refuse(`turn ${server.name} off first`);
  }
  return site.racks.move(id, place);
}

/** Takes gear out of its rack and sells it for `SELL_RATE` of its price. */
export function rackRemove(this: Game, id: number): Result<{ money: number }> {
  const { racks } = this.biz.site,
    extras = uplinkWorth(racks.where(id)?.gear),
    out = racks.remove(id);
  if (!out.ok) {
    return out;
  }
  const { name, price } = GEAR[out.kind],
    money = Math.floor(this.cost(price + extras) * SELL_RATE);
  this.money += money;
  this.tradeBuy(name, -money);
  this.note('purchase', `sold ${name} for $${money}`);
  return { ok: true, money };
}

const snapGear = ({ depthOf }: racksTypes.Racks, g: racksTypes.RackGear): SnapGear => ({
  ...g,
  units: GEAR[g.kind].units,
  ...(g.machine === undefined ? {} : { depth: depthOf(g.machine) }),
});

/** The machines that the shop sells now, each like the last one of its kind, and one more like the machine in view: where each would stand. */
function spotsFor(g: Game): spare.Spot[] {
  const { machines, site } = g.biz,
    lastOf = (kind: Game['kind']): Game => machines.findLast((m) => m.kind === kind) ?? g,
    out: spare.Spot[] = [{ id: SECOND_PC.id, like: lastOf('pc'), place: 'desk' }];
  if (g.kind === 'pc') {
    out.push({ id: 'copy', like: g, place: 'desk' });
  } else {
    const rack = site.racks.list.find((r) => site.racks.spot({ kind: 'server', machine: g.id }, { rack: r.id }).ok);
    out.push(...(rack ? [{ id: 'copy', like: g, place: rack.id }] : []));
  }
  for (const offer of RACK_OFFERS.filter((o) => o.brings.chassis !== undefined && isOffered(g, o))) {
    const place: spare.Spot['place'] | undefined = offer.brings.rack ? 'desk' : rackFor(site, offer)?.id;
    if (place !== undefined) {
      out.push({ id: offer.id, like: lastOf('server'), place });
    }
  }
  return out;
}

/** The room for the page. */
export function siteSnap(this: Game): { site: SnapSite } {
  const { racks } = this.biz.site;
  const list = racks.list.map((rack) => {
    const { id, kind, place, gear } = rack,
      { units, depth } = RACKS[kind];
    return { id, kind, place, units, depth, gear: gear.map((g) => snapGear(racks, g)), worth: rackWorth(this, rack) };
  });
  const { power, climate } = roomSnap(this.biz),
    short = powerShorts(this.biz, spotsFor(this));
  return { site: { racks: list, power: Object.keys(short).length > 0 ? { ...power, short } : power, climate } };
}
