// Game feature: who hands the clients out (docs/SERVER_RACK.md "Sharing the work"). The router shares all of them, one machine after the other, from the moment
// that a second machine is on the network. The player can split the types by hand in place of it: then the port table counts (`portTable.ts`), and the groups of
// the load balancer. `startSharing`, `setSharing`, `applySplit` and `sharingSnap` are `Game` methods (see game.ts), re-exported from network.ts.

import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';
import { CLIENT_PORTS } from './ports';
import { sendTo } from './portTable';
import * as advice from './split';

/** `wait`: until a second machine is on the network; then `on`: the router shares all clients. `hand`: the player splits the types. */
export type Sharing = 'wait' | 'on' | 'hand';
export const SHARING_WAYS: readonly Sharing[] = ['wait', 'on', 'hand'];

/** Its part of the snapshot. */
export interface SharingSnap {
  /** Who hands the clients out to the machines; absent with one machine. */
  sharing?: {
    mode: Sharing;
    /** The split that the game suggests for these machines. */
    split: advice.Split;
    /** Work that waits while another machine has time for it. */
    idle: advice.IdleWork | null;
  };
}

export function sharingSnap(this: Game): SharingSnap {
  const { biz } = this;
  return biz.machines.length < 2
    ? {}
    : { sharing: { mode: biz.room.sharing, split: advice.suggestedSplit(biz), idle: advice.idleWork(biz) } };
}

/** A second machine is on the network: from now on the router shares the clients out. Not when the player has split them by hand. */
export function startSharing(this: Game): void {
  const { room, machines } = this.biz,
    second = machines.find((g) => g !== this && g.linkUsable);
  if (room.sharing === 'wait' && second) {
    room.sharing = 'on';
    this.note('net', `${second.name} is on the network: the router shares all clients now`);
  }
}

/** Writes the suggested split into the port table and the groups of the load balancer. */
function writeSplit({ biz }: Game): void {
  const split = advice.suggestedSplit(biz);
  for (const { id } of CLIENT_PORTS) {
    const { [id]: ids } = split;
    sendTo(biz.machine(ids[0]) ?? biz.first, id);
    if (ids.length > 1) {
      biz.room.balancer.groups = { ...biz.room.balancer.groups, [id]: ids };
    }
  }
}

const refusal = ({ biz }: Game): { ok: false; reason: string } | null => {
  if (biz.machines.length < 2) {
    return { ok: false, reason: 'needs a second machine: with one there is nothing to share' };
  }
  return biz.room.routerTier === 0
    ? { ok: false, reason: 'needs a router: it sends the clients to the machines' }
    : null;
};

/** All clients are shared (`on`), by the load balancer or by the router alone, or the player splits them by hand. A split that he made before counts again; without one it starts as suggested. */
export function setSharing(this: Game, on: boolean, balancer = !this.biz.room.balancer.off): Result {
  const { room } = this.biz,
    no = refusal(this);
  if (no) {
    return no;
  }
  if (!on && Object.keys(room.ports).length + Object.keys(room.balancer.groups).length === 0) {
    writeSplit(this);
  }
  room.sharing = on ? 'on' : 'hand';
  room.balancer.off = room.balancer.machine !== null && !balancer;
  return { ok: true };
}

/** Splits the types by hand as suggested, in one press. */
export function applySplit(this: Game): Result {
  const no = refusal(this);
  if (no) {
    return no;
  }
  writeSplit(this);
  this.biz.room.sharing = 'hand';
  return { ok: true };
}
