// Game feature: the load balancer on its machine (`balancer.ts`): the player puts it there and makes the groups. Every export is a `Game` method (see
// game.ts). Re-exported from network.ts.

import { usd } from '@/core/sim/usd';
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';
import { BALANCER, balancerBytes, balancerShare, SHARE_WAYS } from './balancer';
import type * as balancerTypes from './balancer';
import { freeBeside, liveBalancer, placesOn } from './balancerDesk';
import { CLIENT_PORTS } from './ports';
import type * as portTypes from './ports';
import { sendTo } from './portTable';

const refuse = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });

/** The memory that it needs beside the OS, bytes. */
const LEAST = balancerBytes(BALANCER.places.small);

/** Why the app cannot run on this machine, or null. */
export function balancerBlock(this: Game): string | null {
  if (!this.os || this.os.spec.tier < BALANCER.osTier) {
    return `needs OS ${BALANCER.osTier} or later`;
  }
  if (placesOn(this) > 0) {
    return null;
  }
  const free = Math.max(0, freeBeside(this));
  return `needs ${LEAST / 1024}K of memory beside the OS, and ${free / 1024}K is free: add memory`;
}

/** Puts the program on this machine, bought the first time, and moved from the machine that had it. Its memory is taken at the start of the machine, so both start again. */
export function installBalancer(this: Game): Result {
  const { balancer } = this.biz.room,
    price = balancer.owned ? 0 : this.cost(BALANCER.price),
    block = this.balancerBlock(),
    old = this.biz.machine(balancer.machine ?? 0);
  if (balancer.machine === this.id) {
    return refuse(`it is already on ${this.name}`);
  }
  if (block !== null) {
    return refuse(block);
  }
  if (!balancer.owned && !this.sandbox && this.cfg.levelGating && this.level < BALANCER.level) {
    return refuse(`needs Level ${BALANCER.level}`);
  }
  if (this.money < price) {
    return refuse(`needs ${usd(price)}, have ${usd(this.money)}`);
  }
  if (!balancer.owned) {
    this.money -= price;
    this.tradeBuy(BALANCER.name, price);
  }
  balancer.owned = true;
  balancer.off = false;
  balancer.machine = this.id;
  this.note('net', `the load balancer runs on ${this.name} now`);
  for (const g of [old, this]) {
    if (g?.powered === true) {
      g.powerCycle();
    }
  }
  return { ok: true };
}

/** Takes the program off its machine: each shared type goes to the first machine of its group again. */
export function removeBalancer(this: Game): Result {
  const { balancer } = this.biz.room,
    host = this.biz.machine(balancer.machine ?? 0);
  if (!host) {
    return refuse('the load balancer runs on no machine');
  }
  for (const { id } of CLIENT_PORTS) {
    const [first] = balancer.groups[id] ?? [];
    if (first !== undefined) {
      sendTo(this.biz.machine(first) ?? this.biz.first, id);
    }
  }
  balancer.machine = null;
  balancer.off = false;
  if (host.powered) {
    host.powerCycle();
  }
  return { ok: true };
}

/** Sends a type of client to these machines: to one by the router alone, to more by the load balancer. */
export function setGroup(this: Game, client: portTypes.ClientType, ids: readonly number[]): Result {
  const { biz } = this,
    { balancer } = biz.room,
    group = biz.machines.filter((g) => ids.includes(g.id)),
    [only] = group;
  if (!only || group.length !== new Set(ids).size) {
    return refuse('a type of client needs a machine of yours');
  }
  if (group.length === 1) {
    return only.setPort(client);
  }
  if (!CLIENT_PORTS.some((p) => p.id === client)) {
    return refuse(`unknown type of client "${client}"`);
  }
  if (balancer.machine === null) {
    return refuse('the router can send a type to one machine only: more need the load balancer');
  }
  balancer.groups = { ...balancer.groups, [client]: group.map((g) => g.id) };
  biz.room.sharing = 'hand';
  return { ok: true };
}

export function setBalancing(this: Game, how: balancerTypes.Balancing): Result {
  if (!SHARE_WAYS.includes(how)) {
    return refuse(`unknown way to share "${how}"`);
  }
  this.biz.room.balancer.how = how;
  return { ok: true };
}

/** Switches the app on or off where it is. While it is off the router shares alone. */
export function switchBalancer(this: Game, on: boolean): Result {
  const { balancer } = this.biz.room;
  if (balancer.machine === null) {
    return refuse('the load balancer runs on no machine');
  }
  balancer.off = !on;
  return { ok: true };
}

/** The memory that the app holds on this machine, bytes: nothing where it does not fit beside the OS any more. */
export function balancerRam(this: Game): number {
  return this.biz.room.balancer.machine === this.id ? balancerBytes(placesOn(this)) : 0;
}

/** The part of its processor's time that the app takes from this machine, 0 to 1. */
export function balancerTime(this: Game): number {
  if (liveBalancer(this.biz) !== this) {
    return 0;
  }
  const { mul, div } = this.baseRates.get('cpu') ?? { mul: 0, div: 1 };
  return balancerShare(
    this.biz.room.balancer.open,
    (mul / div) * this.cfg.cpuCyclesPerClock * this.machine.hardwareCores(),
  );
}
