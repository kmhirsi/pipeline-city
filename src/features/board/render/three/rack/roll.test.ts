/* oxlint-disable import/max-dependencies -- the test puts the rack among the room's things */
// The half rack on its way out from under the desk: room behind it, clear of the chair, of the desk's legs and of the bed. No WebGL.
import { afterAll, describe, expect, it, test } from 'vitest';
import { Box3, Vector3 } from 'three';
import { must } from '@/core/render/must';
import { isMesh } from '@/core/render/three/nodes';
import { deskChair } from '@/features/room/render/three/chair3d';
import { BED, CHAIR_AT, DESK_D, RACK_SPOT, RUG } from '@/features/room/render/three/roomplan';
import { roomGeo } from '@/features/room/render/shell/room';
import { MONITOR, setLayoutTier } from '../../layout/layout';
import { quietCanvas } from '../testutil';
import { HALF_PLAN } from './gear/layout';
import { CHASSIS, RACKS, mm, rackHeight } from './plan';
import { ROLL, WHEELS, farther, rollAt } from './roll';

quietCanvas();
afterAll(() => {
  setLayoutTier(0, 0);
});

/** The chair's points (world) under the rack's top, as the room stands it. */
function chairPoints(): Vector3[] {
  const chair = deskChair([MONITOR.x + MONITOR.w / 2 + CHAIR_AT.dx, DESK_D + CHAIR_AT.out], CHAIR_AT.turn),
    floor = chair.children[0]?.position.y ?? 0,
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
  return out.filter((p) => p.y - floor < mm(rackHeight(RACKS.half.units)) + RUG.h);
}

describe('the half rack rolls out', () => {
  it('has more than 330 mm behind it, and is out from under the desk', () => {
    const behind = RACK_SPOT.z0 + rollAt(1).z;
    expect(behind).toBeGreaterThan(mm(330));
    expect(behind).toBeGreaterThan(DESK_D);
    expect(rollAt(0)).toStrictEqual({ z: 0, y: 0, tilt: 0 });
    expect(rollAt(1).z).toBe(ROLL);
  });

  it('stands with its front wheels on the rug and its rear ones on the floor', () => {
    const { y, z, tilt } = rollAt(1),
      high = (wheel: number): number => y + mm(wheel) * Math.tan(tilt);
    expect(RACK_SPOT.z0 + z + mm(WHEELS.rear)).toBeLessThan(RUG.z0);
    expect(high(WHEELS.rear)).toBeCloseTo(0, 5);
    expect(high(WHEELS.front)).toBeCloseTo(RUG.h, 5);
  });

  it('leaves its sockets on the wall', () => {
    const { a, data } = farther(HALF_PLAN.ways, mm(500));
    expect(a.at[2]).toBeCloseTo(HALF_PLAN.ways.a.at[2] - 500, 5);
    expect(data.via?.[2]?.[2]).toBeCloseTo(must(HALF_PLAN.ways.data.via?.[0], 'its way')[2] - 500, 5);
    expect(farther(HALF_PLAN.ways, 0)).toStrictEqual(HALF_PLAN.ways);
  });
});

test.each([0, 1, 2, 3])(
  'it stays off the chair, the legs and the bed, a server out on its rails too (tier %i)',
  (tier) => {
    setLayoutTier(tier, tier);
    const { desk } = roomGeo(),
      x0 = desk.x1 - RACK_SPOT.in,
      x1 = x0 + RACK_SPOT.w,
      way = new Box3(
        new Vector3(x0, -Infinity, RACK_SPOT.z0),
        new Vector3(x1, Infinity, RACK_SPOT.z0 + ROLL + mm(RACKS.half.d + CHASSIS.short.pull)),
      );
    expect(chairPoints().filter((p) => way.containsPoint(p))).toHaveLength(0);
    // (a leg: 300 round, 700 in from the end)
    expect(x1).toBeLessThan(desk.x1 - 700 - 300);
    expect(x1).toBeLessThan(BED.x);
  },
);
