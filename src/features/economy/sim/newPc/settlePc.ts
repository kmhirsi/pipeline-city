// A PC comes out of Parts to its place in the room (docs/ROOM_PLACES.md "In the hand"). One that is built needs nothing more from the player: its cords to the room go in and it starts.
import { startMachine } from '../../../site/sim/fleetPower';
import type { Game } from '@/worker/game/game';
import { placePc, plugRoom } from '@/worker/game/site/placeGame';
import * as places from '@/worker/game/site/places';
import type { Result } from '@/worker/game/types';

/** All that a PC needs inside its case to work: an OS, and every cable in. */
const isBuilt = (g: Game): boolean => g.os !== null && g.missingCables().every((c) => places.ROOM_CORDS.includes(c));

/** Puts a PC at a place, or in Parts (null). One that is built and comes out of Parts starts there; the line about its sale says why when it cannot. */
export function settlePc(g: Game, place: places.PlaceId | null): Result {
  const waited = g.place === null,
    r = placePc(g, place);
  if (!r.ok || !waited || place === null || !isBuilt(g)) {
    return r;
  }
  plugRoom(g);
  const off = startMachine(g.biz, g),
    { deal } = g.biz;
  if (off !== null && deal?.name === g.name) {
    deal.off = off;
  }
  return r;
}
