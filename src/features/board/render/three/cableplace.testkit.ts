// For the tests of the cables: the machine of a snapshot in one of its places.
import { BakeQueue } from '@/core/render/three/artlod';
import { roomGeo } from '@/features/room/render/shell/room';
import type { PlaceId } from '@/worker/game/site/places';
import type { Snapshot } from '@/worker/game/types';
import { setLayoutTier } from '../layout/layout';
import { stageWall } from './buildstage/tuning';
import { Machine3D } from './machine3d';
import { spotAt } from './world/places';

/** Where the machine stands: in the game's room, on its desk or at another of its places, or on the studio's wall (Build my PC). */
export type Place = Exclude<PlaceId, 'desk'> | 'room' | 'studio';

/** The machine of `s` in its place. */
export function stood(s: Snapshot, place: Place): Machine3D {
  setLayoutTier(s.boardTier, Math.max(s.boardTier, s.caseTier));
  const inRoom = place !== 'studio',
    spot = spotAt(place === 'room' || place === 'studio' ? 'desk' : place, null);
  return new Machine3D(s, roomGeo(), {
    q: new BakeQueue(),
    chips: null,
    inRoom,
    spot,
    wall: inRoom ? null : stageWall(),
  });
}
