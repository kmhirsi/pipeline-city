// One tick of the load balancer (`balancer.ts`): it looks at its machines, takes the waiting jobs from one that went down, and counts what it does. Part of `netxfer.ts`.

import type { Game } from '@/worker/game/game';
import { followed } from './balancerDesk';
import { checkGroups } from './dispatch';
import { handBack } from './drain';

/** The load balancer looks at its machines. The jobs that wait on one that does not answer go to the others. */
export function balancerTick(first: Game): void {
  const { balancer } = first.biz.room;
  balancer.tidy(first.baseTick);
  for (const { g, out } of checkGroups(first.biz)) {
    if (!out) {
      first.note('net', `the load balancer sends clients to ${g.name} again`);
      continue;
    }
    const jobs = handBack(g);
    first.note('net', `the load balancer leaves ${g.name} out: it does not answer`);
    if (jobs > 0) {
      balancer.saved.push({ tick: first.baseTick, jobs });
      first.note('net', `the load balancer gives the waiting jobs of ${g.name} to other machines: ${jobs}`);
    }
  }
}

/** The jobs that it follows: its machine pays for them with processor time. */
export function meterBalancer({ biz }: Game): void {
  const { balancer } = biz.room;
  balancer.open = balancer.machine === null ? 0 : biz.machines.reduce((n, g) => n + followed(g), 0);
}
