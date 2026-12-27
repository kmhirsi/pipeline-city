import { describe, expect, it } from 'vitest';
import { deskY, roomGeo } from '@/features/room/render/shell/room';
import { MONITOR } from '@/features/board/render/layout/layout';
import { eyeOf } from '@/core/render/three/camera';
import { MM } from '../propUnits';
import { DESK_D, LAPTOP_ROOM, NOTEBOOK_ASIDE, eyeRoom } from '../roomplan';
import { BODY, HINGE, LEAN, LID, PANEL, atScreen, laptopOn, laptopSpot, lidWindow, screenAt } from './plan';

const KX = MONITOR.x + MONITOR.w / 2,
  { desk, lamp } = roomGeo(),
  spot = laptopSpot(KX, deskY());

/** A point of the laptop (millimetres) in the room. */
const inRoom = (x: number, z: number): { x: number; z: number } => ({
  x: spot.x + (x * Math.cos(spot.yaw) + z * Math.sin(spot.yaw)) * MM,
  z: spot.z + (z * Math.cos(spot.yaw) - x * Math.sin(spot.yaw)) * MM,
});
/** The body's outline: points round its corners. */
const outline = [-1, 1].flatMap((sx) =>
  [-1, 1].flatMap((sz) =>
    [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const a = (t * Math.PI) / 2,
        { w, d, r } = BODY;
      return inRoom(sx * (w / 2 - r + r * Math.cos(a)), sz * (d / 2 - r + r * Math.sin(a)));
    }),
  ),
);

describe('the laptop', () => {
  it('is off until its business screens exist', () => {
    expect(laptopOn('')).toBe(false);
    expect(laptopOn('?other')).toBe(false);
  });

  it('stands whole on the desk, clear of the mat', () => {
    for (const p of outline) {
      expect(p.x).toBeGreaterThan(desk.x0);
      expect(p.z).toBeLessThan(DESK_D);
      // (the mat: `monitorAndMat`)
      expect(p.x).toBeLessThan(KX - 5200 + LAPTOP_ROOM.mat);
    }
  });

  it('keeps its open lid off the lamp and the monitor', () => {
    const back = HINGE.z - LID.h * Math.sin(LEAN) - LID.t;
    for (let x = -LID.w / 2; x <= LID.w / 2; x += 4) {
      const p = inRoom(x, back);
      // (the lamp's base: 950 round)
      expect(Math.hypot(p.x - lamp.x, p.z - 2600)).toBeGreaterThan(950);
      expect(p.x).toBeLessThan(MONITOR.x);
    }
  });

  it('leaves the notebook a place of its own', () => {
    const east = Math.max(...outline.map((p) => p.x));
    expect(KX + NOTEBOOK_ASIDE.dx).toBeGreaterThan(east + 5000);
  });

  it('has a 14 inch picture inside its lid', () => {
    expect(Math.hypot(PANEL.w, PANEL.h) / 25.4).toBeCloseTo(14, 1);
    expect(PANEL.w).toBeLessThan(LID.w - 2 * LID.rim);
    expect(PANEL.up + PANEL.h).toBeLessThan(LID.foot + LID.h - LID.rim);
  });
});

describe('the laptop screen', () => {
  const { x, y, z, h, yaw, pitch } = lidWindow(spot),
    near = { x, y, z, yaw, pitch, fov: 26, height: h };

  it('wakes for a camera aimed at it from near and not for the room', () => {
    expect(atScreen(spot, near)).toBe(true);
    expect(atScreen(spot, { ...near, x: x + 9000 })).toBe(false);
    expect(atScreen(spot, { x: -13_610, y: 147, z: 5047, yaw: 0, pitch: 0.09, fov: 30.9, height: 34_000 })).toBe(false);
  });

  it('is read by an eye inside the room', () => {
    const eye = eyeOf({ ...near, height: h * 1.5 }),
      room = eyeRoom();
    expect(eye.x).toBeGreaterThan(room.x0);
    expect(eye.z).toBeGreaterThan(room.z0);
    expect(eye.y).toBeGreaterThan(screenAt(spot).y);
  });
});
