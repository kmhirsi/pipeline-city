// The client that waits the longest, who can hold the reputation down before the job is even done (GAME.md "Reputation and demand").

import type { Game } from '@/worker/game/game';
import type { Key } from '@/worker/game/internal';
import { clientTypeOf } from '../../network/sim/ports';
import type * as ports from '../../network/sim/ports';
import { cableHop } from '../../network/sim/traffic';
import { longJobTicks } from './jobTicks';
import type { Caps } from './levels';
import type * as repCause from './repCause';

/** The client that waits the longest: what kind he is, the machine that has his job (null while no machine has it), and for how long he counts it. */
interface LongWait {
  client: ports.ClientType;
  machine: string | null;
  ticks: number;
  /** The machine whose network cable holds back the files of his job, if one does. */
  cable: string | null;
}

/** What the snapshot says of a low reputation. */
export interface LowRep {
  /** What holds the reputation under 1 (`Game.reputationReason`); null when it is not under 1 or the reason is not known. */
  reputationReason: repCause.RepReason | null;
  /** With more than one machine and the reason `waiting`: who waits the longest, and where. */
  reputationWait?: Pick<LongWait, 'client' | 'machine'> & { cable?: string };
}

/**
 * Whether the business can run each waiting job: a key in the tray by any of its machines, an offer by the ones that its port leads to. What every machine can do
 * is read once, for a whole list of keys, and not at all while no job waits (it counts the free blocks of the drives).
 */
export function runnableHere(g: Game): { key: (k: Key) => boolean; offer: (k: Key) => boolean } {
  const known = new Map<Game, Caps>();
  const runs = (m: Game, k: Key): boolean => {
    const have = known.get(m) ?? m.caps();
    known.set(m, have);
    return g.runnable(k, have);
  };
  return {
    key: (k) => g.biz.machines.some((m) => runs(m, k)),
    offer: (k) => g.biz.serversFor(k.cls).some((m) => runs(m, k)),
  };
}

/**
 * How long this client has waited. From `longJobLevel` on, the time that a long job is given on top of a usual one does not count, as it does not when the job
 * is delivered (`longJobTicks`): who sends a long job does not mind that it runs for long.
 */
const waitOf = (g: Game, k: Key): number =>
  g.baseTick - k.arrival - (g.level >= g.cfg.longJobLevel ? longJobTicks(k) : 0);

/** The jobs that a machine has taken from the network and not delivered yet. */
const jobsAt = (m: Game): Key[] => [
  ...m.downloads.map((t) => t.key),
  ...m.rx,
  ...m.spool.filter((k) => !m.uploads.some((t) => t.key.id === k.id)),
];

/** The one of these clients who waits the longest. */
function longestOf(g: Game, keys: readonly Key[], machine: string | null): LongWait | null {
  let best: LongWait | null = null;
  for (const k of keys) {
    const ticks = waitOf(g, k);
    if (ticks > (best?.ticks ?? 0)) {
      best = { client: clientTypeOf(k.cls), machine, ticks, cable: null };
    }
  }
  return best;
}

/** The client of this machine who waits the longest. */
const longWaitAt = (m: Game): LongWait | null => longestOf(m, jobsAt(m), m.name);

/** The machine whose cable is the narrow place on the way of a job that still comes in: its own, or the one of the load balancer that hands the job on. */
function cableOf(m: Game): string | null {
  const { room, machines } = m.biz;
  const at = new Set([m.id, room.balancer.machine]);
  const full = machines.find(
    (x) =>
      at.has(x.id) &&
      (['down', 'up'] as const).some((way) => (room.traffic?.hops.get(cableHop(x.id, way))?.held ?? 0) > 0),
  );
  return full?.name ?? null;
}

/** The client who waits the longest for a machine to take his job. */
function longWaitOutside(g: Game): LongWait | null {
  // Jobs no machine can run are left out: they cost reputation once, when they expire, not also while they wait.
  const canRun = runnableHere(g);
  // Retired USB keys (docs/NETWORK.md "Retired keys") are left out too: the client went online.
  const free = [
    ...g.tray.waiting().filter((k) => !k.retired && canRun.key(k)),
    ...g.offersQ.waiting().filter((k) => canRun.offer(k)),
  ];
  return longestOf(g, free, null);
}

/** The client of the whole business who waits the longest. */
export function longWait(g: Game): LongWait | null {
  let longest = longWaitOutside(g);
  for (const m of g.biz.machines) {
    const wait = longWaitAt(m);
    if (wait !== null && wait.ticks > (longest?.ticks ?? 0)) {
      const coming = longestOf(
        m,
        m.downloads.map((t) => t.key),
        m.name,
      ); // the same client: his files are still on the way
      longest = coming?.ticks === wait.ticks ? { ...wait, cable: cableOf(m) } : wait;
    }
  }
  return longest;
}

/**
 * The wait that the town sees, if it is worse than the average turnaround. From `longJobLevel` on it is the mean of the machines, each with its longest wait: one
 * late client among twenty servers costs a twentieth, not all of the reputation. A job that no machine has taken counts for each of them.
 */
export function seenWait(g: Game): number {
  const usual = g.avgTurnaround,
    outside = Math.max(usual, longWaitOutside(g)?.ticks ?? 0),
    waits = g.biz.machines.map((m) => Math.max(outside, longWaitAt(m)?.ticks ?? 0));
  return g.level >= g.cfg.longJobLevel ? waits.reduce((sum, w) => sum + w, 0) / waits.length : Math.max(...waits);
}

/** So many times the wait that is fine, and a machine says that its clients wait too long: this wait alone brings the reputation under 0.6. */
const TOO_LONG = 1 / 0.6;

/** The type of client that waits too long for this machine, or null. With one machine the reputation read-out says enough. */
export function tooLongAt(m: Game): ports.ClientType | null {
  const wait = m.biz.machines.length > 1 ? longWaitAt(m) : null;
  return wait && wait.ticks > TOO_LONG * m.targetTurnaround() ? wait.client : null;
}
