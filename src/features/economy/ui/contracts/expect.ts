// What the clients of single jobs expect: when an answer is late, how long the player takes, and what a late one costs. From the job log. Pure.

import { CLIENT_TYPES, SHOWN_TYPES } from '@/features/business/sim/clientTypes';
import type { ClientType } from '@/features/business/sim/types';
import { fmtTicks } from '@/core/ui/logic';
import { dexEntry } from '@/features/jobs/sim/jobdex';
import type { JobLogEntry } from '@/features/jobs/sim/joblog';
import { clientTypeOf } from '@/features/network/sim/ports';
import type { Snapshot } from '@/worker/protocol';
import { ECONOMY, lateShare } from '../../sim/economy';
import { JOB_CLASSES } from '../../sim/levels';
import type { Tone } from './facts';

export interface ExpectRow {
  type: ClientType;
  name: string;
  /** Late after this time; the usual time of the last ones, and how many of them were on time. */
  late: string;
  takes: string;
  onTime: string;
  tone: Tone;
  /** What a late one costs. */
  cost: string;
}

/** So many of the last jobs of a type count. */
const LAST = 20;
/** The part of them that must be on time, for the green and the amber word. */
const GOOD = 0.95;

const typeOf = (e: JobLogEntry): ClientType => clientTypeOf(dexEntry(e.type)?.cls ?? '');
/** The type whose clients pay in full only for a fast answer (web), and that time at the usual patience. */
const SLA = JOB_CLASSES.find((c) => c.slaTicks !== undefined);
const SLA_TYPE = SLA && clientTypeOf(SLA.id);

function rowOf(type: ClientType, done: readonly JobLogEntry[], s: Snapshot): ExpectRow {
  const { mul, deadlineTicks } = s.patience,
    sla = type === SLA_TYPE ? Math.round((SLA?.slaTicks ?? 0) * mul) : null,
    after = sla ?? deadlineTicks,
    // (a long job gets more time: the log says for each one whether it was late)
    good = done.filter((e) => (sla === null ? !e.late : e.end - e.arrival <= sla)).length,
    share = Math.round(lateShare(ECONOMY, s.level.level, s.sandbox) * 100),
    half = share === 50 ? 'half' : `${share}%`;
  return {
    type,
    name: CLIENT_TYPES[type].name,
    late: fmtTicks(after),
    takes: fmtTicks(done.reduce((n, e) => n + e.end - e.arrival, 0) / done.length),
    onTime: `${good} of ${done.length}`,
    tone: good >= done.length * GOOD ? 'ok' : 'warn',
    cost: sla === null ? `It pays ${half}` : `The pay falls to ${half} at ${fmtTicks(deadlineTicks)}`,
  };
}

/** A row for each type of client that the player has served lately. */
export function expectRows(s: Snapshot): ExpectRow[] {
  const done = (s.jobLog ?? []).filter((e) => e.outcome === 'done');
  return SHOWN_TYPES.flatMap((type) => {
    const last = done.filter((e) => typeOf(e) === type).slice(-LAST);
    return last.length > 0 ? [rowOf(type, last, s)] : [];
  });
}
