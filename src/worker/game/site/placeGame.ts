// What the player does with the places of the room (docs/ROOM_PLACES.md "In the hand"): puts a PC or a rack at one, moves it, takes it back to Parts. The table and
// the rule are in places.ts. Plain functions, not `Game` methods.

import type { Business } from '../business';
import type { Game } from '../game';
import type { Result } from '../types';
import { canStand, placeSpec, PLACES, ROOM_CORDS } from './places';
import type * as places from './places';
import { rackName, RACKS } from './racks';
import type * as racks from './racks';
import { hangSmall } from './smallSwitch';

const refuse = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });

/** The places that are in use, but for the thing that is in the hand. */
function takenBut({ machines, site: { racks } }: Business, hand?: Game | racks.Rack): ReadonlySet<places.PlaceId> {
  const all = [...machines, ...racks.list].filter((x) => x !== hand).map((x) => x.place);
  return new Set(all.filter((p) => p !== null));
}

/** The places that take it now, in the order of the table. */
function freeFor(biz: Business, what: places.Standing): places.PlaceSpec[] {
  const taken = takenBut(biz);
  return PLACES.filter((p) => canStand(what, p.id, taken).ok);
}

/** The first free place that takes a PC in this case, or null. (With no word of its case: a place that takes every case.) */
export const freePlace = (biz: Business, caseTier = Infinity): places.PlaceId | null =>
  freeFor(biz, { kind: 'pc', caseTier })[0]?.id ?? null;

/** Why the shop sells no more of these, or null: each one that waits in Parts needs a free place too. (The room is the only limit.) */
export function noRoomFor(biz: Business, what: places.Standing): string | null {
  const all = what.kind === 'pc' ? biz.machines : biz.site.racks.list,
    waiting = all.filter((x) => x.place === null && x.kind === what.kind).length;
  return freeFor(biz, what).length > waiting
    ? null
    : `the room has no free place for one more ${what.kind === 'pc' ? 'PC' : RACKS[what.kind].name}`;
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
  g.startsIn = 0;
  g.biz.site.power.feeds.delete(g.id);
  g.place = place;
  hangSmall(g.biz);
  g.note('place', `${g.name} is ${placeText(place)}`);
  return { ok: true };
}

/** The cords of a PC to the wall, the monitor and the router, all that can go in now, in one press. Refused when none can. */
export function plugRoom(g: Game): Result {
  const tried = ROOM_CORDS.filter((c) => g.cables[c] !== true).map((c) => g.connectCable(c)),
    first = tried.find((r) => !r.ok);
  return first && !tried.some((r) => r.ok) ? { ok: false, reason: first.reason } : { ok: true };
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
    g.startsIn = 0;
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
