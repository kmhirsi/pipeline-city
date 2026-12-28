// The room that a thing takes at each place, and the place that a ray of the pointer meets first.
import { describe, expect, it } from 'vitest';
import { choicesFor } from '@/app/placeChoices';
import type * as choices from '@/app/placeChoices';
import { outOf } from '@/core/render/three/stand';
import type { V3 } from '@/core/render/three/rope';
import { must } from '@/core/sim/must';
import { boxFor, boxHit, eyeIn, topOf } from './placeboxes';
import type * as boxTypes from './placeboxes';
import { nextSide } from './sideview';

const DESK = { geo: { x1: 40_000 }, tiers: null };
const PC: choices.InHand['what'] = { kind: 'pc', caseTier: 0 };
const FULL: choices.InHand['what'] = { kind: 'full' };
const told = (what: choices.InHand['what']) =>
  choicesFor({ thing: { machine: 2 }, what, name: 'it', from: null }, { machines: [], site: undefined });
const boxesOf = (what: choices.InHand['what']): boxTypes.PlaceBox[] =>
  told(what).flatMap((c) => boxFor(what, c, DESK) ?? []);

/** A ray from the middle of the room (over the desk's chair) at the middle of a box. */
const EYE: V3 = [0, 5000, 30_000];
function rayAt({ at, lo, hi }: boxTypes.PlaceBox): V3 {
  const [x, y, z] = outOf(at, [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]);
  return [x - EYE[0], y - EYE[1], z - EYE[2]];
}

describe('the boxes of the places', () => {
  it('there is one for a PC at each place of a PC, and the pointer meets it', () => {
    const all = boxesOf(PC),
      hits = all.map((b) => boxHit(all, EYE, rayAt(b)));
    expect(all).toHaveLength(told(PC).filter((c) => c.suits).length);
    expect(hits).toStrictEqual(all.map((b) => b.id));
  });

  it('a full rack has the whole bay, and hears at the bench that it does not go there', () => {
    const all = boxesOf(FULL),
      ids = all.map((b) => b.id);
    expect(ids).toStrictEqual(expect.arrayContaining(['a', 'b', 'c', 'bench']));
    const bay = all.filter((b) => b.id === 'b');
    expect(bay.map((b) => b.hi[1] > 30_000)).toStrictEqual([true]);
  });

  it('a ray that goes by meets none', () => {
    expect(boxHit(boxesOf(PC), EYE, [0, 1, 0])).toBeNull();
  });

  it('the name stands over the box', () => {
    const bench = must(
      boxesOf(PC).find((b) => b.id === 'bench'),
      'the bench',
    );
    expect(topOf(bench)[1]).toBeGreaterThan(outOf(bench.at, bench.lo)[1]);
  });

  it('a place right before the eye gives no light', () => {
    const [box] = boxesOf(FULL);
    expect(eyeIn(must(box, 'a bay'), EYE)).toBe(false);
    expect(boxesOf(FULL).some((b) => eyeIn(b, outOf(b.at, [0, 5000, 17_000])))).toBe(true);
  });
});

describe('the edge of the screen turns the eye to the next wall', () => {
  it('round the room, by the walls that have a place for the thing', () => {
    expect([nextSide('desk', 1, told(PC)), nextSide('desk', -1, told(PC))]).toStrictEqual(['west', 'back']);
    expect(nextSide('back', 1, told(PC))).toBe('desk');
    expect(nextSide('back', 1, told(FULL))).toBe('back');
  });
});
