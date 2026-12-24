// What stands on a roof (`building.ts` calls it for each tier with room to spare), the largest first, each where the others leave room: a
// bulkhead with its door and its aerials (`bulkhead.ts`), a water tank (`tank.ts`), solar panels (`solar.ts`), then the plant (`plant.ts`)
// and an old roof's chimneys and deck (`oldRoof.ts`). Near the window
// a roof has one or two lamps, which light it at night (`Mass.lamps`).
import { sized } from './basics';
import { bulkAt, bulkhead, doorLamp, post, postAt } from './bulkhead';
import { fittings } from './fittings';
import type { Mass } from './mass';
import { chimneys, deck } from './oldRoof';
import { coolers, ducts, mushrooms, outdoorUnits, plantBoxes, skylights, vents } from './plant';
import { secondStream } from './roofing';
import type * as roofingTypes from './roofing';
import { solarFields } from './solar';
import { tank } from './tank';
import type { Building, Lamp, Place, Rect, RoofAt, RoofLamps } from './types';

type Roof = roofingTypes.Roof;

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

/** The roof's bulkhead and its post, and their lamps, the roof's first two: most door lamps are warm; a post's is a cold white. */
function heads(roof: Roof): void {
  const { b, fine, lamps } = roof,
    bulk = bulkAt(roof),
    lamp = postAt(roof),
    warm = 1 + (b.seed % 5 === 0 ? 0.75 : (b.seed % 7) * 0.04);
  if (bulk && fine) {
    lamps.push({ p: doorLamp(roof, bulk), light: warm });
  }
  if (lamp) {
    lamps.push({ p: lamp, light: 1.8 });
  }
  if (bulk) {
    bulkhead(roof, bulk, warm);
  }
  if (lamp) {
    post(roof, lamp, 1.8);
  }
}

/**
 * What stands on a roof, the largest first, each where the others leave room: a bulkhead with its aerials, a water tank on its frame (most
 * old roofs of brick and stone), solar panels (few roofs), an office's ducts, cooling towers and plant boxes, a row of air-conditioning units
 * on their rail, an old low roof's chimneys, a timber deck now and then. `fine`: near enough for the small things: the bulkhead's door under
 * its lamp, a second lamp on a post on a large roof, the machines' fans and louvres, skylights, vent pipes, mushroom vents. `close`: for the
 * smallest; then its fittings (`fittings.ts`). The roof's lamps: its first two, and `all` of them; the caller gives each face its nearest two
 * (`relight.ts`), and the roof and its parapet theirs.
 */
export function clutter(m: Mass, b: Building, { r, y, rand, fine, close }: RoofAt): RoofLamps {
  const w = r.x1 - r.x0,
    d = r.z1 - r.z0;
  if (w < 10 || d < 10) {
    return NO_LAMPS;
  }
  const large = Math.floor((w * d) / 350),
    old = b.style === 'tile' || b.style === 'grid',
    // (an old stone office tower's wide roof has an office's plant; a brick roof never)
    heavy = b.style === 'tile' ? false : large > (old ? 1 : 0),
    lamps: Lamp[] = [],
    more = secondStream(b),
    roof: Roof = { m, r, y, w, d, large, old, heavy, b, rand, fine, close, place: placer(r, rand), lamps, more };
  heads(roof);
  // (the tank before the plant: it is the roof's first thing after the bulkhead, and takes the room it needs)
  tank(roof);
  solarFields(roof);
  ducts(roof);
  coolers(roof);
  plantBoxes(roof);
  outdoorUnits(roof);
  chimneys(roof);
  deck(roof);
  if (fine) {
    skylights(roof);
    vents(roof);
    mushrooms(roof);
    fittings(roof);
  }
  const [first, second] = lamps;
  return {
    a: first?.p ?? NO_LAMPS.a,
    b: second?.p ?? NO_LAMPS.b,
    lights: [first?.light ?? 0, second?.light ?? 0],
    all: lamps,
  };
}
