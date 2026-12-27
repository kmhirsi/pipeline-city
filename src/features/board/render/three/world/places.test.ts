// The second PC's place: every case stands on the bench, in the space that the room keeps free for it, as the first one stands on the desk.
import { afterEach, describe, expect, it } from 'vitest';
import { BENCH, CASE_D, CASE_Z, PC2_SPOT } from '@/features/room/render/three/roomplan';
import { CASE, DESK_Y, setLayoutTier } from '../../layout/layout';
import { DESK_PC, onBench, placeOf } from './places';

afterEach(() => {
  setLayoutTier(0, 0);
});

describe('the place of a PC', () => {
  it('is the layout itself on the desk', () => {
    expect(placeOf(DESK_PC)).toBeNull();
  });

  it.each([0, 1, 2, 3])('has the case of tier %i on the bench, in its free space', (tier) => {
    setLayoutTier(tier, tier);
    const { x, y, z } = onBench();
    expect(placeOf(2)).toStrictEqual({ x, y, z });
    expect(CASE.x + x).toBe(PC2_SPOT.x0);
    expect(DESK_Y - y).toBe(BENCH.top);
    expect(CASE_Z + z).toBe(PC2_SPOT.z0);
    expect(CASE.x + CASE.w + x).toBeLessThanOrEqual(PC2_SPOT.x1);
    expect(CASE.h).toBeLessThanOrEqual(BENCH.top - PC2_SPOT.top);
    expect(CASE_Z + CASE_D + z).toBeLessThanOrEqual(PC2_SPOT.z1);
  });
});
