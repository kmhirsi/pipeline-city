import { describe, expect, it } from 'vitest';
import * as joblog from '../sim/joblog';
import { LOG_CAP, programRate, rateText } from './programRate';

const ended = (end: number, outcome: joblog.JobOutcome = 'done'): joblog.JobLogEntry => ({
  id: end,
  type: 'log',
  scale: 1,
  outcome,
  arrival: 0,
  start: 0,
  finish: end,
  end,
  deadline: 999,
  payout: 1,
  late: false,
  attempts: 1,
  os: 0,
});

describe('programs per minute', () => {
  it('counts the programs of the last 60 ticks, and no older one', () => {
    const jobLog = [ended(39), ended(40), ended(41), ended(99), ended(100)];
    expect(programRate({ jobLog, baseTick: 100 })).toStrictEqual({ count: 3, orMore: false });
  });

  it('is a count over game time: the same log reads lower as the clock runs, whatever the speed', () => {
    const jobLog = [ended(10), ended(20), ended(30)];
    expect([30, 75, 85, 90].map((baseTick) => programRate({ jobLog, baseTick }).count)).toStrictEqual([3, 2, 1, 0]);
  });

  it('counts several programs that ended in one tick (between two snapshots at a high speed)', () => {
    expect(programRate({ jobLog: [ended(50), ended(50), ended(51)], baseTick: 56 }).count).toBe(3);
  });

  it('leaves out jobs that did not finish', () => {
    const jobLog = [ended(5, 'expired'), ended(6, 'declined'), ended(7, 'breached'), ended(8)];
    expect(programRate({ jobLog, baseTick: 10 }).count).toBe(1);
  });

  it('counts the programs of one machine: a line without one is of the first', () => {
    const jobLog = [ended(5), { ...ended(6), machine: 2 }, { ...ended(7), machine: 2 }];
    expect(programRate({ jobLog, baseTick: 10 }).count).toBe(1);
    expect(programRate({ jobLog, baseTick: 10 }, 2).count).toBe(2);
  });

  it('is 0 with no log, and says "or more" when the log is too short for the minute', () => {
    expect(rateText(programRate({ baseTick: 10 }))).toBe('0');
    const jobLog = Array.from({ length: joblog.JOB_LOG_CAP }, () => ended(9));
    expect(rateText(programRate({ jobLog, baseTick: 10 }))).toBe('60+');
  });

  it('knows how many entries the sim keeps', () => {
    expect(LOG_CAP).toBe(joblog.JOB_LOG_CAP);
  });
});
