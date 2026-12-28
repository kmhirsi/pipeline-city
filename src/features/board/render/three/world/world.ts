/* oxlint-disable import/max-dependencies -- the types of all that the world holds */
// The 3D world's state (board3d.ts), by part: what is built (`Core`), the view (`Cam`), a gesture's hold (`Grip`), the hands and the pointers
// (`Hands`), and the frame's clock (`Clock`). Each module takes the parts it reads.
import type { FrameGate, FrameMeter, SlowWatch, TierWatch } from '@/app/graphics';
import type { attachPad } from '@/core/render/three/paddom';
import type { PlugHand } from '../plughand3d';
import type { DropMarker } from '../dropmarker';
import type { PlugFinder } from '../plugnear';
import type { Cues3D } from '../cues3d';
import type { Held } from './held';
import type { Live } from './live';
import type { PlaceHand } from './placehand';
import type { Stage } from './stage';
import type { Aim, Drag3D, HandPool, OrbitView, P3 } from './types';

/** The renderer, what is built and the live layers: all the boot needs. */
export interface Core {
  stage: Stage;
  held: Held;
  live: Live;
}

/** The view: where the eye is and where it goes, and what holds or moves it. */
export interface Cam {
  /** Dev only: while the shot tool holds its eye (`unclamped`), the view is as given; the prod build has no such branch. */
  unclamped: boolean;
  /** The main menu shows (`menuView`); the start of a game moves the eye to the overview (`sweep`). */
  menu: boolean;
  view: OrbitView;
  goal: OrbitView;
  /**
   * How the eye goes to its goal: 0, a flight between framed views, which the room and its furniture shape (`keepInside`); else free, as the
   * hand moves it (`stepEye`), its gap to the goal down to 1/e in this many seconds.
   */
  hand: number;
  /** A flight runs (`flyTo`): the first touch of the view catches it where it is. */
  flying: boolean;
  /** The flight the tutorial asked for (`flyToId`): told whether the view arrived, or was cut short by the player or another flight. */
  pending: ((arrived: boolean) => void) | null;
  /** The view is the overview the player has not moved off: it fits itself again when the HUD's inset changes. */
  atOverview: boolean;
  /** A drag stopped the view on its way (`holdStep`): where it stands, and where it goes on to after the drop. */
  held: { at: OrbitView; to: OrbitView } | null;
  /** The HUD's inset the overview is fitted to (it waits for the end of a drag). */
  fitKey: string;
  /**
   * The network lens brings the camera in to its window when the view is farther out than that (a view already as close, in the case or at the board, stays as the
   * player has it). `netGoal` is the view it flew to and `netBack` where it came from: when the lens ends and the player has not moved the view since, the camera goes back.
   */
  netGoal: OrbitView | null;
  netBack: { view: OrbitView; overview: boolean } | null;
  /** What the cards and the pointer line place themselves by: they measure again when this changes (`cameraRev`). */
  revKey: string;
}

/** What the walk keys that are down ask for: -1 to 1 along the floor ahead, to the right and up, and whether the eye runs. */
export interface Walk {
  ahead: number;
  side: number;
  up: number;
  run: boolean;
}

/**
 * A gesture's hold: the plugs' places on the screen (`PlugFinder`); whether a gesture runs (`busy`); how far ahead the surface lies that a pan
 * took hold of (the pan goes at it, so it stays under the fingers); what a pinch zooms and twists about; the point of the machine a turn walks
 * round and the view it began at (null: the turn looks round); the walk keys, and whether they walk the eye now (`walked`). `stale`: the hand
 * has moved the view, and its target is not yet on what is in the middle of the picture (`refocus`).
 */
export interface Grip {
  plugs: PlugFinder;
  busy: boolean;
  depth: number;
  pinch: Pick<Aim, 'p' | 'firm'> | null;
  round: { base: OrbitView; about: P3 } | null;
  walk: Walk;
  walked: boolean;
  stale: boolean;
}

/** What the view functions read: the core, the view and the gesture's hold. */
export interface Scope extends Core {
  cam: Cam;
  grip: Grip;
}

/** A cable's plug held in the scene (plughand3d.ts), the parts dragged in or lifted off (drag3d.ts) and the socket one would go in, the tutorial's cues and the pad. */
export interface Hands {
  hand: PlugHand;
  /** The hands that move a part's cables with it (`reel.ts`). */
  helpers: HandPool;
  lift: Drag3D;
  marker: DropMarker;
  /** The same light over the router's empty place on its shelf. */
  shelfMarker: DropMarker;
  /** The lit places of the room while a whole PC or a rack is in the hand. */
  places: PlaceHand;
  cues: Cues3D;
  pointers: ReturnType<typeof attachPad>;
}

/** The frame's watches: the frame rate's gate and meter, the slow-frames watch (auto-adjust) and the tier's. */
export interface Watches {
  gate: FrameGate;
  meter: FrameMeter;
  watch: SlowWatch;
  tierWatch: TierWatch;
}

/** The frame's clock and its marks. */
export interface Clock extends Watches {
  /**
   * The game's clock (ms), the clock of all that moves in the background (`air`, ms), the clock of the day (`day`, ms), and the last frame's time.
   * `air` and `day` keep real time at any game speed (they hold in a pause): a fast game costs no more to draw, and its cars do not jump. At Low
   * the day holds (`dayPace`).
   */
  gt: number;
  air: number;
  day: number;
  last: number;
  /** How much of their light the lamps gave on the last frame (`app/menu/lamps.ts`). */
  lamps: number;
  /** The layout's tier and case as last framed: a new case is a new room. */
  wasTier: string;
  /** The PC that had the focus on the last frame. */
  wasFocus: number;
  /** The PC that the eye flies to before its machine stands (`goAhead`). */
  ahead: number | null;
  /** The boot screen has gone (`onShown` ends the mount's wait); when the last programs linked. */
  revealed: boolean;
  linkedAt: number;
  onShown: () => void;
  shown: Promise<void>;
  /** The stage covered the room on the last tick (the first tick back draws); the outline's parts as last drawn. */
  wasCovered: boolean;
  outlineKey: string;
}

/** The whole world, once the boot has built it. */
export interface World extends Scope {
  hands: Hands;
  clock: Clock;
}
