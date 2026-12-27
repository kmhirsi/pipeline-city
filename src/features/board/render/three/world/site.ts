// The racks that the game has (`Snapshot.site`) stand in the room (`racks.ts`).
import { snapshot, starting } from '@/app/store';
import type { SnapSite } from '@/worker/game/typesSite';
import { CHASSIS } from '../rack/plan';
import type { Gear } from '../rack/gearlist';
import { askRacks } from './racks';
import type * as racksTypes from './racks';
import type { Core } from './world';

type SnapGear = SnapSite['racks'][number]['gear'][number];

/** The chassis of a server `depth` mm deep. */
const chassisOf = (depth: number): NonNullable<Gear['chassis']> =>
  depth > CHASSIS.short.d ? CHASSIS.deep : CHASSIS.short;

const gearOf = ({ unit, kind, machine, depth }: SnapGear): Gear => ({
  unit,
  kind,
  ...(machine === undefined ? {} : { machine }),
  ...(depth === undefined ? {} : { chassis: chassisOf(depth) }),
});

/** The game's racks as the world's lists, and its air conditioner. */
export function listsOf(site: SnapSite | undefined): racksTypes.RackLists {
  const of = (id: racksTypes.RackId): Gear[] | null =>
    site?.racks.find((r) => r.id === id && r.place !== null)?.gear.map((g) => gearOf(g)) ?? null;
  return { half: of('half'), full: of('full'), cooler: (site?.climate.airCon ?? null) !== null };
}

/** The racks follow the snapshot; only a change of them asks for anything. */
export function followSite(c: Core): void {
  const s = snapshot.peek(),
    { racks } = c.held;
  if (!s && starting.peek()) {
    return; // (a game is on its way: the room stands as it is until then)
  }
  const lists = listsOf(s?.site),
    // (a room with none of it asks for nothing)
    key = lists.half || lists.full || lists.cooler === true ? JSON.stringify([s?.site?.racks, lists.cooler]) : '';
  if (key !== racks.siteKey) {
    racks.siteKey = key;
    void askRacks(c, lists);
  }
}
