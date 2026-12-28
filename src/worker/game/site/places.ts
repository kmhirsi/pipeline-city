// The places of the room: where a PC or a rack can stand (docs/ROOM_PLACES.md). Data and one rule, `canStand`: the commands, the shop and the check of a save all
// ask it. The points of the places in the room are render data.

import { CASE_TIERS } from '../../../features/board/sim/specs';
import type { CircuitId } from '../../../features/site/sim/types';
import type { Result } from '../types';

type Shelf = 'a' | 'b' | 'c' | 'w';
export type PlaceId =
  'desk' | 'bench' | 'under' | 'a' | 'b' | 'c' | `${Shelf}-${'low' | 'mid' | 'high'}` | `${'d' | 'e'}-${'low' | 'mid'}`;

/** What the room can hold: a PC, a half rack or a full one. */
type Kind = 'pc' | 'half' | 'full';

/** The things of the room that make way for what stands there. */
export type Decor = 'drawers' | 'backpack' | 'picture' | 'cabinet' | 'plant' | 'fig';

export interface PlaceSpec {
  id: PlaceId;
  name: string;
  takes: readonly Kind[];
  /** The largest case that fits (its tier); absent: any. */
  maxCase?: number;
  /** The places that are gone while this one is taken. */
  excludes: readonly PlaceId[];
  /** The circuits that have an outlet here. */
  circuits: readonly CircuitId[];
  /** What leaves the room. */
  clears: readonly Decor[];
}

const ROOM: readonly CircuitId[] = ['room'];
const WALL: readonly CircuitId[] = ['room', 'rack'];
const SIDEBOARD: readonly Decor[] = ['picture', 'cabinet', 'plant'];

const BOARDS = { low: 'foot of the shelf', mid: 'middle board', high: 'upper board' } as const;

/** The boards of a shelf. Its foot takes a half rack too. `rack`: the full rack that takes the whole bay. */
function shelf(
  name: string,
  boards: readonly (readonly [id: PlaceId, board: keyof typeof BOARDS])[],
  rest: Pick<PlaceSpec, 'circuits' | 'clears'> & { rack?: PlaceId },
): PlaceSpec[] {
  const { rack, circuits, clears } = rest;
  return boards.map(([id, board]) => ({
    id,
    name: `${name}, ${BOARDS[board]}`,
    takes: board === 'low' ? ['pc', 'half'] : ['pc'],
    excludes: rack === undefined ? [] : [rack],
    circuits,
    clears,
  }));
}

/** A bay that takes a full rack, or a shelf for three. */
function bay(id: 'a' | 'b' | 'c', clears: readonly Decor[]): PlaceSpec[] {
  const name = `Bay ${id.toUpperCase()}`,
    boards = [
      [`${id}-low`, 'low'],
      [`${id}-mid`, 'mid'],
      [`${id}-high`, 'high'],
    ] as const,
    excludes = boards.map(([board]) => board);
  return [
    { id, name, takes: ['full'], excludes, circuits: WALL, clears },
    ...shelf(name, boards, { rack: id, circuits: WALL, clears }),
  ];
}

/** Every place, in the order in which a machine with no place of its own looks for one. */
export const PLACES: readonly PlaceSpec[] = [
  { id: 'desk', name: 'Desk', takes: ['pc'], excludes: [], circuits: ROOM, clears: [] },
  { id: 'bench', name: 'Bench', takes: ['pc'], excludes: [], circuits: ROOM, clears: [] },
  ...shelf(
    'West wall',
    [
      ['w-low', 'low'],
      ['w-mid', 'mid'],
      ['w-high', 'high'],
    ],
    { circuits: ROOM, clears: ['fig'] },
  ),
  ...bay('a', []),
  ...bay('b', SIDEBOARD),
  ...bay('c', SIDEBOARD),
  ...shelf(
    'Bay D',
    [
      ['d-low', 'low'],
      ['d-mid', 'mid'],
    ],
    { circuits: WALL, clears: SIDEBOARD },
  ),
  ...shelf(
    'Bay E',
    [
      ['e-low', 'low'],
      ['e-mid', 'mid'],
    ],
    { circuits: WALL, clears: [] },
  ),
  {
    id: 'under',
    name: 'Under the desk',
    takes: ['pc', 'half'],
    maxCase: 1,
    excludes: [],
    circuits: ROOM,
    clears: ['drawers', 'backpack'],
  },
];

/** The cords of a PC that go to the room: to the wall, to the monitor, to the router. */
export const ROOM_CORDS: readonly string[] = ['pcmains', 'video', 'lan'];

/** A bay whose boards take PCs, and its shelf. */
export type ShelfId = Shelf | 'd' | 'e';
export const SHELVES: readonly ShelfId[] = ['a', 'b', 'c', 'd', 'e', 'w'];

/** The shelf that a place is on; null for the floor of a bay that holds a full rack, and for a place with no shelf. */
export function shelfOf(place: PlaceId | null): ShelfId | null {
  return place?.includes('-') === true ? (SHELVES.find((id) => place.startsWith(id)) ?? null) : null;
}

export const shelfName = (id: ShelfId): string =>
  id === 'w' ? 'shelf at the west wall' : `shelf in bay ${id.toUpperCase()}`;

const BY_ID: ReadonlyMap<string, PlaceSpec> = new Map(PLACES.map((p) => [p.id, p]));

export const placeSpec = (id: string): PlaceSpec | undefined => BY_ID.get(id);
export const isPlace = (x: unknown): x is PlaceId => typeof x === 'string' && BY_ID.has(x);

/** What is to stand somewhere: a PC by its case (the tier), or a rack. */
export type Standing = { kind: 'pc'; caseTier: number } | { kind: 'half' | 'full' };

const THING: Readonly<Record<Kind, string>> = { pc: 'PC', half: 'half rack', full: 'full rack' };

const refuse = (reason: string): Result => ({ ok: false, reason });

/** Whether this thing fits at a place, or why not. `taken`: the places of all the other things. */
export function canStand(what: Standing, place: PlaceId, taken: ReadonlySet<PlaceId>): Result {
  const spec = placeSpec(place);
  if (!spec) {
    return refuse(`there is no place "${place}" in the room`);
  }
  const { name, takes, maxCase, excludes } = spec;
  if (!takes.includes(what.kind)) {
    return refuse(`${name}: it has no space for a ${THING[what.kind]}`);
  }
  if (what.kind === 'pc' && maxCase !== undefined && what.caseTier > maxCase) {
    return refuse(
      `${name}: a ${CASE_TIERS[what.caseTier]?.name.toLowerCase() ?? 'case of this size'} is too high for it`,
    );
  }
  if (taken.has(place)) {
    return refuse(`${name}: something stands there`);
  }
  const other = excludes.find((id) => taken.has(id));
  return other === undefined
    ? { ok: true }
    : refuse(what.kind === 'full' ? `${name}: its shelf is in use` : `${name}: a full rack fills the bay`);
}
