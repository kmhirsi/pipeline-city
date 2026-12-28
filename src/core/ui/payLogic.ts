// What the player was just paid, read from the job log: the pop under the Cash read-out (`PayPop.tsx`). Pure.
//
// The log has each paid job once, so two jobs that end between two snapshots both count, and a purchase in the same moment hides nothing (the
// difference of two money values would).
import { ECONOMY, lateShare } from '@/features/economy/sim/economy';
import type { Snapshot } from '@/worker/game/game';

type Paid = Pick<Snapshot, 'jobLog' | 'baseTick' | 'sandbox'> & { level: Pick<Snapshot['level'], 'level'> };

/** What the last snapshot showed: its tick, the log entries it had, and the share a late job pays at its level. */
export interface PayMark {
  tick: number;
  seen: ReadonlySet<string>;
  share: number;
}

export interface Pay {
  amount: number;
  jobs: number;
  /** How many of them came late: they paid only `share`. */
  late: number;
  share: number;
}

const keyOf = (e: { id: number; end: number }): string => `${e.id}:${e.end}`;

export const markOf = (s: Paid): PayMark => ({
  tick: s.baseTick,
  seen: new Set((s.jobLog ?? []).map((e) => keyOf(e))),
  share: lateShare(ECONOMY, s.level.level, s.sandbox),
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
        share: mark.share, // the job paid by the level before it, also when it brought the next one
      };
}

export const addPay = (a: Pay, b: Pay): Pay => ({
  amount: a.amount + b.amount,
  jobs: a.jobs + b.jobs,
  late: a.late + b.late,
  share: b.share,
});

/** What a late job says of its pay. */
const lateNote = (share: number): string =>
  share === 0.5 ? 'late: half pay' : `late: ${Math.round(share * 100)}% pay`;

/** The small word beside the sum: how many jobs, and whether they were late. */
export function payNote(p: Pay): string {
  if (p.jobs === 1) {
    return p.late === 1 ? lateNote(p.share) : '';
  }
  return p.late === 0 ? `${p.jobs} jobs` : `${p.jobs} jobs, ${p.late} late`;
}
