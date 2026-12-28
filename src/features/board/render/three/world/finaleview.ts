// The camera at the end of the game's first version (`app/finale.ts`): in the dark of a short cut the eye goes to the desk, then it pulls back and up to the corner by
// the door, until the whole room with its machines is in the picture. It stays there while the card shows, and goes back to the player's own view after.
import { airflowLens, hover, networkLens, performanceLens, powerLens } from '@/app/hover';
import { finale } from '@/app/finale';
import { cancelFlight, flyBack } from './flights';
import { between, slowEnds, sweep } from './menuview';
import type { OrbitView, Scope } from './types';

/** Where the eye stands and the point it looks at (world, y up), and its lens. */
interface Shot {
  eye: readonly [number, number, number];
  at: readonly [number, number, number];
  fov: number;
}
/** The desk with the first PC and its screen; the room from the corner by the door, over the racks and the shelves of every place. */
const DESK: Shot = { eye: [-9000, 3000, 32_000], at: [-2500, -6500, 4000], fov: 38 },
  ROOM: Shot = { eye: [-46_500, 22_600, 65_000], at: [1000, -9000, 18_000], fov: 66 };

/** The cut: the picture is dark at this time (s), and the eye jumps. (`.finale::before` in finale.css has the dark.) */
const CUT_S = 0.55,
  /** The way back from the desk to the corner (s), and how much faster it goes once the card is there. */
  PULL_S = 9,
  HURRY = 4;
/** The longest step a frame takes (s): a slow frame does not eat the way. */
const LONGEST_S = 0.05;

function viewOf({ eye, at, fov }: Shot): OrbitView {
  const [dx, dy, dz] = [eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]],
    far = Math.hypot(dx, dz);
  return {
    x: at[0],
    y: at[1],
    z: at[2],
    yaw: Math.atan2(dx, dz),
    pitch: Math.atan2(dy, far),
    fov,
    height: 2 * Math.hypot(far, dy) * Math.tan((fov * Math.PI) / 360),
  };
}

/** The ending that runs: the view the player had, the one it pulls back from, and how long it runs (s). */
let run: { was: OrbitView; from: OrbitView; t: number } | null = null;

/** The picture is the room's alone: no overlay over it, no hand on it. */
function open(s: Scope): void {
  const { cam, stage } = s;
  cancelFlight(s);
  // (the card alone, opened again: from the player's own view, without the cut)
  run =
    finale.peek() === 'card'
      ? { was: cam.goal, from: cam.view, t: CUT_S }
      : { was: cam.goal, from: viewOf(DESK), t: 0 };
  for (const lens of [powerLens, airflowLens, networkLens, performanceLens]) {
    lens.value = false;
  }
  hover.value = null;
  stage.canvas.style.pointerEvents = 'none';
}

/** The player goes on: back to where he was, in one move. */
function leave(s: Scope, was: OrbitView): void {
  run = null;
  s.stage.canvas.style.pointerEvents = s.cam.menu ? 'none' : '';
  if (!s.cam.menu) {
    const from = s.cam.view;
    flyBack(s, was);
    sweep(from);
  }
}

/** One frame of the ending. The eye is where this puts it, whatever else asks for it. */
export function finaleStep(s: Scope, dt: number): void {
  const { cam } = s,
    phase = finale.peek();
  if (phase === null || cam.menu) {
    if (run) {
      leave(s, run.was);
    }
    return;
  }
  if (!run) {
    open(s);
  }
  if (!run) {
    return;
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  run.t += still ? CUT_S + PULL_S : Math.min(dt, LONGEST_S) * (phase === 'card' && run.t > CUT_S ? HURRY : 1);
  if (run.t < CUT_S && phase === 'show') {
    return;
  }
  run.t = Math.max(run.t, CUT_S);
  const k = Math.min(1, (run.t - CUT_S) / PULL_S);
  cam.view = between(run.from, viewOf(ROOM), slowEnds(k));
  cam.goal = cam.view;
  cam.flying = false;
  cam.atOverview = false;
  cam.hand = 0;
  if (k === 1 && phase === 'show') {
    finale.value = 'card';
  }
}
