import { describe, expect, it, test } from 'vitest';
import type * as cameraTypes from '@/core/render/three/camera';
import { CASE_D, CASE_Z } from '@/features/room/render/three/roomplan';
import { CASE } from '../../layout/layout';
import { beforeCase } from './eyebox';
import { spotAt } from './places';
import { twoPcs } from './pcs.testkit';

type OrbitView = cameraTypes.OrbitView;

const spot = spotAt('e-mid', null),
  /** A view of the middle of the case at the wall, from its front and turned to the east wall by `off`. */
  look = (off: number, height: number): OrbitView => {
    const { x, z, turn } = spot.at,
      mid = CASE.x + CASE.w / 2;
    return {
      x: x + mid * Math.cos(turn),
      y: spot.at.y - CASE.y - CASE.h / 2,
      z: z + (CASE_Z + CASE_D / 2) * Math.cos(turn),
      yaw: turn + off,
      pitch: 0,
      height,
      fov: 30,
    };
  },
  /** A room that lets the eye no further than 4000 from its target, when it is turned to the side. */
  room =
    (turn: number) =>
    (v: OrbitView): OrbitView =>
      Math.abs(v.yaw - turn) > 0.2 ? { ...v, height: Math.min(v.height, 1000) } : v;

/** The machine of the kit at the wall. */
function held(): ReturnType<typeof twoPcs>['c']['held'] {
  const { c, one } = twoPcs();
  one.spot = spot;
  return c.held;
}

describe('the eye before a case at a wall', () => {
  it('turns to the front of the case where the room would push the eye into it', () => {
    const v = look(-0.5, 20_000),
      got = beforeCase(held(), v, room(spot.at.turn));
    expect(room(spot.at.turn)(v).height).toBe(1000);
    expect(got.height).toBe(20_000);
    expect(Math.abs(got.yaw - spot.at.turn)).toBeLessThan(0.21);
  });

  it('leaves a view that the room lets be, and one that is meant to be in the case', () => {
    const free = look(0.1, 20_000),
      close = look(-0.5, 500);
    expect(beforeCase(held(), free, room(spot.at.turn))).toStrictEqual(free);
    expect(beforeCase(held(), close, room(spot.at.turn)).yaw).toBe(close.yaw);
  });
});

test('has the eye of the desk as the room keeps it', () => {
  const { c } = twoPcs(),
    v = { ...look(-0.5, 20_000), yaw: -0.5 };
  expect(beforeCase(c.held, v, room(0)).height).toBe(1000);
});
