import { afterEach, describe, expect, it } from 'vitest';
import { distanceOf, eyeOf } from '@/core/render/three/camera';
import { keepInside, reach } from '@/core/render/three/sight';
import type * as cameraTypes from '@/core/render/three/camera';
import { CASE, MONITOR, ROUTER_SPOT, WALL_PLATE, setLayoutTier } from '@/features/board/render/layout/layout';
import { SWING } from '@/features/board/render/three/casedoor';
import { roomGeo } from '../shell/room';
import { HEAP } from './room3d/heapslots';
import {
  ALOE_AT,
  BED,
  BENCH,
  CASE_D,
  CHAIR_AT,
  DESK_D,
  DESK_TOP,
  EAST_X,
  FLOOR_LANTERN,
  FLOOR_Y,
  FRONT_Z,
  PC2_SPOT,
  PIER,
  RACK_SPOT,
  WEST_X,
  WINDOW,
  daylight,
  eyeBlocks,
  eyeRoom,
  sunDir,
  wallAround,
} from './roomplan';

const HOLE = { x: 1000, y: 200, w: 1000, h: 400 };

type Vec3 = [number, number, number];

/** Whether a point is inside a box, grown by `pad`. */
const inside = (p: { x: number; y: number; z: number }, b: cameraTypes.Room, pad = 0) =>
  p.x > b.x0 - pad && p.x < b.x1 + pad && p.y > b.y0 - pad && p.y < b.y1 + pad && p.z > b.z0 - pad && p.z < b.z1 + pad;
/** The eye and the near plane's corners (NEAR of the way to the target, the widest screen). */
const points = (v: cameraTypes.OrbitView) => {
  const e = eyeOf(v),
    d = distanceOf(v),
    n = 0.04 * d,
    hh = n * Math.tan((v.fov * Math.PI) / 360),
    hw = hh * 2.4;
  const c = Math.cos(v.pitch),
    dir: Vec3 = [Math.sin(v.yaw) * c, Math.sin(v.pitch), Math.cos(v.yaw) * c],
    right: Vec3 = [Math.cos(v.yaw), 0, -Math.sin(v.yaw)];
  const up: Vec3 = [-Math.sin(v.yaw) * Math.sin(v.pitch), c, -Math.cos(v.yaw) * Math.sin(v.pitch)];
  const at = (a: number, b: number) => ({
    x: e.x - dir[0] * n + right[0] * a + up[0] * b,
    y: e.y - dir[1] * n + up[1] * b,
    z: e.z - dir[2] * n + right[2] * a + up[2] * b,
  });
  return [e, at(-hw, -hh), at(hw, -hh), at(-hw, hh), at(hw, hh)];
};

describe('3D room plan', () => {
  it('builds a wall that covers everything but the hole', () => {
    const area = wallAround({ x0: 0, x1: 4000, y0: 0, y1: 1000 }, HOLE).reduce((a, r) => a + r.w * r.h, 0);
    expect(area).toBe(4000 * 1000 - HOLE.w * HOLE.h);
  });

  it('has sun by day and none at night', () => {
    expect(daylight(12)).toBe(1);
    expect(daylight(2)).toBe(0);
    expect(daylight(23)).toBe(0);
    expect(daylight(7)).toBeGreaterThan(0);
    expect(daylight(7)).toBeLessThan(1);
  });

  it('keeps the sun behind the room through the day (the glass looks north), high at midday and low in the west at dusk', () => {
    for (const h of [9, 12, 14.2, 18]) {
      expect(sunDir(h)[2]).toBeGreaterThan(0);
    }
    for (const h of [6, 20.5]) {
      expect(sunDir(h)[2]).toBeLessThan(0);
    }
    expect(sunDir(13)[1]).toBeGreaterThan(0.6);
    expect(sunDir(20.5)[0]).toBeLessThan(0);
    expect(sunDir(20.5)[1]).toBeLessThan(0.05);
  });

  it('holds the eye inside the walls, the window and the floor', () => {
    const r = eyeRoom();
    expect(r.x0).toBeGreaterThan(WEST_X);
    expect(r.x1).toBeLessThan(EAST_X);
    expect(r.y0).toBeGreaterThan(-FLOOR_Y);
    expect(r.z0).toBeGreaterThan(0);
    expect(r.z1).toBeLessThan(FRONT_Z);
    expect(WINDOW.x).toBeGreaterThan(WEST_X);
  });

  describe('the eye and the furniture', () => {
    const r = eyeRoom(),
      blocks = eyeBlocks(roomGeo());
    const inRoom = (v: cameraTypes.OrbitView) => keepInside(v, r, { targetZ0: -3000, fovBase: 26, blocks });
    /** Every view from a target anywhere in the room but at a piece or in it (that is the next test), at every angle. */
    const views = (height: number): cameraTypes.OrbitView[] => {
      const all: cameraTypes.OrbitView[] = [];
      for (let x = r.x0; x <= r.x1; x += 6000) {
        for (let y = r.y0; y <= r.y1; y += 6000) {
          for (let z = -3000; z <= r.z1; z += 6000) {
            if (!blocks.some((b) => inside({ x, y, z }, b, 150))) {
              all.push(
                ...[-1.1, -0.5, 0, 0.5, 1.1].flatMap((yaw) =>
                  [-0.08, 0.2, 0.6].map((pitch) => ({ x, y, z, yaw, pitch, height, fov: 26 })),
                ),
              );
            }
          }
        }
      }
      return all;
    };
    /** What the near plane meets, unless the wall comes first (then the eye backs out as far as the room lets it). */
    const atWall = (v: cameraTypes.OrbitView): boolean => Math.abs(distanceOf(v) - reach(v, r)) < 1;
    const hitUnlessWall = (v: cameraTypes.OrbitView, at: unknown): unknown => (atWall(v) ? undefined : at);
    // (one test for each eye height: both in one take over 1 s)
    it.each([30_000, 6000])(
      'keeps the eye and its near plane out of every piece, from anywhere in the room, at any angle (height %i)',
      (height) => {
        // (a target at a piece or in it: the next test; one assertion at the end: one for each view is slow)
        const all = views(height),
          hits = all
            .filter((view) => points(inRoom(view)).some((p) => blocks.some((b) => inside(p, b))))
            .map(({ x, y, z, yaw, pitch }) => `view ${[x, y, z, yaw, pitch, height].join(',')}`);
        expect(hits.slice(0, 3)).toStrictEqual([]);
        expect(all.length).toBeGreaterThan(2500);
      },
    );

    it('backs the eye out of a piece the target is in: a close look at the pillows, at the bed', () => {
      const cx = BED.x + BED.w / 2;
      let wall = 0;
      for (const [y, z] of [
        [-(BED.top - 2500), 4000],
        [-(BED.top + 1000), 20_000],
      ] as const) {
        for (const yaw of [-0.6, 0, 0.6]) {
          for (const pitch of [0.05, 0.3, 0.6]) {
            const v = inRoom({ x: cx, y, z, yaw, pitch, height: 1500, fov: 26 }),
              at = points(v).find((p) => blocks.some((b) => inside(p, b)));
            expect(v.height).toBeGreaterThan(1500);
            // (where the wall comes first, the eye backs out as far as the room lets it)
            wall += Number(atWall(v));
            expect(hitUnlessWall(v, at), `view ${[y, z, yaw, pitch].join(',')}`).toBeUndefined();
          }
        }
      }
      expect(wall).toBeLessThanOrEqual(1);
    });

    it('keeps the eye out of the bookcase in the view along the west wall', () => {
      const v = inRoom({ x: -30_000, y: -6000, z: 15_000, yaw: -1, pitch: 0.2, height: 30_000, fov: 26 });
      expect(points(v).some((p) => blocks.some((b) => inside(p, b)))).toBe(false);
    });
  });

  it('sets the glass wall round the desk: the column behind the things on the wall, the bench clear of the desk, the key heap on it', () => {
    const g = roomGeo();
    for (const r of [ROUTER_SPOT, WALL_PLATE]) {
      expect(r.x).toBeGreaterThanOrEqual(PIER.x0);
      expect(r.x + r.w).toBeLessThanOrEqual(PIER.x1);
    }
    expect(PIER.x0).toBeGreaterThan(WINDOW.x);
    expect(PIER.x1).toBeLessThan(WINDOW.x + WINDOW.w);
    expect(BENCH.x0).toBeGreaterThan(WINDOW.x);
    expect(BENCH.x1).toBeLessThan(g.desk.x0);
    // the heap lies on the desk between the monitor's foot and the case, in front of both
    expect(HEAP.x0).toBeGreaterThan(MONITOR.x + MONITOR.w);
    expect(HEAP.x1).toBeLessThan(CASE.x + CASE.w);
    expect(HEAP.z1).toBeLessThan(DESK_D - 600);
  });

  describe('the places kept for a second PC and a rack', () => {
    afterEach(() => {
      setLayoutTier(2);
    });

    it('keeps the bench free for a full tower: on the slab, clear of the aloe and the lantern', () => {
      const l = FLOOR_LANTERN,
        a = ALOE_AT;
      expect(PC2_SPOT.z0).toBeGreaterThan(BENCH.z0);
      expect(PC2_SPOT.z1).toBeLessThan(BENCH.z1);
      expect(a.x + a.r).toBeLessThan(PC2_SPOT.x0 - PC2_SPOT.lead);
      expect(l.x - l.r).toBeGreaterThan(BENCH.x0);
      expect(Math.hypot(a.x - l.x, a.z - l.z)).toBeGreaterThan(a.r + l.r + 300);
      expect(a.z + a.r).toBeLessThan(BENCH.z1);
    });

    it('is as large as the largest case', () => {
      setLayoutTier(3);
      expect(PC2_SPOT.x1 - PC2_SPOT.x0).toBeGreaterThanOrEqual(CASE.w);
      expect(BENCH.top - PC2_SPOT.top).toBeGreaterThanOrEqual(CASE.h);
      expect(PC2_SPOT.z1 - PC2_SPOT.z0).toBeGreaterThanOrEqual(CASE_D);
    });

    it('lets its side panel open past the desk', () => {
      // (hinged at its east front edge; at its widest it is `OVER` past open)
      const past = SWING * 1.03 - Math.PI / 2,
        atFront = PC2_SPOT.x1 + (DESK_D - PC2_SPOT.z1) * Math.tan(past);
      expect(atFront).toBeLessThan(roomGeo().desk.x0 - 100);
    });

    it('fits the rack under the full tower’s desk, clear of the column and of the desk’s east end', () => {
      setLayoutTier(3);
      const { desk, ys } = roomGeo(),
        x0 = desk.x1 - RACK_SPOT.in;
      expect(x0).toBeGreaterThan(PIER.x1);
      // (a leg: 300 round, 1000 in from the end)
      expect(x0 + RACK_SPOT.w).toBeLessThan(desk.x1 - 1300);
      expect(FLOOR_Y - RACK_SPOT.h).toBeGreaterThan(ys + DESK_TOP);
      expect(RACK_SPOT.z1).toBeLessThan(DESK_D);
    });
  });

  it('stands the desk chair clear of the desk: its castors off the legs, its seat and its armrests out from under the top', () => {
    // the chair's reach from its middle (chair3d.ts, mm): the castors, the seat pad's and an armrest's corners (x across, z toward its back)
    const MM = 18.7,
      CASTORS = 345,
      LEG = 16,
      corners = [
        [245, -240],
        [-245, -240],
        [304, -125],
        [-304, -125],
      ] as const;
    const g = roomGeo(),
      cx = MONITOR.x + MONITOR.w / 2 + CHAIR_AT.dx,
      cz = DESK_D + CHAIR_AT.out,
      cos = Math.cos(CHAIR_AT.turn),
      sin = Math.sin(CHAIR_AT.turn);
    // (the desk's legs: deskLegs in room3d/desk.ts)
    for (const z of [1000, DESK_D - 1000]) {
      expect(Math.hypot(g.desk.x0 + 1000 - cx, z - cz)).toBeGreaterThan((CASTORS + LEG) * MM);
    }
    for (const [x, z] of corners) {
      const wx = cx + (x * cos + z * sin) * MM,
        wz = cz + (-x * sin + z * cos) * MM;
      // in front of the desk's edge, or west of its end
      expect(
        Math.max(wz - DESK_D, g.desk.x0 - wx),
        `the chair's corner ${x},${z} under the desk's top`,
      ).toBeGreaterThan(0);
    }
  });
});
