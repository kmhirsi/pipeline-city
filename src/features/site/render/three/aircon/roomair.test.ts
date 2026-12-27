import { describe, expect, it } from 'vitest';
import { RACK_PLACE } from '@/features/room/render/three/backwall/plan';
import { CEIL_Y, EAST_X, FLOOR_Y, FRONT_Z, WEST_X } from '@/features/room/render/three/roomplan';
import { RoomAir } from './roomair';
import { wayOf } from './roomways';

const SPOT = { x: 34_000, half: 8000, y0: 17_900, y1: 23_500 };

/** How far a point is out of the room or in the rack (0: it is neither). */
function wrong(at: Float32Array, full: boolean): number {
  const [x = 0, y = 0, z = 0] = at,
    out = Math.max(WEST_X - x, x - EAST_X, -FLOOR_Y - y, y + CEIL_Y, z - FRONT_Z, 0),
    { x: rx, z: rz, half, d, h } = RACK_PLACE,
    inRack = Math.min(half - Math.abs(x - rx), z - (rz - d + 1500), rz - 200 - z, h - FLOOR_Y - 1500 - y);
  return Math.max(out, full ? inRack : 0);
}

describe('the air of the room in the overlay', () => {
  it.each([
    ['cold', true],
    ['cold', false],
    ['warm', true],
    ['warm', false],
  ] as const)('%s, full rack %s: stays in the room and out of the rack, and fades at its ends', (kind, full) => {
    const air = new RoomAir(kind, (lane) => wayOf(kind, { spot: SPOT, full }, lane));
    for (let t = 0; t < 40; t++) {
      air.step(0.2, { level: 1, from: 12, to: 24 });
    }
    let worst = 0;
    for (let i = 0; i < air.P.length; i += 3) {
      worst = Math.max(worst, wrong(air.P.subarray(i, i + 3), full));
    }
    expect(worst).toBe(0);
    expect(Math.min(...air.A)).toBeLessThan(0.5);
  });

  it('stands still and does not show while the unit blows nothing', () => {
    const air = new RoomAir('cold', (lane) => wayOf('cold', { spot: SPOT, full: true }, lane));
    air.step(0.1, { level: 0, from: 25, to: 25 });
    expect(Math.max(...air.A)).toBe(0);
  });
});
