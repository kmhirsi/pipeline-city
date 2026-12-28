/* oxlint-disable import/max-dependencies -- the views need a world, a room and two racks */
// The views of the server racks: what their ids name, the views that hold them, the key's stops and the hand's room round the full one.
import { afterAll, assert, beforeEach, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { must } from '@/core/render/must';
import { eyeOf } from '@/core/render/three/camera';
import { axesOf } from '@/core/render/three/freelook';
import { RACK_PLACE } from '@/features/room/render/three/backwall/plan';
import { DESK_D, FLOOR_Y, FRONT_Z, RACK_SPOT, eyeRoom } from '@/features/room/render/three/roomplan';
import { RACKS } from '../rack/plan';
import { Rack } from '../rack/rack';
import { quietCanvas } from '../testutil';
import { LOOK_Z } from './consts';
import { twoPcs } from './pcs.testkit';
import { rackAsked, rackBox } from './rackids';
import * as models from './rackmodels';
import { rollStep } from './rackroll';
import { flyToAir, flyToRack, handRoom, nextRackView, roundStep } from './rackview';
import type { OrbitView, Scope } from './types';

quietCanvas();

const full = new Rack(RACKS.full, [{ unit: 12, kind: 'blank' }]),
  half = new Rack(RACKS.half, [{ unit: 3, kind: 'blank' }]);
full.root.position.set(RACK_PLACE.x, -FLOOR_Y, RACK_PLACE.z);
full.root.rotation.y = RACK_PLACE.turn;
half.root.position.set(6000, -FLOOR_Y, RACK_SPOT.z0);
for (const { root } of [full, half]) {
  root.updateMatrixWorld(true);
}

/** The view at the desk that the player has first. */
const DESK: OrbitView = { x: 0, y: 0, z: LOOK_Z, yaw: 0, pitch: 0, height: 40_000, fov: 40 };
const isScope = (x: unknown): x is Scope => typeof x === 'object' && x !== null && 'cam' in x && 'grip' in x;
/** The world with a camera on a screen of 1600 x 900. */
function scope(): Scope {
  const { c } = twoPcs(),
    cam = { view: DESK, goal: DESK, pending: null, flying: false },
    made: unknown = { ...c, stage: { ...c.stage, W: 1600, H: 900 }, cam, grip: { round: null } };
  assert(isScope(made));
  return made;
}

let s: Scope;
beforeEach(() => {
  s = scope();
  Object.assign(s.held.racks, { full, half, stop: null, round: null, roll: { u: 0, to: 0 }, models });
  half.root.position.setZ(RACK_SPOT.z0);
  half.root.updateMatrixWorld(true);
});
afterAll(() => {
  full.dispose();
  half.dispose();
});

const along = (p: Vector3, a: { x: number; y: number; z: number }): number => p.x * a.x + p.y * a.y + p.z * a.z;
/** Does the whole box of `id` stand in the picture of `v`? */
function holds(v: OrbitView, id: string): boolean {
  const { min, max } = must(rackBox(s, id), id),
    { right, up, ahead } = axesOf(v),
    e = eyeOf(v),
    tan = Math.tan((v.fov * Math.PI) / 360),
    wide = (tan * s.stage.W) / s.stage.H;
  return [min.x, max.x].every((x) =>
    [min.y, max.y].every((y) =>
      [min.z, max.z].every((z) => {
        const p = new Vector3(x - e.x, y - e.y, z - e.z),
          d = along(p, ahead);
        return d > 0 && Math.abs(along(p, right)) <= wide * d && Math.abs(along(p, up)) <= tan * d;
      }),
    ),
  );
}
/** Is the eye in the room? */
const inside = (v: OrbitView): boolean => {
  const e = eyeOf(v),
    r = eyeRoom();
  return e.x >= r.x0 && e.x <= r.x1 && e.z >= r.z0 && e.z <= r.z1;
};

describe('a rack’s id', () => {
  it('names a rack, or a device in it by its unit', () => {
    expect(rackAsked(s, 'rack')).toStrictEqual({ rack: full, which: 'full', unit: null });
    expect(rackAsked(s, 'rack.half')).toStrictEqual({ rack: half, which: 'half', unit: null });
    expect(rackAsked(s, 'rack.full.u12')?.unit).toBe(12);
  });

  it('names the half rack while it is the only one, and nothing without a rack', () => {
    s.held.racks.full = null;
    expect(rackAsked(s, 'rack')?.rack).toBe(half);
    expect(rackAsked(s, 'rack.full')).toBeNull();
    expect(flyToRack(s, 'rack.full')).toBe(false);
    expect([null, 'ram', 'rack.other'].map((id) => rackAsked(s, id))).toStrictEqual([null, null, null]);
  });
});

describe('the views of a rack', () => {
  it.each(['rack.full', 'rack.half', 'rack.full.u12', 'rack.half.u3'])('hold %s, from an eye in the room', (id) => {
    expect(flyToRack(s, id)).toBe(true);
    expect(holds(s.cam.goal, id)).toBe(true);
    expect(inside(s.cam.goal)).toBe(true);
  });

  it.each(['rack.full', 'rack.half', 'rack.half.u3'])(
    'show %s on a phone held upright from an eye in the room',
    (id) => {
      Object.assign(s.stage, { W: 390, H: 844 });
      expect(flyToRack(s, id)).toBe(true);
      expect(inside(s.cam.goal)).toBe(true);
      expect(flyToRack(s, id, true)).toBe(true);
      expect(eyeOf(s.cam.goal).z).toBeLessThan(FRONT_Z + 90_000);
    },
  );

  it('show the full rack’s rear from behind the wall', () => {
    flyToRack(s, 'rack.full', true);
    expect(holds(s.cam.goal, 'rack.full')).toBe(true);
    expect(eyeOf(s.cam.goal).z).toBeGreaterThan(FRONT_Z);
  });

  it('show the half rack’s rear from under the desk, where it rolls out to, and its front where it rolls back to', () => {
    flyToRack(s, 'rack.half', true);
    expect(s.held.racks.roll.to).toBe(1);
    rollStep(s, 10);
    expect(holds(s.cam.goal, 'rack.half')).toBe(true);
    expect(inside(s.cam.goal)).toBe(true);
    expect(eyeOf(s.cam.goal).z).toBeLessThan(DESK_D);
    flyToRack(s, 'rack.half');
    rollStep(s, 10);
    expect(half.root.position.z).toBe(RACK_SPOT.z0);
    expect(holds(s.cam.goal, 'rack.half')).toBe(true);
  });
});

describe('the air conditioner', () => {
  it('is flown to once, from an eye in the room; from there a click asks for its window', () => {
    Object.assign(s.held, { aircon: { unit: {} } });
    expect(flyToAir(s, 'rack')).toBeNull();
    expect(flyToAir(s, 'aircon')).toBe('flies');
    expect(inside(s.cam.goal)).toBe(true);
    expect(flyToAir(s, 'aircon')).toBe('there');
  });

  it('is nothing while none hangs', () => {
    Object.assign(s.held, { aircon: { unit: null } });
    expect(flyToAir(s, 'aircon')).toBeNull();
  });
});

describe('the rack’s key', () => {
  it('goes to the full rack’s front, walks round to its rear, then the same with the half rack, and round again', () => {
    nextRackView(s);
    const front = s.cam.goal;
    nextRackView(s);
    for (let i = 0; i < 40; i++) {
      roundStep(s, 0.05);
    }
    expect(s.held.racks.round).toBeNull();
    expect(eyeOf(s.cam.goal).z).toBeGreaterThan(FRONT_Z);
    nextRackView(s);
    expect(holds(s.cam.goal, 'rack.half')).toBe(true);
    nextRackView(s);
    expect(s.held.racks.roll.to).toBe(1);
    nextRackView(s);
    expect(s.cam.goal).toStrictEqual(front);
  });

  it('gives the walk up once the player takes the view, and starts from the first stop again', () => {
    nextRackView(s);
    const front = s.cam.goal;
    nextRackView(s);
    roundStep(s, 0.1);
    s.cam.goal = { ...s.cam.goal, yaw: 0 };
    roundStep(s, 0.1);
    expect(s.cam.goal.yaw).toBe(0);
    expect(s.held.racks.round).toBeNull();
    nextRackView(s);
    expect(s.cam.goal).toStrictEqual(front);
  });

  it('does nothing without a rack', () => {
    Object.assign(s.held.racks, { full: null, half: null });
    const { goal } = s.cam;
    nextRackView(s);
    expect(s.cam.goal).toBe(goal);
  });
});

describe('the hand’s room', () => {
  it('ends at the back wall, and gives way while the eye is behind the full rack', () => {
    expect(handRoom(s)).toStrictEqual(eyeRoom());
    flyToRack(s, 'rack.full', true);
    expect(handRoom(s).z1).toBeGreaterThan(FRONT_Z);
    s.held.racks.full = null;
    expect(handRoom(s)).toStrictEqual(eyeRoom());
  });
});
