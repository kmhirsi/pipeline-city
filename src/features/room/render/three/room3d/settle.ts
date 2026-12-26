// The build's end: the still scenery in few draws, the room's shared materials, and the baked bounce.
import { mergeStatic } from '@/core/render/three/merge';
import { settleBake, shareRoom } from './bake';
import { keyPrograms } from './keyprograms';
import type { RoomParts } from './types';

/** The build's last things: the baked bounce once its files are in, then the still scenery by palette (`ready`). */
function settleRoom(room: RoomParts): void {
  // (after the room's reflections took its materials: a key made later has none of their patches, and these must be as such a key's)
  room.keys.add(keyPrograms());
  room.ready = settleBake(room);
}

/** The room built: the still scenery in few draws (`mergeStatic`), its materials shared, its last things (`settleRoom`). */
export function finishRoom(room: RoomParts): void {
  mergeStatic(room.root);
  shareRoom(room);
  settleRoom(room);
}
