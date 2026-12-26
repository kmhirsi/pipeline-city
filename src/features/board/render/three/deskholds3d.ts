// What holds the room's cords under the desk and down the column (docs/render/board.md "What holds a cable"): part of the room, whatever is plugged in.
import type { Group } from 'three';
import { holders } from './cableholds3d';
import { videoHole } from './machine/overdesk';
import { roomHolds } from './roomruns';

/** The raceway, the saddle and the video cable's clips. Their shade is baked on its points (`ao`), so the room's light bake has none of it. */
export function deskHolders(): Group {
  const g = holders(roomHolds(videoHole()));
  g.userData['ao'] = 300;
  return g;
}
