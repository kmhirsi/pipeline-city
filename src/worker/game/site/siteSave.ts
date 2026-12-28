// The room in the save (`Save.site`): one optional block, one field for each part of `Site`. A part with nothing to say is left out, and so is the block.

import { isServer, serverDepth } from '../../../features/board/sim';
import { checkRoom, restoreRoom, savedRoom } from '../../../features/site/sim/roomSave';
import type * as roomSaveTypes from '../../../features/site/sim/roomSave';
import { isNat, isObj } from '../saveGuards';
import { checkRacks, restoreRacks, savedRacks } from './rackSave';
import type * as rackSaveTypes from './rackSave';
import type { Site } from './site';
import { checkSmall, restoreSmall, savedSmall } from './smallSwitch';
import type * as smallTypes from './smallSwitch';

export { checkPlaces } from './placeSave';

export interface SavedSite extends roomSaveTypes.SavedRoom {
  racks?: rackSaveTypes.SavedRacks;
  small?: smallTypes.SavedSmall;
}

type Raw = Readonly<Record<string, unknown>>;

export function savedSite(site: Site): { site?: SavedSite } {
  const racks = savedRacks(site.racks);
  const out: SavedSite = { ...(racks ? { racks } : {}), ...savedRoom(site), ...savedSmall(site) };
  return Object.keys(out).length > 0 ? { site: out } : {};
}

export function restoreSite(site: Site, saved: SavedSite | undefined): void {
  if (saved?.racks) {
    restoreRacks(site.racks, saved.racks);
  }
  restoreRoom(site, saved ?? {});
  restoreSmall(site, saved?.small);
}

/** How deep the chassis of this machine of the save is, mm; undefined when it is no server. (`machines` is checked before.) */
function depthIn(machines: unknown, id: number): number | undefined {
  const list: unknown[] = Array.isArray(machines) ? machines : [];
  const m = list.find((x) => isObj(x) && x['id'] === id);
  const board: unknown = isObj(m) ? m['board'] : undefined;
  return isObj(board) && isNat(board['tier']) && isNat(board['caseTier']) && isServer({ tier: board['tier'] })
    ? serverDepth(board['caseTier'])
    : undefined;
}

export function checkSite(s: Raw): void {
  const { site, machines } = s;
  if (site === undefined) {
    return;
  }
  if (!isObj(site)) {
    throw new Error('save: "site" must be an object');
  }
  if (site['racks'] !== undefined) {
    checkRacks(site['racks'], (id) => depthIn(machines, id));
  }
  checkRoom(site);
  checkSmall(site['small']);
}
