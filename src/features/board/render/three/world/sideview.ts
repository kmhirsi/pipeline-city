// The eye before a wall of the room, while the player looks for a place there (docs/render/interact.md "In the hand"): all the bays of the wall in one picture.
import { Box3, Vector3 } from 'three';
import type * as choices from '@/app/placeChoices';
import { eyeOf } from '@/core/render/three/camera';
import { outOf } from '@/core/render/three/stand';
import { BAYS, SHELF } from '@/features/room/render/three/spots';
import type * as spots from '@/features/room/render/three/spots';
import { fitted } from './rackview';
import type { OrbitView, Scope } from './types';

type Wall = Exclude<choices.Side, 'desk'>;

const WALLS: Readonly<Record<Wall, readonly spots.BayId[]>> = { back: ['a', 'b', 'c', 'd', 'e'], west: ['w'] };
/** How each wall is seen: the back wall from before the desk (`from`), over the bed and the cabinet; the west wall from the middle of the room, a little from the door's side, with the desk out of the way. */
const LOOKS = {
  back: { yaw: Math.PI, pitch: 0.26, fov: 36, margin: 0.96, from: 20_000 },
  west: { yaw: Math.PI / 2 - 0.12, pitch: 0.12, fov: 54, margin: 0.86, from: 7000 },
} as const satisfies Record<Wall, unknown>;

/** The room that the shelves of these bays take (world). */
function boxOf(bays: readonly spots.BayId[]): Box3 {
  const box = new Box3();
  for (const id of bays) {
    const { at } = BAYS[id];
    for (const x of [-SHELF.w / 2, SHELF.w / 2]) {
      box.expandByPoint(new Vector3(...outOf(at, [x, 0, 0])));
      box.expandByPoint(new Vector3(...outOf(at, [x, SHELF.h[3], SHELF.z1])));
    }
  }
  return box;
}

/** The view that holds a whole wall in the part of the screen the HUD leaves free. On a narrow screen the eye stops before the desk, and the ends of the wall are out of the picture. */
export function sideView(s: Scope, side: Wall): OrbitView {
  const { from } = LOOKS[side],
    v = fitted(s, boxOf(WALLS[side]), { look: LOOKS[side], open: false }),
    { z } = eyeOf(v);
  return z < from ? { ...v, height: (v.height * (v.z - from)) / (v.z - z) } : v;
}

/** The walls round the room as the eye turns to its left. */
const ROUND: readonly choices.Side[] = ['desk', 'west', 'back'];

/** The next wall to the left (1) or to the right (-1) that has a place made for the thing. */
export function nextSide(now: choices.Side, by: 1 | -1, told: readonly choices.Choice[]): choices.Side {
  const has = ROUND.filter((side) => side === now || told.some((c) => c.suits && c.side === side));
  return has.at((has.indexOf(now) + by) % has.length) ?? now;
}
