// The way from a thing's own points to the room's and back, for numbers, boxes and the camera.
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { eyeOf } from './camera';
import type * as cameraTypes from './camera';
import type { V3 } from './rope';
import { into, outOf, seenAt, seenFrom, within } from './stand';
import { boxInto, boxOut, nearFrom } from './standview';

type OrbitView = cameraTypes.OrbitView;

const AT = { x: 100, y: -20, z: 700, turn: Math.PI / 2 };
const P: V3 = [3, 4, 5];
const near = (a: readonly number[], b: readonly number[]): number =>
  Math.max(...a.map((v, i) => Math.abs(v - (b[i] ?? Number.NaN))));

test('a quarter turn: what is before the thing is to the room’s east', () => {
  expect(near(outOf(AT, [0, 0, 10]), [110, -20, 700])).toBeLessThan(1e-9);
  expect(near(outOf(AT, [10, 0, 0]), [100, -20, 690])).toBeLessThan(1e-9);
});

test('there and back is the same point, view and box', () => {
  const v: OrbitView = { x: 1, y: 2, z: 3, yaw: 0.2, pitch: 0.1, height: 900, fov: 20 },
    back = seenFrom(seenAt(v, AT), AT),
    box = new Box3(new Vector3(0, 0, 0), new Vector3(1, 2, 3)),
    again = boxInto(AT, boxOut(AT, box.clone()));
  const there = outOf(AT, P);
  expect(near(into(AT, there), P)).toBeLessThan(1e-9);
  expect(near([back.x, back.y, back.z, back.yaw], [1, 2, 3, 0.2])).toBeLessThan(1e-9);
  expect(near(again.max.toArray(), [1, 2, 3])).toBeLessThan(1e-9);
});

test('a thing in the frame of another one stands where both ways lead', () => {
  const own = { x: 5, y: 0, z: 9, turn: 0.4 };
  const once = outOf(within(AT, own), P),
    first = outOf(own, P);
  expect(near(once, outOf(AT, first))).toBeLessThan(1e-9);
});

test('the camera and the eye of a view agree on what the thing sees', () => {
  const v: OrbitView = { x: 40, y: 10, z: 800, yaw: 1.1, pitch: 0.2, height: 500, fov: 30 },
    eye = eyeOf(v),
    own = eyeOf(seenFrom(v, AT)),
    cam = new PerspectiveCamera(),
    seen = new PerspectiveCamera();
  cam.position.set(eye.x, eye.y, eye.z);
  cam.lookAt(v.x, v.y, v.z);
  cam.updateMatrixWorld(true);
  nearFrom(seen, cam, AT);
  expect(near(seen.position.toArray(), [own.x, own.y, own.z])).toBeLessThan(1e-6);
  const [x, y, z] = into(AT, [v.x, v.y, v.z]);
  expect(new Vector3(x, y, z).project(seen).setZ(0).length()).toBeLessThan(1e-9);
});
