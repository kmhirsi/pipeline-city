// What the player does with the places of the room (docs/ROOM_PLACES.md "In the hand"): puts a PC or a rack at one, moves it, takes it back to Parts. The table and
// the rule are in places.ts. Plain functions, not `Game` methods.

import type { Business } from '../business';
import type { Game } from '../game';
import type { Result } from '../types';
import { canStand, placeSpec, PLACES, ROOM_CORDS } from './places';
import type * as places from './places';
import { RACK_HOME, rackName } from './racks';
import type * as racks from './racks';
import { hangSmall } from './smallSwitch';

const refuse = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });

/** The places of the PCs that the shop sells: the first one, and the second one. */
export const SHOP_PLACES: readonly places.PlaceId[] = ['desk', 'bench'];

/** The places that are in use, but for the thing that is in the hand. */
function takenBut({ machines, site: { racks } }: Business, hand?: Game | racks.Rack): ReadonlySet<places.PlaceId> {
  const all = [...machines, ...racks.list].filter((x) => x !== hand).map((x) => x.place);
  return new Set(all.filter((p) => p !== null));
}

/** The first of these places that takes it, or null: it goes to Parts. */
function firstFree(biz: Business, what: places.Standing, among: readonly places.PlaceId[]): places.PlaceId | null {
  const taken = takenBut(biz);
  return among.find((id) => canStand(what, id, taken).ok) ?? null;
}

/** For a PC that comes with no word of its place: the first one free that takes every case. */
export const freePlace = (biz: Business): places.PlaceId | null =>
  firstFree(
    biz,
    { kind: 'pc', caseTier: 0 },
    PLACES.filter((p) => p.maxCase === undefined).map((p) => p.id),
  );

export const shopPlace = (biz: Business, caseTier: number): places.PlaceId | null =>
  firstFree(biz, { kind: 'pc', caseTier }, SHOP_PLACES);

/** A rack from the shop: at the place of the first one of its kind, or in Parts when that is taken. */
export function bringRack(biz: Business, kind: racks.RackKind): racks.Rack {
  const { racks } = biz.site,
    rack = racks.place(kind, null);
  rack.place = firstFree(biz, { kind }, [RACK_HOME[kind]]);
  return rack;
}

const placeText = (place: places.PlaceId | null): string =>
  place === null ? 'in Parts' : `at: ${placeSpec(place)?.name}`;

/** Puts a PC at a place, or in Parts (null). It must be off. The cords that go to the room come off. */
export function placePc(g: Game, place: places.PlaceId | null): Result {
  if (g.kind !== 'pc') {
    return refuse(`${g.name} stands in a rack: move it there`);
  }
  if (g.place === place) {
    return { ok: true };
  }
  if (g.powered) {
    return refuse(`turn ${g.name} off first`);
  }
  if (place !== null) {
    const fits = canStand({ kind: 'pc', caseTier: g.board.caseTier }, place, takenBut(g.biz, g));
    if (!fits.ok) {
      return fits;
    }
  }
  for (const cord of ROOM_CORDS.filter((c) => g.cables[c] === true)) {
    g.disconnectCable(cord);
  }
  g.biz.site.power.feeds.delete(g.id);
  g.place = place;
  hangSmall(g.biz);
  g.note('place', `${g.name} is ${placeText(place)}`);
  return { ok: true };
}

/** Puts a rack at a place, or in Parts (null), with all that is in it. Its servers must be off. */
export function placeRack(biz: Business, id: racks.RackId, place: places.PlaceId | null): Result {
  const { racks, power } = biz.site,
    rack = racks.stands.get(id);
  if (!rack) {
    return refuse(`there is no ${rackName(id)}`);
  }
  if (rack.place === place) {
    return { ok: true };
  }
  const servers = biz.machines.filter((g) => rack.gear.some((x) => x.machine === g.id)),
    on = servers.find((g) => g.powered);
  if (on) {
    return refuse(`turn ${on.name} off first`);
  }
  if (place !== null) {
    const fits = canStand({ kind: rack.kind }, place, takenBut(biz, rack));
    if (!fits.ok) {
      return fits;
    }
  }
  for (const g of servers) {
    power.waiting.delete(g.id); // (one that lost its power stays off: the player has its cords in the hand)
  }
  rack.place = place;
  biz.first.note('place', `the ${rackName(id)} is ${placeText(place)}`);
  return { ok: true };
}

/** Why a PC cannot get this case where it stands, or null. */
export function caseBlock({ place }: Game, caseTier: number): string | null {
  const fits = place === null ? { ok: true as const } : canStand({ kind: 'pc', caseTier }, place, new Set());
  return fits.ok ? null : fits.reason;
}
