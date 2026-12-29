// What the machines are to the clients: which of them serve each type, what they can run, and what a wait does to the reputation. The forecast reads it.

import { reputation } from '../../economy/sim/economyPay';
import { levelPayMul } from '../../economy/sim/levels';
import { mindedRep, mindOf } from '../../economy/sim/repCause';
import type { Game } from '@/worker/game/game';
import { abilities, capsLinked, kindsOf } from './ability';
import { eachType, typeOfClass } from './clientTypes';
import type { Group, Works } from './outlook';
import type { ClientType } from './types';

/** What a job of each type is by the almanac: the mean over the kinds that the clients send now. */
function usualOf(first: Game, mix: ReturnType<Game['arrivalMix']>): Works['usual'] {
  const sum = eachType(() => ({ all: 0, ticks: 0, pay: 0 }));
  const rate = first.cfg.payPerTick * levelPayMul(first.level);
  for (const [c, weight] of mix) {
    const at = sum[typeOfClass(c.id)];
    const ticks = kindsOf(c, first.level).reduce((n, k) => n + k.share * k.ticks, 0);
    at.all += weight;
    at.ticks += weight * ticks;
    at.pay += weight * ticks * c.payMul * rate;
  }
  return eachType((t) => {
    const all = sum[t].all || 1;
    return { ticks: sum[t].ticks / all, pay: sum[t].pay / all };
  });
}

/** The machines that get jobs of a type now: of those the clients can reach, or all of them while they can reach none. */
function serversOf(first: Game, cls: string): readonly Game[] {
  const all = first.biz.serversFor(cls);
  const up = all.filter((g) => g.linkUsable);
  return up.length > 0 ? up : all;
}

/** The machines by the types that they serve: the router's port table and the load balancer decide it. */
function groupsOf(first: Game, classes: readonly string[]): Group[] {
  const types = new Map<Game, Set<ClientType>>();
  for (const cls of classes) {
    for (const g of serversOf(first, cls)) {
      types.set(g, (types.get(g) ?? new Set()).add(typeOfClass(cls)));
    }
  }
  const groups = new Map<string, Group>();
  for (const set of types.values()) {
    const list = [...set].toSorted();
    const key = list.join(' ');
    groups.set(key, { types: list, machines: (groups.get(key)?.machines ?? 0) + 1 });
  }
  return [...groups.values()];
}

export function worksOf(first: Game): Works {
  const mix = first.arrivalMix();
  const target = first.targetTurnaround();
  const mind = mindOf(first);
  return {
    groups: groupsOf(
      first,
      mix.flatMap(([c, w]) => (w > 0 ? [c.id] : [])),
    ),
    ability: abilities(mix, first.level, (cls) => first.biz.serversFor(cls).map((g) => capsLinked(g))),
    usual: usualOf(first, mix),
    repOf: (ticks) => {
      const rep = reputation(first.cfg, ticks, target);
      return mindedRep(mind, rep, rep);
    },
    giveUp: first.cfg.giveUpTurnaround * first.patience(),
  };
}
