// Who takes the next client: the machine whose turn it is while the router shares (`sharing.ts`), else the one of the port table, or the load balancer for a group. Used by the transfers of one tick (`netxfer.ts`).

import type { Business } from '@/worker/game/business';
import type { Game } from '@/worker/game/game';
import type { Key } from '@/worker/game/internal';
import { clientShare } from '../../economy/sim/clientShare';
import { needsMet } from '../../economy/sim/levels';
import type * as levels from '../../economy/sim/levels';
import { BALANCER } from './balancer';
import { clientTypeOf } from './ports';
import type { Taker } from './turns';

/** The machine that runs the load balancer, when clients can reach it. */
export function liveBalancer(biz: Business): Game | null {
  const g = biz.machine(biz.room.balancer.machine ?? 0);
  return g?.linkUsable === true ? g : null;
}

/** The machine that the clients of this class go through on their way, or null: the router sends them straight to theirs. */
export function viaOf(biz: Business, cls: string): Game | null {
  const { balancer, groups } = biz.room;
  return groups[clientTypeOf(cls)] === undefined ? null : (biz.machine(balancer.machine ?? 0) ?? null);
}

/** A machine and its turns in a round while the router shares: one for a PC, more for a server that does the work of several (`clientShare.ts`). */
export const takerOf = (g: Game): Taker => ({ id: g.id, turns: clientShare(g) });

/** The facts of one tick that decide who takes a client. */
export class Desk {
  private readonly caps = new Map<Game, levels.Caps>();
  /** The machine that each waiting client (by its id) starts on, or null, and all of these machines. It holds until a download starts. */
  private readonly picks = new Map<Key['id'], number | null>();
  private busy: Set<number | null> | null = null;

  constructor(private readonly biz: Business) {}

  /** The next client `k` starts on `g` now. */
  takes(g: Game, k: Key): boolean {
    return this.goal(k) === g.id;
  }

  /** One of the clients that wait starts on `g` now. */
  hasOne(g: Game): boolean {
    this.busy ??= new Set(this.biz.first.offersQ.waiting().map((k) => this.goal(k)));
    return this.busy.has(g.id);
  }

  /** A download started: the machines have other places free now. */
  forget(): void {
    this.picks.clear();
    this.busy = null;
  }

  private goal(k: Key): number | null {
    const known = this.picks.get(k.id),
      to = known === undefined ? this.goalNow(k) : known;
    this.picks.set(k.id, to);
    return to;
  }

  private goalNow(k: Key): number | null {
    const { sharing, groups, turns } = this.biz.room;
    if (sharing === 'on') {
      const linked = this.biz.machines.filter((g) => g.linkUsable);
      return turns.pick(this.free(linked, k).map((g) => takerOf(g)));
    }
    if (groups[clientTypeOf(k.cls)] === undefined) {
      const g = this.biz.serverFor(k.cls);
      return this.can(g, k) ? g.id : null;
    }
    return liveBalancer(this.biz) === null ? null : this.pick(k);
  }

  /** The load balancer asks the machines of the group in its order: one that cannot do the job, or has no place for it, refuses and the next one is asked. */
  private pick(k: Key): number | null {
    const { balancer } = this.biz.room;
    if (balancer.load.open >= BALANCER.connections) {
      return null;
    }
    const members = this.free(this.biz.serversFor(k.cls), k).map((m) => ({ id: m.id, open: m.sharedJobs().length }));
    return balancer.pick(clientTypeOf(k.cls), members);
  }

  /** Those of the machines that have a place for this job and can do it. */
  private free(machines: readonly Game[], k: Key): Game[] {
    return machines.filter((m) => m.reserved() < (m.os?.queueSlots ?? 0) && this.can(m, k));
  }

  private can(g: Game, k: Key): boolean {
    const caps = this.caps.get(g) ?? g.capsWith(true);
    this.caps.set(g, caps);
    return needsMet(k.needs, caps).ok;
  }
}

/** One look of the load balancer at the machines of its groups, every few ticks. Says which ones it leaves out now, or takes back. */
export function checkGroups(biz: Business): { g: Game; out: boolean }[] {
  const { balancer, groups } = biz.room;
  if (biz.baseTick % BALANCER.checkEvery !== 0 || liveBalancer(biz) === null) {
    return [];
  }
  const ids = new Set(Object.values(groups).flat());
  return biz.machines
    .filter((g) => ids.has(g.id) && balancer.check(g.id, g.linkUsable))
    .map((g) => ({ g, out: balancer.isOut(g.id) }));
}
