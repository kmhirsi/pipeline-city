// Where the half racks' leads go in the room (docs/render/rack.md "The gear"). Under the desk: the free mains socket on the column and the router's third jack; the
// plug in that jack is the room's own model, and it follows the router, which can change. At a wall: the plate beside the rack and the raceway along the skirting.
import { seeThrough } from '@/core/render/three/pick';
import { FLOOR_Y, RACK_SPOT } from '@/features/room/render/three/roomplan';
import type { RoomWays } from '../rack/gear/roomways';
import { routerTier } from '../studiowall3d';
import type * as rackmodelsTypes from './rackmodels';
import { newLeads, standsOf } from './rackstand';
import type * as rackstandTypes from './rackstand';
import { shownPc } from './serverview';
import type { Core } from './world';

/** What a half rack's leads end at now: a word for it, and their ways from its place. */
function endsOf(
  { held }: Pick<Core, 'held'>,
  { at, place }: rackstandTypes.Standing,
  models: Pick<typeof rackmodelsTypes, 'bayWays' | 'roomWays'>,
): { key: string; make: () => RoomWays } {
  if (place !== 'under') {
    return { key: 'wall', make: () => ({ ways: models.bayWays(), plug: null }) };
  }
  const router = routerTier(shownPc(held).s?.net?.router?.id);
  return {
    key: `${at.x} ${router}`,
    make: () => models.roomWays({ x: at.x, y: -FLOOR_Y, z: RACK_SPOT.z0 }, { router }),
  };
}

/** The plug of a rack's lead that is the room's goes. */
export function unplug(s: rackstandTypes.Standing): void {
  s.leads.plug?.removeFromParent();
  s.leads = newLeads();
}

/** One half rack's leads: they end where the room has their sockets now, also while it rolls. */
function leadOut({ held, stage }: Pick<Core, 'held' | 'stage'>, s: rackstandTypes.Standing): void {
  const { models } = held.racks,
    { leads, roll, rack } = s;
  if (!models) {
    return;
  }
  const { key, make } = endsOf({ held }, s, models),
    fresh = key !== leads.key;
  if (fresh) {
    const { ways, plug } = make();
    leads.plug?.removeFromParent();
    Object.assign(leads, { key, ways, plug });
    if (plug) {
      plug.traverse((o) => {
        seeThrough(o);
      });
      stage.scene.add(plug);
    }
    stage.demand.ask();
  }
  if (leads.ways && (fresh || roll.u !== leads.rolled)) {
    leads.rolled = roll.u;
    rack.lead(models.farther(leads.ways, models.rollAt(roll.u, s.place === 'under').z));
  }
}

/** The half racks' leads end where the room has their sockets now; nothing happens while nothing changed. */
export function leadsOut(c: Pick<Core, 'held' | 'stage'>): void {
  for (const s of standsOf(c.held.racks)) {
    if (s.kind === 'half') {
      leadOut(c, s);
    }
  }
}
