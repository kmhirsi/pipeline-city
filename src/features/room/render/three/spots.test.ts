import { describe, expect, it } from 'vitest';
import { into, outOf, seenAt, seenFrom } from '@/core/render/three/stand';
import type * as standTypes from '@/core/render/three/stand';
import type { V3 } from '@/core/render/three/rope';
import { PLACES, placeSpec } from '@/worker/game/site/places';
import type * as placesTypes from '@/worker/game/site/places';
import { BREAKERS, COOLER, RACK_PLACE } from './backwall/plan';
import { BED, BOOKCASE, DOOR, EAST_X, FLOOR_Y, FRONT_Z, PC2_SPOT, RACK_SPOT, WEST_X } from './roomplan';
import { BAYS, SHELF, bayOf, pcSpot, plateOf, rackSpot } from './spots';

type PlaceId = placesTypes.PlaceId;
interface Floor {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}
const DESK = { x1: 10_380 };
/** The full tower, and the Micro tower under the desk. */
const CASE = { w: 12_690, h: 12_210, d: 4900 },
  MICRO = { w: 10_890, h: 9100, d: 4200 };

function box(at: standTypes.Stand, a: V3, b: V3): Floor {
  const [p, q] = [outOf(at, a), outOf(at, b)];
  return {
    x0: Math.min(p[0], q[0]),
    x1: Math.max(p[0], q[0]),
    y0: Math.min(p[1], q[1]),
    y1: Math.max(p[1], q[1]),
    z0: Math.min(p[2], q[2]),
    z1: Math.max(p[2], q[2]),
  };
}
const meet = (a: Floor, b: Floor): boolean =>
  a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.y0 < b.y1 - 1 && b.y0 < a.y1 - 1 && a.z0 < b.z1 - 1 && b.z0 < a.z1 - 1;

/** What stands at a place, with the plugs beside a PC. */
function body(id: PlaceId, kind: 'pc' | 'half' | 'full'): Floor {
  if (kind === 'pc') {
    const c = id === 'under' ? MICRO : CASE;
    return box(pcSpot(id, DESK) ?? { x: -2810, y: -6860, z: 2200, turn: 0 }, [-1100, 0, 0], [c.w, c.h, c.d]);
  }
  const at = rackSpot(id, DESK);
  return kind === 'half'
    ? box(at, [-RACK_SPOT.w / 2, 0, 0], [RACK_SPOT.w / 2, RACK_SPOT.h, RACK_SPOT.z1 - RACK_SPOT.z0])
    : box(at, [-RACK_PLACE.half, 0, 0], [RACK_PLACE.half, RACK_PLACE.h, RACK_PLACE.d]);
}
const ALL = PLACES.flatMap(({ id, takes }) => takes.map((kind) => ({ id, kind, at: body(id, kind) })));
/** Can both be taken at a time? */
const together = (a: PlaceId, b: PlaceId): boolean =>
  a !== b && placeSpec(a)?.excludes.includes(b) !== true && placeSpec(b)?.excludes.includes(a) !== true;
/** The places whose things are in the one that stands at `a`. */
const over = (a: (typeof ALL)[number]): string[] =>
  ALL.filter((b) => together(a.id, b.id) && meet(a.at, b.at)).map((b) => `${a.id} ${b.id}`);
const inRoom = ({ x0, x1, z1 }: Floor): boolean => x0 > WEST_X && x1 < EAST_X && z1 < FRONT_Z;

const INNER = SHELF.w / 2 - SHELF.post;
/** The room that a full tower at this place leaves to the posts, to the shelf's front and to the board over it. */
function spare(id: PlaceId): number[] {
  const stand = pcSpot(id, DESK),
    at = bayOf(id);
  if (!stand || !at) {
    return [];
  }
  const [x, y, z] = into(BAYS[at.bay].at, [stand.x, stand.y, stand.z]),
    top = SHELF.tops[(at.board ?? 0) + 1] ?? SHELF.h[3] + SHELF.board;
  return [INNER - x - CASE.w, x - 1113 + INNER, SHELF.z1 - z - CASE.d, top - SHELF.board - y - CASE.h];
}

const FRAMES = Object.values(BAYS).map(({ at, boards }) =>
  box(at, [-SHELF.w / 2, 0, SHELF.z0], [SHELF.w / 2, SHELF.h[boards], SHELF.z1]),
);
const F = -FLOOR_Y,
  /** What stays in the room: the door's swing, the bed, the bookcase, the breaker panel, the air conditioner. */
  STAYS: Floor[] = [
    { x0: WEST_X, x1: WEST_X + DOOR.z1 - DOOR.z0, y0: F, y1: -DOOR.top, z0: DOOR.z0, z1: DOOR.z1 },
    { x0: BED.x, x1: BED.x + BED.w, y0: F, y1: 0, z0: 0, z1: BED.z1 },
    { x0: WEST_X, x1: BOOKCASE.x + BOOKCASE.w, y0: F, y1: -BOOKCASE.top, z0: BOOKCASE.z0, z1: BOOKCASE.z1 },
    { x0: BREAKERS.x, x1: BREAKERS.x + BREAKERS.w, y0: F, y1: 40_000, z0: FRONT_Z - 1000, z1: FRONT_Z },
    { x0: COOLER.x, x1: EAST_X, y0: -COOLER.y - COOLER.h, y1: 40_000, z0: FRONT_Z - COOLER.d, z1: FRONT_Z },
  ];

describe('the places in the room', () => {
  it('has a spot for every place, in the room, and no two in each other that can be taken together', () => {
    expect(ALL.flatMap((a) => over(a))).toStrictEqual([]);
    expect(ALL.filter((a) => !inRoom(a.at)).map((a) => a.id)).toStrictEqual([]);
  });
  it('keeps the places of today: the bench, the rack under the desk and the full rack', () => {
    expect(pcSpot('bench', DESK)).toStrictEqual({ x: PC2_SPOT.x0, y: 7480 - FLOOR_Y, z: PC2_SPOT.z0, turn: 0 });
    expect(rackSpot('under', DESK).x).toBe(DESK.x1 - RACK_SPOT.in + RACK_SPOT.w / 2);
    const c = rackSpot('c', DESK);
    expect([Math.round(c.x), c.z, c.turn]).toStrictEqual([RACK_PLACE.x, RACK_PLACE.z, RACK_PLACE.turn]);
    expect(plateOf('c', true).map((x) => Math.round(x))).toStrictEqual([2600, 9000 - FLOOR_Y, FRONT_Z]);
  });
  it('puts each case with its plugs between the posts and the boards of its shelf', () => {
    expect(Math.min(...PLACES.filter((p) => p.takes.includes('pc')).flatMap((p) => spare(p.id)))).toBeGreaterThan(50);
  });
  it('has no shelf in another one or in what stays in the room', () => {
    expect(FRAMES.filter((a, k) => [...STAYS, ...FRAMES.slice(k + 1)].some((b) => meet(a, b)))).toStrictEqual([]);
  });
  it('takes a view to a thing that looks another way, and back', () => {
    const { at } = BAYS.w,
      v = { x: 4000, y: -3000, z: 500, yaw: 0.2, pitch: 0.1, height: 5000, fov: 20 },
      w = seenAt(v, at);
    expect(w.yaw).toBeCloseTo(0.2 + Math.PI / 2);
    expect([w.x, w.z].map((x) => Math.round(x))).toStrictEqual([WEST_X + 500, 33_200 - 4000]);
    expect(seenFrom(w, at).x).toBeCloseTo(4000);
  });
});
