import { expect, test } from 'vitest';
import { Object3D, Vector4 } from 'three';
import { RACK_PLACE } from '@/features/room/render/three/backwall/plan';
import { FLOOR_Y, FRONT_Z, RACK_SPOT } from '@/features/room/render/three/roomplan';
import { setShade, shadeOf } from './shade';

/** How far in the wall lamp's light a point of the rack at (x, z) is: 0 and less none, 1 and more all. */
function lampIn(rack: { x: number; z: number; turn: number; free: boolean }, at: { x: number; z: number }): number {
  const root = new Object3D(),
    shade = shadeOf({ rail: 800 });
  root.position.set(rack.x, -FLOOR_Y, rack.z);
  root.rotation.y = rack.turn;
  root.updateMatrixWorld(true);
  setShade(shade, root, rack.free);
  return shade.lamp.value.dot(new Vector4(at.x, 0, at.z, 1));
}

test("takes the wall lamp's light at the rear of a rack before the back wall, wherever it stands along it", () => {
  const c = { ...RACK_PLACE, free: true };
  expect(lampIn(c, { x: 0, z: RACK_PLACE.z })).toBeCloseTo(1, 3);
  expect(lampIn(c, { x: 9000, z: RACK_PLACE.z - 4500 })).toBeCloseTo(0, 3);
  expect(lampIn({ ...c, x: -19_500, z: FRONT_Z - 5000 }, { x: 0, z: FRONT_Z - 5000 })).toBeCloseTo(1, 3);
});

test('takes none of it under the desk or by the west wall', () => {
  expect(lampIn({ x: 6000, z: RACK_SPOT.z0, turn: 0, free: false }, { x: 6000, z: RACK_SPOT.z0 })).toBeLessThan(0);
  expect(lampIn({ x: -50_000, z: 33_000, turn: Math.PI / 2, free: true }, { x: -50_000, z: 33_000 })).toBeLessThan(0);
});
