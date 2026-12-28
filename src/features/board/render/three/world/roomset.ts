// What the room shows and what the eye keeps out of, for the PCs and the racks that stand in it now. `racks.ts` and `shelves.ts` ask it when something comes or goes.
import { goneFor } from '@/features/room/render/three/backwall/backwall';
import type * as backwallTypes from '@/features/room/render/three/backwall/backwall';
import { rackBlocks } from '@/features/room/render/three/backwall/plan';
import { eyeBlocks } from '@/features/room/render/three/roomplan';
import { shelfBlocks } from '@/features/room/render/three/spots';
import type { Held } from './held';
import { awayPlaces, placeId } from './places';
import type { Racks } from './racks';
import type { Core } from './world';

/** What the eye keeps out of in this room: its furniture, what stands at the back wall, and the shelves of the PCs that are not in focus. */
export const blocksOf = ({ racks, focus }: Held, room: NonNullable<Held['room']>): Held['blocks'] => {
  const pcs = awayPlaces();
  return [
    ...eyeBlocks(room.geo),
    ...rackBlocks(racks.full !== null, goneFor(pcs).has('cabinet')),
    ...shelfBlocks(pcs, placeId(focus)),
  ];
};

/** What the room shows for these racks, and for the PCs that stand off the desk and the bench. */
export const shownOf = ({ half, full, behind }: Racks): backwallTypes.RacksShown => ({
  half: half !== null,
  full: full !== null,
  behind,
  pcs: awayPlaces(),
});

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
