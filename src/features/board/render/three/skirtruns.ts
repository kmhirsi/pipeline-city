// The way of the cords of a PC that stands on a shelf or under the desk (docs/ROOM_PLACES.md): from the foot of the column's raceway (`benchruns.ts`) in a trunk
// over the skirting, along the walls to the PC's place, and there up a duct beside the shelf's boards. To the west it is the bench's own trunk, which goes on; to the
// east it goes along the foot of the glass, up the east wall behind the bed and back along the back wall, so it never meets the room's door. Pure (world, y up).
import type { Solid, V3 } from '@/core/render/three/rope';
import { outOf } from '@/core/render/three/stand';
import type * as standTypes from '@/core/render/three/stand';
import { EAST_X, FRONT_Z, WEST_X } from '@/features/room/render/three/roomplan';
import { BAYS, SHELF, bayOf, pcSpot } from '@/features/room/render/three/spots';
import type * as spotTypes from '@/features/room/render/three/spots';
import type { PlaceId } from '@/worker/game/site/places';
import { RISER, TRUNK } from './benchruns';

type Stand = standTypes.Stand;

type CordId = 'video' | 'lan' | 'pcmains';
type BayId = spotTypes.BayId;

/** The middle of what goes in the trunk, off its wall. */
const IN = TRUNK.depth / 2;

/** The duct at the shelf's back, in the gap for the cords, in the bay's own frame: its ends (x), its depth, how far over the top board it goes, and how high at a small switch. */
export const DUCT = { x0: -6950, x1: -6050, z0: 0, z1: 360, over: 1900, atSwitch: 24_100 } as const;
/** Each cord's place in it, and how high over its board it comes out: the plugs of loose ones lie one behind the other on the board. */
const OUT: Readonly<Record<CordId, { x: number; up: number }>> = {
  video: { x: -6800, up: 1500 },
  lan: { x: -6490, up: 1100 },
  pcmains: { x: -6220, up: 700 },
};
/** Under the desk the cords come out of the trunk's top, this far west of the case. */
const GAP: Readonly<Record<CordId, number>> = { pcmains: 380, lan: 860, video: 1280 };

/** The corners of the trunk's way from the column to a bay's duct. */
function corners(bay: BayId): V3[] {
  const { y } = TRUNK;
  return bay === 'w'
    ? [[WEST_X + IN, y, IN]]
    : [
        [EAST_X - IN, y, IN],
        [EAST_X - IN, y, FRONT_Z - IN],
      ];
}

/** Where a cord of a PC comes out of what holds it, and its way to there from the foot of the column's raceway (the room's points). */
export interface CordWay {
  at: V3;
  dir: V3;
  way: V3[];
}

/** The way of the cord `id` of a PC on a shelf, or of one under the desk whose side with the ports is at `ports` (x). */
export function cordWay(place: PlaceId, id: CordId, ports: number): CordWay {
  const from: V3 = [RISER.x, TRUNK.y, IN],
    in_ = bayOf(place);
  if (in_) {
    const { at } = BAYS[in_.bay],
      { x, up } = OUT[id],
      h = (SHELF.tops[in_.board ?? 0] ?? 0) + up,
      foot = outOf(at, [x, 0, IN]),
      low: V3 = [foot[0], TRUNK.y, foot[2]],
      end = outOf(at, [x, h, DUCT.z1]);
    return {
      at: end,
      dir: [Math.sin(at.turn), 0, Math.cos(at.turn)],
      way: [from, ...corners(in_.bay), low, outOf(at, [x, h, IN]), end],
    };
  }
  const x = ports - GAP[id],
    end: V3 = [x, TRUNK.y + TRUNK.half, IN];
  return { at: end, dir: [0, 1, 0], way: [from, [x, TRUNK.y, IN], end] };
}

type Span = readonly [number, number];

/** A box of a bay's own frame, in the room (`z`: as deep as the duct). */
function boxIn(at: Stand, [[x0, x1], [y0, y1]]: readonly [Span, Span], [z0, z1]: Span = [DUCT.z0, DUCT.z1]): Solid {
  const a = outOf(at, [x0, y0, z0]),
    b = outOf(at, [x1, y1, z1]);
  return {
    min: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])],
    max: [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])],
  };
}

/** The highest board that a PC of `places` stands on in the bay. */
const topOf = (bay: BayId, places: readonly PlaceId[]): number =>
  Math.max(0, ...places.map((p) => bayOf(p)).map((b) => (b?.bay === bay ? (SHELF.tops[b.board ?? 0] ?? 0) : 0)));

/** The ducts of the bays with a PC, as far up as one stands, or as the leads of a small switch need. */
export function ducts({ pcs, switches }: Pick<AtWalls, 'pcs' | 'switches'>): Solid[] {
  const bays = new Set(pcs.flatMap((p) => bayOf(p)?.bay ?? [])),
    foot = TRUNK.y + TRUNK.half - 40 - BAYS.a.at.y;
  return [...bays].map((bay) => {
    const top = Math.max(topOf(bay, pcs) + DUCT.over, switches.includes(bay) ? DUCT.atSwitch : 0);
    return boxIn(BAYS[bay].at, [
      [DUCT.x0, DUCT.x1],
      [foot, top],
    ]);
  });
}

/** The gland that each cord of these PCs comes out of its duct through: half its side, and how far it stands out. */
const GLAND = { half: 135, out: 70 } as const;
export const glands = (places: readonly PlaceId[]): Solid[] =>
  places
    .map((p) => bayOf(p))
    .filter((on) => on !== null)
    .flatMap(({ bay, board }) =>
      Object.values(OUT).map(({ x, up }) => {
        const y = (SHELF.tops[board ?? 0] ?? 0) + up,
          { half, out } = GLAND,
          face: [Span, Span] = [
            [x - half, x + half],
            [y - half, y + half],
          ];
        return boxIn(BAYS[bay].at, face, [DUCT.z1 - 20, DUCT.z1 + out]);
      }),
    );

/** Where the trunk ends in a bay: at the far side of its duct, or past the plate of a half rack that stands at its foot (`halves`). */
const PAST_PLATE = 6150;
function endAt(bay: BayId, halves: readonly PlaceId[]): V3 {
  if (bay === 'w') {
    return outOf(BAYS.w.at, [DUCT.x0, 0, 0]);
  }
  return outOf(BAYS[bay].at, [halves.some((p) => bayOf(p)?.bay === bay) ? PAST_PLATE : DUCT.x1, 0, 0]);
}

/** What needs the trunk and the ducts: the PCs off the desk and the bench, the half racks at the foot of a wall's bay, and the shelves with a small switch. */
export interface AtWalls {
  pcs: readonly PlaceId[];
  halves: readonly PlaceId[];
  switches: readonly BayId[];
}

/** The trunk over the skirting, as far as these need it: the bench's own part is not in it (`benchHolds`). */
export function skirtTrunk({ pcs, halves }: Omit<AtWalls, 'switches'>, desk: spotTypes.Desk): Solid[] {
  const [low, high] = [TRUNK.y - TRUNK.half, TRUNK.y + TRUNK.half],
    d = TRUNK.depth,
    bays = [...pcs, ...halves].flatMap((p) => bayOf(p)?.bay ?? []),
    out: Solid[] = [];
  const east = bays.filter((b) => b !== 'w'),
    under = pcs.includes('under') ? (pcSpot('under', desk)?.x ?? 0) - GAP.pcmains + 200 : null;
  if (bays.includes('w')) {
    out.push(
      { min: [WEST_X, low, 0], max: [TRUNK.x0, high, d] },
      { min: [WEST_X, low, d], max: [WEST_X + d, high, endAt('w', halves)[2]] },
    );
  }
  if (east.length > 0) {
    out.push(
      { min: [RISER.x + RISER.half, low, 0], max: [EAST_X, high, d] },
      { min: [EAST_X - d, low, d], max: [EAST_X, high, FRONT_Z - d] },
      { min: [Math.min(...east.map((b) => endAt(b, halves)[0])), low, FRONT_Z - d], max: [EAST_X, high, FRONT_Z] },
    );
  } else if (under !== null) {
    out.push({ min: [RISER.x + RISER.half, low, 0], max: [under, high, d] });
  }
  return out;
}
