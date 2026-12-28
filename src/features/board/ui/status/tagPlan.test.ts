import { describe, expect, it } from 'vitest';
import { overlaps } from '@/core/ui/place';
import { planKey, planTags } from './tagPlan';
import type * as plans from './tagPlan';

const sizes = { full: { w: 230, h: 54 }, short: { w: 135, h: 50 }, joined: { w: 187, h: 50 } };
const room = { free: { x: 8, y: 70, w: 1584, h: 740 }, gap: 12, sizes, taken: [] };

/** A case 100 wide and 200 high with its left top corner there. */
const pc = (id: number, x: number, shelf = 'd'): plans.Tagged => ({ id, shelf, at: { x, y: 400, w: 100, h: 200 } });
const keyAt = (x: number): string => planKey(planTags([pc(1, x)], room));

const forms = (p: plans.TagPlan) => p.tags.map((t) => [t.form, t.ids]);
const boxes = (p: plans.TagPlan) => p.tags.map((t) => ({ x: t.x, y: t.y, ...sizes[t.form] }));
const pairs = (p: plans.TagPlan) =>
  boxes(p).flatMap((a, i) =>
    boxes(p)
      .slice(i + 1)
      .map((b) => [a, b] as const),
  );

describe('the tags of the machines out of focus', () => {
  it('stand over the machines that are in the picture, with all that they say', () => {
    const p = planTags([pc(1, 300), pc(2, 900)], room);
    expect(forms(p)).toStrictEqual([
      ['full', [1]],
      ['full', [2]],
    ]);
    expect(p.tags[0]).toMatchObject({ x: 235, y: 334 });
    expect(p.away).toStrictEqual([]);
  });

  it('are not there for a machine behind the eye, past the edge, or with only a corner in the picture', () => {
    const p = planTags([{ id: 1, shelf: 'd', at: null }, pc(2, 1700), pc(3, 1570), pc(4, 300)], room);
    expect(forms(p)).toStrictEqual([['full', [4]]]);
    expect(p.away).toStrictEqual([1, 2, 3]);
  });

  it('shrink to the name and the state when they do not fit, all those of the shelf', () => {
    const p = planTags([pc(1, 300), pc(2, 450), pc(3, 900), pc(4, 1300, 'e')], room);
    expect(forms(p)).toStrictEqual([
      ['short', [1]],
      ['short', [2]],
      ['short', [3]],
      ['full', [4]],
    ]);
  });

  it('join into one for the shelf when the short ones do not fit, over all of its machines', () => {
    const p = planTags([pc(1, 300), pc(2, 410), pc(3, 520), pc(4, 1200, 'e')], room);
    expect(forms(p)).toStrictEqual([
      ['joined', [1, 2, 3]],
      ['full', [4]],
    ]);
    expect(p.tags[0]?.x).toBe(366.5);
  });

  it('join over two shelves when they still touch', () => {
    const p = planTags([pc(1, 300, 'a'), pc(2, 310, 'b')], room);
    expect(forms(p)).toStrictEqual([['joined', [1, 2]]]);
  });

  it('go beside a thing that is taken, or into the count when there is no place', () => {
    const tag = { x: 220, y: 330, w: 200, h: 68 },
      beside = planTags([pc(1, 300)], { ...room, taken: [tag] });
    expect(beside.tags).toHaveLength(1);
    expect(boxes(beside).filter((b) => overlaps(b, tag))).toStrictEqual([]);
    const full = planTags([pc(1, 300)], { ...room, taken: [room.free] });
    expect(full).toStrictEqual({ tags: [], away: [1] });
  });

  it('of a rack or the laptop join nothing, and keep clear of the monitor', () => {
    const things: plans.Tagged[] = [
        { ...pc(1, 300), id: 'rack.half', shelf: 'rack.half' },
        { ...pc(1, 310), id: 'laptop', shelf: 'laptop', small: true },
      ],
      p = planTags(things, room);
    expect(p.tags.map((t) => t.ids)).toStrictEqual([['rack.half'], ['laptop']]);
    expect(pairs(p).filter(([a, b]) => overlaps(a, b))).toStrictEqual([]);
    const monitor = { x: 380, y: 300, w: 300, h: 200 },
      beside = planTags(things.slice(1), { ...room, monitor });
    expect(beside.tags).toHaveLength(1);
    expect(boxes(beside).filter((b) => overlaps(b, monitor))).toStrictEqual([]);
  });

  it('never lie on each other, for any row of machines', () => {
    const shelves = ['c', 'c', 'c', 'd', 'd'],
      all = [40, 90, 130, 170, 240].map((step) =>
        planTags(
          shelves.map((shelf, i) => pc(i, 100 + i * step, shelf)),
          room,
        ),
      );
    expect(all.flatMap((p) => pairs(p)).filter(([a, b]) => overlaps(a, b))).toStrictEqual([]);
    expect(all.map((p) => p.tags.flatMap((t) => t.ids).length + p.away.length)).toStrictEqual([5, 5, 5, 5, 5]);
  });

  it('are drawn again only for another set, not for another place', () => {
    expect(keyAt(300)).toBe(keyAt(500));
    expect(keyAt(300)).not.toBe(keyAt(3000));
  });
});
