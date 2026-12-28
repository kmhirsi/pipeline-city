/* oxlint-disable import/max-dependencies -- the types of all that the world holds */
// What the 3D world holds (board3d.ts): the room and the machine as built and their keys, a new machine whose programs still link, the
// programs of a new picture, Low's cheaper materials, and the room's probe and the metered eye.
import type { Object3D, WebGLCubeRenderTarget } from 'three';
import type { Program } from '@/core/render/three/compile';
import type { ProgramGate } from '@/core/render/three/linkwait';
import type { Stand } from '@/core/render/three/stand';
import type { Cheap } from '@/core/render/three/cheapmaterials';
import type { Box, Room } from '@/core/render/three/camera';
import { boardEye } from '@/core/render/three/eye';
import type * as eyeTypes from '@/core/render/three/eye';
import { BASE_EXPOSURE } from '@/core/render/three/init';
import type { Room3D } from '@/features/room/render/three/room3d';
import type { PlaceId } from '@/worker/game/site/places';
import type { Snapshot } from '@/worker/protocol';
import type { Machine3D } from '../machine3d';
import type * as aheadTypes from './ahead';
import { newAirPlace } from './aircon';
import type * as airconTypes from './aircon';
import { newFar } from './far';
import type * as farTypes from './far';
import { newMoves } from './partplay';
import { DESK_PC } from './places';
import type * as partplayTypes from './partplay';
import type * as shellmoveTypes from './shellmove';
import type * as linesTypes from './lines';
import type * as pcsTypes from './pcs';
import type * as shelvesTypes from './shelves';
import { newRacks } from './racks';
import type * as racksTypes from './racks';
import { newSmallPlaces } from './smallswitches';
import type * as smallTypes from './smallswitches';
import type * as stillglowTypes from './stillglow';

/** A case in the layout: its outside, and its inside (the board hangs at that one's corner). */
export interface CaseBox {
  outer: Box;
  inner: Box;
}

export interface Held {
  room: Room3D | null;
  /** The machine of the PC in focus (`focus`): the live one. */
  machine: Machine3D | null;
  /** The id of the PC in focus, and the last snapshot of it that the machine followed. */
  focus: number;
  snap: Snapshot | null;
  /** While a server is in view: that PC's snapshot as the sim last told it, and when it was asked (`serverview.ts`). */
  aside: Snapshot | null;
  asideAt: number;
  /** The other PCs, which stand still (`pcs.ts`), and one on its way (`pcbuild.ts`). */
  others: pcsTypes.StillPc[];
  coming: pcsTypes.ComingPc | null;
  /** The second PC's lines through the room (`lines.ts`): its trunk, its LAN lead and the monitor's switch box. */
  lines: linesTypes.Lines | null;
  /** The shelves and the ducts of the PCs off the desk and the bench (`shelves.ts`), and the place of the PC in focus that `blocks` was made for. */
  shelves: shelvesTypes.Shelves | null;
  eyeAt: PlaceId | null;
  /** The machine that has the pair of RGB lights now (`pclamps.ts`): the pair goes with the focus. */
  lamps: Machine3D | null;
  /** The sheets of light in the cases that have not that pair (`stillglow.ts`). */
  glows: stillglowTypes.Glow[];
  /** The still PCs that draw as their far models (`far.ts`). */
  far: farTypes.Far;
  /** The tiers and the detail (`roomAt`) of the room's desk PC, and those of the PC in focus, whose layout it is. */
  roomKey: string;
  desk: pcsTypes.At | null;
  at: pcsTypes.At | null;
  /** The focus has just come to this PC: what changed on it meanwhile shows at once. */
  fresh: boolean;
  /** When the focus came to it (`performance.now`), and the place of the PC that had it: the view moves from there (`swapView`). */
  swapAt: number;
  swapFrom: Readonly<Stand> | null;
  /** The PC in focus was carried to another place: where it stood. The view follows it once (`followCase`). */
  movedFrom: Readonly<Stand> | null;
  machKey: string;
  /** A new machine whose programs still link (`compile.ts`): the old one shows meanwhile, and the frame swaps them once they have linked. */
  next: { m: Machine3D; programs: Program[] } | null;
  /** The parts that go in and come out, on their way (`partplay.ts`): they move as on the Build my PC stage. */
  moves: partplayTypes.Moves;
  /** What the next patch of the machine builds, made ahead (`ahead.ts`). */
  ahead: aheadTypes.Ahead | null;
  /** The programs of the parts about to leave, started a slice at a time (`leavePrograms`). */
  starting: Generator<void> | null;
  /** The last move of a board or a case (`shellmove.ts`); it plays while the parts' queue is on its host. */
  shell: shellmoveTypes.ShellMove | null;
  /** A new board or case, built beside the machine that stands (`shellbuild.ts`): the move starts when it is ready. */
  build: shellmoveTypes.ShellBuild | null;
  /** The server racks as they stand (`racks.ts`). */
  racks: racksTypes.Racks;
  /** The air conditioner on the back wall (`aircon.ts`). */
  aircon: airconTypes.AirPlace;
  /** The small switches on the shelves (`smallswitches.ts`). */
  small: smallTypes.SmallPlaces;
  /** The room and the machine of a game about to show, built beside what stands (`gameload.ts`). */
  game: shellmoveTypes.ShellBuild | null;
  /** The machine a swap replaced, the room too with a new case, and the steps since: they go once the new ones have drawn (`oldroom.ts`). */
  replaced: { room: Room3D | null; machine: Machine3D | null; steps: number } | null;
  /** The case the last room had, before this one (`shellview.ts`: the view matches a new case to it). */
  oldCase: CaseBox | null;
  /** The last snapshot built was a game's: a game that starts or a save loaded comes after none. */
  inGame: boolean;
  /**
   * The programs of a new picture (the first, a new room, new graphics settings), started on its first frame (`warmed`): until they have
   * linked the frame draws nothing, and the canvas keeps its last picture.
   */
  linking: Program[] | null;
  /** The first PC, built beside the first room (`firstBuild.ts`), and the key it was built for: the first machine takes it. */
  made: { key: string; m: Machine3D } | null;
  /** With `linking`: what starts them, a slice at a time; null: all have started. */
  kit: Generator<void> | null;
  /** The programs of what may come later (`later.ts`); null: all have linked. */
  later: ProgramGate | null;
  /** The linked programs that have not had their first use (`prime`): null until all have linked. */
  priming: Program[] | null;
  warmed: boolean;
  /** The furniture the eye keeps out of (`eyeBlocks`), for the room as built. */
  blocks: Room[];
  /** Dev only (`__board.previewCase`): show this board and case tier, empty, whatever the game holds. */
  preview: { board: number; case: number } | null;
  /** While the page loads: the saved game, whose room and PC are the first that stand (`firstBuild.ts`). */
  first: Snapshot | null;
  /** Low's cheaper materials (`cheapMaterials`), by the root they were applied to: undone when the root goes or the tier leaves Low. */
  cheaps: Map<Object3D, Cheap>;
  // the room's own light, the window's and the lamps' as they bounce off its walls (probe.ts): captured again when that light changes, and
  // a few times over for a new room, as each capture holds the bounce of the one before; prefiltered, it is the scene's light at every zoom
  roomEnv: WebGLCubeRenderTarget | null;
  probeKey: string;
  probeAt: number;
  bounces: number;
  probed: boolean;
  /**
   * The metered eye (`Eye`, the same as Build my PC's stage): the meter's last reading, the exposure's factor it asks for, and where the eye stands
   * on its way to it. The power lens darkens the picture on purpose: the eye holds where it stood, and drops the first readings after the lens ends.
   */
  eye: eyeTypes.Eye;
}

/** The gear of the room that is no PC: none stands yet. */
const noGear = (): Pick<Held, 'racks' | 'aircon' | 'small'> => ({
  racks: newRacks(),
  aircon: newAirPlace(),
  small: newSmallPlaces(),
});

/** No program on its way. */
const noPrograms = (): Pick<Held, 'linking' | 'kit' | 'later' | 'priming'> => ({
  linking: null,
  kit: null,
  later: null,
  priming: null,
});

/** Nothing built yet. */
export const newHeld = (): Held => ({
  ...noGear(),
  ...noPrograms(),
  room: null,
  machine: null,
  focus: DESK_PC,
  snap: null,
  aside: null,
  asideAt: -Infinity,
  others: [],
  coming: null,
  lines: null,
  shelves: null,
  eyeAt: null,
  lamps: null,
  glows: [],
  far: newFar(),
  roomKey: '',
  desk: null,
  at: null,
  fresh: false,
  swapAt: -Infinity,
  swapFrom: null,
  movedFrom: null,
  machKey: '',
  next: null,
  moves: newMoves(),
  ahead: null,
  starting: null,
  shell: null,
  build: null,
  game: null,
  replaced: null,
  oldCase: null,
  inGame: false,
  made: null,
  warmed: false,
  blocks: [],
  preview: null,
  first: null,
  cheaps: new Map<Object3D, Cheap>(),
  roomEnv: null,
  probeKey: '',
  probeAt: -Infinity,
  bounces: 0,
  probed: false,
  eye: boardEye(BASE_EXPOSURE),
});
