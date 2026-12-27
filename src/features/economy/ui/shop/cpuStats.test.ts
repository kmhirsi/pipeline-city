import { describe, expect, it } from 'vitest';
import { must } from './pickerBase';
import { compareRows, statsOf } from './pickerStats';

const value = (id: string, key: string): number =>
  must(
    statsOf(id).find((x) => x.key === key),
    `${key} of ${id}`,
  ).value;

describe('the bars of a processor', () => {
  it('two cores do twice the work of one, and no job is quicker for it', () => {
    expect(value('cpu2d', 'cores')).toBe(2);
    expect(value('cpu2d', 'allcores')).toBeCloseTo(2 * value('cpu2d', 'speed'), 1);
    expect(value('cpu0', 'allcores')).toBe(value('cpu0', 'speed'));
  });

  it('Tiny-5F x2, x2 SMT and x4 SMT do not show the same bars', () => {
    const threads = ['cpu2d', 'cpu3t', 'cpu5s'].map((id) => value(id, 'threads'));
    expect(threads).toStrictEqual([2, 4, 8]);
    expect(value('cpu5s', 'allcores')).toBeGreaterThan(value('cpu3t', 'allcores'));
  });

  it('a second thread is not sold as a second core', () => {
    expect(value('cpu3t', 'allcores')).toBeCloseTo(value('cpu2d', 'allcores'), 1);
  });

  it('against the fitted part, the count of cores has a delta of its own', () => {
    expect(compareRows('cpu', 'cpu2', 'cpu2d').find((r) => r.key === 'cores')).toMatchObject({
      deltaText: '+1',
      trend: 'better',
    });
  });
});
