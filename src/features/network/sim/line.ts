// The one internet line that all machines share: its megabits and its client slots (docs/NETWORK.md "Several machines").
// Plain helpers for the network's `Game` methods. With one machine every answer is that machine's own link, to the last bit.

import type { Game } from '@/worker/game/game';

type Way = 'down' | 'up';

/** What the machine's own link could carry (its port, its drive), and never more than the line. */
const ownMbps = (g: Game, way: Way): number => (way === 'down' ? g.link.bw.downMbps : g.link.bw.upMbps);

/** Transfers of the machine that move bytes that way now. */
const moving = (g: Game, way: Way): number =>
  way === 'down' ? g.downloads.filter((t) => t.flow?.moving === true).length : g.activeUploads().length;

/** What the router and the plan carry for all machines together. */
function lineMbps(g: Game, way: Way): number {
  const { router, isp } = g.link;
  return router && isp ? Math.min(router.mbps, way === 'down' ? isp.downMbps : isp.upMbps) : 0;
}

/** The client slots in use, by every machine: the router and the plan count them together. */
export const lineTransfers = (g: Game): number => g.biz.machines.reduce((n, m) => n + m.activeTransfers(), 0);

/**
 * The part of the line `g` has for its transfers now (Mbit/s). Every transfer gets the same part, whichever machine it runs on; what a slow machine cannot
 * take goes to the others. The parts of all machines together are never more than the line.
 */
export function lineShare(g: Game, way: Way): number {
  const claims = g.biz.machines
    .filter((m) => m === g || (m.linkUsable && moving(m, way) > 0))
    .map((m) => ({ m, own: ownMbps(m, way), n: Math.max(1, moving(m, way)) }))
    .toSorted((a, b) => a.own / a.n - b.own / b.n);
  let left = lineMbps(g, way);
  let transfers = claims.reduce((n, c) => n + c.n, 0);
  for (const c of claims) {
    const part = Math.min(c.own, left * (c.n / transfers));
    if (c.m === g) {
      return part;
    }
    left -= part;
    transfers -= c.n;
  }
  return 0;
}

/** The machines with a usable link, in the order they take free slots: another one goes first each tick, so none is always served last. */
export function inTurn(g: Game): Game[] {
  const { machines, baseTick } = g.biz;
  const from = baseTick % machines.length;
  return [...machines.slice(from), ...machines.slice(0, from)].filter((m) => m.linkUsable);
}
