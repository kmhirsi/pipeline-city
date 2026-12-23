// What stands on a roof (`building.ts` calls it for each tier with room to spare), the largest first, each where the others leave room: a
// bulkhead with its door and its aerials (`bulkhead.ts`), solar panels (`solar.ts`), then the plant (`plant.ts`, `tank.ts`). Near the window
// a roof has one or two lamps, which light it at night (`Mass.lamps`).
import { sized } from './basics';
import { bulkAt, bulkhead, doorLamp, post, postAt } from './bulkhead';
import type { Mass } from './mass';
import { ducts, mushrooms, outdoorUnits, plantBoxes, skylights, vents } from './plant';
import type { Roof } from './roofing';
import { solarFields } from './solar';
import { tank } from './tank';
import type { Building, Place, Rect, RoofAt, RoofLamps } from './types';

/** A parapet's height over its roof (m); how far from the window a roof gets its plant and tanks, its small things, and its smallest. */
export const PARAPET = 1.1,
  CLUTTER = 900,
  FINE = 420,
  CLOSE = 200;

/** A roof with no lamp. */
export const NO_LAMPS: RoofLamps = { a: [0, 0, 0], b: [0, 0, 0], lights: [0, 0] };

/** The places on a roof r, each away from its parapet and from what stands there already (see `Place`). */
function placer(r: Rect, rand: () => number): Place {
  const w = r.x1 - r.x0,
    d = r.z1 - r.z0,
    used: Rect[] = [];
  return (pw, pd, pick = rand) => {
    if (pw > w - 2.4 || pd > d - 2.4) {
      return null;
    }
    for (let i = 0; i < 8; i++) {
      const q = sized(
        [r.x0 + 1.2 + pw / 2 + pick() * (w - 2.4 - pw), r.z0 + 1.2 + pd / 2 + pick() * (d - 2.4 - pd)],
        [pw, pd],
      );
      if (used.every((u) => q.x1 + 0.7 < u.x0 || q.x0 - 0.7 > u.x1 || q.z1 + 0.7 < u.z0 || q.z0 - 0.7 > u.z1)) {
        used.push(q);
        return q;
      }
    }
    return null;
  };
}

/**
 * What stands on a roof, the largest first, each where the others leave room: a bulkhead with its aerials, solar panels, ducts, plant boxes, a
 * water tank on its frame, a row of air-conditioning units on their rail. `fine`: near enough for the small things: the bulkhead's door under
 * its lamp, a second lamp on a post on a large roof, the machines' fans and louvres, skylights, vent pipes, mushroom vents. `close`: for the
 * smallest. The roof's lamps: all that is made here is in their light, and the roof and its parapet take them from the caller.
 */
export function clutter(m: Mass, b: Building, { r, y, rand, fine, close }: RoofAt): RoofLamps {
  const w = r.x1 - r.x0,
    d = r.z1 - r.z0;
  if (w < 10 || d < 10) {
    return NO_LAMPS;
  }
  const roof: Roof = { m, r, y, w, d, large: Math.floor((w * d) / 350), b, rand, fine, close, place: placer(r, rand) };
  // the lamps' places first: a vertex takes them as it is made. Most door lamps are warm; a post's is a cold white
  const bulk = bulkAt(roof),
    lamp = postAt(roof),
    warm = 1 + (b.seed % 5 === 0 ? 0.75 : (b.seed % 7) * 0.04);
  const lit: RoofLamps = {
    a: bulk && fine ? doorLamp(roof, bulk) : NO_LAMPS.a,
    b: lamp ?? NO_LAMPS.b,
    lights: [bulk && fine ? warm : 0, lamp ? 1.8 : 0],
  };
  m.lamps(lit);
  if (bulk) {
    bulkhead(roof, bulk, warm);
  }
  if (lamp) {
    post(roof, lamp, 1.8);
  }
  solarFields(roof);
  ducts(roof);
  plantBoxes(roof);
  tank(roof);
  outdoorUnits(roof);
  if (fine) {
    skylights(roof);
    vents(roof);
    mushrooms(roof);
  }
  m.lamps(NO_LAMPS);
  return lit;
}
