// The way of the cords to a PC at a wall: in the trunk, up the duct of its bay and out through a gland, and no more of the trunk than the PCs need.
import { describe, expect, it } from 'vitest';
import type { Solid, V3 } from '@/core/render/three/rope';
import type { PlaceId } from '@/worker/game/site/places';
import { cordWay, ducts, glands, skirtTrunk } from './skirtruns';

const DESK = { x1: 25_000 };
const PLACES: PlaceId[] = ['a-low', 'b-high', 'c-mid', 'd-low', 'e-mid', 'w-high'];
const CORDS = ['video', 'lan', 'pcmains'] as const;

const has = ({ min, max }: Solid, p: Readonly<V3>): boolean =>
  min.every((least, i) => least - 1 <= (p[i] ?? Number.NaN) && (p[i] ?? Number.NaN) <= (max[i] ?? Number.NaN) + 1);

describe('the cords of the PCs at the walls', () => {
  it.each(PLACES)('stay in the trunk and the duct to %s, and come out through a gland', (place) => {
    const inside = [...skirtTrunk({ pcs: [place], halves: [] }, DESK), ...ducts([place])],
      out = glands([place]);
    for (const id of CORDS) {
      const { at, way } = cordWay(place, id, 0),
        // (its first point is in the column's raceway)
        loose = way.slice(1).filter((p) => !inside.some((s) => has(s, p)));
      expect(loose).toStrictEqual([]);
      expect(out.filter((s) => has(s, at))).toHaveLength(1);
    }
  });

  it('need no trunk and no duct when every PC is on the desk or the bench', () => {
    expect([skirtTrunk({ pcs: [], halves: [] }, DESK), ducts([]), glands([])]).toStrictEqual([[], [], []]);
  });

  it('go no further along the glass than a PC under the desk', () => {
    const [part, ...more] = skirtTrunk({ pcs: ['under'], halves: [] }, DESK);
    expect(more).toStrictEqual([]);
    expect(part?.max[0]).toBeLessThan(DESK.x1);
  });
});
