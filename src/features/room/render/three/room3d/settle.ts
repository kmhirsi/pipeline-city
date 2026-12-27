// The build's end: the still scenery in few draws, the room's shared materials, and the baked bounce.
import { mergeStatic } from '@/core/render/three/merge';
import { NO_RACKS, setsOf, showRacks } from '../backwall/backwall';
import { shadesOf } from '../shade/shapes';
import { settleBake, shareRoom } from './bake';
import { keyPrograms } from './keyprograms';
import type { RoomParts } from './types';

/** The build's last things: the baked bounce once its files are in, then the still scenery by palette (`ready`). */
function settleRoom(room: RoomParts): void {
  // (after the room's reflections took its materials: a key made later has none of their patches, and these must be as such a key's)
  room.keys.add(keyPrograms());
  room.ready = settleBake(room);
}

/**
 * The still scenery in few draws, each set of the racks' on its own (it shows and hides as one): a hidden set stays out of the room's merge. A new room has no
 * rack.
 */
function mergeSets(room: RoomParts): void {
  const sets = setsOf(room.racks);
  for (const s of sets) {
    mergeStatic(s);
    s.visible = false;
  }
  mergeStatic(room.root);
  for (const s of sets) {
    s.visible = true;
  }
  showRacks(room.racks, NO_RACKS);
  room.sheets.set(shadesOf(NO_RACKS, room.geo.desk.x1));
  room.root.add(room.sheets.mesh);
}

/** The room built: the still scenery in few draws (`mergeStatic`), its materials shared, its last things (`settleRoom`). */
export function finishRoom(room: RoomParts): void {
  mergeSets(room);
  shareRoom(room);
  settleRoom(room);
}
