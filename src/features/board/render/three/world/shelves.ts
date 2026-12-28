/* oxlint-disable import/max-dependencies -- the shelves, their cords' ducts, the room's own things and the eye's blocks move together */
// What the room has for the PCs that stand off the desk and the bench (docs/ROOM_PLACES.md): a shelf in each bay with one, the trunk and the ducts of their cords, and
// less of the things that stood there. All of it follows the places that the game tells (`awayPlaces`).
import { Group } from 'three';
import type * as threeTypes from 'three';
import { machinesView } from '@/app/machinesView';
import { disposeTree } from '@/core/render/three/geometry';
import { mergeWithin } from '@/core/render/three/merge';
import { pcShelf, wallLit } from '@/features/room/render/three/furniture/pcshelf';
import type { RoomEnv } from '@/features/room/render/three/roomenv';
import { BAYS, bayOf } from '@/features/room/render/three/spots';
import { holders } from '../cableholds3d';
import { ducts, glands, skirtTrunk } from '../skirtruns';
import type * as skirtrunsTypes from '../skirtruns';
import type { Held } from './held';
import { atDesk } from './pcs';
import { awayPlaces, placeId } from './places';
import { blocksOf, shownOf, reshaped } from './roomset';
import { onShelves } from './smallswitches';
import type { Core } from './world';

type AtWalls = skirtrunsTypes.AtWalls;

/** The shelves as they stand (`Held.shelves`): the room they are in, and what they were built for. */
export interface Shelves {
  root: threeTypes.Group;
  room: Held['room'];
  key: string;
  /** The machines and the snapshot that they were last checked with. */
  told: [machines: unknown, snap: unknown];
}

/** The PCs that stand off the desk and the bench, the half racks at the walls (their cords go in the trunk too), and the shelves with a small switch. */
const atWalls = ({ snap }: Held): AtWalls => ({
  pcs: awayPlaces(),
  halves: (snap?.site?.racks ?? []).flatMap(({ kind, place }) =>
    kind === 'half' && place !== null && bayOf(place) ? [place] : [],
  ),
  switches: onShelves(snap).map(({ shelf }) => shelf),
});

/** The shelves of the bays with a PC, with the trunk and the ducts of the cords. A half rack stands on the floor: its bay has no foot board. */
function build(at: AtWalls, desk: { x1: number }): Group {
  const root = new Group(),
    bays = new Set(at.pcs.flatMap((p) => bayOf(p)?.bay ?? [])),
    floor = new Set(at.halves.map((p) => bayOf(p)?.bay));
  root.name = 'shelves';
  for (const bay of bays) {
    root.add(pcShelf(BAYS[bay], !floor.has(bay)));
  }
  root.add(holders([...skirtTrunk(at, desk), ...ducts(at), ...glands(at.pcs)]));
  wallLit(root);
  mergeWithin(root);
  return root;
}

function drop({ shelves }: Held): void {
  if (shelves) {
    shelves.root.removeFromParent();
    disposeTree(shelves.root);
  }
}

/** The key of a room with nothing at its walls. */
const NONE = 'half';

/** The eye may go into the bay of the PC in focus alone. */
function openBay(held: Held, room: NonNullable<Held['room']>): void {
  const at = placeId(held.focus);
  if (at !== held.eyeAt) {
    held.eyeAt = at;
    held.blocks = blocksOf(held, room);
  }
}

/** The room follows the places of the PCs, a frame at a time: nothing is made while they stay. */
export function shelvesFollow(c: Core): void {
  const { held } = c,
    { room, shelves: was, snap } = held,
    { machines } = machinesView.peek();
  if (!room || (was?.room === room && was.told[0] === machines && was.told[1] === snap)) {
    return;
  }
  const walls = atWalls(held),
    key = [...walls.pcs, NONE, ...walls.halves, ...walls.switches].join('|');
  if (was?.room === room && was.key === key) {
    was.told = [machines, snap];
    openBay(held, room);
    return;
  }
  drop(held);
  held.shelves = { room, key, told: [machines, snap], root: atDesk(held, () => build(walls, room.geo.desk)) };
  room.root.add(held.shelves.root);
  (room.envs as RoomEnv | undefined)?.adopt(held.shelves.root);
  if (key !== (was?.key ?? NONE)) {
    room.setRacks(shownOf(held.racks));
    held.blocks = blocksOf(held, room);
    reshaped(c, room);
  }
}
