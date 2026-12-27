import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { dexEntry, taskLevel } from '../../../jobs/sim/jobdex';
import { atLevel, BATCH_PACE, ORDER, RUSH_LIMITS } from './config';
import { offersAt } from './offers';

const LEVELS = Array.from({ length: ORDER.levels[1] - ORDER.levels[0] + 1 }, (_, i) => ORDER.levels[0] + i);
const TURNS = Array.from({ length: 40 }, (_, i) => i * ORDER.every);
const all = LEVELS.flatMap((level) => TURNS.map((tick) => ({ level, pair: offersAt(9, level, tick) })));

describe('the offers of client orders', () => {
  it('stand for one turn, and are the same whenever they are asked for', () => {
    const first = offersAt(3, 6, 0);
    expect(offersAt(3, 6, ORDER.every - 1)).toStrictEqual(first);
    expect(first.every((o) => o.until === ORDER.every)).toBe(true);
    expect(offersAt(3, 6, ORDER.every)).not.toStrictEqual(first);
    expect(offersAt(4, 6, 0)).not.toStrictEqual(first);
  });

  it('come only at the levels of the middle of the game', () => {
    expect(offersAt(3, ORDER.levels[0] - 1, 0)).toStrictEqual([]);
    expect(offersAt(3, ORDER.levels[1] + 1, 0)).toStrictEqual([]);
  });

  it('are a batch and a rush of two kinds, both open at the level', () => {
    for (const { level, pair } of all) {
      const [batch, rush] = pair;
      expect(batch?.limit).toBeNull();
      expect(rush?.limit).toBeGreaterThan(0);
      expect(batch?.kind).not.toBe(rush?.kind);
      const opens = pair.map((o) => taskLevel(must(dexEntry(o.kind), o.kind)));
      expect(Math.max(...opens)).toBeLessThanOrEqual(level);
    }
  });

  it('a batch is some jobs that fill about a third of its time on the usual PC', () => {
    const batches = all.map(({ level, pair: [batch] }) => {
      const { count, duration, kind } = must(batch, 'the batch');
      return { count, load: (count * must(atLevel(BATCH_PACE, kind, level), kind)) / duration };
    });
    expect(Math.min(...batches.map((b) => b.count))).toBeGreaterThanOrEqual(4);
    expect(Math.min(...batches.map((b) => b.load))).toBeGreaterThan(ORDER.batch.load - 0.05);
    expect(Math.max(...batches.map((b) => b.load))).toBeLessThan(ORDER.batch.load + 0.05);
  });

  it('names a job that exists for every kind, and a rush can also come as a batch', () => {
    expect(Object.keys(BATCH_PACE).filter((id) => dexEntry(id) === undefined)).toStrictEqual([]);
    expect(Object.keys(RUSH_LIMITS).filter((id) => !(id in BATCH_PACE))).toStrictEqual([]);
  });
});
