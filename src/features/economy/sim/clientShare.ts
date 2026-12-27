// How many clients a machine brings to the business (docs/SERVER_RACK.md "Sharing the work"), counted in PCs. The town sends a server what it can serve at once, so its
// processors and its OS count. If the player's fleet is still too slow, clients wait, the reputation falls, and fewer come.

import type { Game } from '@/worker/game/game';
import { cpuShape } from '../../board/sim/sockets';
import { clientTypeOf } from '../../network/sim/ports';
import { isWide } from '../../os/sim/specs';

/** Cores of a server that bring as many clients as one PC. */
const CORES = 2;
/** The most that one server brings. Two of the largest processors do 1.5 times the work of one, not twice: the kernel starts and ends the jobs one by one (features/cpu/SOCKETS.md "Limits"). */
const MOST = 6;

/** A PC is one, whatever is in it. A server is one until its OS uses all its cores. */
export function clientShare(g: Game): number {
  const { cores, server } = cpuShape(g.board);
  return isWide(g.os?.spec.tier ?? 0, server) ? Math.min(MOST, Math.max(1, cores / CORES)) : 1;
}

/** The same for the clients of one class of job. A Compute job takes all the cores or the card, so a server does one at a time, as a PC does: it counts as one. */
export const shareOf = (g: Game, cls: string): number => (clientTypeOf(cls) === 'compute' ? 1 : clientShare(g));
