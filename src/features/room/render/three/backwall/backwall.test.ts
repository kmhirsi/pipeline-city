/* oxlint-disable import/max-dependencies -- the test joins the rack's model, the bays and each thing on the wall */
import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import { BESIDE, RACK, RACKS, mm, rackHeight } from '@/features/board/render/three/rack/plan';
import { Rack } from '@/features/board/render/three/rack/rack';
import { CEIL_Y, DESK_D, DOOR, EAST_X, FLOOR_Y, FRONT_Z, WEST_X } from '../roomplan';
import { BAYS, plateOf } from '../spots';
import { ladderAlong, ladderCables, ladderTrunk } from './ladder';
import { NO_RACKS, rackStates, setsOf, showRacks } from './backwall';
import type * as backwallTypes from './backwall';
import { rackBlocks } from './blocks';
import { conduit, halfPlate, wallPlate } from './conduit';
import { BREAKERS, COOLER, LADDER, MAT, RACK_PLACE, RACK_REACH, RACK_SIDES } from './plan';

const east = RACK_PLACE.x + RACK_PLACE.half + RACK_SIDES.east,
  [UNDER, A, B, C, E_LOW] = [
    { place: 'under', kind: 'half' },
    { place: 'a', kind: 'full' },
    { place: 'b', kind: 'full' },
    { place: 'c', kind: 'full' },
    { place: 'e-low', kind: 'half' },
  ] as const;
/** The guests that show for these racks, by name. */
function guests(s: backwallTypes.RackStates, shown: backwallTypes.RacksShown): string[] {
  showRacks(s, shown);
  return s.guests.filter((g) => g.visible).map((g) => g.name.replace(' set', ''));
}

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

  it.each(['a', 'b', 'c'] as const)(
    'has its outlet whole on the plain wall, between the panel and the rack at %s',
    (bay) => {
      const plate = new Box3().setFromObject(wallPlate(bay)).union(new Box3().setFromObject(conduit(bay)));
      // (the wall looks the other way: its x runs west)
      expect(-plate.min.x).toBeLessThan(BAYS[bay].at.x - RACK_PLACE.half);
      // (the first one is under the breaker panel, the others east of it)
      expect(plateOf(bay, true)[0]).toBeGreaterThan(BREAKERS.x + BREAKERS.w / 2);
      expect(plateOf(bay, true)[1] + 1000).toBeLessThan(-(BREAKERS.y + BREAKERS.h));
      expect(plate.min.z).toBeGreaterThanOrEqual(0);
    },
  );

  it('has the outlet of a half rack over its top, and the eye keeps out of the rack', () => {
    const plate = new Box3().setFromObject(halfPlate('w')),
      [box] = rackBlocks({ racks: [{ place: 'w-low', kind: 'half' }] });
    expect(plate.min.x).toBeGreaterThanOrEqual(WEST_X - 1);
    expect(plate.max.y).toBeGreaterThan(must(box, 'the rack').y1);
    expect(must(box, 'the rack').x0).toBeGreaterThan(WEST_X);
  });

  it('leaves the first place along the wall free of the breaker panel (docs/ROOM_PLACES.md)', () => {
    // (a shelf's place is 14,600 wide, its middle at -19,500)
    expect(BREAKERS.x + BREAKERS.w).toBeLessThan(-19_500 - 7300);
  });
});

describe('what comes with the racks', () => {
  it('shows the drawers and the cabinet with no rack, and changes only what changes', () => {
    const s = rackStates();
    expect(showRacks(s, NO_RACKS)).toBe(true);
    const seen = setsOf(s).filter((g) => g.visible);
    expect(seen).toStrictEqual([s.drawers, s.cabinet, s.wall, s.fig]);
    expect(s.cut.visible).toBe(false);
    expect(showRacks(s, NO_RACKS)).toBe(false);
    expect(showRacks(s, { racks: [UNDER] })).toBe(true);
    expect([s.drawers.visible, s.legs.visible, s.cabinet.visible]).toStrictEqual([false, true, true]);
  });

  it('brings each rack its own things, the conduit and the ladder once for all of them, and leaves the cabinet while its bays are free', () => {
    const s = rackStates();
    expect(guests(s, { racks: [UNDER] })).toStrictEqual([]);
    expect(guests(s, { racks: [A] })).toStrictEqual(['ladder', 'ladder a', 'rack a', 'plate a', 'conduit a']);
    expect(s.cabinet.visible).toBe(true);
    expect(guests(s, { racks: [A, B, C, E_LOW] })).toStrictEqual([
      'ladder',
      'ladder c',
      'ladder a',
      'rack a',
      'plate a',
      'rack b',
      'plate b',
      'rack c',
      'plate c',
      'conduit c',
      'half e',
    ]);
    expect(s.cabinet.visible).toBe(false);
  });

  it('takes what hangs on the back wall out of the way of an eye behind it, and keeps the ladder and the mat', () => {
    const s = rackStates();
    expect(guests(s, { racks: [UNDER, C, E_LOW], behind: true })).toStrictEqual(['ladder', 'ladder c', 'rack c']);
    expect([s.wall.visible, s.cabinet.visible, s.cut.visible]).toStrictEqual([false, false, true]);
  });

  it.each(['a', 'b', 'c'] as const)(
    'keeps the cable ladder to %s under the ceiling, in the room and over the rack',
    (bay) => {
      const at = new Box3().setFromObject(ladderTrunk());
      for (const part of [ladderAlong(bay), ladderCables(bay, [LADDER.x, 0, 900])]) {
        at.union(new Box3().setFromObject(part));
      }
      expect(at.max.y).toBeLessThanOrEqual(-CEIL_Y + 1);
      expect(at.max.z).toBeLessThan(FRONT_Z);
      expect(at.min.x).toBeGreaterThan(WEST_X);
      expect(-LADDER.y).toBeGreaterThan(RACK_PLACE.h - FLOOR_Y);
    },
  );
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
