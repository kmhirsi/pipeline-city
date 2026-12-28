// Game feature: a faster uplink for the switch of a rack (docs/SERVER_RACK.md "The network of the rack"): a second cable beside the first one, or modules for the
// 10 Gbit/s cages. `uplinkBlock` and `buyUplink` are `Game` methods (see game.ts). Re-exported from network.ts.

import { usd } from '@/core/sim/usd';
import type { Game } from '@/worker/game/game';
import type * as racksTypes from '@/worker/game/site/racks';
import type { Result } from '@/worker/game/types';
import { cabling } from './cabling';
import { RACK_SWITCH } from './rackswitch';
import { routerByTier } from './specs';

/** `cable`: two cables joined to one uplink. `modules`: the uplink runs in the cages, on both cables if there are two. */
export type UplinkPart = 'cable' | 'modules';

/** PLACEHOLDER BALANCE. */
export const UPLINK_PARTS: Readonly<Record<UplinkPart, { name: string; price: number }>> = {
  cable: { name: 'second uplink cable', price: 25 },
  modules: { name: '10 Gbit/s uplink modules', price: 120 },
};

const refuse = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });

const hasPart = (gear: racksTypes.RackGear, part: UplinkPart): boolean =>
  part === 'cable' ? gear.links === 2 : gear.fast === true;

/** What the parts of a switch's uplink cost: it is sold with them. */
export function uplinkWorth(gear: racksTypes.RackGear | undefined): number {
  return (['cable', 'modules'] as const).reduce(
    (sum, part) => sum + (gear && hasPart(gear, part) ? UPLINK_PARTS[part].price : 0),
    0,
  );
}

/** Why this part is of no use to the switch, or null. `router`: its jacks, for who asks more than once. */
export function uplinkBlock(
  this: Game,
  { gear, part }: { gear: racksTypes.RackGear; part: UplinkPart },
  router = cabling(this.biz).router,
): string | null {
  if (hasPart(gear, part)) {
    return 'this switch has it already';
  }
  if (part === 'cable') {
    return router.used >= router.ports ? 'the router has no free jack for a second cable' : null;
  }
  const fastest = routerByTier(this.routerTier)?.mbps ?? 0;
  return fastest > RACK_SWITCH.copper.mbps
    ? null
    : `the router has no jack faster than ${RACK_SWITCH.copper.mbps} Mbit/s`;
}

export function buyUplink(this: Game, id: number, part: UplinkPart): Result {
  const gear = this.biz.site.racks.where(id)?.gear;
  if (gear?.kind !== 'switch' || !Object.hasOwn(UPLINK_PARTS, part)) {
    return refuse('an uplink belongs to a switch in the racks');
  }
  const { name, price: listed } = UPLINK_PARTS[part],
    price = this.cost(listed),
    block = this.uplinkBlock({ gear, part });
  if (block !== null) {
    return refuse(block);
  }
  if (this.money < price) {
    return refuse(`needs ${usd(price)}, have ${usd(this.money)}`);
  }
  if (part === 'cable') {
    gear.links = 2;
  } else {
    gear.fast = true;
  }
  this.money -= price;
  this.tradeBuy(name, price);
  this.note('purchase', `bought ${name} ${this.priceText(price)}`);
  return { ok: true };
}
