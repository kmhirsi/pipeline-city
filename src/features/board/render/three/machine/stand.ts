// A machine that stands goes to another place of the room (docs/ROOM_PLACES.md): its space moves as one, and the cords out of the case are laid anew from there.
import { putAt } from '@/core/render/three/standview';
import { syncCables } from './cables';
import { outletOf } from './cordside';
import { forgetCables } from './keep';
import type { PcSpot } from './spot';
import type { MachineParts, RoomGeo, Snapshot } from './types';

/** The machine stands at `spot` from now on. The layout is at its own tiers. */
export function standAt(m: MachineParts, spot: PcSpot, { s, geo }: { s: Snapshot; geo: RoomGeo }): void {
  m.spot = spot;
  putAt(m.root, spot.at);
  m.root.updateMatrixWorld(true);
  m.outlet = outletOf(spot);
  // (a plug that lay on the desk does not lie there on a shelf)
  m.rest.clear();
  forgetCables(m);
  m.cableIds = '';
  syncCables(m, s, geo);
}
