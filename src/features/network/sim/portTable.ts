// Game feature: the router's port table (`ports.ts`), set by hand. Every export is a `Game` method (see game.ts). Re-exported from network.ts.

import type * as portTypes from './ports';
import { CLIENT_PORTS } from './ports';
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';

/** Sends the clients of this type to this machine. What another machine has already begun to download stays there. */
export function setPort(this: Game, client: portTypes.ClientType): Result<{ machine: number }> {
  const entry = CLIENT_PORTS.find((p) => p.id === client);
  if (!entry) {
    return { ok: false, reason: `unknown type of client "${client}"` };
  }
  if (!this.routerTier) {
    return { ok: false, reason: 'needs a router: its port table sends the clients to a machine' };
  }
  this.biz.room.ports = { ...this.biz.room.ports, [client]: this.id };
  this.note('net', `port ${entry.port} (${client}) goes to ${this.name}`);
  return { ok: true, machine: this.id };
}
