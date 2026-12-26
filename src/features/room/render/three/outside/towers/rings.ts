// The city's buildings (`../plan.ts` places them, `building.ts` builds each) on one material (`facade.ts`), a mesh for each ring
// round the window (`../sweep.ts` cuts each to what the camera sees). A building is its tiers' walls, each wall's facade painted by the
// shader (`facadeMaterial`): its windows in bays and storeys on slim mullions, the glass over a room seen in depth (interior mapping) with its
// blind or curtains, mirroring the sky, the street's far side and the city's skyline beyond, with the sun's glare and a rare pane's short glint (under the bloom's threshold) on it; the
// walls in panels and tiles with their joints, slab edges and stains. At night its rooms are lit by each building's own habit (whole floors, zones,
// desks or stacks; a home room by room), gathered in patches, each in its lamp's colour, and some turn on or off as the night goes. Far away each
// pattern fades to its average where its scale is under a pixel, so it does not shimmer. The sky's light falls off down a wall toward the street.
// A flat block near the window has its balconies. On the roofs: a parapet, a membrane, gravel, sedum or pavers, a stair and lift bulkhead with its
// door and its aerials, ducts, plant boxes, water tanks of staves on their frames, solar panels in framed modules, skylights, vents,
// air-conditioning units. The near roofs have the room's detail: the membrane's seams, patches and drains and its flashing up the parapet, the
// rain's ponds and grime, a framed steel door on a step with a lamp and a canopy over it, plant boxes on kerbs with their louvres and fans
// (grilles the shader draws on a quad, `grille.ts`), vent pipes in their boots and mushroom vents; at night the door's lamp and a lamp on a
// post each light a pool of the roof (`Mass.lamps`); the towers' masts, spires, lit lanterns and plant
// screens, their LED bands, the red beacons blinking at night. The tall landmarks wear their own light after dark (a floodlit head, lit edges, a
// lit crown; the tallest's a stepped spire), so the skyline is known by its shapes. A quiet few signs of abstract glyphs (no real words), neon or lit boxes, and shop fronts
// each in its own light. A thin lit thing keeps a pixel's width far off, or it would flash as the view moves.
import type { BufferGeometry, Sphere } from 'three';
import { Casters } from '../casters';
import type * as castersTypes from '../casters';
import { reachOf, shows } from '../seen';
import type * as seenTypes from '../seen';
import { ballOf } from '../sweep';
import { block, building } from './building';
import { Mass } from './mass';
import { awayOf, isPlain, midOf, ringsOf } from './ringplan';
import type { Building, CityDetail, SignWash } from './types';

type Seen = seenTypes.Seen;

/**
 * A ring's buildings: their geometry, each building's ball, and where each one's vertices start in it (then their end). `from`: the ring's
 * inner edge (m from the window): no building of it is nearer.
 */
export interface MassRing {
  geometry: BufferGeometry;
  balls: Sphere[];
  at: number[];
  from: number;
  /** What casts the ring's shadows, when the ring holds only what the window sees (`seen.ts`); null: the ring casts its own. */
  cast: castersTypes.CastRing | null;
}

/** How the rings are built: their detail, the ms between two turns, and what the window sees of the plan (none: all of it is built). */
export interface MassOptions {
  detail?: CityDetail;
  budget?: number;
  seen?: Seen | null;
}

/** The buildings, one geometry for each ring round the window, each ring's buildings in their bearing's order. `washes` takes the signs that light a wall (`signlight.ts`). */
export const massGeometries = (
  bs: readonly Building[],
  washes: SignWash[] = [],
  detail: CityDetail = 'high',
): MassRing[] => massNow(bs, washes, { detail });

/** `massSteps` in one go. */
export function massNow(bs: readonly Building[], washes: SignWash[], options: MassOptions): MassRing[] {
  const run = massSteps(bs, washes, { ...options, budget: Infinity });
  let step = run.next();
  while (step.done !== true) {
    step = run.next();
  }
  return step.value;
}

/** A ring as it is built. */
class RingWork {
  private readonly m = new Mass();
  private readonly balls: Sphere[] = [];
  private readonly at = [0];
  private readonly cast = new Casters();

  /** One more building, whole or (`plain`) a block: what the window sees of it (`seen`; none: all of it), and all of it for the sun. */
  add(b: Building, { plain, seen, washes }: { plain: boolean; seen: Seen | null; washes: SignWash[] }): void {
    const { m } = this,
      from = m.vertices,
      under = seen?.under(b) ?? -Infinity,
      hidden = under > reachOf(b),
      casts = seen?.casts(b) === true;
    if (hidden && !casts) {
      return;
    }
    // (a sign that nobody sees lights a wall that nobody sees)
    m.washes = hidden ? [] : washes;
    (plain ? block : building)(m, b, awayOf(b));
    if (casts) {
      this.cast.add(m.positions, from, m.vertices);
    }
    if (seen) {
      m.thin(from, (v) => shows(m.positions, v, under));
    }
    if (!seen || m.vertices > from) {
      this.balls.push(ballOf(m.positions, from, m.vertices));
      this.at.push(m.vertices);
    }
  }

  done(from: number): MassRing {
    return { geometry: this.m.geometry(), balls: this.balls, at: this.at, from, cast: this.cast.ring() };
  }
}

/**
 * `massGeometries` a building at a time: it yields when `budget` ms have passed since its last yield (or its start), so a caller can give the page
 * a turn. The boot builds the rings while the baked textures load (`OutsideView.make`): a turn every 20 ms lets that load go on.
 */
export function* massSteps(
  bs: readonly Building[],
  washes: SignWash[] = [],
  { detail = 'high', budget = 20, seen = null }: MassOptions = {},
): Generator<void, MassRing[]> {
  const out: MassRing[] = [];
  let since = performance.now();
  for (const ring of ringsOf(bs, detail === 'low')) {
    const work = new RingWork();
    for (const b of ring.bs.toSorted((p, q) => midOf(p) - midOf(q))) {
      work.add(b, { plain: isPlain(b, detail), seen, washes });
      if (performance.now() - since >= budget) {
        yield;
        since = performance.now();
      }
    }
    out.push(work.done(ring.from));
  }
  return out;
}
