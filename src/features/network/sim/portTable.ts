// Game feature: the router's port table (`ports.ts`), set by hand. `setPort` is a `Game` method (see game.ts), re-exported from network.ts.

import type * as portTypes from './ports';
import { CLIENT_PORTS } from './ports';
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';

/** Sends the clients of this type to this machine: the player splits the types by hand from now on (`sharing.ts`). What another machine has already begun to download stays there. */
export function setPort(this: Game, client: portTypes.ClientType): Result<{ machine: number }> {
  if (!CLIENT_PORTS.some((p) => p.id === client)) {
    return { ok: false, reason: `unknown type of client "${client}"` };
  }
  if (!this.routerTier) {
    return { ok: false, reason: 'needs a router: its port table sends the clients to a machine' };
  }
  if (this.biz.machines.length > 1) {
    this.biz.room.sharing = 'hand';
  }
  sendTo(this, client);
  return { ok: true, machine: this.id };
}

/** Writes the row of the table, and ends the group that shared this type. A plain helper: the program that shares can go while the router is out. */
export function sendTo(g: Game, client: portTypes.ClientType): void {
  const { room, first } = g.biz;
  const { [client]: _shared, ...groups } = room.balancer.groups;
  room.balancer.groups = groups;
  const { [client]: old = first.id, ...others } = room.ports;
  room.ports = g === first ? others : { ...others, [client]: g.id }; // a port that is not in the table leads to the first machine
  if (old !== g.id && room.sharing !== 'on') {
    g.note('net', `${client} clients go to ${g.name} now`);
  }
}
