// What stands in the city only for the sun (`casters.ts`), and whom a sweep's pieces are drawn for.
import { assert, describe, expect, it } from 'vitest';
import { Frustum, Matrix4, OrthographicCamera } from 'three';
import { Casters, casterMesh } from './casters';
import { Sweep, ballOf } from './sweep';

/** A triangle at `x`, one metre wide. */
const triangle = (x: number): Float32Array => new Float32Array([x, 0, -10, x + 1, 0, -10, x, 1, -10]);

/** A box of view 4 m wide round `x`. */
function boxAt(x: number): Frustum {
  const cam = new OrthographicCamera(-2, 2, 2, -2, 1, 50);
  cam.position.x = x;
  cam.updateMatrixWorld();
  return new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
  );
}

/** Three casters, 100 m apart. */
function three() {
  const casters = new Casters();
  for (const x of [0, 100, 200]) {
    casters.add(triangle(x), 0, 3);
  }
  const ring = casters.ring();
  assert(ring);
  return casterMesh(ring);
}

describe('the casters', () => {
  it('are none when nothing hidden casts a shadow', () => {
    expect(new Casters().ring()).toBeNull();
  });
  it('cast a shadow, write no pixel, and are out of the scene until the sun draws', () => {
    const { mesh, sweep } = three();
    expect(mesh.castShadow).toBe(true);
    expect(mesh.material).toMatchObject({ colorWrite: false, depthWrite: false });
    expect(mesh.visible).toBe(false);
    sweep.cut(boxAt(0));
    expect(mesh.visible).toBe(false);
  });
  it("are cut to the sun's box on its draw, whatever the eye sees", () => {
    const { mesh, sweep } = three();
    sweep.cut(boxAt(0), boxAt(100));
    expect(mesh.visible).toBe(true);
    expect(mesh.geometry.drawRange).toStrictEqual({ start: 3, count: 3 });
    sweep.cut(boxAt(0));
    expect(mesh.visible).toBe(false);
  });
  it("leave the eye's own pieces to the eye: the sun's box adds none to them", () => {
    const { mesh } = three(),
      balls = [0, 100].map((x) => ballOf(triangle(x), 0, 3)),
      sweep = new Sweep(balls, [{ mesh, at: [0, 3, 6] }], 'eye');
    sweep.cut(boxAt(0), boxAt(100));
    expect(mesh.geometry.drawRange).toStrictEqual({ start: 0, count: 3 });
  });
});
