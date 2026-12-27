// The helper slot is under no cooler: its module goes in and comes out with the cooler and every fan on (the removal graph has no rule for it, sim/removal.ts).
import { describe, expect, it } from 'vitest';
import { Box3 } from 'three';
import { must } from '@/core/render/must';
import { specsOfKind } from '@/features/board/sim/specs';
import { helperRect } from '../layout/extraGeo';
import { COOLER } from '../layout/layout';
import { coolerFanBox, coolerModel } from './cooler3d';

type Rect = NonNullable<ReturnType<typeof helperRect>>;

const meet = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** What a cooler covers of the board, in the layout's units. */
function shadeOf(visual: string): Rect {
  const { min, max } = new Box3().setFromObject(coolerModel(visual).root);
  return { x: min.x, y: -max.y, w: max.x - min.x, h: max.y - min.y };
}

/** The fans a cooler can carry, seen from the front. */
const fansOf = (visual: string): Rect[] =>
  [0, 1].flatMap((spot) => {
    const b = coolerFanBox(visual, spot);
    return b === null ? [] : [b.r];
  });

describe.each([1, 2])('the helper slot of board %i', (tier) => {
  const slot = must(helperRect(tier), 'the slot');

  it('is clear of every cooler and its fans', () => {
    expect(COOLER.x + COOLER.w / 2).toBe(0);
    const over = specsOfKind('cooler').flatMap(({ id, visual }) =>
      [shadeOf(visual), ...fansOf(visual)].filter((r) => meet(r, slot)).map((r) => `${id} ${JSON.stringify(r)}`),
    );
    expect(over).toStrictEqual([]);
  });
});
