// The side panel of the PC on the bench: it opens clear of the back of the desk's chair.
import { Vector3 } from 'three';
import { afterAll, expect, test } from 'vitest';
import { isMesh } from '@/core/render/three/nodes';
import { deskChair } from '@/features/room/render/three/chair3d';
import { CASE_FRONT, CHAIR_AT, DESK_D } from '@/features/room/render/three/roomplan';
import { CASE, MONITOR, setLayoutTier } from '../../layout/layout';
import { BENCH_SWING, OVER, SWING } from '../casedoor';
import { quietCanvas } from '../testutil';
import { spotAt } from '../world/places';

quietCanvas();
afterAll(() => {
  setLayoutTier(0, 0);
});

/** The chair's points (world) as the room stands it. */
function chairPoints(): Vector3[] {
  const chair = deskChair([MONITOR.x + MONITOR.w / 2 + CHAIR_AT.dx, DESK_D + CHAIR_AT.out], CHAIR_AT.turn),
    out: Vector3[] = [];
  chair.updateMatrixWorld(true);
  chair.traverse((o) => {
    if (isMesh(o)) {
      const at = o.geometry.getAttribute('position');
      for (let i = 0; i < at.count; i++) {
        out.push(new Vector3().fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld));
      }
    }
  });
  return out;
}

/** The angles from shut at which the panel's plane meets the chair, where its edge can reach. */
function meets(): number[] {
  const { at } = spotAt('bench', null),
    hinge = { x: CASE.x + CASE.w + at.x, z: CASE_FRONT + at.z },
    [low, high] = [-CASE.y - CASE.h + at.y, -CASE.y + at.y];
  return chairPoints()
    .filter((p) => p.y > low && p.y < high && Math.hypot(p.x - hinge.x, p.z - hinge.z) < CASE.w)
    .map((p) => Math.atan2(p.z - hinge.z, hinge.x - p.x));
}

test.each([0, 1, 2, 3])('the open panel stays off the chair (tier %i)', (tier) => {
  setLayoutTier(tier, tier);
  expect(Math.min(Math.PI, ...meets())).toBeGreaterThan(SWING * BENCH_SWING * (1 + OVER) + 0.03);
});
