// What the load balancer reads of the machines when a client comes (`balancer.ts`): whether it works now, and when each machine would end his job. Plain helpers.

import { reachableRamBytes } from '../../board/sim/sockets';
import type { Business } from '@/worker/game/business';
import type { Game } from '@/worker/game/game';
import type { Key } from '@/worker/game/internal';
import { placesIn } from './balancer';
import { takesClients } from './drain';
import type { ClientType } from './ports';

/** On the network, and open to clients (`drain.ts`). */
export const isOpen = (g: Game): boolean => g.linkUsable && takesClients(g);

/** The memory of its machine beside the OS, bytes. */
export function freeBeside(g: Game): number {
  return reachableRamBytes(g.board) - (g.os?.spec.minRamBytes ?? 0);
}

/** How many jobs the app can follow on this machine; 0: it does not run there. */
export const placesOn = (g: Game): number => placesIn(g.os?.spec.tier ?? 0, freeBeside(g));

/** The machine that runs the app, while the app is on and the machine is on the network; else null, and the router shares alone. */
export function liveBalancer(biz: Business): Game | null {
  const { balancer } = biz.room,
    g = biz.machine(balancer.machine ?? 0);
  return g?.linkUsable === true && !balancer.off && placesOn(g) > 0 ? g : null;
}

/** Whether the app sends the clients of this type: all of them while everything is shared, else the ones of its groups. */
export const balances = (biz: Business, type: ClientType): boolean =>
  biz.room.sharing === 'on' || (biz.room.sharing === 'hand' && biz.room.balancer.groups[type] !== undefined);

/** The ticks until the machine has ended all that it has now. */
export function busyFor(g: Game): number {
  const { times } = g.biz.room.balancer,
    out = new Set(g.uploads.map((t) => t.key)),
    at = g.os ? g.osProgramSlots(g.os.spec) : 1;
  const left = (k: Key): number =>
    out.has(k) ? 0 : Math.max(0, times.expected(g.id, k) - (k.ranAt === undefined ? 0 : g.baseTick - k.ranAt));
  return [...g.downloads.map((t) => t.key), ...g.rx, ...g.spool].reduce((sum, k) => sum + left(k), 0) / at;
}

/** The jobs of this machine that the app sent there and that are not delivered yet. */
export const followed = (g: Game): number =>
  [...g.downloads.map((t) => t.key), ...g.rx, ...g.spool].filter((k) => k.balanced === true).length;
