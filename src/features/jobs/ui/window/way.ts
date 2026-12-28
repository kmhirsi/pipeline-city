// The way of a job through the business, as numbers: at the door, in line, running, paid. Pure: the snapshot and the short accounts of the machines go in.
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import * as joblog from '../../sim/joblog';

export type StageId = 'door' | 'line' | 'run';

/** What the window is about: every machine, or `only` one. */
export interface Scope {
  s: Pick<Snapshot, 'tray' | 'plugged' | 'net' | 'jobLog' | 'baseTick' | 'os'>;
  machines: readonly MachineSummary[];
  only: number | null;
}

/** The time in a step is the average of the last jobs: so many. */
const RECENT = 20;

export interface Running {
  id: number;
  kind: string;
  /** How far it is, 0 to 1, by the time that such a job usually runs. Null while nothing is known of the kind. */
  share: number | null;
  /** `left`: ticks to go by the same measure; else `ran`: the ticks it has run so far. Neither while it has not begun. */
  left?: number;
  ran?: number;
}

export interface Way {
  door: string[];
  line: string[];
  run: Running[];
  /** Jobs whose result goes back to the client. */
  out: number;
  /** Of the machines that are on. */
  freePlaces: number;
  /** An OS keeps a line of jobs. Without one the PC takes one key at a time. */
  hasLine: boolean;
  /** How long a job was in each step, on average. Null while no job has ended. */
  each: Record<StageId, number> | null;
  perMinute: number;
  paid: joblog.JobLogEntry[];
  /** The step that takes the longest, or where jobs stand while none has ended yet. Null: no job waits and none has ended. */
  slow: StageId | null;
}

export const seen = ({ machines, only }: Pick<Scope, 'machines' | 'only'>): readonly MachineSummary[] =>
  only === null ? machines : machines.filter((m) => m.id === only);

/** The jobs that ended (no contracts), of the machines that are shown. */
export const endedOf = ({ s, only }: Pick<Scope, 's' | 'only'>): joblog.JobLogEntry[] =>
  (s.jobLog ?? []).filter((e) => !e.contract && (only === null || (e.machine ?? 1) === only));

/** The last jobs that were done. */
export const recentOf = (scope: Pick<Scope, 's' | 'only'>): joblog.JobLogEntry[] =>
  endedOf(scope)
    .filter((e) => e.outcome === 'done')
    .slice(-RECENT);

/** The jobs that no machine has taken yet, the oldest first: the offers of the network and the keys on the desk. */
const atDoor = ({ net, tray }: Scope['s']): Snapshot['tray'] =>
  [...net.offers, ...tray].toSorted((a, b) => a.arrivalTick - b.arrivalTick);

/** Every job that the business has now. */
export const hereNow = (s: Scope['s'], machines: readonly MachineSummary[]): number =>
  s.net.offers.length + s.tray.length + machines.reduce((n, m) => n + m.work.length, 0);

/** How long such a job usually runs, from the log. */
function usual(log: readonly joblog.JobLogEntry[], kind: string): number | null {
  const runs = log.filter((e) => e.type === kind && e.outcome === 'done').map((e) => joblog.phasesOf(e).run);
  return runs.length > 0 ? Math.max(1, runs.reduce((a, b) => a + b, 0) / runs.length) : null;
}

function running(scope: Scope, { id, type, ran }: MachineSummary['work'][number]): Running {
  if (ran === undefined) {
    return { id, kind: type, share: null };
  }
  const time = usual(scope.s.jobLog ?? [], type),
    so = Math.max(0, scope.s.baseTick - ran);
  if (time === null) {
    return { id, kind: type, share: null, ran: so };
  }
  return { id, kind: type, share: Math.min(1, so / time), ...(so < time ? { left: time - so } : { ran: so }) };
}

function eachOf(recent: readonly joblog.JobLogEntry[]): Way['each'] {
  const { n, wait, queue, run } = joblog.aggregate(recent);
  return n === 0 ? null : { door: wait, line: queue, run };
}

function slowest(each: Way['each'], doorCount: number): StageId | null {
  if (each === null) {
    return doorCount > 0 ? 'door' : null;
  }
  const late: StageId = each.door > each.line ? 'door' : 'line';
  return each[late] > each.run ? late : 'run';
}

export function wayOf(scope: Scope): Way {
  const machines = seen(scope),
    work = machines.flatMap((m) => m.work),
    line = work.filter((w) => w.at === 'line'),
    door = atDoor(scope.s).map((k) => k.type),
    each = eachOf(recentOf(scope));
  return {
    door,
    line: line.map((w) => w.type),
    run: work.filter((w) => w.at === 'run').map((w) => running(scope, w)),
    out: work.filter((w) => w.at === 'out').length,
    freePlaces: machines.reduce((n, m) => n + (m.powered ? m.freePlaces : 0), 0),
    hasLine: scope.s.os !== null || scope.machines.length > 1,
    each,
    perMinute: machines.reduce((n, m) => n + m.incomePerMinute, 0),
    paid: endedOf(scope)
      .filter((e) => e.payout > 0)
      .slice(-3)
      .toReversed(),
    slow: slowest(each, door.length),
  };
}
