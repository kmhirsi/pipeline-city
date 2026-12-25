import { describe, expect, it } from 'vitest';
import { blend, reliefRuns, tonesOf } from './pcbrelief3d';

const bright = (hex: string): number => {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
};

describe('the copper under a solder mask', () => {
  it('mixes two colours', () => {
    expect(blend('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(blend('#102030', '#ffffff', 0)).toBe('#102030');
  });

  it.each([
    ['#121519', '#1b2027'],
    ['#101118', '#1c1d28'],
    ['#0f3a49', '#185067'],
  ])('steps up from the mask %s: the pour, a run, its lit edge; the dip is under it', (mask, trace) => {
    const t = tonesOf(mask, trace),
      steps = [t.dip, mask, t.pour, t.run, t.lit].map((c) => bright(c));
    expect(steps).toStrictEqual(steps.toSorted((a, b) => a - b));
    // (the copper shows under a black mask too)
    expect(bright(t.run) - bright(mask)).toBeGreaterThan(20);
  });

  it('paints every dip before any copper, and every lit edge last', () => {
    const t = tonesOf('#121519', '#1b2027'),
      line = { pts: [[0, 0] as const, [10, 0] as const], w: 4 },
      seen: string[] = [];
    reliefRuns(
      (_pts, _w, { style }) => {
        seen.push(style);
      },
      [line, line],
      t,
    );
    expect(seen).toStrictEqual([t.dip, t.dip, t.run, t.run, t.lit, t.lit]);
  });
});
