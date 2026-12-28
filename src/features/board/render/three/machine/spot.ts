// Where a machine stands in the room (`world/places.ts`): its place, and where the origin of its layout is there, with its turn.
import { HOME } from '@/core/render/three/stand';
import type * as standTypes from '@/core/render/three/stand';
import type { PlaceId } from '@/worker/game/site/places';

type Stand = standTypes.Stand;

export interface PcSpot {
  id: PlaceId;
  at: Readonly<Stand>;
}

/** On the desk the layout's points are the room's. (The Build my PC stage has its machine there too.) */
export const ON_DESK: PcSpot = { id: 'desk', at: HOME };
