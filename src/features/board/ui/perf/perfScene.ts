// What the Performance overlay needs of a 3D world. The game's world and Build my PC's stage each give one.
import type { Box3 } from 'three';
import type { Rect } from '@/core/ui/place';
import type { PerfItem } from './perfItems';

export interface PerfScene {
  /** Reads the signals that change when the camera or the layout moves: the effect that calls it runs again then. */
  moved: () => unknown;
  /** The world has a room, where a tag over the PC speaks for all the parts. Without one the pills show from any distance. */
  room: boolean;
  /** The camera is at the room view. */
  atRoom: () => boolean;
  /** The box of an object in the world: a search, so keep it. */
  boxOf: (id: string) => Box3 | null;
  /** Where a box is on screen now, in client pixels; null behind the eye. */
  rectOf: (box: Box3) => Rect | null;
  /** The area no panel covers. */
  free: () => Rect;
  /** What else stands over the world, that a pill may not cover. */
  blocked: () => Rect[];
  /** One step closer: from the case to the board, from the board to the part. */
  closer: (it: PerfItem, from: 'case' | 'board') => void;
}
