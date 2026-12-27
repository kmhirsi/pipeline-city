// One tick of the load balancer (`balancer.ts`): it looks at its machines, and what goes through it is counted. Part of `netxfer.ts`.

import type { Game } from '@/worker/game/game';
import type { Transfer } from '@/worker/game/internal';
import { checkGroups, viaOf } from './dispatch';
import { abandonDownload, countFrames } from './downloads';

/** The load balancer looks at its machines. While its own machine is off, the connections that it held are gone: the clients ask again, and the results are sent again. */
export function balancerTick(first: Game): void {
  const { biz } = first;
  for (const { g, out } of checkGroups(biz)) {
    if (out) {
      first.note('net', `the load balancer leaves ${g.name} out: it does not answer`);
    } else {
      first.note('net', `the load balancer sends clients to ${g.name} again`);
    }
  }
  for (const g of biz.machines) {
    const cut = (t: Transfer): boolean => viaOf(biz, t.key.cls)?.linkUsable === false;
    const lost = g.downloads.filter((t) => cut(t));
    g.downloads = g.downloads.filter((t) => !lost.includes(t));
    for (const t of lost) {
      abandonDownload(g, t, 'the load balancer is off');
    }
    for (const t of g.uploads.filter((u) => cut(u))) {
      t.waiting = true;
      t.doneMB = 0;
    }
  }
}

/** What the load balancer has to do in this tick: its machine pays for it with processor time, and its cable carries what it hands on once more. */
export function meterBalancer(first: Game): void {
  const { machines, room } = first.biz;
  const { balancer, traffic } = room;
  if (Object.keys(balancer.groups).length === 0) {
    balancer.load = { open: 0, mb: 0 };
    return;
  }
  balancer.load = { open: machines.reduce((n, g) => n + g.sharedJobs().length, 0), mb: traffic?.balancedMB ?? 0 };
  const host = first.biz.machine(balancer.machine ?? 0);
  if (host && traffic) {
    countFrames(host.netFrames, traffic.passedMB, 'rx');
    countFrames(host.netFrames, traffic.passedMB, 'tx');
  }
}
