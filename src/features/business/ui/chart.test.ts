import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { CHART, minuteAt, plotOf } from './chart';

describe('the profit chart', () => {
  it('every point and the zero line are inside the drawing, with round lines', () => {
    const history = [-620, 120, 5700, 80];
    const plot = plotOf(history);
    expect(plot.grid).toStrictEqual([-2000, 0, 2000, 4000, 6000]);
    for (const v of history) {
      expect(plot.y(v)).toBeGreaterThanOrEqual(CHART.top);
      expect(plot.y(v)).toBeLessThanOrEqual(CHART.height - CHART.bottom);
    }
  });

  it('an hour with no money still has a line at zero', () => {
    expect(plotOf([0, 0]).grid[0]).toBe(0);
    expect(must(plotOf([0, 0]).grid.at(-1), 'top line')).toBeGreaterThan(0);
  });

  it('the pointer reads the minute under it, among the ones that there are', () => {
    const plot = plotOf([1, 2]);
    expect(minuteAt(plot.x(12), 60)).toBe(12);
    expect(minuteAt(0, 20)).toBe(19);
    expect(minuteAt(CHART.width, 20)).toBe(0);
  });
});
