// The angle of a flight under the desk (flyWindow.ts `lowAngle`): the eye stays in the room, so the target stays in the middle of the frame.
import { describe, expect, it } from 'vitest';
import { clampView, eyeOf } from '@/core/render/three/camera';
import { keepInside } from '@/core/render/three/sight';
import { setLayoutTier } from '@/features/board/render/layout/layout';
import { roomGeo } from '@/features/room/render/shell/room';
import { eyeBlocks, eyeRoom, FLOOR_Y } from '@/features/room/render/three/roomplan';
import { beforePack, floorHeight, lowAngle } from './flyWindow';

describe('floorHeight', () => {
  // `keepInside` holds the target at the eye's lowest place: the floor must still be over the HUD at the bottom
  it.each([
    [0, 0],
    [60, 90],
    [60, 300],
  ])('opens the window until the floor clears a HUD of %i px over and %i px under', (top, bottom) => {
    const screen = 900,
      px = floorHeight(-FLOOR_Y, { screen, top, bottom }) / (screen - top - bottom);
    expect((eyeRoom().y0 + FLOOR_Y) / px).toBeLessThanOrEqual(screen / 2 - bottom + 1e-6);
  });

  it('asks nothing for a target over the lowest place of the eye', () => {
    expect(floorHeight(eyeRoom().y0 + 10, { screen: 900, top: 0, bottom: 0 })).toBeLessThan(0);
  });
});

describe('beforePack', () => {
  // the mains plugs on the floor and their socket, from its west side to the backpack, on each size of desk
  const HEIGHT = 9000,
    y = eyeRoom().y0;
  it.each([0, 1, 2, 3].flatMap((tier) => [-5000, -4000, -3200, -2000].map((x) => [tier, x] as const)))(
    'leaves the eye its way back (tier %i, a thing at %i)',
    (tier, x) => {
      setLayoutTier(tier, tier);
      const geo = roomGeo(),
        view = { ...lowAngle(y, HEIGHT), x: beforePack(x, geo), y, z: 3070, height: HEIGHT },
        shown = keepInside(view, eyeRoom(), { targetZ0: 0, fovBase: 40, blocks: eyeBlocks(geo) });
      setLayoutTier(3, 3);
      expect(shown.height).toBeCloseTo(HEIGHT, 6);
    },
  );
});

describe('lowAngle', () => {
  // a loose plug on the floor with its socket, a plug in its socket, the whole plate with the tutorial's card under it
  it.each([
    [1450, 4640],
    [2800, 2800],
    [2000, 5300],
  ])('holds the eye over its lowest place for a target %i over the floor in a window %i high', (up, height) => {
    const y = up - FLOOR_Y,
      view = { ...lowAngle(y, height), x: 0, y, z: 0, height };
    expect(clampView(view)).toStrictEqual(view);
    expect(eyeOf(view).y).toBeGreaterThanOrEqual(eyeRoom().y0);
    expect(eyeOf(view).x).toBeLessThan(0);
  });

  it('looks only a little down on a target that is high enough', () => {
    expect(lowAngle(6000 - FLOOR_Y, 5000).pitch).toBe(0.05);
  });
});
