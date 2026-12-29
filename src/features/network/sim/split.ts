// Advice on the clients (docs/SERVER_RACK.md "Sharing the work"): the split of the types that suits the machines, and work that waits while another machine has
// time for it. Plain functions: they read the business and change nothing. The Traffic window shows the split; an adviser can ask both.

import type { Business } from '@/worker/game/business';
import type { Game } from '@/worker/game/game';
import type { Key } from '@/worker/game/internal';
import { clientShare, shareOf } from '../../economy/sim/clientShare';
import { JOB_TICKS } from '../../economy/sim/jobTicks';
import { levelDef } from '../../economy/sim/levels';
import { JOB_DEX, taskLevel } from '../../jobs/sim/jobdex';
import { isOpen, liveBalancer } from './balancerDesk';
import { classesNow, partHere } from './doers';
import * as ports from './ports';

/** The machines of each type of client: one, or the group that a load balancer shares it out to. */
export type Split = Record<ports.ClientType, number[]>;

/** The mean time of a job of this class at a level, ticks. */
function meanTicks(cls: string, level: number): number {
  const kinds = JOB_DEX.filter((e) => e.cls === cls && e.planned !== true && taskLevel(e) <= level),
    weights = kinds.reduce((sum, e) => sum + (e.weight ?? 1), 0);
  return kinds.reduce((sum, e) => sum + ((e.weight ?? 1) * (JOB_TICKS[e.id] ?? 0)) / weights, 0);
}

/** The work that a type brings at a level to one PC: the part of its clients times the length of their jobs. */
function workOfType(type: ports.ClientType, level: number): number {
  const { mix } = levelDef(level);
  return classesNow(type, level).reduce(
    (sum, cls) => sum + (Object.entries(mix).find(([id]) => id === cls)?.[1] ?? 0) * meanTicks(cls, level),
    0,
  );
}

/** How much of a type's work a machine can do, 0 to 1: the mean of its classes. */
function fitOf(g: Game, type: ports.ClientType): number {
  const classes = classesNow(type, g.level);
  return classes.reduce((sum, cls) => sum + partHere(g, cls), 0) / classes.length;
}

/** The time that a type takes of a machine, against what the machine can do. More clients of the type come when a machine beside the first one has it (`ownMachine.ts`). */
function loadOf(g: Game, type: ports.ClientType): number {
  const work = workOfType(type, g.level),
    brings = shareOf(g, classesNow(type, g.level)[0] ?? '');
  return g === g.biz.first ? work / clientShare(g) : (work * (1 + brings)) / brings;
}

/**
 * The split of the types that suits the machines now. Each type goes to a machine that can do its work, and the machines get about as much work each: first the types
 * that few machines can do, then the ones with the most work. With a load balancer that runs, all machines that can do a type share it.
 */
export function suggestedSplit(biz: Business): Split {
  const { first, level } = biz,
    on = biz.machines.filter((g) => isOpen(g)),
    shared = liveBalancer(biz) !== null,
    rows = ports.CLIENT_PORTS.map(({ id }) => {
      const can = (on.length > 0 ? on : biz.machines).filter((g) => fitOf(g, id) > 0),
        best = Math.max(0, ...can.map((g) => fitOf(g, id)));
      return { id, can, best: can.filter((g) => fitOf(g, id) === best) };
    });
  const load = new Map<Game, number>(),
    split: Split = { everyday: [], data: [], web: [], secure: [], compute: [], maths: [] };
  for (const { id, can, best } of rows.toSorted(
    (a, b) => a.best.length - b.best.length || workOfType(b.id, level) - workOfType(a.id, level),
  )) {
    if (shared && can.length > 1) {
      split[id] = can.map((g) => g.id);
      continue;
    }
    const after = (g: Game): number => (load.get(g) ?? 0) + loadOf(g, id),
      [to = first] = best.toSorted((a, b) => after(a) - after(b));
    load.set(to, after(to));
    split[id] = [to.id];
  }
  return split;
}

/** Jobs that wait while a machine has time for them. */
export interface IdleWork {
  /** The type of the job that waits the longest, the machine that has it (null: it waits at the router), and the one with time that can do it. */
  client: ports.ClientType;
  from: number | null;
  to: number;
  /** How many jobs that machine could take over, and how long the first of them has waited, ticks. */
  jobs: number;
  ticks: number;
}

/** A machine was busy less than this part of the last time: it has time. */
const HAS_TIME = 0.5;

const hasTime = (g: Game): boolean =>
  isOpen(g) &&
  g.loadAvg < HAS_TIME &&
  g.reserved() < (g.os?.queueSlots ?? 0) &&
  [...g.downloads, ...g.rx, ...g.spool].length < (g.os ? g.osProgramSlots(g.os.spec) : 1);

const canDo = (g: Game, k: Key): boolean => g.runnable(k, g.capsWith(true));

/** Whether work waits at one machine, or at the router, while another machine that can do it has time; the longest wait first. Null: no such work. */
export function idleWork(biz: Business): IdleWork | null {
  const free = biz.machines.filter((g) => hasTime(g));
  if (free.length === 0 || biz.machines.length < 2) {
    return null;
  }
  const waits = [
    ...biz.first.offersQ.waiting().map((key) => ({ key, at: null })),
    ...biz.machines.flatMap((g) =>
      [...g.rx, ...g.spool].filter((k) => k.ranAt === undefined && !k.done).map((key) => ({ key, at: g })),
    ),
  ].toSorted((a, b) => a.key.arrival - b.key.arrival);
  for (const { key, at } of waits) {
    const to = free.find((g) => g !== at && canDo(g, key));
    if (to) {
      const jobs = waits.filter((w) => w.at === at && canDo(to, w.key)).length;
      return {
        client: ports.clientTypeOf(key.cls),
        from: at?.id ?? null,
        to: to.id,
        jobs,
        ticks: biz.baseTick - key.arrival,
      };
    }
  }
  return null;
}
