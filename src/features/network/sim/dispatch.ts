// Who takes the next client: the load balancer says it for the types that it shares (`balancer.ts`), else the machine whose turn it is (`turns.ts`) out of those that get
// the type. Used by the transfers of one tick (`netxfer.ts`).

import type { Business } from '@/worker/game/business';
import type { Game } from '@/worker/game/game';
import type { Key } from '@/worker/game/internal';
import { clientShare } from '../../economy/sim/clientShare';
import { needsMet } from '../../economy/sim/levels';
import type * as levels from '../../economy/sim/levels';
import { BALANCER } from './balancer';
import { balances, busyFor, isOpen, liveBalancer, placesOn } from './balancerDesk';
import { takesClients } from './drain';
import { clientTypeOf } from './ports';
import type { Taker } from './turns';

/** A machine and its turns in a round: one for a PC, more for a server that does the work of several (`clientShare.ts`). */
const takerOf = (g: Game): Taker => ({ id: g.id, turns: clientShare(g) });

/** Where a client goes. `sooner`: the load balancer chose it, and he waits so many ticks less than on the machine whose turn it is. */
interface Plan {
  to: number | null;
  sooner?: number;
}

/** The facts of one tick that decide who takes a client. */
export class Desk {
  private readonly caps = new Map<Game, levels.Caps>();
  /** Where each waiting client (by its id) goes, and all of these machines. It holds until a download starts. */
  private readonly plans = new Map<Key['id'], Plan>();
  private busy: Set<number | null> | null = null;
  /** The ticks of work that each machine has. */
  private readonly work = new Map<Game, number>();
  /** The places that the load balancer has left; none while it does not work. */
  private places: number;

  constructor(private readonly biz: Business) {
    const host = liveBalancer(biz);
    this.places = host ? placesOn(host) - biz.room.balancer.open : 0;
  }

  /** The next client `k` starts on `g` now. */
  takes(g: Game, k: Key): boolean {
    return this.goal(k).to === g.id;
  }

  /** One of the clients that wait starts on `g` now. */
  hasOne(g: Game): boolean {
    this.busy ??= new Set(this.biz.first.offersQ.waiting().map((k) => this.goal(k).to));
    return this.busy.has(g.id);
  }

  /** The download of `k` starts on `g`: the machines have other places free now. */
  took(g: Game, k: Key): void {
    const { sooner } = this.goal(k),
      { turns, balancer } = this.biz.room;
    turns.took(takerOf(g));
    delete k.balanced;
    if (sooner !== undefined) {
      k.balanced = true;
      this.places--;
      balancer.sent.push({ tick: g.baseTick, machine: g.id, sooner });
    }
    this.plans.clear();
    this.work.clear();
    this.busy = null;
  }

  private goal(k: Key): Plan {
    const plan = this.plans.get(k.id) ?? this.planFor(k);
    this.plans.set(k.id, plan);
    return plan;
  }

  private planFor(k: Key): Plan {
    const { sharing, turns, balancer } = this.biz.room,
      all = sharing === 'on' ? this.biz.machines : this.biz.serversFor(k.cls),
      free = all.filter((g) => this.free(g, k)),
      turn = turns.pick(free.map((g) => takerOf(g)));
    if (turn === null || this.places <= 0 || !balances(this.biz, clientTypeOf(k.cls))) {
      return { to: turn };
    }
    const members = free.map((g) => ({ id: g.id, ends: this.endsOn(g, k) })),
      to = balancer.pick(members, turn),
      ends = (id: number): number => members.find((m) => m.id === id)?.ends ?? 0;
    return to === null ? { to: turn } : { to, sooner: ends(turn) - ends(to) };
  }

  /** The ticks until `g` ends the job of `k`. */
  private endsOn(g: Game, k: Key): number {
    const work = this.work.get(g) ?? busyFor(g);
    this.work.set(g, work);
    return work + this.biz.room.balancer.times.expected(g.id, k);
  }

  /** On the network, open to clients, with a place for this job, and able to do it. */
  private free(g: Game, k: Key): boolean {
    return isOpen(g) && g.reserved() < (g.os?.queueSlots ?? 0) && this.can(g, k);
  }

  private can(g: Game, k: Key): boolean {
    const caps = this.caps.get(g) ?? g.capsWith(true);
    this.caps.set(g, caps);
    return needsMet(k.needs, caps).ok;
  }
}

/** One look of the load balancer at the machines that it shares the clients out to, every few ticks. Says which ones it leaves out now, or takes back. */
export function checkGroups(biz: Business): { g: Game; out: boolean }[] {
  const { balancer, sharing, groups } = biz.room;
  if (biz.baseTick % BALANCER.checkEvery !== 0 || liveBalancer(biz) === null) {
    return [];
  }
  const ids = new Set(Object.values(groups).flat());
  return biz.machines
    .filter((g) => (sharing === 'on' || ids.has(g.id)) && takesClients(g) && balancer.check(g.id, g.linkUsable))
    .map((g) => ({ g, out: balancer.isOut(g.id) }));
}
