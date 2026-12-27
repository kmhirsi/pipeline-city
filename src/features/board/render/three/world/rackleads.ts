// Where the half rack's leads go in the room (docs/render/rack.md "The gear"): the free mains socket on the column and the router's third jack. The plug in that
// jack is the room's own model; it follows the router, which can change.
import { seeThrough } from '@/core/render/three/pick';
import { FLOOR_Y, RACK_SPOT } from '@/features/room/render/three/roomplan';
import { routerTier } from '../studiowall3d';
import { shownPc } from './serverview';
import type { Core } from './world';

/** The half rack's leads end where the room has their sockets now; nothing happens while nothing changed. */
export function leadsOut({ held, stage }: Pick<Core, 'held' | 'stage'>): void {
  const { racks } = held,
    { half } = racks;
  if (!half || !racks.models) {
    racks.plug?.removeFromParent();
    racks.plug = null;
    racks.leadKey = '';
    return;
  }
  const router = routerTier(shownPc(held).s?.net?.router?.id),
    { roll, models } = racks,
    { x } = half.root.position,
    // (its sockets count from its place under the desk)
    home = { x, y: -FLOOR_Y, z: RACK_SPOT.z0 },
    key = [x, router].join(' ');
  if (roll.u !== racks.rolled && racks.ways) {
    racks.rolled = roll.u;
    half.lead(models.farther(racks.ways, models.rollAt(roll.u).z));
  }
  if (key !== racks.leadKey) {
    const { ways, plug } = models.roomWays(home, { router });
    racks.leadKey = key;
    racks.ways = ways;
    racks.rolled = roll.u;
    half.lead(models.farther(ways, models.rollAt(roll.u).z));
    racks.plug?.removeFromParent();
    racks.plug = plug;
    if (plug) {
      plug.traverse((o) => {
        seeThrough(o);
      });
      stage.scene.add(plug);
    }
    stage.demand.ask();
  }
}
