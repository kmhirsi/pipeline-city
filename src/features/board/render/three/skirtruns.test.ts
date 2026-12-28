// The way of the cords to a PC at a wall: in the trunk, up the duct of its bay and out through a gland, and no more of the trunk than the PCs need. A duct goes as far
// up as a PC stands, and past a small switch.
import { describe, expect, it } from 'vitest';
import type { Solid, V3 } from '@/core/render/three/rope';
import { BAYS, SHELF } from '@/features/room/render/three/spots';
import type { PlaceId } from '@/worker/game/site/places';
import { DUCT, cordWay, ducts, glands, skirtTrunk } from './skirtruns';

const DESK = { x1: 25_000 };
const PLACES: PlaceId[] = ['a-low', 'b-high', 'c-mid', 'd-low', 'e-mid', 'w-high'];
const CORDS = ['video', 'lan', 'pcmains'] as const;

const has = ({ min, max }: Solid, p: Readonly<V3>): boolean =>
  min.every((least, i) => least - 1 <= (p[i] ?? Number.NaN) && (p[i] ?? Number.NaN) <= (max[i] ?? Number.NaN) + 1);

describe('the cords of the PCs at the walls', () => {
  it.each(PLACES)('stay in the trunk and the duct to %s, and come out through a gland', (place) => {
    const at = { pcs: [place], halves: [], switches: [] },
      inside = [...skirtTrunk(at, DESK), ...ducts(at)],
      out = glands([place]);
    for (const id of CORDS) {
      const { at: end, way } = cordWay(place, id, 0),
        // (its first point is in the column's raceway)
        loose = way.slice(1).filter((p) => !inside.some((s) => has(s, p)));
      expect(loose).toStrictEqual([]);
      expect(out.filter((s) => has(s, end))).toHaveLength(1);
    }
  });

  it('need no trunk and no duct when every PC is on the desk or the bench', () => {
    const none = { pcs: [], halves: [], switches: [] };
    expect([skirtTrunk(none, DESK), ducts(none), glands([])]).toStrictEqual([[], [], []]);
  });

  it('go no further along the glass than a PC under the desk', () => {
    const [part, ...more] = skirtTrunk({ pcs: ['under'], halves: [] }, DESK);
    expect(more).toStrictEqual([]);
    expect(part?.max[0]).toBeLessThan(DESK.x1);
  });
});

/** How high the duct of the west shelf goes with these small switches in the room. */
const top = (switches: readonly ('w' | 'a')[]): number | undefined => {
  const [duct] = ducts({ pcs: ['w-low', 'w-mid'], switches });
  return duct && duct.max[1] - BAYS.w.at.y;
};

describe('the duct of a shelf', () => {
  it('goes over its highest PC, and as high as its small switch', () => {
    expect(top([])).toBe(SHELF.tops[1] + DUCT.over);
    expect(top(['a'])).toBe(SHELF.tops[1] + DUCT.over);
    expect(top(['w'])).toBe(DUCT.atSwitch);
  });
});
