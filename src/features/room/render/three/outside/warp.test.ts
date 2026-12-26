import { Matrix4, PerspectiveCamera, Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { covers, depthOfPlate, warpOf } from './warp';
import type * as warpTypes from './warp';

const FULL = { x0: -1, y0: -1, x1: 1, y1: 1 };

/** A camera at (x, 68, z), turned by `turn` (rad). */
function cam(x: number, turn = 0): PerspectiveCamera {
  const c = new PerspectiveCamera(40, 16 / 9, 2, 20_000);
  c.position.set(x, 68, 0);
  c.rotation.y = turn;
  c.updateMatrixWorld(true);
  return c;
}

const plateOf = (c: PerspectiveCamera): warpTypes.Plate => ({
  clip: new Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse),
  near: c.near,
  far: c.far,
  eye: new Matrix4(),
  frame: '',
  deep: true,
});

/** Where `now` sees `p`, as `warpOf` takes it: its place in the frame, and one over its depth. */
function seen(now: PerspectiveCamera, p: Vector3): Vector4 {
  const ndc = p.clone().project(now),
    depth = -p.clone().applyMatrix4(now.matrixWorldInverse).z;
  return new Vector4(ndc.x, ndc.y, 1, 1 / depth);
}

describe("a finished picture seen from this frame's eye", () => {
  it('finds a point where the picture has it, near or far, after a step and a turn of the eye', () => {
    const old = cam(0),
      now = cam(0.4, 0.05),
      warp = warpOf(plateOf(old), now);
    for (const p of [new Vector3(3, 60, -40), new Vector3(-200, 150, -900), new Vector3(900, 20, -9000)]) {
      const q = seen(now, p).applyMatrix4(warp),
        want = p.clone().project(old);
      expect(q.x / q.w).toBeCloseTo(want.x, 6);
      expect(q.y / q.w).toBeCloseTo(want.y, 6);
    }
  });

  it("gives a point's depth in this frame back from the picture's (the shader's own sum)", () => {
    const old = cam(0),
      now = cam(0.4, 0.05),
      plate = plateOf(old),
      warp = warpOf(plate, now),
      p = new Vector3(3, 60, -40),
      [x, y, z] = depthOfPlate(plate),
      depth = p.clone().project(old).z * 0.5 + 0.5,
      away = x / (y - depth * z);
    expect(away).toBeCloseTo(-p.clone().applyMatrix4(old.matrixWorldInverse).z, 3);
    const s = seen(now, p),
      a = new Vector4(s.x, s.y, 1, 0).applyMatrix4(warp);
    // (the way's last column is what one over the depth adds)
    const b = new Vector4(0, 0, 0, 1).applyMatrix4(warp);
    expect(a.w / (away - b.w)).toBeCloseTo(s.w, 6);
  });

  it('covers the frame it was drawn for, and not one the eye has turned out of it', () => {
    const plate = plateOf(cam(0)),
      same = warpOf(plate, cam(0)),
      turned = warpOf(plate, cam(0, 0.05)),
      behind = warpOf(plate, cam(0, Math.PI));
    expect(covers(same, FULL, 1e-6)).toBe(true);
    expect(covers(turned, FULL, 1e-3)).toBe(false);
    // a part away from its edge is still in it
    expect(covers(turned, { x0: -0.5, y0: -0.5, x1: 0.5, y1: 0.5 }, 1e-3)).toBe(true);
    // behind the picture's eye
    expect(covers(behind, FULL, 1e-3)).toBe(false);
  });
});
