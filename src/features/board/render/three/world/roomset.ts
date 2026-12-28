// What the room shows and what the eye keeps out of, for the PCs and the racks that stand in it now. `racks.ts` and `shelves.ts` ask it when something comes or goes.
import type * as backwallTypes from '@/features/room/render/three/backwall/backwall';
import { rackBlocks } from '@/features/room/render/three/backwall/blocks';
import { eyeBlocks } from '@/features/room/render/three/roomplan';
import { shelfBlocks } from '@/features/room/render/three/spots';
import type { Held } from './held';
import { awayPlaces, placeId } from './places';
import type { Racks } from './racks';
import { standsOf } from './rackstand';
import type { Core } from './world';

/** What the room shows for these racks, and for the PCs that stand off the desk and the bench. */
export const shownOf = (racks: Racks): backwallTypes.RacksShown => ({
  racks: standsOf(racks).map(({ place, kind }) => ({ place, kind })),
  behind: racks.behind,
  pcs: awayPlaces(),
});

/** What the eye keeps out of in this room: its furniture, the racks at the walls, and the shelves of the PCs that are not in focus. */
export const blocksOf = ({ racks, focus }: Held, room: NonNullable<Held['room']>): Held['blocks'] => {
  const shown = shownOf(racks);
  return [...eyeBlocks(room.geo), ...rackBlocks(shown), ...shelfBlocks(shown.pcs ?? [], placeId(focus))];
};

/** Something came to the room or went: the shadows and the room's own light are drawn again, and new parts link their programs before they draw. */
export function reshaped({ held, stage }: Pick<Core, 'held' | 'stage'>, room: NonNullable<Held['room']>): void {
  stage.shadows.reset();
  for (const l of room.casters) {
    l.shadow.needsUpdate = true;
  }
  held.bounces = Math.max(held.bounces, 1);
  held.warmed = false;
  stage.demand.ask();
}
