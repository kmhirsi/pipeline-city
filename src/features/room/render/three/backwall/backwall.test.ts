import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BESIDE, RACK, RACKS, mm, rackHeight } from '@/features/board/render/three/rack/plan';
import { Rack } from '@/features/board/render/three/rack/rack';
import { CEIL_Y, DESK_D, DOOR, EAST_X, FLOOR_Y, FRONT_Z, WEST_X } from '../roomplan';
import { cableLadder } from './ladder';
import { NO_RACKS, rackStates, setsOf, showRacks } from './backwall';
import { conduit } from './conduit';
import { BREAKERS, CABINET, COOLER, LADDER, MAT, OUTLET, RACK_PLACE, RACK_REACH, RACK_SIDES } from './plan';

const east = RACK_PLACE.x + RACK_PLACE.half + RACK_SIDES.east;

describe("the full rack's place", () => {
  it('has the measures of the rack that stands there', () => {
    const { full } = RACKS;
    expect(RACK_PLACE.half).toBeCloseTo(mm(RACK.w / 2), -1);
    expect(RACK_PLACE.d).toBeCloseTo(mm(full.d), -1);
    expect(RACK_PLACE.h).toBeCloseTo(mm(rackHeight(full.units)), -1);
    expect(RACK_REACH).toBeCloseTo(mm(full.chassis.pull), -1);
    // (the rack looks to the glass: its east side is the room's west)
    expect(RACK_PLACE.x - RACK_SIDES.duct.x).toBeCloseTo(mm((BESIDE.duct.x[0] + BESIDE.duct.x[1]) / 2), -2);
    expect(RACK_PLACE.z - RACK_SIDES.duct.z).toBeCloseTo(mm((BESIDE.duct.z[0] + BESIDE.duct.z[1]) / 2), -2);
    expect(RACK_SIDES.duct.top).toBeCloseTo(mm(BESIDE.duct.y[1]), -2);
  });

  it('leaves 35 to 45 cm behind it, on a mat it stands on whole, clear of the air conditioner', () => {
    const behind = (FRONT_Z - RACK_PLACE.z) / 187;
    expect(behind).toBeGreaterThan(35);
    expect(behind).toBeLessThan(45);
    expect(RACK_PLACE.z - RACK_PLACE.d).toBeGreaterThan(MAT.z0);
    expect(COOLER.x).toBeGreaterThan(east);
    expect(COOLER.x + COOLER.w).toBeLessThan(EAST_X);
    expect(BREAKERS.x).toBeGreaterThan(WEST_X);
  });

  it('leaves the door its whole swing, and a server the way out on its rails before the desk', () => {
    expect(RACK_PLACE.x - RACK_PLACE.half - RACK_SIDES.west - WEST_X).toBeGreaterThan(2 * (DOOR.z1 - DOOR.z0));
    // (a person stands there: 90 cm)
    expect((RACK_PLACE.z - RACK_PLACE.d - RACK_REACH - DESK_D) / 187).toBeGreaterThan(90);
  });

  it('has its outlet whole on the plain wall, between the breaker panel and the rack', () => {
    const plate = new Box3().setFromObject(conduit());
    // (the wall looks the other way: its x runs west)
    expect(-plate.min.x).toBeLessThan(RACK_PLACE.x - RACK_PLACE.half);
    expect(OUTLET.x).toBeGreaterThan(BREAKERS.x + BREAKERS.w);
    expect(plate.min.z).toBeGreaterThanOrEqual(0);
  });

  it('covers with its mat the floor that the low cabinet had its shade on', () => {
    expect(MAT.x).toBeLessThan(CABINET.x);
    expect(MAT.x + MAT.w).toBeGreaterThan(CABINET.x + CABINET.w);
    expect(MAT.z0).toBeLessThan(FRONT_Z - CABINET.z);
  });
});

describe('what comes with the racks', () => {
  it('shows the drawers and the cabinet with no rack, and changes only what changes', () => {
    const s = rackStates();
    expect(showRacks(s, NO_RACKS)).toBe(true);
    expect(setsOf(s).map((g) => g.visible)).toStrictEqual([true, false, true, false, false, true]);
    expect(s.cut.visible).toBe(false);
    expect(showRacks(s, NO_RACKS)).toBe(false);
    expect(showRacks(s, { half: true, full: false })).toBe(true);
    expect([s.drawers.visible, s.legs.visible, s.cabinet.visible]).toStrictEqual([false, true, true]);
  });

  it('takes what hangs on the back wall out of the way of an eye behind it, and keeps the ladder and the mat', () => {
    const s = rackStates();
    showRacks(s, { half: true, full: true, behind: true });
    expect([s.board, s.wall, s.cabinet].some((g) => g.visible)).toBe(false);
    expect([s.spot.visible, s.cut.visible]).toStrictEqual([true, true]);
  });

  it('keeps the cable ladder under the ceiling, over the window view and the rack', () => {
    const at = new Box3().setFromObject(cableLadder([LADDER.x, 0, 900]));
    expect(at.max.y).toBeLessThanOrEqual(-CEIL_Y + 1);
    expect(at.max.z).toBeLessThan(FRONT_Z);
    expect(-LADDER.y).toBeGreaterThan(RACK_PLACE.h - FLOOR_Y);
  });
});

describe('the rack model beside its posts', () => {
  it('has the duct and the arms of the strips within the room its plan gives them', () => {
    const rack = new Rack(RACKS.full, []).root;
    // (the leads go on to the wall)
    for (const name of ['rack cables', 'rack leads', 'rack plugs from afar']) {
      rack.getObjectByName(name)?.removeFromParent();
    }
    const b = new Box3().setFromObject(rack);
    expect(b.max.x).toBeLessThanOrEqual(RACK_PLACE.half + RACK_SIDES.west + 5);
    expect(-b.min.x).toBeLessThanOrEqual(RACK_PLACE.half + RACK_SIDES.east + 5);
  });
});
