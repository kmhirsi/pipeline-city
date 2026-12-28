// What the player holds over the room, a PC or a rack, and what each place says to it (docs/ROOM_PLACES.md "In the hand"): it takes it, or why not. The rule is the
// game's own (`canStand`); the bar of the places and the lit places in the room both read this. Pure.

import type { MachineSummary } from '../worker/game/typesFleet';
import type { SnapSite } from '../worker/game/typesSite';
import { canStand, PLACES } from '../worker/game/site/places';
import type * as places from '../worker/game/site/places';
import { rackName, RACKS } from '../worker/game/site/racks';
import type * as racks from '../worker/game/site/racks';

type PlaceId = places.PlaceId;

/** A thing that has a place in the room: a PC by its machine, or a rack. */
export type Thing = { machine: number } | { rack: racks.RackId };

/** The room as the page knows it. */
export interface RoomNow {
  machines: readonly MachineSummary[];
  site: Pick<SnapSite, 'racks' | 'power'> | undefined;
}

/** What is in the hand. */
export interface InHand {
  thing: Thing;
  what: places.Standing;
  name: string;
  /** Where it stands; null: it comes out of Parts. */
  from: PlaceId | null;
}

/** The three ways the eye looks for a place: over the desk to the glass, to the back wall, and to the west wall. */
export type Side = 'desk' | 'back' | 'west';
export const SIDES: readonly { id: Side; name: string }[] = [
  { id: 'desk', name: 'Desk' },
  { id: 'back', name: 'Back wall' },
  { id: 'west', name: 'West wall' },
];

export function sideOf(place: PlaceId): Side {
  if (place === 'desk' || place === 'bench' || place === 'under') {
    return 'desk';
  }
  return place.startsWith('w-') ? 'west' : 'back';
}

/** What a place says to the thing in the hand. */
export interface Choice {
  id: PlaceId;
  side: Side;
  name: string;
  /** The place is made for such a thing. */
  suits: boolean;
  /** Why it does not go there; null: it does. */
  why: string | null;
  /** What stands there; null: nothing. */
  by: string | null;
  /** It is here now. */
  here: boolean;
  /** The free power of its circuit, and what comes and goes with the thing: "Wall circuit: 1,200 W free". */
  power: string;
  notes: string;
  /** Its bay gets a shelf with it. */
  shelf: boolean;
}

const cap = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** "Half rack", and for the next ones what they are too: "2nd rack (half rack)". */
export function rackTitleOf({ id, kind }: { id: racks.RackId; kind: racks.RackKind }): string {
  const name = cap(rackName(id));
  return id === kind ? name : `${name} (${RACKS[kind].name})`;
}

/** The thing as the hand takes it, or null: there is no such thing. */
export function handOf(thing: Thing, { machines, site }: RoomNow): InHand | null {
  if ('machine' in thing) {
    const m = machines.find((x) => x.id === thing.machine);
    return m?.kind === 'pc'
      ? { thing, what: { kind: 'pc', caseTier: m.caseTier ?? 0 }, name: m.name, from: m.place ?? null }
      : null;
  }
  const rack = site?.racks.find((r) => r.id === thing.rack);
  return rack ? { thing, what: { kind: rack.kind }, name: rackTitleOf(rack), from: rack.place } : null;
}

/** The machine that must be off before the thing can move, or null. */
export function runsIn(thing: Thing, { machines }: Pick<RoomNow, 'machines'>): MachineSummary | null {
  const of = (m: MachineSummary): boolean => ('machine' in thing ? m.id === thing.machine : m.rack?.id === thing.rack);
  return machines.find((m) => m.powered && of(m)) ?? null;
}

const same = (a: Thing, b: Thing): boolean =>
  'machine' in a ? 'machine' in b && a.machine === b.machine : 'rack' in b && a.rack === b.rack;

/** The places that all the other things of the room have. */
function takenBut(hand: Thing, { machines, site }: RoomNow): Map<PlaceId, string> {
  const taken = new Map<PlaceId, string>();
  for (const { id, name, place } of machines) {
    if (place && !same(hand, { machine: id })) {
      taken.set(place, name);
    }
  }
  for (const rack of site?.racks ?? []) {
    if (rack.place && !same(hand, { rack: rack.id })) {
      taken.set(rack.place, cap(rackName(rack.id)));
    }
  }
  return taken;
}

const DECOR: Readonly<Record<places.Decor, string>> = {
  drawers: 'the drawer unit',
  backpack: 'the backpack',
  picture: 'the picture',
  cabinet: 'the cabinet',
  plant: 'its plant',
  fig: 'the fig',
};

const bayOf = (place: string): string | null => (place.includes('-') ? (place.split('-')[0] ?? null) : null);

/** The first PC of a bay brings the shelf. */
function newShelf({ kind }: places.Standing, id: PlaceId, taken: ReadonlyMap<string, string>): boolean {
  const bay = bayOf(id);
  return kind === 'pc' && bay !== null && ![...taken.keys()].some((p) => bayOf(p) === bay);
}

/** What comes into the room with the thing, and what makes way for it: only what is not so already. */
function notesOf(clears: readonly places.Decor[], taken: ReadonlyMap<string, string>, shelf: boolean): string {
  const cleared = new Set(PLACES.filter((p) => taken.has(p.id)).flatMap((p) => p.clears)),
    goes = clears.filter((d) => !cleared.has(d)).map((d) => DECOR[d]);
  return [
    ...(shelf ? ['A shelf comes with it.'] : []),
    ...(goes.length > 0
      ? [
          `${cap(goes.join(', ').replace(/, (?<last>[^,]*)$/u, ' and $<last>'))} ${goes.length > 1 ? 'make' : 'makes'} way.`,
        ]
      : []),
  ].join(' ');
}

/** The free watts of the circuit that the place hangs on: the wall's, once it is there. */
function powerOf({ circuits }: places.PlaceSpec, site: RoomNow['site']): string {
  const owned = (site?.power.circuits ?? []).filter((c) => c.owned && circuits.includes(c.id)),
    at = owned.find((c) => c.id === 'rack') ?? owned[0];
  return at ? `${at.name}: ${Math.max(0, Math.round(at.continuousW - at.watts)).toLocaleString('en-US')} W free` : '';
}

/** The rule's reason without the name of the place, or what stands there. */
function whyNot(reason: string, name: string, by: string | null): string {
  return by === null
    ? cap(reason.startsWith(`${name}: `) ? reason.slice(name.length + 2) : reason)
    : `${by} stands there`;
}

/** What every place of the room says to the thing, in the order of the table. */
export function choicesFor(hand: InHand, room: RoomNow): Choice[] {
  const taken = takenBut(hand.thing, room),
    ids = new Set(taken.keys());
  return PLACES.map((p) => {
    const fits = canStand(hand.what, p.id, ids),
      by = taken.get(p.id) ?? null,
      shelf = newShelf(hand.what, p.id, taken);
    return {
      id: p.id,
      side: sideOf(p.id),
      name: p.name,
      suits: p.takes.includes(hand.what.kind),
      why: fits.ok ? null : whyNot(fits.reason, p.name, by),
      by,
      here: hand.from === p.id,
      power: powerOf(p, room.site),
      notes: notesOf(p.clears, taken, shelf),
      shelf,
    };
  });
}

/** The places that take it now, but for the one it stands at. */
export const freeOf = (choices: readonly Choice[]): Choice[] => choices.filter((c) => c.why === null && !c.here);
