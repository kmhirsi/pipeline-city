/* oxlint-disable import/max-dependencies -- the size of each thing and the place of it come from the module that builds it */
// The room that a PC or a rack takes at each place (docs/render/interact.md "In the hand"), in the place's own frame: what the lit places draw and what the pointer meets.
import type * as choices from '@/app/placeChoices';
import { into, outOf, turned } from '@/core/render/three/stand';
import type * as standTypes from '@/core/render/three/stand';
import type { V3 } from '@/core/render/three/rope';
import { RACK_PLACE } from '@/features/room/render/three/backwall/plan';
import { CASE_D, CASE_Z, RACK_SPOT } from '@/features/room/render/three/roomplan';
import type * as spots from '@/features/room/render/three/spots';
import { rackSpot } from '@/features/room/render/three/spots';
import { placeSpec } from '@/worker/game/site/places';
import { CASE, LAYOUT_TIER } from '../../layout/layout';
import { spotAt } from './places';
import { atTiers } from './tiers';
import type * as tiersTypes from './tiers';

type PlaceId = choices.Choice['id'];

/** A box at a place: its frame, and its low and its high corner in that frame (y up). */
export interface PlaceBox {
  id: PlaceId;
  at: standTypes.Stand;
  lo: V3;
  hi: V3;
}

/** The desk as it stands: its layout's east end, and the tiers of the PC on it. */
export interface DeskNow {
  geo: spots.Desk;
  tiers: tiersTypes.Tiers | null;
}

/** The foot of the case in the layout (world y): a larger case has it lower, and the desk with it. */
const footOf = (at: tiersTypes.Tiers | null): number => atTiers(at, () => -(CASE.y + CASE.h));

function pcBox(id: PlaceId, caseTier: number, desk: DeskNow): PlaceBox {
  const own = { tier: LAYOUT_TIER, caseTier };
  return atTiers(own, () => {
    const { at } = spotAt(id, desk.tiers),
      up = id === 'desk' ? footOf(desk.tiers) - footOf(null) : 0;
    return {
      id,
      at: { ...at, y: at.y + up },
      lo: [CASE.x, -(CASE.y + CASE.h), CASE_Z],
      hi: [CASE.x + CASE.w, -CASE.y, CASE_Z + CASE_D],
    };
  });
}

const RACK_SIZE = {
  half: { half: RACK_SPOT.w / 2, h: RACK_SPOT.h, d: RACK_SPOT.z1 - RACK_SPOT.z0 },
  full: { half: RACK_PLACE.half, h: RACK_PLACE.h, d: RACK_PLACE.d },
} as const;

function rackBoxAt(id: PlaceId, kind: 'half' | 'full', { geo }: DeskNow): PlaceBox {
  const { half, h, d } = RACK_SIZE[kind];
  return { id, at: rackSpot(id, geo), lo: [-half, 0, 0], hi: [half, h, d] };
}

/**
 * The box that the thing would take at a place. At a place that is not made for it, the box of a small PC there: the pointer meets it and hears why. Null: nothing to
 * meet (a whole bay, for what stands on its boards).
 */
export function boxFor(
  what: choices.InHand['what'],
  c: Pick<choices.Choice, 'id' | 'suits'>,
  desk: DeskNow,
): PlaceBox | null {
  if (what.kind !== 'pc' && c.suits) {
    return rackBoxAt(c.id, what.kind, desk);
  }
  const pc = placeSpec(c.id)?.takes.includes('pc') === true;
  return pc ? pcBox(c.id, what.kind === 'pc' ? what.caseTier : 0, desk) : null;
}

/** A box is met a little beside itself: a finger is thick, and a far place is small. */
const LOOSE = 500;

/** How far along the ray the box is; null: the ray misses it. */
function along({ at, lo, hi }: PlaceBox, from: V3, dir: V3): number | null {
  const o = into(at, from),
    d = turned(dir, -at.turn);
  let near = 0,
    far = Infinity;
  for (const k of [0, 1, 2] as const) {
    const a = (lo[k] - LOOSE - o[k]) / d[k],
      b = (hi[k] + LOOSE - o[k]) / d[k];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : null;
}

/** The eye is so near to a box (world units) that its light would fill the picture. */
const NEAR = 5000;

/** Does the eye stand in the box, or right before it? It looks at another wall then: this place shows no light. */
export function eyeIn({ at, lo, hi }: PlaceBox, eye: V3): boolean {
  const e = into(at, eye);
  return ([0, 1, 2] as const).every((k) => e[k] > lo[k] - NEAR && e[k] < hi[k] + NEAR);
}

/** The place whose box the ray meets first; null: none. A box that the ray begins in is not met. */
export function boxHit(boxes: readonly PlaceBox[], from: V3, dir: V3): PlaceId | null {
  let hit: PlaceId | null = null,
    least = Infinity;
  for (const box of boxes) {
    const t = along(box, from, dir);
    if (t !== null && t > 0 && t < least) {
      least = t;
      hit = box.id;
    }
  }
  return hit;
}

/** The middle of its top (world): the name of the place stands over it. */
export const topOf = ({ at, lo, hi }: PlaceBox): V3 => outOf(at, [(lo[0] + hi[0]) / 2, hi[1], (lo[2] + hi[2]) / 2]);
