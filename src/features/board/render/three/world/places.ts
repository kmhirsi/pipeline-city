// Where a PC stands in the room (docs/ROOM_PLACES.md): the place the game gives it, and the origin of its machine there, with its turn. On the desk the layout's
// points are the room's; the points of the other places are in `spots.ts`.
import { machinesView } from '@/app/machinesView';
import { within } from '@/core/render/three/stand';
import { roomGeo } from '@/features/room/render/shell/room';
import { CASE_Z } from '@/features/room/render/three/roomplan';
import { pcSpot } from '@/features/room/render/three/spots';
import type { PlaceId } from '@/worker/game/site/places';
import { CASE, DESK_Y } from '../../layout/layout';
import { ON_DESK } from '../machine/spot';
import type * as spotTypes from '../machine/spot';
import { atTiers } from './tiers';
import type * as tiersTypes from './tiers';

type Tiers = tiersTypes.Tiers;

/** The places of the PCs that stand neither on the desk nor on the bench, in the game's order. */
export const awayPlaces = (): PlaceId[] =>
  machinesView.peek().machines.flatMap(({ place }) => (!place || place === 'desk' || place === 'bench' ? [] : [place]));

/** The PC that every game starts with. */
export const DESK_PC = 1;

/** Its place in the game. Null: it waits in Parts. (A PC the page has no account of yet: the first one's is the desk, another's the bench.) */
export function placeId(id: number): PlaceId | null {
  const told = machinesView.peek().machines.find((m) => m.id === id);
  if (told?.place === undefined) {
    return id === DESK_PC ? 'desk' : 'bench';
  }
  return told.place;
}

/**
 * Where a PC at `place` stands. The layout is at the PC's own tiers: a larger case has its foot lower in the layout. `desk`: the tiers of the PC whose desk the room
 * has, for the place under it.
 */
export function spotAt(place: PlaceId, desk: Tiers | null): spotTypes.PcSpot {
  const corner = pcSpot(
    place,
    atTiers(desk, () => roomGeo().desk),
  );
  return corner ? { id: place, at: within(corner, { x: -CASE.x, y: DESK_Y, z: -CASE_Z, turn: 0 }) } : ON_DESK;
}

/** Where the PC `id` stands (one that waits in Parts is not drawn: the desk stands in for its place). */
export const spotFor = ({ desk }: { desk: Tiers | null }, id: number): spotTypes.PcSpot =>
  spotAt(placeId(id) ?? 'desk', desk);
