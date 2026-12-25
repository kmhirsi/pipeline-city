// The strip lead's cord points (striplead3d.ts `thin`): a straight run keeps its ends, a bend keeps its corner.
import { describe, expect, it } from 'vitest';
import { thin } from './striplead3d';

type V3 = [number, number, number];

describe('thin', () => {
  it('keeps the two ends of a straight run', () => {
    const run = Array.from({ length: 20 }, (_, i): V3 => [i * 100, 0, 0]);
    expect(thin(run)).toStrictEqual([run[0], run[19]]);
  });

  it('keeps the corner of a bend and drops the points along its legs', () => {
    const legs = [
      ...Array.from({ length: 10 }, (_, i): V3 => [i * 100, 0, 0]),
      ...Array.from({ length: 10 }, (_, i): V3 => [900, 0, (i + 1) * 100]),
    ];
    expect(thin(legs)).toStrictEqual([legs[0], legs[9], legs[19]]);
  });
});
