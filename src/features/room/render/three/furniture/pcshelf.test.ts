// The shelf for PCs in each bay: it stands on the floor at its wall, holds the largest case on each board, and leaves the wall's trunk its way.
import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { TRUNK } from '@/features/board/render/three/benchruns';
import { quietCanvas } from '@/features/board/render/three/testutil';
import { CEIL_Y, EAST_X, FLOOR_Y, FRONT_Z, WEST_X } from '../roomplan';
import { BAYS, SHELF } from '../spots';
import { pcShelf } from './pcshelf';

quietCanvas();

const FREE = { x: EAST_X - TRUNK.depth, z: FRONT_Z - TRUNK.depth };
/** How many boards and bars the shelf of bay A has. */
const count = (foot: boolean): number => pcShelf(BAYS.a, foot).children.length;

describe('the shelf for PCs', () => {
  it.each(Object.entries(BAYS))('stands in bay %s within the room, off its wall by the trunk', (_, bay) => {
    const b = new Box3().setFromObject(pcShelf(bay));
    expect(b.min.y).toBeCloseTo(-FLOOR_Y, 0);
    expect(b.max.y).toBeCloseTo(SHELF.h[bay.boards] - FLOOR_Y, 0);
    expect(b.max.y).toBeLessThan(-CEIL_Y);
    expect(b.max.x).toBeLessThanOrEqual(FREE.x);
    expect(b.max.z).toBeLessThanOrEqual(FREE.z);
    expect(b.min.x).toBeGreaterThanOrEqual(WEST_X + TRUNK.depth);
  });

  it('has no foot board where a half rack stands', () => {
    expect(count(false)).toBeLessThan(count(true));
  });
});
