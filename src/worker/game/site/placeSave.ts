// The places in the save (docs/ROOM_PLACES.md "The save"): a PC says its own only when it is not the one that every game had before there were more, and a rack
// too (`rackSave.ts`). The check asks `canStand`, thing by thing, as if the player put them there.

import { caseFor } from '../../../features/board/sim/specs';
import { FIRST_PLACE, SECOND_PLACE } from '../machineKinds';
import { isNat, isObj } from '../saveGuards';
import type { SavedMachine } from '../saveTypes';
import { canStand, isPlace } from './places';
import type * as places from './places';
import { savedStands } from './rackSave';

type Raw = Readonly<Record<string, unknown>>;

export const savedPlace = ({ kind, place }: SavedMachine): places.PlaceId | null => {
  if (kind === 'server') {
    return null;
  }
  return place === undefined ? SECOND_PLACE : place;
};

/** The case of a saved board: never smaller than the board needs. */
function caseIn(board: unknown): number {
  const { tier, caseTier } = isObj(board) ? board : {};
  return Math.max(isNat(tier) ? caseFor(tier) : 0, isNat(caseTier) ? caseTier : 0);
}

interface Thing {
  who: string;
  what: places.Standing;
  /** As the file has it. */
  place: unknown;
}

/** The PCs and the racks of a save, each with its place. The rest of the save is checked before. */
function thingsIn({ board, fleet, machines, site }: Raw): Thing[] {
  const first = isObj(fleet) ? fleet['firstPlace'] : undefined,
    others: unknown[] = Array.isArray(machines) ? machines : [],
    racks = isObj(site) && isObj(site['racks']) ? savedStands(site['racks']) : [];
  return [
    {
      who: '"fleet.firstPlace"',
      what: { kind: 'pc', caseTier: caseIn(board) },
      place: first ?? (first === null ? null : FIRST_PLACE),
    },
    ...others.flatMap((m, i): Thing[] => {
      if (!isObj(m) || m['kind'] !== 'pc') {
        return [];
      }
      const { place = SECOND_PLACE } = m;
      return [{ who: `machines[${i}]`, what: { kind: 'pc', caseTier: caseIn(m['board']) }, place }];
    }),
    ...racks.map(({ id, kind, place }) => ({ who: `the rack "${id}"`, what: { kind }, place })),
  ];
}

export function checkPlaces(s: Raw): void {
  const taken = new Set<places.PlaceId>();
  for (const { who, what, place } of thingsIn(s)) {
    if (place === null) {
      continue;
    }
    if (!isPlace(place)) {
      throw new Error(`save: ${who} has a place that is not in the room`);
    }
    const fits = canStand(what, place, taken);
    if (!fits.ok) {
      throw new Error(`save: ${who}: ${fits.reason}`);
    }
    taken.add(place);
  }
}
