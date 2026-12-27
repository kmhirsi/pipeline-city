// Game feature: what the player does with the racks: buys one with its first server, one more server, gear, and moves things. The rules of the places are in
// racks.ts, the offers in features/economy/sim/machineOffers.ts. Every export is a `Game` method (see game.ts).

import { RACK_OFFERS } from '../../../features/economy/sim/machineOffers';
import type * as offers from '../../../features/economy/sim/machineOffers';
import { SELL_RATE } from '../../../features/economy/sim/economyCatalog';
import { uplinkWorth } from '../../../features/network/sim/uplink';
import { roomSnap } from '../../../features/site/sim/siteSnap';
import type { Game } from '../game';
import type { PurchaseSnap, Result } from '../types';
import type { SnapGear, SnapSite } from '../typesSite';
import { GEAR, RACK_IDS, RACKS } from './racks';
import type * as racksTypes from './racks';
import type { Site } from './site';

const refuse = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });

/** Strip A of a rack hangs on its battery supply (features/site), so a rack has one at the most. */
const secondBattery = ({ racks }: Site, kind: racksTypes.GearKind, rack: racksTypes.RackId): boolean =>
  kind === 'battery' && racks.gear[rack]?.some((g) => g.kind === 'battery') === true;

/** A rack is for sale while it does not stand here, and a server from the day its rack does. */
const isOffered = (g: Game, { rack, brings }: offers.RackOffer): boolean => {
  const { racks } = g.biz.site;
  return brings.rack ? !racks.has(rack) && (rack === 'half' || racks.has('half')) : racks.has(rack);
};

function offerFor(g: Game, { id, name, description, brings, rack, price: listed }: offers.RackOffer): PurchaseSnap {
  const price = g.cost(listed),
    spot = brings.rack ? null : g.biz.site.racks.spot({ kind: 'server' }, { rack }),
    offer: PurchaseSnap = { id, name, kind: 'rack', price, affordable: g.money >= price, description };
  return spot && !spot.ok ? { ...offer, blocked: spot.reason } : offer;
}

/** The racks and the servers for sale now. A server that has no place is there, and says why it cannot be bought. */
export function rackOffers(this: Game): PurchaseSnap[] {
  return RACK_OFFERS.filter((o) => isOffered(this, o)).map((o) => offerFor(this, o));
}

/** Puts what was bought in the room: the rack with its gear, the server in its first free place (off and bare), the kit on the shelf. The view stays where it is. */
export function deliverRack(this: Game, offerId: string): void {
  const offer = RACK_OFFERS.find((o) => o.id === offerId);
  if (!offer) {
    return;
  }
  const { racks } = this.biz.site,
    { rack, brings, kit } = offer;
  if (brings.rack) {
    racks.place(rack);
  }
  for (const kind of brings.gear ?? []) {
    racks.add({ kind }, { rack });
  }
  if (brings.chassis !== undefined) {
    racks.add({ kind: 'server', machine: this.addServer(brings.chassis).id }, { rack });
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
    return refuse(`the ${RACKS[place.rack].name} has a battery supply`);
  }
  const { racks } = this.biz.site,
    { name, price: listed } = GEAR[kind],
    price = this.cost(listed),
    spot = racks.spot({ kind }, place);
  if (!spot.ok) {
    return spot;
  }
  if (this.money < price) {
    return refuse(`needs $${price}, have $${this.money}`);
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
    return refuse(`the ${RACKS[place.rack].name} has a battery supply`);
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

/** The room for the page. */
export function siteSnap(this: Game): { site: SnapSite } {
  const { racks } = this.biz.site;
  const list = RACK_IDS.flatMap((id) => {
    const { units, depth } = RACKS[id],
      gear = racks.gear[id]?.map((g) => snapGear(racks, g));
    return gear ? [{ id, units, depth, gear }] : [];
  });
  return { site: { racks: list, ...roomSnap(this.biz) } };
}
