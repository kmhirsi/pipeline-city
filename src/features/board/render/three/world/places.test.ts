// The places of the PCs: each case stands with its foot and its back corner where `spots.ts` has it, whatever its size, turned as its wall.
import { afterEach, describe, expect, it } from 'vitest';
import { NO_MACHINES, machinesView } from '@/app/machinesView';
import { outOf } from '@/core/render/three/stand';
import type { V3 } from '@/core/render/three/rope';
import { BENCH, CASE_D, CASE_Z, PC2_SPOT } from '@/features/room/render/three/roomplan';
import { BAYS, SHELF, pcSpot } from '@/features/room/render/three/spots';
import { CASE, DESK_Y, setLayoutTier } from '../../layout/layout';
import { DESK_PC, placeId, spotAt } from './places';

afterEach(() => {
  setLayoutTier(0, 0);
  machinesView.value = NO_MACHINES;
});

const DESK = { tier: 1, caseTier: 1 };
/** The case's foot at the back, on the side of its ports (the machine's own points). */
const corner = (): V3 => [CASE.x, -DESK_Y, CASE_Z];

describe('the place of a PC', () => {
  it('is the layout itself on the desk', () => {
    expect(spotAt('desk', null)).toStrictEqual({ id: 'desk', at: { x: 0, y: 0, z: 0, turn: 0 } });
  });

  it('is what the game says, or the desk and the bench before it says anything', () => {
    expect([DESK_PC, 2].map((id) => placeId(id))).toStrictEqual(['desk', 'bench']);
  });

  it.each([0, 1, 2, 3])('has the case of tier %i on the bench, in its free space', (tier) => {
    setLayoutTier(tier, tier);
    const { x, y, z } = spotAt('bench', null).at;
    expect(CASE.x + x).toBe(PC2_SPOT.x0);
    expect(DESK_Y - y).toBe(BENCH.top);
    expect(CASE_Z + z).toBe(PC2_SPOT.z0);
    expect(CASE.x + CASE.w + x).toBeLessThanOrEqual(PC2_SPOT.x1);
    expect(CASE.h).toBeLessThanOrEqual(BENCH.top - PC2_SPOT.top);
    expect(CASE_Z + CASE_D + z).toBeLessThanOrEqual(PC2_SPOT.z1);
  });

  it.each([0, 1, 2, 3])('has the case of tier %i on a board, inside the shelf', (tier) => {
    setLayoutTier(tier, tier);
    const { at } = spotAt('b-mid', null),
      foot = outOf(at, corner()),
      far = outOf(at, [CASE.x + CASE.w, -DESK_Y, CASE_Z + CASE_D]);
    expect(foot[1]).toBeCloseTo(BAYS.b.at.y + SHELF.tops[1], 3);
    // (it looks to the glass, its ports on the left of who stands before it)
    expect(foot[0]).toBeGreaterThan(far[0]);
    expect(BAYS.b.at.z - far[2]).toBeLessThan(SHELF.z1);
    expect(BAYS.b.at.x - far[0]).toBeLessThan(SHELF.w / 2 - SHELF.post);
  });

  it('has the one under the desk where the desk of the PC on it ends, whatever its own case', () => {
    setLayoutTier(0, 0);
    const [small] = outOf(spotAt('under', DESK).at, corner());
    setLayoutTier(1, 1);
    expect(outOf(spotAt('under', DESK).at, corner())[0]).toBeCloseTo(small, 3);
    expect(pcSpot('under', { x1: 8580 })?.x).toBeCloseTo(small, 3);
  });
});
