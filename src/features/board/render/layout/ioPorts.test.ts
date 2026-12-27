import { describe, expect, it } from 'vitest';
import { ALL_PC_BOARDS } from '../../sim/specs';
import { BR } from './layout';
import { IO_HALF, IO_PORTS, ioHousings, ioPlan } from './ioPorts';
import type { IoPort } from './pins';

/** The clear gap between two connectors, along the edge or over the board, whichever parts them the more. */
const gap = (a: IoPort, b: IoPort): number => {
  const [p, q] = [IO_HALF[a.kind], IO_HALF[b.kind]];
  return Math.max(Math.abs(a.y - b.y) - p.y - q.y, Math.abs(a.z - b.z) - p.z - q.z);
};
/** A connector's span along the edge. */
const across = (p: IoPort): [number, number] => [p.y - IO_HALF[p.kind].y, p.y + IO_HALF[p.kind].y];
/** The clear gaps along the edge between spans, north to south, from `from` on. */
function gaps(spans: [number, number][], from: number): number[] {
  let end = from;
  return spans
    .toSorted((a, b) => a[0] - b[0])
    .map(([y0, y1]) => {
      const g = y0 - end;
      end = Math.max(end, y1);
      return g;
    });
}

describe.each(ALL_PC_BOARDS.map((b) => [b.tier, b] as const))('the rear I/O of board tier %i', (tier, spec) => {
  const plan = ioPlan(spec.features, tier),
    { io } = BR;

  it('has no connector on another', () => {
    const pairs = plan.flatMap((p, i) =>
      plan.slice(i + 1).map((q) => ({ pair: `${p.id} and ${q.id}`, clear: gap(p, q) })),
    );
    expect(pairs.filter(({ clear }) => clear < 0)).toStrictEqual([]);
  });

  it("keeps every connector inside the wall's opening", () => {
    const spans = plan.flatMap((p) => across(p)),
      heights = plan.flatMap((p) => [p.z - IO_HALF[p.kind].z, p.z + IO_HALF[p.kind].z]);
    expect(Math.min(...spans)).toBeGreaterThanOrEqual(io.y);
    expect(Math.max(...spans)).toBeLessThanOrEqual(io.y + io.h);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(20);
    expect(Math.max(...heights)).toBeLessThanOrEqual(1042);
  });

  it('fills the panel: no gap of 12 mm between the columns', () => {
    const spans = plan.map((p) => across(p));
    expect(Math.max(...gaps(spans, io.y))).toBeLessThan(12 * 23);
  });

  it('marks what is only for looks', () => {
    expect(plan.filter((p) => p.look !== true).every((p) => IO_PORTS.includes(p))).toBe(true);
  });

  it('keeps the housings a hair apart', () => {
    const spans = ioHousings(plan).map(({ y, h }): [number, number] => [y - h, y + h]);
    // (the wall's opening is 20 wider than the plate's rect each way)
    expect(Math.min(...gaps(spans, io.y - 20))).toBeGreaterThanOrEqual(4);
  });
});
