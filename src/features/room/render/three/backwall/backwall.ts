/* oxlint-disable import/max-dependencies -- all that hangs on the wall or comes with a rack, each from its own module */
// The back wall (behind the viewer): its breaker panel and its lamp, which are always there, and the sets of things that come and go with the racks
// (`RackStates`): the room holds them all from its build, and `setRacks` shows the ones of the game's state. The bake lights those that have one place (`setsOf`
// less `guestSets`); the room's light grid lights what a rack brings to its place.
import { ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, Path, Shape, Vector2 } from 'three';
import type * as threeTypes from 'three';
import { gridLit } from '@/core/render/three/lightgrid';
import type { V3 } from '@/core/render/three/rope';
import { ROUTER_SPOT, SHELF_Y } from '@/features/board/render/layout/layout';
import { placeSpec } from '@/worker/game/site/places';
import type * as placesTypes from '@/worker/game/site/places';
import type { RackKind } from '@/worker/game/site/racks';
import { CEIL_Y, EAST_X, FLOOR_Y, FRONT_Z, SKIRTING, WEST_X } from '../roomplan';
import { BAYS } from '../spots';
import { breakerPanel } from './breaker';
import { lowCabinet } from './cabinet';
import { conduit, halfPlate, wallPlate } from './conduit';
import { ladderAlong, ladderCables, ladderTrunk } from './ladder';
import { ON_WALL, OVER_LAMP, lampLit, lampLitUnder } from './lamplit';
import { rackMat } from './rackspot';

type PlaceId = placesTypes.PlaceId;

/** A rect's corners. */
const cornersOf = ({ x0, x1, y0, y1 }: { x0: number; x1: number; y0: number; y1: number }): Vector2[] => [
  new Vector2(x0, y0),
  new Vector2(x1, y0),
  new Vector2(x1, y1),
  new Vector2(x0, y1),
];

/** Turns a thing built on a wall at z 0 to the back wall, which looks the other way. */
function onBackWall(g: Group): Group {
  g.rotation.y = Math.PI;
  g.position.z = FRONT_Z;
  return g;
}

/** A rack of the room: its kind and its place. */
export interface RackAt {
  place: PlaceId;
  kind: RackKind;
}
/** Which racks stand in the room, and which PCs. */
export interface RacksShown {
  racks: readonly RackAt[];
  /** The eye stands behind the back wall and looks through it at a full rack's rear: what hangs or stands there is out of its way. */
  behind?: boolean;
  /** The places of the PCs that stand off the desk and the bench: things of the room make way for them. */
  pcs?: readonly PlaceId[];
}
export const NO_RACKS: RacksShown = { racks: [] };

/** Does something of the room make way for what stands there now (`clears` in the table of the places)? */
export const clears = ({ racks, pcs = [] }: RacksShown, decor: placesTypes.Decor): boolean =>
  [...racks.map(({ place }) => place), ...pcs].some((place) => placeSpec(place)?.clears.includes(decor) === true);
/** Does the low cabinet stand at the back wall? */
export const cabinetStays = (s: RacksShown): boolean => !clears(s, 'cabinet') && s.behind !== true;

/** A set of things that racks bring: when it shows, and what builds it. */
interface Guest {
  name: string;
  on: (full: ReadonlySet<PlaceId>, half: ReadonlySet<PlaceId>) => boolean;
  /** It hangs on the back wall: it goes while the eye looks through that wall. */
  hangs?: boolean;
  build: () => Group;
}
/** The bays that take a full rack from the breaker panel on, and all of them. */
const FULL = ['a', 'b', 'c'] as const,
  EACH = ['a', 'b', 'c', 'd', 'e', 'w'] as const;

/** (the cables leave the router over its shelf's east end) */
const routerEnd = (): V3 => [ROUTER_SPOT.x + ROUTER_SPOT.w + 60, 260 - SHELF_Y, 900];

/**
 * What the racks bring, for every place, so a place that is taken needs nothing new. The ladder's west part and the conduit go as far as the last bay that needs
 * them: one part shows for each, not one a bay.
 */
const GUESTS: readonly Guest[] = [
  { name: 'ladder', on: (full) => full.size > 0, build: ladderTrunk },
  { name: 'ladder c', on: (full) => full.has('c'), build: () => ladderAlong('c') },
  { name: 'ladder b', on: (full) => full.has('b') && !full.has('a'), build: () => ladderAlong('b') },
  { name: 'ladder a', on: (full) => full.has('a'), build: () => ladderAlong('a') },
  ...FULL.flatMap((bay, k): Guest[] => [
    {
      name: `rack ${bay}`,
      on: (full) => full.has(bay),
      build: () => set('rack', onBackWall(rackMat(BAYS[bay].at.x)), ladderCables(bay, routerEnd())),
    },
    { name: `plate ${bay}`, hangs: true, on: (full) => full.has(bay), build: () => onBackWall(wallPlate(bay)) },
    {
      name: `conduit ${bay}`,
      hangs: true,
      on: (full) => full.has(bay) && !FULL.slice(k + 1).some((b) => full.has(b)),
      build: () => onBackWall(conduit(bay)),
    },
  ]),
  ...EACH.map((bay): Guest => ({
    name: `half ${bay}`,
    hangs: bay !== 'w',
    on: (_, half) => half.has(`${bay}-low`),
    build: () => halfPlate(bay),
  })),
];

/**
 * The sets that come and go. `drawers`: the desk's drawer unit and the backpack, which stand where a half rack goes; `legs`: the desk's two legs in their
 * stead. `cabinet`: what stands at the back wall before a rack takes its place; `fig`: the plant on the floor; `guests`: what the racks bring (`GUESTS`, in that
 * order). `wall`: what always hangs on the back wall (it goes only while the eye looks through that wall).
 */
export interface RackStates {
  drawers: Group;
  legs: Group;
  cabinet: Group;
  guests: readonly Group[];
  fig: Group;
  wall: Group;
  /** What stands round the room's cut edge while the eye looks in through the back wall. No bake has it. */
  cut: Group;
}

function set(name: string, ...things: Group[]): Group {
  const g = new Group();
  g.name = name;
  for (const thing of things) {
    g.add(thing);
  }
  return g;
}
export function rackStates(): RackStates {
  return {
    drawers: set('drawers set'),
    legs: set('legs set'),
    cabinet: set('cabinet set'),
    guests: GUESTS.map(({ name }) => set(`${name} set`)),
    fig: set('fig set'),
    wall: set('back wall set'),
    cut: set('cut set'),
  };
}

/** The sets that the light bake has no map for, and no shade of: the light grid and the shade sheets stand in for it. */
export const guestSets = (s: RackStates): Group[] => [...s.guests, s.fig];
/** All the sets that the room holds. */
export const setsOf = (s: RackStates): Group[] => [s.drawers, s.legs, s.cabinet, s.wall, ...guestSets(s)];

/** The guests that show for these racks. */
function guestsNow(s: RackStates, { racks, behind = false }: RacksShown): [Group, boolean][] {
  const at = (kind: RackKind): Set<PlaceId> => new Set(racks.flatMap((r) => (r.kind === kind ? [r.place] : []))),
    [full, half] = [at('full'), at('half')];
  return s.guests.map((g, k) => {
    const guest = GUESTS[k];
    return [g, guest !== undefined && guest.on(full, half) && !(behind && guest.hangs === true)];
  });
}

/** Shows the sets of this state. Returns whether any changed (the shadows and the probe follow). */
export function showRacks(s: RackStates, shown: RacksShown): boolean {
  const { behind = false } = shown,
    under = clears(shown, 'drawers'),
    want: [Group, boolean][] = [
      [s.drawers, !under],
      [s.legs, under],
      [s.cabinet, cabinetStays(shown)],
      ...guestsNow(s, shown),
      [s.fig, !clears(shown, 'fig')],
      [s.wall, !behind],
      [s.cut, behind],
    ],
    moved = want.filter(([g, on]) => g.visible !== on);
  for (const [g, on] of moved) {
    g.visible = on;
  }
  return moved.length > 0;
}

/**
 * A dark mount round the open side of the room, as round a picture: past the cut edges of its walls there is only the sky. It hides the
 * walls' ends and the back of its skirting, too (no light was baked there). */
function mount(): Mesh {
  const far = 6 * EAST_X,
    shape = new Shape(cornersOf({ x0: -far, x1: far, y0: -far, y1: far })),
    hole = new Path(cornersOf({ x0: WEST_X + 30, x1: EAST_X - 30, y0: SKIRTING.h + 30 - FLOOR_Y, y1: -CEIL_Y - 30 }));
  shape.holes.push(hole);
  const m = new Mesh(
    new ExtrudeGeometry(shape, { depth: 1400, bevelEnabled: false }),
    new MeshBasicMaterial({ color: 0x05_06_08, fog: false }),
  );
  m.name = 'cut mount';
  m.position.z = FRONT_Z - 160;
  m.raycast = () => {
    // (it is no thing of the room)
  };
  return m;
}

/** The back wall's things into their sets. `lamp`: the wall's lamp (`RoomParts.wallLamp`). */
export function buildBackWall(states: RackStates, lamp: Group): void {
  const wall = onBackWall(new Group());
  wall.add(breakerPanel(), lamp);
  states.wall.add(wall);
  states.cut.add(mount());
  states.cut.visible = false;
  states.cabinet.add(onBackWall(lowCabinet()));
  // (one patch for all that hangs on the wall under the lamp, one for the rest: equal materials stay one)
  const lit = new Map<threeTypes.Material, threeTypes.MeshStandardMaterial>(),
    unlit = new Map<threeTypes.Material, threeTypes.MeshStandardMaterial>();
  for (const [k, { build, hangs = false }] of GUESTS.entries()) {
    const g = states.guests[k];
    if (g) {
      g.add(build());
      lampLitUnder(g, (m) => gridLit(lampLit(m, hangs ? ON_WALL : OVER_LAMP)), hangs ? lit : unlit);
    }
  }
}
