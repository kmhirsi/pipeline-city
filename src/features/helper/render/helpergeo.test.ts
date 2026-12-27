// The modules of the helper slot, as laid out: every chip on its board and clear of the others, of the posts and of the plug; the copper where the packets run;
// every part the pointer finds has words.
import { describe, expect, it } from 'vitest';
import type { Rect } from '@/features/cpu/render/core/cpuplan';
import { helperRect } from '@/features/board/render/layout/extraGeo';
import { helperPosts } from '@/features/board/render/layout/pins';
import { must } from '@/core/render/must';
import { describeHelperId, isHelperId } from '../ui/helperdesc';
import { LANE_PITCH, LEG, helperGeo, laneOf, lidRect } from './helpergeo';
import { helperParts } from './helperparts';
import { DATA_DIE, FPU_PLAN, TAG_PLAN, dataGeom } from './helperplans';

const r = must(helperRect(1), 'the slot of a Basic board');
const or = <T>(value: T | undefined, fallback: T): T => value ?? fallback;
const inside = (a: Rect, b: Rect): boolean =>
  a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const meet = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const grown = (b: Rect, e: number): Rect => ({ x: b.x - e, y: b.y - e, w: b.w + 2 * e, h: b.h + 2 * e });

/** A chip with its legs and their pads: a memory chip's stand out north and south only. */
const REACH = LEG + 8,
  thin = (b: Rect): Rect => ({ x: b.x, y: b.y - REACH, w: b.w, h: b.h + 2 * REACH }),
  square = (b: Rect): Rect => grown(b, REACH);

describe.each([
  ['cache', thin],
  ['fpu', square],
] as const)('the %s module', (kind, withLegs) => {
  const geo = helperGeo(kind, r);
  const whole = geo.chips.map(({ body }) => withLegs(body));

  it('holds every chip and its legs, none on another', () => {
    expect(whole.every((b) => inside(b, r))).toBe(true);
    const pairs = whole.flatMap((a, i) => whole.slice(i + 1).map((b) => meet(a, b)));
    expect(pairs).not.toContain(true);
  });

  it('keeps clear of the tips of the two posts, which its holes sit over', () => {
    expect(geo.holes).toStrictEqual(helperPosts(r));
    const tips = geo.holes.map(([x, y]) => grown({ x, y, w: 0, h: 0 }, 18));
    expect(tips.some((t) => whole.some((b) => meet(t, b)))).toBe(false);
  });

  it('lays each die on its chip', () => {
    expect(geo.chips.every(({ body, die }) => inside(die, body))).toBe(true);
  });

  it('runs its copper on the board, each lane a pitch from the next', () => {
    for (const { lanes, top, under } of geo.nets) {
      const ends = [...top, ...or(under, [])].map(([x, y]) => ({ x, y, w: 0, h: 0 }));
      expect(ends.every((p) => inside(p, r))).toBe(true);
      const [first] = laneOf({ lanes, pts: top }, 0),
        [last] = laneOf({ lanes, pts: top }, lanes - 1);
      const [a, b] = [must(first, 'lane'), must(last, 'lane')];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo((lanes - 1) * LANE_PITCH, 5);
    }
  });

  it('has words for every part the pointer finds', () => {
    const ids = helperParts(geo).map((p) => `helper0.${p.id}`);
    expect(ids.filter((id) => !isHelperId(id))).toStrictEqual([]);
    expect(ids.map((id) => describeHelperId(id))).not.toContain(null);
    const dies = geo.chips.map((c) => grown(c.die, 0.01)),
      onDie = (p: { rect: Rect }): boolean => dies.some((d) => inside(p.rect, d));
    expect(helperParts(geo).every((p) => onDie(p))).toBe(true);
  });
});

describe('the dies of the modules', () => {
  it('gives the coprocessor a lid that covers its die, and the cache none', () => {
    const fpu = helperGeo('fpu', r);
    const { die } = must(fpu.chips[0], 'chip'),
      lid = must(lidRect(fpu), 'lid');
    expect(inside(die, lid)).toBe(true);
    expect(lidRect(helperGeo('cache', r))).toBeNull();
  });

  it('keeps every block on its die, none on another', () => {
    for (const { die, blocks } of [TAG_PLAN, FPU_PLAN]) {
      expect(blocks.every((b) => inside(b.rect, die))).toBe(true);
      const pairs = blocks.flatMap((a, i) => blocks.slice(i + 1).map((b) => meet(a.rect, b.rect)));
      expect(pairs).not.toContain(true);
    }
  });

  it('has a cell for each line of a data chip', () => {
    const { cell } = dataGeom(512),
      die = { x: 0, y: 0, ...DATA_DIE };
    const cells = Array.from({ length: 512 }, (_, k) => cell(k));
    expect(cells.every((c) => inside(c, die))).toBe(true);
    expect(new Set(cells.map((c) => `${c.x}:${c.y}`)).size).toBe(512);
  });
});
