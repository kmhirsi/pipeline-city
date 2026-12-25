import { describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import type { RectLike } from '@/core/render/three/geometry';
import { partsCopper } from './pcbroute3d';

type Pt = readonly [number, number];

const BOARD: RectLike = { x: 0, y: 0, w: 1800, h: 500 },
  FINGERS: RectLike = { x: 0, y: 0, w: 70, h: 500 },
  PARTS: RectLike[] = [
    { x: 300, y: 120, w: 260, h: 260 },
    { x: 800, y: 60, w: 300, h: 180 },
    { x: 1300, y: 200, w: 300, h: 220 },
    { x: 640, y: 380, w: 60, h: 40 },
  ];
const input = { board: BOARD, parts: PARTS, edge: [FINGERS], seed: 7 };

/** Points along a run, a few units apart. */
const points = (pts: readonly Pt[]): Pt[] =>
  pts.slice(1).flatMap((b, i) => {
    const a = pts[i] ?? b,
      n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4);
    return Array.from({ length: n + 1 }, (_, k): Pt => [
      a[0] + ((b[0] - a[0]) * k) / n,
      a[1] + ((b[1] - a[1]) * k) / n,
    ]);
  });
/** The least distance between two sets of points. */
const gap = (a: readonly Pt[], b: readonly Pt[]): number =>
  Math.min(...a.map((p) => Math.min(...b.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))));
const inside = ([x, y]: Pt, r: RectLike): boolean => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
const joins = (pts: readonly Pt[], a: RectLike, b: RectLike): boolean =>
  inside(must(pts[0], 'a start'), a) && inside(must(pts.at(-1), 'an end'), b);

/** What a run's end is under: a part's number, 'edge' for the fingers, or nothing. */
const under = (p: Pt | undefined): string => {
  const all = [...PARTS, FINGERS],
    k = p ? all.findIndex((r) => inside(p, r)) : -1;
  return ['none', '0', '1', '2', '3', 'edge'][k + 1] ?? 'none';
};
/** How far a stretch is from the nearest of 0, 45 and 90 degrees. */
const skew = (a: Pt, b: Pt): number => {
  const dx = Math.abs(b[0] - a[0]),
    dy = Math.abs(b[1] - a[1]);
  return Math.min(dx, dy, Math.abs(dx - dy));
};
const onBoard = (p: Pt): boolean => inside(p, BOARD) && !PARTS.some((r) => inside(p, r));
const isGround = (v: { gnd?: boolean }): boolean => v.gnd === true;

describe('the copper of a board that brings no netlist', () => {
  const cu = partsCopper(input),
    runs = cu.traces.map((t) => ({ w: t.w, at: points(t.pts) })),
    ground = cu.vias.filter((v) => isGround(v)).map((v): Pt => [v.x, v.y]);

  it('joins the parts by buses and gives the rest short runs to vias', () => {
    const ways = cu.traces.map(({ pts }) => `${under(pts[0])} to ${under(pts.at(-1))}`);
    expect(ways.filter((w) => /^\d to \d$/u.test(w)).length).toBeGreaterThan(10);
    expect(ways.filter((w) => w.endsWith('none')).length).toBeGreaterThan(10);
    expect(ways.filter((w) => w.startsWith('none'))).toStrictEqual([]);
  });

  it('keeps every run clear of the others and of the ground vias', () => {
    const close = runs.flatMap((a, i) => runs.slice(i + 1).filter((b) => gap(a.at, b.at) < (a.w + b.w) / 2 + 4));
    expect(close).toStrictEqual([]);
    expect(runs.filter((r) => gap(r.at, ground) < cu.via + r.w / 2)).toStrictEqual([]);
  });

  it('runs at 0, 45 and 90 degrees', () => {
    const off = cu.traces.flatMap(({ pts }) => pts.slice(1).map((b, i) => skew(must(pts[i], 'a point'), b)));
    expect(Math.max(...off)).toBeLessThan(1e-6);
  });

  it('stitches the pour to the ground plane, off the parts and inside the board, and is the same every time', () => {
    expect(ground.length).toBeGreaterThan(40);
    expect(ground.every((p) => onBoard(p))).toBe(true);
    expect(partsCopper(input)).toStrictEqual(cu);
  });

  it('takes a bus round one corner between two linked parts that do not face each other, whichever side it leaves by', () => {
    const board = { x: 0, y: 0, w: 1200, h: 800 },
      from = { x: 500, y: 100, w: 200, h: 200 },
      ends = [
        { x: 900, y: 500, w: 200, h: 200 },
        { x: 100, y: 500, w: 200, h: 200 },
      ];
    const linked = ends.map((to) => {
      const { traces } = partsCopper({ board, parts: [from, to], links: [[from, to]], seed: 1 });
      return traces.filter(({ pts }) => joins(pts, from, to));
    });
    expect(linked.map((l) => l.length)).toStrictEqual([8, 8]);
    const near = linked.flatMap((l) =>
      l.flatMap((a, i) => l.slice(i + 1).filter((b) => gap(points(a.pts), points(b.pts)) < a.w + 4)),
    );
    expect(near).toStrictEqual([]);
  });

  it("keeps a routed board's own runs, and adds to them", () => {
    const own = [
        {
          pts: [
            [100, 40],
            [1700, 40],
          ] as const,
          w: 30,
        },
      ],
      more = partsCopper({ ...input, runs: own });
    expect(more.traces[0]).toStrictEqual(own[0]);
    const plane = { x: 100, y: 40 - 15 - 5, w: 1600, h: 40 };
    expect(more.vias.filter((v) => inside([v.x, v.y], plane))).toStrictEqual([]);
  });
});
