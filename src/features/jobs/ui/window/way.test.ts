import { describe, expect, it } from 'vitest';
import { key, snap } from '@/core/ui/testdata';
import { machineAccount } from '@/core/ui/testdata.fleet';
import { job } from '@/features/economy/ui/progress/deals.testdata';
import { hereNow, wayOf } from './way';

const pc = machineAccount({
  incomePerMinute: 40,
  freePlaces: 2,
  work: [
    { id: 5, type: 'loan', at: 'run', ran: 200 },
    { id: 6, type: 'db', at: 'line' },
    { id: 7, type: 'db', at: 'out' },
  ],
});
const second = machineAccount({
  id: 2,
  incomePerMinute: 25,
  freePlaces: 1,
  work: [{ id: 8, type: 'log', at: 'line' }],
});
const s = snap({ baseTick: 210, tray: [key({ id: 9 })], jobLog: [job(), job({ id: 2, machine: 2, payout: 0 })] });

describe('the way of the jobs', () => {
  it('counts every machine, or the one that is picked', () => {
    const all = wayOf({ s, machines: [pc, second], only: null });
    expect(all).toMatchObject({ door: ['log'], line: ['db', 'log'], out: 1, freePlaces: 3, perMinute: 65 });
    const one = wayOf({ s, machines: [pc, second], only: 2 });
    expect(one).toMatchObject({ door: ['log'], line: ['log'], run: [], out: 0, freePlaces: 1, perMinute: 25 });
    expect(hereNow(s, [pc, second])).toBe(5);
  });

  it('a running job says how long it has left by the time that such a job usually takes', () => {
    expect(wayOf({ s, machines: [pc], only: null }).run).toStrictEqual([
      { id: 5, kind: 'loan', share: 10 / 31, left: 21 },
    ]);
    const late = snap({ baseTick: 250, jobLog: [job()] });
    expect(wayOf({ s: late, machines: [pc], only: null }).run[0]).toMatchObject({ share: 1, ran: 50 });
  });

  it('a kind that never ended has no share, only the time so far', () => {
    expect(wayOf({ s: snap({ baseTick: 210 }), machines: [pc], only: null }).run).toStrictEqual([
      { id: 5, kind: 'loan', share: null, ran: 10 },
    ]);
  });

  it('the slow step is the one that took the longest of the last jobs', () => {
    const w = wayOf({ s, machines: [pc], only: null });
    expect(w.each).toStrictEqual({ door: 100, line: 10, run: 31 });
    expect(w.slow).toBe('door');
    expect(w.paid.map((e) => e.id)).toStrictEqual([1]);
  });

  it('before the first job ends only the door can be slow', () => {
    const none = [machineAccount()],
      waits = snap({ tray: [key()] });
    expect(wayOf({ s: waits, machines: none, only: null })).toMatchObject({ each: null, slow: 'door' });
    expect(wayOf({ s: snap(), machines: none, only: null }).slow).toBeNull();
  });
});
