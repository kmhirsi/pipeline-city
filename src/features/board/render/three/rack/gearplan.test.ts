/* oxlint-disable import/max-dependencies -- the test joins the rack, its lists and its place */
// The gear's plan from the plain list, and what the gear shows of the servers' work. No WebGL.
import { describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import { RACK_PLACE, RACK_SIDES } from '@/features/room/render/three/backwall/plan';
import { FLOOR_Y, FRONT_Z } from '@/features/room/render/three/roomplan';
import { plateOf } from '@/features/room/render/three/spots';
import { FULL_PLAN, HALF_PLAN } from './gear/layout';
import { leadsOf } from './gear/leads';
import { gearPlanOf, stripUnit } from './gearplan';
import { gearState } from './gearstate';
import { FULL_GEAR, HALF_GEAR } from './gearlist';
import type * as gearTypes from './gearlist';
import { RACKS, mm } from './plan';
import { offState, runningState } from './state';

/** The half rack as the shop brings it, with `n` servers from the foot up. */
const bought = (n: number): gearTypes.Gear[] => [
  { unit: 9, kind: 'patch' },
  { unit: 8, kind: 'switch' },
  ...Array.from({ length: n }, (_, j) => ({ unit: 1 + 2 * j, kind: 'server' as const })),
];

const kinds = (plan: typeof HALF_PLAN): string[] => plan.gear.map((g) => `${g.unit} ${g.kind}`).toSorted();

describe('the plan of a rack', () => {
  it('has the parts that the list does not name: the same two racks as the gear alone', () => {
    expect(kinds(gearPlanOf(RACKS.half, HALF_GEAR, HALF_PLAN.ways))).toStrictEqual(kinds(HALF_PLAN));
    expect(kinds(gearPlanOf(RACKS.full, FULL_GEAR, FULL_PLAN.ways))).toStrictEqual(kinds(FULL_PLAN));
  });

  it('keeps the strip in its unit while servers come, and behind the panel when all is full', () => {
    expect([1, 2, 3].map((n) => stripUnit(9, bought(n)))).toStrictEqual([7, 7, 7]);
    expect(stripUnit(9, [...bought(0), { unit: 7, kind: 'blank' }])).toBe(7);
    expect(stripUnit(9, [...bought(3), { unit: 7, kind: 'switch' }])).toBe(9);
  });
});

describe('the leads of a rack from the shop', () => {
  it('go from every server to the one strip and its panel, and from the strip to the wall', () => {
    for (const n of [0, 1, 2, 3]) {
      const names = leadsOf(gearPlanOf(RACKS.half, bought(n), HALF_PLAN.ways)).map((l) => l.name);
      expect(names.filter((x) => x.startsWith('power'))).toHaveLength(2 * n);
      expect(names.filter((x) => x.startsWith('data'))).toHaveLength(3 * n);
      expect(names).toContain('strip a');
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it('stay inside the half rack while they go up to the strip', () => {
    for (const l of leadsOf(gearPlanOf(RACKS.half, bought(3), HALF_PLAN.ways)).filter((x) =>
      x.name.startsWith('power'),
    )) {
      for (const [x, y, z] of l.shape({ servers: [0, 0, 0], switch: 0, battery: 0 }).way) {
        expect(Math.abs(x)).toBeLessThan(RACKS.half.d / 2);
        expect(y).toBeGreaterThan(0);
        expect(z).toBeGreaterThan(-22);
      }
    }
  });

  it('are no more than the panel has jacks for', () => {
    const servers = Array.from({ length: 12 }, (_, j) => ({ unit: 1 + 2 * j, kind: 'server' as const })),
      list: gearTypes.Gear[] = [{ unit: 36, kind: 'patch' }, { unit: 35, kind: 'switch' }, ...servers],
      names = leadsOf(gearPlanOf(RACKS.full, list, FULL_PLAN.ways)).map((l) => l.name);
    expect(names.filter((x) => x.startsWith('data'))).toHaveLength(24);
    expect(names.filter((x) => x.startsWith('power'))).toHaveLength(24);
  });
});

describe("the full rack's ways", () => {
  it("end where the back wall has the rack's outlet, and in the duct", () => {
    const { a, b, data } = FULL_PLAN.ways,
      plate = plateOf('c', true),
      // (the rack looks to the window: its x runs west)
      x = (RACK_PLACE.x - plate[0]) / mm(1),
      y = (FLOOR_Y + plate[1]) / mm(1),
      z = (RACK_PLACE.z - FRONT_Z) / mm(1);
    for (const { at } of [a, must(b, 'circuit B')]) {
      expect(Math.hypot(at[0] - x, at[1] - y)).toBeLessThan(30);
      expect(at[2] - z).toBeGreaterThan(0);
      expect(at[2] - z).toBeLessThan(30);
    }
    expect(data.at[0]).toBeCloseTo((RACK_PLACE.x - RACK_SIDES.duct.x) / mm(1), -1);
  });
});

describe('what the gear shows', () => {
  it('has the links of the servers that run, and their amperes on the strips', () => {
    const s = gearState([runningState(0.5), offState()], false);
    expect([0, 1, 2, 3, 4, 5, 24].map((p) => s.switch.ports[p]?.up)).toStrictEqual([
      true,
      true,
      true,
      true,
      false,
      false,
      true,
    ]);
    expect(s.strips.a.amps).toBeGreaterThan(2);
    const two = gearState([runningState(0.5)], true);
    expect(two.strips.b.amps).toBeGreaterThan(0.5);
    expect(two.strips.b.amps).toBeLessThan(s.strips.a.amps);
  });
});
