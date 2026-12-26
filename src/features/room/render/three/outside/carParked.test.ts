// The parked cars no eye ever sees: placed for the sun's shadow box alone.
import { assert, describe, expect, it } from 'vitest';
import { BoxGeometry, Frustum, Matrix4, MeshBasicMaterial, OrthographicCamera } from 'three';
import { parkedMeshes, placeParked } from './carParked';
import { parked } from './plan';
import type * as planTypes from './plan';

/** A box of view 4 km wide, from high over the city straight down: it holds every parked car. */
function everything(): Frustum {
  const cam = new OrthographicCamera(-2000, 2000, 2000, -2000, 1, 3000);
  cam.position.y = 1500;
  cam.rotation.x = -Math.PI / 2;
  cam.updateMatrixWorld();
  return new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
  );
}

const ALL = everything(),
  NEVER = (): boolean => false;

/** The parked cars in one model, with the streets west of `x` hidden (null: nothing is). */
function lot(cars: readonly planTypes.Car[], x: number | null) {
  const geo = new BoxGeometry(),
    seen = x === null ? null : { hides: (r: planTypes.Rect) => r.x1 < x, hidesPavement: NEVER },
    [still] = parkedMeshes(cars, { geos: [geo], far: geo, mat: new MeshBasicMaterial(), near: 0, seen });
  assert(still);
  return still;
}

describe('the parked cars no eye sees', () => {
  const cars = parked(),
    xs = cars.map((c) => c.x).toSorted((a, b) => a - b),
    mid = xs[Math.floor(xs.length / 2)] ?? 0;

  it('are left out of a frame of the eye alone', () => {
    const whole = lot(cars, null),
      half = lot(cars, mid);
    placeParked(whole, { seen: ALL, also: undefined, dropped: NEVER });
    placeParked(half, { seen: ALL, also: undefined, dropped: NEVER });
    expect(whole.im.count).toBe(cars.length);
    expect(half.im.count).toBe(half.hidden.filter((h) => !h).length);
    expect(half.im.count).toBeLessThan(0.6 * cars.length);
  });

  it("are all there on a frame that draws the sun's map", () => {
    const half = lot(cars, mid);
    placeParked(half, { seen: ALL, also: ALL, dropped: NEVER });
    expect(half.im.count).toBe(cars.length);
  });
});
