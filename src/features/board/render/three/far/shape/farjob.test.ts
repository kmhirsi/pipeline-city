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
    dots: false,
    rotor: -1,
    ...own,
  };
}

/** Boxes as one mesh. */
function many(all: types.ShapePart[]): types.ShapePart {
  const index = all.flatMap((b, i) => [...(b.index ?? [])].map((v) => v + 24 * i));
  return {
    ...box([0, 0, 0], [1, 1, 1]),
    pos: Float32Array.from(all.flatMap((b) => [...b.pos])),
    index: Uint32Array.from(index),
    count: index.length,
  };
}

/** A torus round z at `mid`, as a mesh. */
function torus([x, y, z]: V3, r: number, own: Partial<types.ShapePart> = {}): types.ShapePart {
  const N = 32,
    M = 10,
    at = (i: number): [number, number] => [(2 * Math.PI * (i % N)) / N, (2 * Math.PI * Math.floor(i / N)) / M],
    pos = Array.from({ length: N * M }, (_, i) => at(i)).flatMap(([a, b]) => {
      const d = r + 35 * Math.cos(b);
      return [x + d * Math.cos(a), y + d * Math.sin(a), z + 35 * Math.sin(b)];
    }),
    index = Array.from({ length: N * M }, (_, i) => {
      const k = N * Math.floor(i / N),
        [here, next, up, over] = [i, k + ((i + 1) % N), (i + N) % (N * M), ((k + N) % (N * M)) + ((i + 1) % N)];
      return [here, next, up, next, over, up];
    }).flat();
  return {
    ...box([0, 0, 0], [1, 1, 1]),
    pos: Float32Array.from(pos),
    index: Uint32Array.from(index),
    count: index.length,
    lit: true,
    ...own,
  };
}

/** The normal of each triangle, times how far it looks from the ring's middle line at `mid`. */
const outward = (o: types.ShapeOut, of: number[], { mid, r }: { mid: V3; r: number }): number[] =>
  of.map((t) => {
    const p = [0, 1, 2].map((c) => [0, 1, 2].map((a) => o.pos[3 * (o.index[3 * t + c] ?? 0) + a] ?? 0)),
      e = (i: number, a: number): number => (p[i]?.[a] ?? 0) - (p[0]?.[a] ?? 0),
      n = [0, 1, 2].map((a) => e(1, (a + 1) % 3) * e(2, (a + 2) % 3) - e(1, (a + 2) % 3) * e(2, (a + 1) % 3)),
      m = [0, 1, 2].map((a) => ((p[0]?.[a] ?? 0) + (p[1]?.[a] ?? 0) + (p[2]?.[a] ?? 0)) / 3 - (mid[a] ?? 0)),
      far = Math.hypot(m[0] ?? 0, m[1] ?? 0),
      off = [((m[0] ?? 0) * (far - r)) / far, ((m[1] ?? 0) * (far - r)) / far, m[2] ?? 0];
    return n.reduce((sum, x, a) => sum + x * (off[a] ?? 0), 0);
  });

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

  it('leaves a brace of slanted bars out of the picture from above', () => {
    // (a bar from corner to corner: from above it covers little of its box)
    const [c, s] = [Math.SQRT1_2, Math.SQRT1_2],
      bar = {
        ...box([-1000, 0, -60], [1000, 20, 60]),
        at: Float32Array.from([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 5000, 10_005, 2000, 1]),
      },
      o = run([box(LO, HI), bar]),
      top = o.charts.find((x) => x.way === 2);
    expect(top?.shots.map((x) => x.part)).toStrictEqual([0]);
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

  // (one run for the three: a run looks at the case from many ways)
  describe('with a small light, a lit ring and thin fins', () => {
    const at = { mid: [7000, 5000, 5000] as V3, r: 1500 },
      o = run([
        box(LO, HI),
        box([4000, 4000, 3990], [4024, 4024, 3998], { dots: true }),
        torus(at.mid, at.r, { lamp: FAN_LAMP }),
        many(Array.from({ length: 20 }, (_, i) => box([1000 + 46 * i, 1000, 4500], [1008 + 46 * i, 3000, 5000]))),
      ]),
      ofLamp = (lamp: number): number[] =>
        Array.from({ length: tris(o) }, (_, t) => t).filter((t) => o.kind[4 * (o.index[3 * t] ?? 0) + 1] === lamp);

    const small = Array.from({ length: tris(o) }, (_, t) => t).filter((t) =>
      [0, 1, 2].every((c) => Math.abs((o.pos[3 * (o.index[3 * t + c] ?? 0)] ?? 0) - 4012) < 13),
    );

    it('gives the light a face over what it lies on with the sides that hang on it, and leaves it out of the picture', () => {
      const own = o.charts.filter((c) => c.shots.some((s) => s.part === 1));
      expect(own.map((c) => c.shots.map((s) => s.part))).toStrictEqual([[1]]);
      // (a face in the case's front would not be seen)
      expect([...o.pos].filter((_, i) => i % 3 === 2)).toContain(4006);
      expect(small).toHaveLength(2 + 8);
      expect(Math.min(...outward(o, small, { mid: [4012, 4012, 4002], r: 0 }))).toBeGreaterThan(0);
    });

    it('keeps the ring round and open, with few triangles that look out', () => {
      const ring = ofLamp(FAN_LAMP);
      expect(ring).toHaveLength(24 * 8);
      expect(Math.min(...outward(o, ring, at))).toBeGreaterThan(0);
    });

    it('draws the fins by their pitch', () => {
      const [comb] = o.combs;
      // (the four faces across the fins; the two ends show the side of one)
      expect(o.combs.map((c) => c.count)).toStrictEqual([4, 4, 4, 4]);
      expect(comb?.fins.slice(0, 2)).toStrictEqual([1000, 46]);
      expect(o.combs.map((c) => o.kind[4 * c.first + 2])).toStrictEqual(o.combs.map(() => LOOK.comb));
    });
  });

  it('keeps every rectangle in the atlas and off the others', () => {
    const { charts } = shut,
      across = charts.flatMap((a, i) => charts.slice(i + 1).filter((b) => meet(a, b)));
    expect(across).toStrictEqual([]);
    expect(Math.min(...charts.flatMap((c) => [c.x, c.y]))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...charts.flatMap((c) => [c.x + c.w, c.y + c.h]))).toBeLessThanOrEqual(256);
  });
});
