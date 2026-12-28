// Who takes the next client: the router's port table for one machine, the load balancer for a group. Used by the transfers of one tick (`netxfer.ts`).

import type { Business } from '@/worker/game/business';
import type { Game } from '@/worker/game/game';
import type { Key } from '@/worker/game/internal';
import { needsMet } from '../../economy/sim/levels';
import type * as levels from '../../economy/sim/levels';
import { BALANCER } from './balancer';
import { clientTypeOf } from './ports';

/** The machine that runs the load balancer, when clients can reach it. */
export function liveBalancer(biz: Business): Game | null {
  const g = biz.machine(biz.room.balancer.machine ?? 0);
  return g?.linkUsable === true ? g : null;
}

/** The machine that the clients of this class go through on their way, or null: the router sends them straight to theirs. */
export function viaOf(biz: Business, cls: string): Game | null {
  const { balancer } = biz.room;
  return balancer.groups[clientTypeOf(cls)] === undefined ? null : (biz.machine(balancer.machine ?? 0) ?? null);
}

/** The facts of one tick that decide who takes a client. */
export class Desk {
  private readonly caps = new Map<Game, levels.Caps>();
  /** What the load balancer said for a client (by its id). It holds until a download starts. */
  private readonly picks = new Map<Key['id'], number | null>();

  constructor(private readonly biz: Business) {}

  /** The next client `k` starts on `g` now. */
  takes(g: Game, k: Key): boolean {
    const type = clientTypeOf(k.cls);
    if (this.biz.room.balancer.groups[type] === undefined) {
      return this.biz.serverFor(k.cls) === g && this.can(g, k);
    }
    if (liveBalancer(this.biz) === null) {
      return false;
    }
    const known = this.picks.get(k.id),
      to = known === undefined ? this.pick(k) : known;
    this.picks.set(k.id, to);
    return to === g.id;
  }

  /** A download started: the machines have other places free now. */
  forget(): void {
    this.picks.clear();
  }

  /** The load balancer asks the machines of the group in its order: one that cannot do the job, or has no place for it, refuses and the next one is asked. */
  private pick(k: Key): number | null {
    const { balancer } = this.biz.room;
    if (balancer.load.open >= BALANCER.connections) {
      return null;
    }
    const members = this.biz
      .serversFor(k.cls)
      .filter((m) => m.reserved() < (m.os?.queueSlots ?? 0) && this.can(m, k))
      .map((m) => ({ id: m.id, open: m.sharedJobs().length }));
    return balancer.pick(clientTypeOf(k.cls), members);
  }

  private can(g: Game, k: Key): boolean {
    const caps = this.caps.get(g) ?? g.capsWith(true);
    this.caps.set(g, caps);
    return needsMet(k.needs, caps).ok;
  }
}

/** One look of the load balancer at the machines of its groups, every few ticks. Says which ones it leaves out now, or takes back. */
export function checkGroups(biz: Business): { g: Game; out: boolean }[] {
  const { balancer } = biz.room;
  if (biz.baseTick % BALANCER.checkEvery !== 0 || liveBalancer(biz) === null) {
    return [];
  }
  const ids = new Set(Object.values(balancer.groups).flat());
  return biz.machines
    .filter((g) => ids.has(g.id) && balancer.check(g.id, g.linkUsable))
    .map((g) => ({ g, out: balancer.isOut(g.id) }));
}
