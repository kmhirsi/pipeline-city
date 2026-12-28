/* oxlint-disable import/max-dependencies -- the views need a world, a room and two racks */
// The views of the server racks: what their ids name, the views that hold them, the key's stops and the hand's room round the full one.
import { afterAll, assert, beforeEach, describe, expect, it } from 'vitest';
import { Box3, Vector3 } from 'three';
import { viewInset } from '@/app/hover';
import { must } from '@/core/render/must';
import { eyeOf } from '@/core/render/three/camera';
import { axesOf } from '@/core/render/three/freelook';
import { RACK_PLACE } from '@/features/room/render/three/backwall/plan';
import { DESK_D, FRONT_Z, RACK_SPOT, WEST_X, eyeRoom } from '@/features/room/render/three/roomplan';
import { roomGeo } from '@/features/room/render/shell/room';
import { RACKS } from '../rack/plan';
import { Rack } from '../rack/rack';
import { quietCanvas } from '../testutil';
import { LOOK_Z } from './consts';
import { twoPcs } from './pcs.testkit';
import { rackAsked, rackBox } from './rackids';
import * as models from './rackmodels';
import { rollStep } from './rackroll';
import { newStanding, placeIn, putAt } from './rackstand';
import type * as rackstandTypes from './rackstand';
import { fitted, flyToAir, flyToRack, handRoom, nextRackView, roundStep } from './rackview';
import type { OrbitView, Scope } from './types';

type RackId = rackstandTypes.RackId;
type Standing = rackstandTypes.Standing;

quietCanvas();

const full = new Rack(RACKS.full, [{ unit: 12, kind: 'blank' }]),
  [half, third] = [new Rack(RACKS.half, [{ unit: 3, kind: 'blank' }]), new Rack(RACKS.half, [])] as const;

/** The racks as they stand: the full one in its bay, the half one under the desk, or it alone. */
function stands(ids: readonly RackId[] = ['full', 'half']): Map<RackId, Standing> {
  const rows: Standing[] = [
    newStanding({ id: 'full', kind: 'full', place: 'c', gear: [] }, full),
    newStanding({ id: 'half', kind: 'half', place: 'under', gear: [] }, half),
    newStanding({ id: 'rack3', kind: 'half', place: 'w-low', gear: [] }, third),
  ];
  return new Map(
    rows
      .filter(({ id }) => ids.includes(id))
      .map((row) => {
        placeIn({ geo: roomGeo() }, row);
        putAt(row, { z: 0, y: 0, tilt: 0 });
        return [row.id, row];
      }),
  );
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
  viewInset.value = { top: 0, right: 0, bottom: 0, left: 0 };
  s = scope();
  Object.assign(s.held.racks, { stands: stands(), stop: null, round: null, models });
});
afterAll(() => {
  for (const rack of [full, half, third]) {
    rack.dispose();
  }
});
const rollOf = (id: RackId): Standing['roll'] => must(s.held.racks.stands.get(id), id).roll;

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
    expect(rackAsked(s, 'rack')).toMatchObject({ stand: { id: 'full' }, unit: null });
    expect(rackAsked(s, 'rack.half')).toMatchObject({ stand: { id: 'half' }, unit: null });
    expect(rackAsked(s, 'rack.full.u12')?.unit).toBe(12);
  });

  it('names the half rack while it is the only one, and nothing without a rack', () => {
    Object.assign(s.held.racks, { stands: stands(['half']) });
    expect(rackAsked(s, 'rack')?.stand.rack).toBe(half);
    expect(rackAsked(s, 'rack.full')).toBeNull();
    expect(flyToRack(s, 'rack.full')).toBe(false);
    expect([null, 'ram', 'rack.other'].map((id) => rackAsked(s, id))).toStrictEqual([null, null, null]);
  });
});

describe('the views of a rack', () => {
  it('show the half rack’s front from before a full rack that stands in the eye’s way', () => {
    // (the bar at the top of the page: the eye goes farther back)
    viewInset.value = { top: 120, right: 0, bottom: 0, left: 0 };
    flyToRack(s, 'rack.half');
    Object.assign(must(s.held.racks.stands.get('full'), 'the full rack'), { place: 'b' });
    expect(eyeOf(s.cam.goal).z).toBeGreaterThan(RACK_PLACE.z - RACK_PLACE.d);
    flyToRack(s, 'rack.half');
    expect(eyeOf(s.cam.goal).z).toBeLessThan(RACK_PLACE.z - RACK_PLACE.d);
    expect(holds(s.cam.goal, 'rack.half')).toBe(true);
  });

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

  it.each(['e-low', 'd-low', 'a-low', 'w-low', 'under'] as const)('show the whole rack at %s over Parts', (place) => {
    viewInset.value = { top: 0.08 * s.stage.H, right: 0, bottom: 0.45 * s.stage.H, left: 0 };
    const stand = newStanding({ id: 'half', kind: 'half', place, gear: [] }, half);
    placeIn({ geo: roomGeo() }, stand);
    putAt(stand, { z: 0, y: 0, tilt: 0 });
    Object.assign(s.held.racks, { stands: new Map([['half', stand]]) });
    flyToRack(s, 'rack.half');
    expect(eyeOf(s.cam.goal).y).toBeGreaterThanOrEqual(eyeRoom().y0);
    expect(inside(s.cam.goal)).toBe(true);
    expect(holds(s.cam.goal, 'rack.half')).toBe(true);
  });

  it('look into a server at the foot of a rack from under the ceiling while the window of Parts is open', () => {
    viewInset.value = { top: 170, right: 0, bottom: 345, left: 0 };
    const { at } = must(s.held.racks.stands.get('full'), 'full'),
      foot = new Box3(new Vector3(at.x - 5500, -19_000, at.z - 16_000), new Vector3(at.x + 5500, -17_000, at.z)),
      look = { yaw: at.turn, pitch: 1.02, fov: 30, margin: 0.84 },
      e = eyeOf(fitted(s, foot, { look, open: false, place: 'c' }));
    expect(e.y).toBeLessThanOrEqual(eyeRoom().y1);
    expect(e.y).toBeGreaterThan(0);
  });

  it('show the full rack’s front from over the desk and the chair, not from under them, while the window of Parts is open', () => {
    viewInset.value = { top: 170, right: 0, bottom: 345, left: 0 };
    flyToRack(s, 'rack.full');
    expect(eyeOf(s.cam.goal).z).toBeGreaterThanOrEqual(9000 - 1);
    expect(eyeOf(s.cam.goal).y).toBeGreaterThanOrEqual(500);
  });

  it('show the full rack’s rear from behind the wall', () => {
    flyToRack(s, 'rack.full', true);
    expect(holds(s.cam.goal, 'rack.full')).toBe(true);
    expect(eyeOf(s.cam.goal).z).toBeGreaterThan(FRONT_Z);
  });

  it('show the half rack’s rear from under the desk, where it rolls out to, and its front where it rolls back to', () => {
    flyToRack(s, 'rack.half', true);
    expect(rollOf('half').to).toBe(1);
    rollStep(s, 10);
    expect(holds(s.cam.goal, 'rack.half')).toBe(true);
    expect(inside(s.cam.goal)).toBe(true);
    expect(eyeOf(s.cam.goal).z).toBeLessThan(DESK_D);
    flyToRack(s, 'rack.half');
    rollStep(s, 10);
    expect(half.root.position.z).toBe(RACK_SPOT.z0);
    expect(holds(s.cam.goal, 'rack.half')).toBe(true);
  });

  it('show a third rack at the west wall, which rolls out away from that wall, while the others go home', () => {
    Object.assign(s.held.racks, { stands: stands(['full', 'half', 'rack3']) });
    flyToRack(s, 'rack.half', true);
    flyToRack(s, 'rack.rack3');
    expect([rollOf('half').to, rollOf('rack3').to]).toStrictEqual([0, 0]);
    expect(holds(s.cam.goal, 'rack.rack3')).toBe(true);
    expect(inside(s.cam.goal)).toBe(true);
    const at = third.root.position.clone();
    expect(at.x).toBeCloseTo(WEST_X + RACK_SPOT.z0, 0);
    flyToRack(s, 'rack.rack3', true);
    rollStep(s, 10);
    expect(third.root.position.x).toBeGreaterThan(at.x + 5000);
    expect(third.root.position.z).toBeCloseTo(at.z, 0);
    expect(holds(s.cam.goal, 'rack.rack3')).toBe(true);
    expect(inside(s.cam.goal)).toBe(true);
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
    expect(rollOf('half').to).toBe(1);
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
    Object.assign(s.held.racks, { stands: stands([]) });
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
    Object.assign(s.held.racks, { stands: stands(['half']) });
    expect(handRoom(s)).toStrictEqual(eyeRoom());
  });
});
