// What the player was just paid, read from the job log: the pop under the Cash read-out (`PayPop.tsx`). Pure.
//
// The log has each paid job once, so two jobs that end between two snapshots both count, and a purchase in the same moment hides nothing (the
// difference of two money values would).
import type { Snapshot } from '@/worker/game/game';

type Paid = Pick<Snapshot, 'jobLog' | 'baseTick'>;

/** What the last snapshot showed: its tick and the log entries it had. */
export interface PayMark {
  tick: number;
  seen: ReadonlySet<string>;
}

export interface Pay {
  amount: number;
  jobs: number;
  /** How many of them came late (they paid half). */
  late: number;
}

const keyOf = (e: { id: number; end: number }): string => `${e.id}:${e.end}`;

export const markOf = (s: Paid): PayMark => ({
  tick: s.baseTick,
  seen: new Set((s.jobLog ?? []).map((e) => keyOf(e))),
});

/** Another game than the marked one: its clock is behind, or its log shares nothing with the marked log. */
const otherGame = (mark: PayMark, s: Paid): boolean =>
  s.baseTick < mark.tick || (mark.seen.size > 0 && !(s.jobLog ?? []).some((e) => mark.seen.has(keyOf(e))));

/** The pay that came in since the mark, or null. A loaded game pays nothing at its first snapshot. */
export function paidSince(mark: PayMark, s: Paid): Pay | null {
  if (otherGame(mark, s)) {
    return null;
  }
  const fresh = (s.jobLog ?? []).filter((e) => e.payout > 0 && e.end >= mark.tick && !mark.seen.has(keyOf(e)));
  return fresh.length === 0
    ? null
    : {
        amount: fresh.reduce((sum, e) => sum + e.payout, 0),
        jobs: fresh.length,
        late: fresh.filter((e) => e.late).length,
      };
}

export const addPay = (a: Pay, b: Pay): Pay => ({
  amount: a.amount + b.amount,
  jobs: a.jobs + b.jobs,
  late: a.late + b.late,
});

/** The small word beside the sum: how many jobs, and whether they were late. */
export function payNote(p: Pay): string {
  if (p.jobs === 1) {
    return p.late === 1 ? 'late: half pay' : '';
  }
  return p.late === 0 ? `${p.jobs} jobs` : `${p.jobs} jobs, ${p.late} late`;
}
