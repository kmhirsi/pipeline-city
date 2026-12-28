// Where each place of the room is (docs/ROOM_PLACES.md): the 3D side of `worker/game/site/places.ts`, one row a place. The room's walls have bays; a bay's frame
// (`Stand`) is on the floor at the foot of its wall: x to the right of who looks at the wall, y up from the floor, z out of the wall. All that stands in a bay is told in
// that frame, so a shelf, a PC, a rack and their cords are the same at every wall. Pure.
import { outOf, within } from '@/core/render/three/stand';
import type { Room } from '@/core/render/three/camera';
import type * as standTypes from '@/core/render/three/stand';
import type { V3 } from '@/core/render/three/rope';
import type { PlaceId } from '@/worker/game/site/places';
import { BENCH, FLOOR_Y, FRONT_Z, PC2_SPOT, RACK_SPOT, WEST_X } from './roomplan';

type Stand = standTypes.Stand;

/** A stretch of wall that takes a shelf for PCs, or a full rack (`a`, `b`, `c`). */
export type BayId = 'a' | 'b' | 'c' | 'd' | 'e' | 'w';

/** A bay: the foot of its wall, and how many boards its shelf has. `from`: the eye comes to its PCs from this side (an angle), past what is before them. */
export interface Bay {
  at: Stand;
  boards: 2 | 3;
  from?: number;
}

const FLOOR = -FLOOR_Y;
/** A bay of the back wall, its middle at `x`: it looks to the glass. */
const back = (x: number, boards: Bay['boards']): Bay => ({ at: { x, y: FLOOR, z: FRONT_Z, turn: Math.PI }, boards });

export const BAYS: Readonly<Record<BayId, Bay>> = {
  a: back(-19_500, 3),
  b: back(-4000, 3),
  c: back(11_500, 3),
  // (under the air conditioner)
  d: back(27_350, 2),
  // (clear of the trunk on the east wall; that wall's own shelf is before it, on its east side)
  e: { ...back(42_250, 2), from: 0.22 },
  w: { at: { x: WEST_X, y: FLOOR, z: 33_200, turn: Math.PI / 2 }, boards: 3 },
};

/**
 * The shelf (78 x 32 cm): its frame's width, its back and its front off the wall, the height of the frame for so many boards, how thick a board and a post are, and
 * the tops of its boards over the floor.
 */
export const SHELF = {
  w: 14_586,
  z0: 400,
  z1: 6160,
  h: { 2: 27_500, 3: 40_950 },
  board: 420,
  post: 300,
  tops: [1300, 14_800, 28_300],
} as const;

/** On a board: the case's side with its ports (every case has it there, whatever its width), and how far its back is off the wall. West of it is the cords' gap. */
export const ON_BOARD = { ports: -5800, back: 640 } as const;
/** A half rack at the foot of a shelf stands on the floor, this far off the wall; a full rack leaves 40 cm behind it. */
const HALF_OFF = RACK_SPOT.z0,
  FULL_OFF = 7480;
/** Under the desk a PC stands clear of the plugs in the wall's plates, with its ports this far in from the desk's east end. */
const UNDER = { ports: 12_300, z: 2300 } as const;

/** The bay of a place, and its board (0: the foot of the shelf; none: the whole bay). */
export interface InBay {
  bay: BayId;
  board: number | null;
}
const LEVELS = ['low', 'mid', 'high'];
const isBay = (s: string): s is BayId => s in BAYS;

/** Null: the place is at no bay (`desk`, `bench`, `under`). */
export function bayOf(place: PlaceId): InBay | null {
  const [bay = '', level] = place.split('-');
  return isBay(bay) ? { bay, board: level === undefined ? null : LEVELS.indexOf(level) } : null;
}

/** From which side the eye comes to a PC at `place`: an angle, 0 is straight on. */
export function sideFrom(place: PlaceId): number {
  const at = bayOf(place);
  return at ? (BAYS[at.bay].from ?? 0) : 0;
}

/** What the eye keeps out of at the bays with a PC (`pcs`): each shelf, but not the one of the place `open`, whose PC the eye goes to. */
export function shelfBlocks(pcs: readonly PlaceId[], open: PlaceId | null): Room[] {
  const free = open === null ? undefined : bayOf(open)?.bay,
    bays = new Set(pcs.flatMap((p) => bayOf(p)?.bay ?? []));
  return [...bays]
    .filter((b) => b !== free)
    .map((b) => {
      const { at, boards } = BAYS[b],
        p = outOf(at, [-SHELF.w / 2, 0, 0]),
        q = outOf(at, [SHELF.w / 2, SHELF.h[boards], SHELF.z1]);
      return {
        x0: Math.min(p[0], q[0]),
        x1: Math.max(p[0], q[0]),
        y0: p[1],
        y1: q[1],
        z0: Math.min(p[2], q[2]),
        z1: Math.max(p[2], q[2]),
      };
    });
}

/** The desk of the room as it stands: the layout's x of its east end (it follows the case that stands on it). */
export interface Desk {
  x1: number;
}

/**
 * Where a PC stands: the foot of its case's corner at the back, on the side of its ports. Null: on the desk, where the layout has it. (`world/places.ts` makes the
 * machine's own origin of it.)
 */
export function pcSpot(place: PlaceId, { x1 }: Desk): Stand | null {
  if (place === 'desk') {
    return null;
  }
  if (place === 'bench') {
    return { x: PC2_SPOT.x0, y: -BENCH.top, z: PC2_SPOT.z0, turn: 0 };
  }
  const at = bayOf(place);
  if (!at) {
    return { x: x1 - UNDER.ports, y: FLOOR, z: UNDER.z, turn: 0 };
  }
  const y = SHELF.tops[at.board ?? 0] ?? 0;
  return within(BAYS[at.bay].at, { x: ON_BOARD.ports, y, z: ON_BOARD.back, turn: 0 });
}

/** Where a rack stands: the middle of its back on the floor. */
export function rackSpot(place: PlaceId, { x1 }: Desk): Stand {
  const at = bayOf(place);
  if (!at) {
    return { x: x1 - RACK_SPOT.in + RACK_SPOT.w / 2, y: FLOOR, z: RACK_SPOT.z0, turn: 0 };
  }
  return within(BAYS[at.bay].at, { x: 0, y: 0, z: at.board === null ? FULL_OFF : HALF_OFF, turn: 0 });
}

/** The wall circuit's plate for a bay (its middle on the wall): beside a full rack, else behind the PC at the shelf's foot. */
export const plateOf = (bay: BayId, full: boolean): V3 => outOf(BAYS[bay].at, [full ? 8900 : -4300, 9000, 0]);
