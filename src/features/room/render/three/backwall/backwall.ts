/* oxlint-disable import/max-dependencies -- it hangs every thing of the wall, each in its own module */
// The back wall (behind the viewer): its breaker panel and its lamp, which are always there, and the sets of things that come and go with the racks
// (`RackStates`): the room holds them all from its build, and `setRacks` shows the ones of the game's state. The bake lights those that have one place (`setsOf`
// less `guestSets`); a guest can stand elsewhere one day, so the room's light grid lights it.
import { ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, Path, Shape, Vector2 } from 'three';
import { gridLit } from '@/core/render/three/lightgrid';
import { placeSpec } from '@/worker/game/site/places';
import type * as placesTypes from '@/worker/game/site/places';
import { ROUTER_SPOT, SHELF_Y } from '@/features/board/render/layout/layout';
import { CEIL_Y, EAST_X, FLOOR_Y, FRONT_Z, SKIRTING, WEST_X } from '../roomplan';
import { breakerPanel } from './breaker';
import { lowCabinet } from './cabinet';
import { conduit } from './conduit';
import { cableLadder } from './ladder';
import { lampLit, lampLitUnder } from './lamplit';
import { rackMat } from './rackspot';

type Decor = placesTypes.Decor;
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

/**
 * The sets that come and go. `drawers`: the desk's drawer unit and the backpack, which stand where the half rack goes; `legs`: the desk's two legs in their
 * stead. `cabinet`: what stands at the back wall before the full rack; `spot`: the full rack's mat and its cable ladder; `board`: what it brings on the wall;
 * `fig`: the plant on the floor. `wall`: what always hangs on the back wall (it goes only while the eye looks through that wall).
 */
export interface RackStates {
  drawers: Group;
  legs: Group;
  cabinet: Group;
  spot: Group;
  board: Group;
  fig: Group;
  wall: Group;
  /** What stands round the room's cut edge while the eye looks in through the back wall. No bake has it. */
  cut: Group;
}

function set(name: string): Group {
  const g = new Group();
  g.name = name;
  return g;
}
export function rackStates(): RackStates {
  return {
    drawers: set('drawers set'),
    legs: set('legs set'),
    cabinet: set('cabinet set'),
    spot: set('rack set'),
    board: set('rack wall set'),
    fig: set('fig set'),
    wall: set('back wall set'),
    cut: set('cut set'),
  };
}

/** The sets that the light bake has no map for, and no shade of: the light grid and the shade sheets stand in for it. */
export const guestSets = (s: RackStates): Group[] => [s.spot, s.board, s.fig];
/** All the sets that the room holds. */
export const setsOf = (s: RackStates): Group[] => [s.drawers, s.legs, s.cabinet, s.wall, ...guestSets(s)];

/** Which racks stand in the room. */
export interface RacksShown {
  half: boolean;
  full: boolean;
  /** The eye stands behind the back wall and looks through it at the full rack's rear: what hangs or stands there is out of its way. */
  behind?: boolean;
  /** The places of the PCs that stand off the desk and the bench: things of the room make way for them. */
  pcs?: readonly PlaceId[];
}

/** What left the room for these PCs. */
export const goneFor = (pcs: readonly PlaceId[]): Set<Decor> => new Set(pcs.flatMap((p) => placeSpec(p)?.clears ?? []));

export const NO_RACKS: RacksShown = { half: false, full: false };

/** Shows the sets of this state. Returns whether any changed (the shadows and the probe follow). */
export function showRacks(s: RackStates, { half, full, behind = false, pcs = [] }: RacksShown): boolean {
  const gone = goneFor(pcs),
    drawers = !half && !gone.has('drawers'),
    want: [Group, boolean][] = [
      [s.drawers, drawers],
      [s.legs, !drawers],
      [s.cabinet, !full && !behind && !gone.has('cabinet')],
      [s.spot, full],
      [s.board, full && !behind],
      [s.fig, !gone.has('fig')],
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
  // (the cables leave the router over its shelf's east end)
  const s = ROUTER_SPOT;
  states.cabinet.add(onBackWall(lowCabinet()));
  states.board.add(onBackWall(conduit()));
  states.spot.add(onBackWall(rackMat()), cableLadder([s.x + s.w + 60, 260 - SHELF_Y, 900]));
  for (const g of [states.board, states.spot]) {
    lampLitUnder(g, (m) => gridLit(lampLit(m)));
  }
}
