import { describe, expect, it } from 'vitest';
import { overlaps } from '@/core/ui/place';
import * as places from './badgePlace';

const FREE = { x: 0, y: 0, w: 1000, h: 800 };
const SIZE = 20;
const VIEW = { size: SIZE, free: FREE };
const mark = (id: string, x: number, y: number): places.Mark => ({ id, level: 'warn', rect: { x, y, w: 10, h: 10 } });
const idsOf = (marks: places.Mark[], was?: places.Badge[]) => places.badgesOf(marks, VIEW, was).map((b) => b.ids);
const oneAt = (x: number) => places.badgesOf([mark('a', x, 100)], VIEW);
const boxOf = (b: places.Badge) => ({ x: b.x, y: b.y, w: SIZE, h: SIZE });

describe('where a mark stands', () => {
  it('is over a small socket and in the corner of a large part', () => {
    const small = places.spotOf({ x: 100, y: 100, w: 10, h: 10 }, SIZE, FREE);
    expect(small).toStrictEqual({ x: 105, y: 86 });
    const large = places.spotOf({ x: 100, y: 100, w: 200, h: 300 }, SIZE, FREE);
    expect(large).toStrictEqual({ x: 286, y: 114 });
  });

  it('is on the part of a large part that shows', () => {
    expect(places.spotOf({ x: -500, y: -500, w: 3000, h: 3000 }, SIZE, FREE)).toStrictEqual({ x: 986, y: 14 });
  });

  it('is nowhere for a part out of the free area, or when a panel would cut the mark', () => {
    expect(places.spotOf({ x: 1200, y: 100, w: 10, h: 10 }, SIZE, FREE)).toBeNull();
    expect(places.spotOf({ x: 100, y: 2, w: 10, h: 10 }, SIZE, FREE)).toBeNull();
  });
});

describe('marks that are near', () => {
  it('are one with a count, in the level of the worst, which is also its key', () => {
    const badges = places.badgesOf([mark('fan', 100, 100), { ...mark('cpu', 110, 105), level: 'bad' }], VIEW);
    expect(badges).toMatchObject([{ key: 'cpu', ids: ['cpu', 'fan'], level: 'bad' }]);
  });

  it('never cover each other', () => {
    const marks = Array.from({ length: 60 }, (_, i) => mark(String(i), 100 + ((i * 37) % 300), 100 + ((i * 53) % 200))),
      badges = places.badgesOf(marks, VIEW),
      covered = badges.filter((a, i) => badges.slice(i + 1).some((b) => overlaps(boxOf(a), boxOf(b))));
    expect(covered).toStrictEqual([]);
    expect(badges.flatMap((b) => b.ids)).toHaveLength(60);
  });

  it('part a little later than they joined, so a slow turn does not flicker', () => {
    const together = places.badgesOf([mark('a', 100, 100), mark('b', 110, 100)], VIEW),
      apart = [mark('a', 100, 100), mark('b', 126, 100)];
    expect(idsOf(apart)).toStrictEqual([['a'], ['b']]);
    expect(idsOf(apart, together)).toStrictEqual([['a', 'b']]);
    expect(idsOf([mark('a', 100, 100), mark('b', 140, 100)], together)).toStrictEqual([['a'], ['b']]);
  });

  it('are the same badges when only their places changed', () => {
    expect(places.sameBadges(oneAt(100), oneAt(300))).toBe(true);
    expect(places.sameBadges(oneAt(100), [])).toBe(false);
  });
});
