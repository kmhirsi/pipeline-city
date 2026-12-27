// Game feature: the router's port table (`ports.ts`), set by hand. Every export is a `Game` method (see game.ts). Re-exported from network.ts.

import type * as portTypes from './ports';
import { CLIENT_PORTS } from './ports';
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';

/** Sends the clients of this type to this machine. What another machine has already begun to download stays there. */
export function setPort(this: Game, client: portTypes.ClientType): Result<{ machine: number }> {
  if (!CLIENT_PORTS.some((p) => p.id === client)) {
    return { ok: false, reason: `unknown type of client "${client}"` };
  }
  if (!this.routerTier) {
    return { ok: false, reason: 'needs a router: its port table sends the clients to a machine' };
  }
  const { room, first } = this.biz;
  const { [client]: _shared, ...groups } = room.balancer.groups;
  room.balancer.groups = groups;
  const { [client]: old = first.id, ...others } = room.ports;
  room.ports = this === first ? others : { ...others, [client]: this.id }; // a port that is not in the table leads to the first machine
  if (old !== this.id) {
    this.note('net', `${client} clients go to ${this.name} now`);
  }
  return { ok: true, machine: this.id };
}
