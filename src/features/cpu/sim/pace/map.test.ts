import { describe, expect, it } from 'vitest';
import { COUNTER_COUNT, Counter } from '../engines/counters';
import { PaceEntry, placeOf } from './entry';
import { PaceMap } from './map';
import { PaceTable } from './table';
import type * as tableTypes from './table';

const WORK: tableTypes.Workload = { name: 'work', run: 1, enough: 100 };

describe('the timing map', () => {
  it('knows a program after one run of it, or after a long part of one', () => {
    const t = new PaceTable(),
      seen = { cycles: 900, instructions: 300 };
    t.learn(WORK, 0, { cycles: 30, instructions: 10 });
    expect(t.knows(WORK)).toBe(false);
    expect(t.knows({ ...WORK, run: 2 })).toBe(false); // that run was too short to say anything
    const long: tableTypes.Workload = { name: 'long', run: 1, enough: 1000 };
    t.learn(long, 0, seen);
    expect(t.knows(long)).toBe(false);
    expect(t.knows({ ...long, run: 2 })).toBe(true);
    t.learn(long, 0, { cycles: 2100, instructions: 700 });
    expect(t.knows(long)).toBe(true);
    expect(t.pace(long, 0)).toBe(3);
  });

  it('takes the place from all programs when it did not see this one there', () => {
    const t = new PaceTable(),
      alone = placeOf(1, 0),
      crowded = placeOf(4, 7),
      other: tableTypes.Workload = { name: 'other', run: 1, enough: 1 };
    t.learn(other, alone, { cycles: 1000, instructions: 1000 });
    t.learn(other, crowded, { cycles: 4000, instructions: 1000 });
    t.learn(WORK, alone, { cycles: 2000, instructions: 1000 });
    expect(t.pace(WORK, alone)).toBe(2);
    expect(t.pace(WORK, crowded)).toBeGreaterThan(3);
  });

  it('has one table for each kind of hardware', () => {
    const map = new PaceMap();
    expect(map.table('a')).toBe(map.table('a'));
    expect(map.table('a')).not.toBe(map.table('b'));
  });

  it('gives a paced engine the misses that the pipelines had, and nothing that it counts itself', () => {
    const e = new PaceEntry(),
      counts = new Float64Array(COUNTER_COUNT),
      into = new Float64Array(COUNTER_COUNT),
      rest = new Float64Array(COUNTER_COUNT);
    counts[Counter.CacheMisses] = 30;
    counts[Counter.Retired] = 1000;
    e.add(0, { cycles: 2000, instructions: 1000, counts });
    for (let i = 0; i < 100; i++) {
      e.credit(7, into, rest);
    }
    expect(into[Counter.CacheMisses]).toBeGreaterThanOrEqual(20);
    expect(into[Counter.CacheMisses]).toBeLessThanOrEqual(21);
    expect(into[Counter.Retired]).toBe(0);
  });
});
