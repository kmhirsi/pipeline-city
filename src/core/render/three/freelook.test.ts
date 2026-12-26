// The player's own hand on the camera: what each move keeps still.
import { describe, expect, it, test } from 'vitest';
import { distanceOf, eyeOf } from './camera';
import type * as cameraTypes from './camera';
import { LOOK_PITCH, axesOf, depthTo, lookBy, lookingAt, moveBy, roundTo, stepBy, stepEye, zoomFrom } from './freelook';
import type * as freelookTypes from './freelook';

type P3 = freelookTypes.P3;

const V: cameraTypes.OrbitView = { x: 0, y: 0, z: 0, yaw: 0.3, pitch: 0.1, height: 5000, fov: 30 };
const ROOM: cameraTypes.Room = { x0: -50_000, x1: 50_000, y0: -50_000, y1: 50_000, z0: -50_000, z1: 50_000 };
const MIDDLE = { nx: 0, ny: 0, aspect: 1.6 };

/** Two places are the same, to a thousandth of a unit. */
const same = (a: P3, b: P3): void => {
  expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(1e-3);
};

/** The point, while it lies ahead of the eye. */
const seen = (v: cameraTypes.OrbitView, p: P3): P3 | null => (depthTo(v, p) > 0 ? p : null);

/** Where a point shows on the screen: right and up, per unit of depth. */
const onScreen = (v: cameraTypes.OrbitView, p: P3): [number, number] => {
  const e = eyeOf(v),
    { right, up } = axesOf(v),
    d = { x: p.x - e.x, y: p.y - e.y, z: p.z - e.z },
    dot = (a: P3): number => a.x * d.x + a.y * d.y + a.z * d.z;
  return [dot(right) / depthTo(v, p), dot(up) / depthTo(v, p)];
};

describe('a look round', () => {
  it('leaves the eye and the lens as they are, all the way round', () => {
    let v = V;
    for (let i = 0; i < 40; i++) {
      v = lookBy(v, { yaw: 0.2, pitch: 0 });
      same(eyeOf(v), eyeOf(V));
      expect(v.fov).toBe(V.fov);
    }
    expect(v.yaw).toBeCloseTo(V.yaw + 8);
  });

  it('stops short of straight up and straight down', () => {
    expect(lookBy(V, { yaw: 0, pitch: 9 }).pitch).toBe(LOOK_PITCH);
    expect(lookBy(V, { yaw: 0, pitch: -9 }).pitch).toBe(-LOOK_PITCH);
  });
});

describe('a step', () => {
  it('moves the eye and not its angles, and slides along a wall', () => {
    const v = moveBy(V, { x: 1e6, y: 100, z: 0 }, ROOM),
      e = eyeOf(v);
    expect(e.x).toBeCloseTo(ROOM.x1);
    expect(e.y).toBeCloseTo(eyeOf(V).y + 100);
    expect([v.yaw, v.pitch, v.fov]).toStrictEqual([V.yaw, V.pitch, V.fov]);
  });

  it('ahead goes the way the eye looks', () => {
    const v = stepBy(V, { ahead: 700 }, ROOM);
    expect(depthTo(v, V)).toBeCloseTo(distanceOf(V) - 700);
  });
});

describe('a walk round a point', () => {
  const about: P3 = { x: 900, y: 300, z: 200 };

  it('holds the point where it is on the screen', () => {
    const v = roundTo(V, about, { to: { yaw: 1.9, pitch: -0.4 }, room: ROOM }),
      [x0, y0] = onScreen(V, about),
      [x1, y1] = onScreen(v, about);
    expect(x1).toBeCloseTo(x0, 6);
    expect(y1).toBeCloseTo(y0, 6);
    expect(depthTo(v, about)).toBeCloseTo(depthTo(V, about), 3);
  });

  it('comes nearer by a wall, and the eye stays in the room', () => {
    const tight = { ...ROOM, x1: 4000 },
      e = eyeOf(roundTo(V, about, { to: { yaw: Math.PI / 2, pitch: 0 }, room: tight }));
    expect(e.x).toBeLessThanOrEqual(4000 + 1e-6);
  });
});

describe('a zoom', () => {
  it('toward the machine holds the point on the screen and shows it larger', () => {
    const p: P3 = { x: 400, y: -250, z: 100 },
      v = zoomFrom(V, { at: MIDDLE, p, firm: true }, { k: 0.8, lens: 29, room: ROOM }),
      [x0, y0] = onScreen(V, p),
      [x1, y1] = onScreen(v, p);
    expect(x1).toBeCloseTo(x0, 6);
    expect(y1).toBeCloseTo(y0, 6);
    expect(depthTo(v, p)).toBeCloseTo(depthTo(V, p) * 0.8, 3);
    expect(v.fov).toBe(V.fov);
  });

  it('never stops at a thing of the room: the eye goes through it', () => {
    const p: P3 = { x: 0, y: 0, z: 0 };
    let v = V;
    for (let i = 0; i < 12; i++) {
      v = zoomFrom(v, { at: MIDDLE, p: seen(v, p), firm: false }, { k: 0.8, lens: 29, room: ROOM });
    }
    expect(depthTo(v, p)).toBeLessThan(0);
  });

  it('out of a close view opens its narrow lens toward the room’s, never past it', () => {
    let v: cameraTypes.OrbitView = { ...V, fov: 14, height: 800 };
    for (let i = 0; i < 40; i++) {
      v = zoomFrom(v, { at: MIDDLE, p: { x: 0, y: 0, z: 0 }, firm: true }, { k: 1.2, lens: 29, room: ROOM });
      expect(v.fov).toBeLessThanOrEqual(29);
    }
    expect(v.fov).toBeGreaterThan(28);
  });
});

test('the target may move along the line of sight without a change of the picture', () => {
  const v = lookingAt(V, 123);
  same(eyeOf(v), eyeOf(V));
  expect(distanceOf(v)).toBeCloseTo(123);
  expect(v.fov).toBe(V.fov);
});

test('an eased look round keeps the eye in its place on the way', () => {
  const goal = lookBy(V, { yaw: 2, pitch: 0.2 }),
    half = stepEye(V, goal, { dt: 0.05, tau: 0.05 });
  same(eyeOf(half), eyeOf(V));
  expect(half.yaw).toBeGreaterThan(V.yaw + 1);
  expect(half.yaw).toBeLessThan(goal.yaw);
});
