import { describe, expect, it } from 'vitest';
import type { JobLogEntry } from '@/features/jobs/sim/joblog';
import { addPay, markOf, paidSince, payNote } from './payLogic';

const entry = (end: number, payout: number, late = false): JobLogEntry => ({
  id: end,
  type: 'log',
  scale: 1,
  outcome: payout > 0 ? 'done' : 'expired',
  arrival: 0,
  start: 0,
  finish: end,
  end,
  deadline: 999,
  payout,
  late,
  attempts: 1,
  os: 0,
});
const at = (baseTick: number, ...jobLog: JobLogEntry[]) => ({ baseTick, jobLog, sandbox: false, level: { level: 5 } });

const old = entry(40, 88),
  mark = markOf(at(50, old));

describe('the pay since the last snapshot', () => {
  it('adds up every job that ended in between, and counts the late ones', () => {
    const now = at(60, old, entry(55, 100), entry(58, 50, true));
    expect(paidSince(mark, now)).toStrictEqual({ amount: 150, jobs: 2, late: 1, share: 0.5 });
  });

  it('keeps the late share of the level the job was paid at, also when that job brought the next level', () => {
    const before = markOf({ ...at(50, old), level: { level: 8 } }),
      now = { ...at(60, old, entry(55, 90, true)), level: { level: 9 } };
    expect(paidSince(before, now)?.share).toBe(0.9);
  });

  it('is nothing for a job that paid nothing, and for a snapshot with no new job', () => {
    const unpaid = at(60, old, entry(55, 0));
    expect(paidSince(mark, unpaid)).toBeNull();
    expect(paidSince(mark, at(60, old))).toBeNull();
  });

  it('shows the first pay of a game: its log was empty', () => {
    const start = markOf(at(50)),
      now = at(60, entry(55, 80));
    expect(paidSince(start, now)?.amount).toBe(80);
  });

  it('is nothing when another game was loaded: an earlier clock, or a log that shares no job', () => {
    const earlier = at(20, entry(15, 88)),
      other = at(900, entry(880, 88));
    expect(paidSince(mark, earlier)).toBeNull();
    expect(paidSince(mark, other)).toBeNull();
  });
});

describe('the words of the pop', () => {
  it('says the real share that one late job paid', () => {
    const late = { amount: 44, jobs: 1, late: 1 };
    expect([0.95, 0.9, 0.75, 0.5].map((share) => payNote({ ...late, share }))).toStrictEqual([
      'late: 95% pay',
      'late: 90% pay',
      'late: 75% pay',
      'late: half pay',
    ]);
  });

  it('says why one job paid half, and how many jobs a sum holds', () => {
    const one = { amount: 88, jobs: 1, late: 0, share: 0.5 },
      late = { amount: 44, jobs: 1, late: 1, share: 0.5 };
    expect([one, late, addPay(one, one), addPay(one, late)].map((p) => payNote(p))).toStrictEqual([
      '',
      'late: half pay',
      '2 jobs',
      '2 jobs, 1 late',
    ]);
  });
});
