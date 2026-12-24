import { assert, describe, expect, it } from 'vitest';
import { FLOOR_Y, WALL_T, WINDOW } from '../roomplan';
import {
  FLOOR_UP,
  GRID,
  M,
  STYLES,
  VIEW_TURN,
  avenueX,
  behindUs,
  blockRect,
  buildings,
  downtown,
  lamps,
  onCrossing,
  parked,
  streetZ,
  toFacade,
  toOutside,
  topOf,
  trees,
} from './plan';
import type * as planTypes from './plan';

/** Is a point (x, z) on a road or a pavement: in a street's or an avenue's width? */
const inStreet = (x: number, z: number): boolean => {
  const i = Math.round((x - GRID.av0) / GRID.px),
    j = Math.round((-z - GRID.street / 2) / GRID.pz);
  return Math.abs(x - avenueX(i)) < GRID.avenue / 2 || Math.abs(z - streetZ(j)) < GRID.street / 2;
};

/** Returns `value`, or fails the test with a clear message when it is missing. */
function must<T>(value: T): NonNullable<T> {
  if (value === undefined || value === null) {
    throw new Error('expected a value, got nothing');
  }
  return value;
}

/** The middle of a building's first tier. */
const mid = (b: planTypes.Building) => {
  assert.exists(b.tiers[0]);
  return [(b.tiers[0].x0 + b.tiers[0].x1) / 2, (b.tiers[0].z0 + b.tiers[0].z1) / 2] as const;
};

/** The mean. */
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** How far a one-tier building's height is from a whole number of storeys (0 for a stacked one). */
const storeyOff = (b: planTypes.Building, storey: number): number =>
  b.tiers.length === 1 ? Math.abs(topOf(b) / storey - Math.round(topOf(b) / storey)) : 0;

/** Whether a block stands across our street, near the window. */
const acrossOurStreet = (b: planTypes.Building): boolean => {
  assert.exists(b.tiers[0]);
  return b.tiers[0].z1 > -90 && Math.abs(mid(b)[0] - GRID.av0) < 300;
};

/** Whether a tier stands on our own block: the one the room's building is on. */
const onOurBlock = (t: planTypes.Tier): boolean => {
  const ours = blockRect(0, -1);
  return t.x1 > ours.x0 && t.x0 < ours.x1 && t.z1 > ours.z0 && t.z0 < ours.z1;
};

/** How far a tier's middle lies in front of our facade's plane (m): under 0 it is behind the window. */
const aheadOf = (t: planTypes.Tier): number =>
  ((t.x0 + t.x1) / 2) * Math.sin(VIEW_TURN) - ((t.z0 + t.z1) / 2) * Math.cos(VIEW_TURN);

/** A 20 m square, its middle `ahead` m out of our facade and `side` m along it. */
const squareAt = (ahead: number, side: number): planTypes.Rect => {
  const x = ahead * Math.sin(VIEW_TURN) + side * Math.cos(VIEW_TURN),
    z = -ahead * Math.cos(VIEW_TURN) + side * Math.sin(VIEW_TURN);
  return { x0: x - 10, x1: x + 10, z0: z - 10, z1: z + 10 };
};

/** Whether a tree stands on the pavement (a shrub, or one taller than 13.5 m, may stand in a park). */
const kerbTree = (t: { kind: string; h: number }): boolean => t.kind !== 'shrub' && t.h < 13.5;

/** Whether a place is on a pavement, or off the streets (in a park). */
function standsRight(p: { x: number; z: number }): boolean {
  const i = Math.round((p.x - GRID.av0) / GRID.px),
    j = Math.round((-p.z - GRID.street / 2) / GRID.pz);
  const dx = Math.abs(p.x - avenueX(i)),
    dz = Math.abs(p.z - streetZ(j));
  const onWalk =
    (dx > GRID.avenue / 2 - GRID.walk && dx < GRID.avenue / 2) ||
    (dz > GRID.street / 2 - GRID.walk && dz < GRID.street / 2);
  const inPark = !inStreet(p.x, p.z);
  return onWalk || inPark;
}

describe('outside plan', () => {
  it('puts the room on a high floor, its outer wall face at z = 0 of its own frame', () => {
    expect(toFacade(0, -FLOOR_Y, 0)[1]).toBeCloseTo(FLOOR_UP);
    expect(toFacade(0, 0, -WALL_T)[2]).toBeCloseTo(0);
    expect(toFacade(M, 0, 0)[0]).toBeCloseTo(1);
    // (the glass starts on a low upstand over the floor)
    expect(toFacade(0, -(WINDOW.y + WINDOW.h), 0)[1]).toBeGreaterThan(FLOOR_UP);
    // (high: over the roofs of a ten-storey block, under the downtown towers)
    expect(FLOOR_UP).toBeGreaterThan(60);
    expect(FLOOR_UP).toBeLessThan(200);
  });

  it('turns the building from the grid: the same heights and lengths, the look out between north and east', () => {
    expect(VIEW_TURN).toBeGreaterThan(0.3);
    expect(VIEW_TURN).toBeLessThan(1.2);
    const [x, y, z] = toOutside(M, 0, -WALL_T);
    expect(y).toBeCloseTo(toFacade(M, 0, -WALL_T)[1]);
    expect(Math.hypot(x, z)).toBeCloseTo(1);
    expect([x, z]).toStrictEqual([Math.cos(VIEW_TURN), Math.sin(VIEW_TURN)]);
    // (straight out of the window, 100 m: east of the room and north of it)
    const out = toOutside(0, 0, -WALL_T - 100 * M);
    expect(out[0]).toBeCloseTo(100 * Math.sin(VIEW_TURN));
    expect(out[2]).toBeCloseTo(-100 * Math.cos(VIEW_TURN));
  });

  it('knows a footprint that lies wholly behind our facade: no eye sees it, only its shadow', () => {
    const at = squareAt;
    expect(behindUs(at(-60, 0))).toBe(true);
    expect(behindUs(at(-60, 300))).toBe(true);
    expect(behindUs(at(60, 0))).toBe(false);
    expect(behindUs(at(60, -300))).toBe(false);
    // (one corner in front of the plane: a slanted eye sees it)
    expect(behindUs(at(-5, 0))).toBe(false);
    const bs = buildings();
    const back = bs.filter((b) => behindUs(must(b.tiers[0])));
    expect(back.length).toBeGreaterThan(50);
    expect(back.length).toBeLessThan(bs.length * 0.05);
  });

  it('lays the grid: our street under the window, blocks between the streets and avenues', () => {
    expect(streetZ(0) + GRID.street / 2).toBeCloseTo(0);
    const b = blockRect(0, 0);
    expect(b.z1).toBeCloseTo(-GRID.street);
    expect(b.x0).toBeCloseTo(avenueX(0) + GRID.avenue / 2);
    expect(b.x1 - b.x0).toBeCloseTo(GRID.px - GRID.avenue);
    expect(onCrossing(avenueX(1), streetZ(3))).toBe(true);
    expect(onCrossing(avenueX(1) + 40, streetZ(3))).toBe(false);
  });

  it('keeps every building on its block, its tiers stacked and set in, a whole number of storeys', () => {
    const bs = buildings();
    expect(bs.length).toBeGreaterThan(1500);
    for (const b of bs) {
      const s = STYLES[b.style];
      for (const t of b.tiers) {
        expect(t.x1).toBeGreaterThan(t.x0);
        expect(t.z1).toBeGreaterThan(t.z0);
        expect(inStreet((t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2)).toBe(false);
        // (never on our own block; a block a little behind our facade is built, for its shadow)
        expect(onOurBlock(t)).toBe(false);
        expect(aheadOf(t)).toBeGreaterThan(-400);
      }
      expect(must(b.tiers[0]).y0).toBe(0);
      for (let i = 1; i < b.tiers.length; i++) {
        const t = must(b.tiers[i]),
          below = must(b.tiers[i - 1]);
        expect(t.y0).toBeCloseTo(below.y1);
        expect(t.x0).toBeGreaterThanOrEqual(below.x0);
        expect(t.x1).toBeLessThanOrEqual(below.x1);
      }
      expect(storeyOff(b, s.storey)).toBeLessThan(1e-6);
    }
  });

  it('builds tall downtown and lower out in the city', () => {
    const bs = buildings();
    const core = bs.filter((b) => downtown(...mid(b)) > 0.6).map((b) => topOf(b)),
      out = bs.filter((b) => downtown(...mid(b)) < 0.05).map((b) => topOf(b));
    expect(avg(core)).toBeGreaterThan(avg(out) * 2.5);
    expect(Math.max(...core)).toBeGreaterThan(350);
    // the blocks across our street are below the window, and the town near it mostly is: the window looks over its roofs
    const across = bs.filter((b) => acrossOurStreet(b)).map((b) => topOf(b));
    expect(Math.max(...across)).toBeLessThan(FLOOR_UP);
    const within = (m: number) =>
      bs.filter((b) => Math.hypot(mid(b)[0] - GRID.av0, mid(b)[1]) < m).map((b) => topOf(b));
    const near = within(700);
    expect(near.filter((h) => h > FLOOR_UP).length).toBeLessThan(near.length * 0.02);
    // a few towers further on rise over it, and they stand against the sky
    expect(within(1500).filter((h) => h > FLOOR_UP).length).toBeGreaterThan(5);
  });

  it('stands the trees and lamps on pavements, off the roads and the crossings', () => {
    for (const p of [...trees().filter((t) => kerbTree(t)), ...lamps()]) {
      expect(standsRight(p)).toBe(true);
    }
  });

  it('parks the cars on the roads, clear of the crossings', () => {
    const cs = parked();
    expect(cs.length).toBeGreaterThan(80);
    for (const c of cs) {
      expect(inStreet(c.x, c.z)).toBe(true);
      expect(onCrossing(c.x, c.z)).toBe(false);
    }
  });
});
