// The table of the places, and what can stand where (places.ts).
import { describe, expect, it } from 'vitest';
import { canStand, isPlace, placeSpec, PLACES } from './places';
import type * as places from './places';

const MINI: places.Standing = { kind: 'pc', caseTier: 0 };
const FULL_TOWER: places.Standing = { kind: 'pc', caseTier: 3 };
const HALF: places.Standing = { kind: 'half' };
const FULL: places.Standing = { kind: 'full' };
const none: ReadonlySet<places.PlaceId> = new Set();
const taken = (...ids: places.PlaceId[]): ReadonlySet<places.PlaceId> => new Set(ids);
const why = (what: places.Standing, place: places.PlaceId, others = none): string | null => {
  const r = canStand(what, place, others);
  return r.ok ? null : r.reason;
};

/** Puts each of these somewhere, in the order of the table, and gives back how many found a place. */
function fill(things: readonly places.Standing[]): number {
  const used = new Set<places.PlaceId>();
  let n = 0;
  for (const what of things) {
    const at = PLACES.find((p) => canStand(what, p.id, used).ok);
    if (at) {
      used.add(at.id);
      n++;
    }
  }
  return n;
}
const many = (what: places.Standing, n: number): places.Standing[] => Array.from({ length: n }, () => what);

describe('the table of the places', () => {
  it('has each place once, and two places that exclude each other say it both', () => {
    expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length);
    for (const { id, excludes } of PLACES) {
      for (const other of excludes) {
        expect(placeSpec(other)?.excludes, `${other} and ${id}`).toContain(id);
      }
    }
  });

  it('has the circuits that the desk, the half rack and the full rack have always had', () => {
    const ids = ['desk', 'bench', 'under', 'c'] as const;
    expect(ids.map((id) => placeSpec(id)?.circuits)).toStrictEqual([['room'], ['room'], ['room'], ['room', 'rack']]);
  });

  it('holds 19 PCs, or 7 half racks, or 3 full ones', () => {
    expect(fill(many(MINI, 30))).toBe(19);
    expect(fill(many(HALF, 30))).toBe(7);
    expect(fill(many(FULL, 30))).toBe(3);
  });

  it('holds all mixed: 3 full racks, 4 half racks and 6 PCs, of which none finds one more', () => {
    const mixed = [...many(FULL, 3), ...many(HALF, 4), ...many(FULL_TOWER, 6)];
    expect(fill(mixed)).toBe(13);
    expect(fill([...mixed, FULL, HALF, MINI])).toBe(13);
  });

  it('knows its own names only', () => {
    expect([isPlace('b-mid'), isPlace('d-high'), isPlace('d'), isPlace(null)]).toStrictEqual([
      true,
      false,
      false,
      false,
    ]);
  });
});

describe('what can stand at a place', () => {
  it('goes by the kind', () => {
    expect(why(MINI, 'desk')).toBeNull();
    expect(why(HALF, 'a-low')).toBeNull();
    expect(why(FULL, 'c')).toBeNull();
    expect(why(FULL, 'under')).toBe('Under the desk: it has no space for a full rack');
    expect(why(HALF, 'b')).toBe('Bay B: it has no space for a half rack');
    expect(why(HALF, 'b-mid')).toBe('Bay B, middle board: it has no space for a half rack');
    expect(why(MINI, 'b')).toBe('Bay B: it has no space for a PC');
  });

  it('takes a small tower only under the desk', () => {
    expect(why({ kind: 'pc', caseTier: 1 }, 'under')).toBeNull();
    expect(why(FULL_TOWER, 'under')).toBe('Under the desk: a full tower is too high for it');
    expect(why(FULL_TOWER, 'e-mid')).toBeNull();
  });

  it('is one thing at a time, and a bay has a full rack or a shelf', () => {
    expect(why(MINI, 'desk', taken('desk'))).toBe('Desk: something stands there');
    expect(why(MINI, 'desk', taken('bench', 'a'))).toBeNull();
    expect(why(FULL, 'a', taken('a-high'))).toBe('Bay A: its shelf is in use');
    expect(why(MINI, 'a-high', taken('a'))).toBe('Bay A, upper board: a full rack fills the bay');
    expect(why(FULL, 'a', taken('b-high', 'c'))).toBeNull();
  });
});
