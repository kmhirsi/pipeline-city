// The far PC's shape, on a small case made of boxes: what is hidden goes, a thin part is a picture, and every piece has its own rectangle of the atlas.
import { describe, expect, it } from 'vitest';
import { runFarJob } from './farjob';
import { FAN_LAMP, LOOK } from './types';
import type * as types from './types';

type V3 = readonly [number, number, number];

/** The corners of a box's six faces: 1 is its high end on an axis. */
const FACES = [
  [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0],
  [1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1],
  [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1],
  [0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0],
  [0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0],
  [0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1],
];

/** A box from `lo` to `hi`, as a mesh. */
function box(lo: V3, hi: V3, own: Partial<types.ShapePart> = {}): types.ShapePart {
  const pos = FACES.flat().map((end, i) => [lo, hi][end]?.[i % 3] ?? 0),
    index = FACES.flatMap((_, f) => [0, 1, 2, 0, 2, 3].map((c) => 4 * f + c));
  return {
    pos: Float32Array.from(pos),
    index: Uint32Array.from(index),
    start: 0,
    count: index.length,
    at: Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
    both: false,
    lamp: 0,
    lit: false,
    rotor: -1,
    ...own,
  };
}

const LO: V3 = [0, 0, 0],
  HI: V3 = [10_000, 10_000, 4000];

const run = (parts: types.ShapePart[], rotors: types.ShapeRotor[] = []): types.ShapeOut =>
  runFarJob({ parts, rotors, lo: [...LO], hi: [...HI], tris: 2000, atlas: 256 });

const tris = (o: types.ShapeOut): number => o.index.length / 3;

/** Do two rectangles of the atlas lie in each other? */
const meet = (a: types.Chart, b: types.Chart): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('the shape of a far PC', () => {
  const shut = run([box(LO, HI)]);

  it('is a box for a box', () => {
    expect(tris(shut)).toBe(12);
  });

  it('leaves out what no one can see', () => {
    const hidden = box([4000, 4000, 1000], [6000, 6000, 3000]);
    const o = run([box(LO, HI), hidden]);
    expect(tris(o)).toBe(12);
  });

  it('paints a flat part on what it lies on', () => {
    const o = run([box(LO, HI), box([4000, 4000, 4000], [6000, 6000, 4030])]),
      front = o.charts.find((c) => c.way === 4);
    expect(tris(o)).toBe(12);
    expect(front?.shots.map((s) => s.part)).toStrictEqual([0, 1]);
  });

  it('keeps the two sides of a thin card, each a sheet of its own', () => {
    // (the first face of a box looks to -x, the second to +x)
    const card = box([5000, 2000, 5000], [5030, 8000, 7000]),
      o = run([box(LO, HI), { ...card, count: 6 }, { ...card, start: 6, count: 6 }]);
    expect(tris(o)).toBe(12 + 4);
  });

  it('keeps the slant of fins that cross in a ring: as boxes they would cut each other', () => {
    const fins = Array.from({ length: 16 }, (_, i) => {
      const [x, y] = [5000 + 600 * Math.cos(i), 5000 + 600 * Math.sin(i)];
      return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, 5000, 1];
    });
    // (a fin is a slanted sheet: it fills little of its box)
    const fin = { ...box([-500, -500, 0], [500, 500, 900]), at: Float32Array.from(fins.flat()) };
    const one = run([box(LO, HI), fin]);
    expect(tris(one)).toBeLessThanOrEqual(12 + 16 * 12);
    expect(new Set(one.pos.filter((_, i) => i % 3 === 0).map((x) => Math.round(x))).size).toBeGreaterThan(16);
  });

  it('gives a rotor its own piece, and a lamp its own light', () => {
    const o = run(
        [
          box(LO, HI),
          box([2000, 2000, 4500], [4000, 4000, 4600], { rotor: 0 }),
          box([6000, 0, 4000], [9000, 500, 4500], { lamp: 1 }),
        ],
        [{ mid: [3000, 3000, 4550], way: 4 }],
      ),
      kinds = Array.from({ length: o.kind.length / 4 }, (_, i) => o.kind.slice(4 * i, 4 * i + 4).join(' '));
    // (way, lamp, look, rotor + 1)
    expect(kinds).toContain(`4 0 ${LOOK.cut} 1`);
    expect(kinds).toContain(`4 1 ${LOOK.whole} 0`);
  });

  it('gives a strip that goes with the fans its own light, and paints a small one on what it lies on', () => {
    const like = { lamp: FAN_LAMP, lit: true },
      o = run([
        box(LO, HI),
        box([1000, 1000, 4000], [9000, 1100, 4060], like),
        box([4000, 4000, 4000], [6000, 6000, 4030], like),
      ]),
      lamps = Array.from({ length: o.kind.length / 4 }, (_, i) => o.kind[4 * i + 1]),
      fronts = o.charts.filter((c) => c.way === 4).map((c) => c.shots.map((s) => s.part));
    expect(lamps.filter((x) => x === FAN_LAMP)).not.toHaveLength(0);
    // (the case's front, with the small one in its picture)
    expect(fronts).toContainEqual([0, 2]);
  });

  it('keeps every rectangle in the atlas and off the others', () => {
    const { charts } = shut,
      across = charts.flatMap((a, i) => charts.slice(i + 1).filter((b) => meet(a, b)));
    expect(across).toStrictEqual([]);
    expect(Math.min(...charts.flatMap((c) => [c.x, c.y]))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...charts.flatMap((c) => [c.x + c.w, c.y + c.h]))).toBeLessThanOrEqual(256);
  });
});
