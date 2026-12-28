// The things that come and go in the room, as the boxes their shade is worked out from, and which of them stand now. The light bake is of the empty room
// (`src/features/room/light.md`, "The room bakes empty"), so each thing brings its shade: a new place is a row in a list, a new thing a row in `SHAPES`.
import { placeSpec } from '@/worker/game/site/places';
import type * as placesTypes from '@/worker/game/site/places';
import type * as backwallTypes from '../backwall/backwall';
import { CABINET, RACK_PLACE } from '../backwall/plan';
import { DESK_D, FIG_AT, FRONT_Z, PED, RACK_SPOT, WEST_X } from '../roomplan';
import { BAYS, SHELF, bayOf, pcSpot } from '../spots';
import type { ShadeBox } from './boxshade';

type PlaceId = placesTypes.PlaceId;

/**
 * A thing in its own frame: x from its middle, y from the floor, z from its back to its front (units). `gap`: from its back to the wall behind it. `front`: how much
 * more of its wall's light comes from the front, where a tall thing stands, than from the sides (a power of the light that is left; 1: the same from all sides).
 */
export interface Shape {
  boxes: readonly ShadeBox[];
  gap: number;
  front?: number;
}

/** A PC on a board of a shelf (its top over the floor), and the board under it. */
const onBoard = (top: number): Shape => ({
  boxes: [{ x: [-7300, 7300], y: [top - 460, top + 12_100], z: [300, 6000], k: 0.9 }],
  gap: 0,
});

/** The backpack as it lies by the drawer unit (`backpack3d.ts`): its box, from the unit's west side. */
const PACK = { w: 4000, h: 6900, z0: 5350, z1: 10_650 };

export const SHAPES = {
  /** The full rack: an open frame, so some light comes through. */
  full: {
    boxes: [
      {
        x: [-RACK_PLACE.half, RACK_PLACE.half],
        y: [500, RACK_PLACE.h],
        z: [0, RACK_PLACE.d],
        k: 0.8,
      },
    ],
    gap: FRONT_Z - RACK_PLACE.z,
    front: 1.7,
  },
  half: {
    boxes: [
      {
        x: [-RACK_SPOT.w / 2, RACK_SPOT.w / 2],
        y: [900, RACK_SPOT.h],
        z: [0, RACK_SPOT.z1 - RACK_SPOT.z0],
        k: 0.9,
      },
    ],
    gap: RACK_SPOT.z0,
  },
  /** A PC on each board of a shelf (docs/ROOM_PLACES.md), and one that stands under the desk: the middle of the largest case that fits there. */
  low: onBoard(SHELF.tops[0]),
  mid: onBoard(SHELF.tops[1]),
  high: onBoard(SHELF.tops[2]),
  under: { boxes: [{ x: [0, 10_900], y: [0, 9000], z: [0, 4200], k: 1 }], gap: 2300 },
  /** The desk's drawer unit with the backpack at its west side. */
  drawers: {
    boxes: [
      { x: [-PED.w / 2, PED.w / 2], y: [0, RACK_SPOT.h + 400], z: [0, DESK_D - 700], k: 1 },
      {
        x: [-PED.w / 2 - PACK.w, -PED.w / 2],
        y: [0, PACK.h],
        z: [PACK.z0 - 300, PACK.z1 - 300],
        k: 0.9,
      },
    ],
    gap: 300,
  },
  cabinet: {
    boxes: [
      {
        x: [-CABINET.w / 2, CABINET.w / 2],
        y: [CABINET.legs, CABINET.legs + CABINET.h],
        z: [0, CABINET.z - 160],
        k: 1,
      },
    ],
    gap: 160,
  },
  /** The fig's crown (its pot has its own dark patch, `floorShadow`); `z` 0 is its trunk. */
  fig: { boxes: [{ x: [-4600, 4600], y: [9000, 26_000], z: [-4600, 4600], k: 0.45 }], gap: FIG_AT.x - WEST_X },
} as const satisfies Record<string, Shape>;

export type ShapeName = keyof typeof SHAPES;
export const SHAPE_NAMES = Object.keys(SHAPES).filter((k): k is ShapeName => k in SHAPES);

/** A thing that stands in the room: its shape, the middle of its back on the floor (world), and its turn. `free`: no wall is behind it that can take its shade (the glass). */
export interface ShadeAt {
  shape: ShapeName;
  x: number;
  z: number;
  turn: number;
  free?: boolean;
}

const ON = ['low', 'mid', 'high'] as const;

/** The shade of a PC off the desk and the bench. */
function pcShade(place: PlaceId, x1: number): ShadeAt[] {
  const bay = bayOf(place);
  if (!bay) {
    const at = pcSpot(place, { x1 });
    return at ? [{ shape: 'under', x: at.x, z: at.z, turn: 0, free: true }] : [];
  }
  const { x, z, turn } = BAYS[bay.bay].at;
  return [{ shape: ON[bay.board ?? 0] ?? 'low', x, z, turn }];
}

/** What stands at the desk's east end. */
function underDesk(half: boolean, x1: number): ShadeAt {
  return half
    ? { shape: 'half', x: x1 - RACK_SPOT.in + RACK_SPOT.w / 2, z: RACK_SPOT.z0, turn: 0, free: true }
    : { shape: 'drawers', x: x1 - PED.in + PED.w / 2, z: 300, turn: 0, free: true };
}

/** The things that stand in the room of today. `x1`: the desk's east end. */
export function shadesOf({ half, full, behind = false, pcs = [] }: backwallTypes.RacksShown, x1: number): ShadeAt[] {
  const gone = new Set(pcs.flatMap((p) => placeSpec(p)?.clears ?? [])),
    out = pcs.flatMap((p) => pcShade(p, x1));
  if (half || !gone.has('drawers')) {
    out.push(underDesk(half, x1));
  }
  if (!gone.has('fig')) {
    out.push({ shape: 'fig', x: FIG_AT.x, z: FIG_AT.z, turn: Math.PI / 2 });
  }
  if (full) {
    // (an eye behind the wall looks through it: no shade hangs there before the rack)
    out.push({ shape: 'full', x: RACK_PLACE.x, z: RACK_PLACE.z, turn: RACK_PLACE.turn, free: behind });
  } else if (!behind && !gone.has('cabinet')) {
    out.push({ shape: 'cabinet', x: CABINET.x + CABINET.w / 2, z: FRONT_Z - 160, turn: Math.PI });
  }
  return out;
}
