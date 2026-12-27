// The frame's eye (board3d.ts): it adapts, as a camera's exposure does (`src/features/room/light.md`), set in the room's views and metered
// from the board view in; and the still of the menu's room for the next visit's first frame.
import { saveStill, stillOf } from '@/app/boot';
import { behindMenu } from '@/app/store';
import { settled } from '@/core/render/three/camera';
import { HIGH_C, MID } from '@/core/render/three/localeye';
import { roomness } from '@/core/render/three/post';
import { daylight } from '@/features/room/render/three/roomplan';
import { DAY_HIGH, KEY_DAY, NIGHT_EYE, NIGHT_HIGH, NIGHT_KEY, STILL_REST_MS } from './consts';
import { seenHeight } from './beside';
import { moving } from './partplay';
import type { World } from './world';

/**
 * The eye of a frame: the height shown at `LOOK_Z`, the power lens's dark, how near the eye is (0 in the room's views), the daylight, and
 * how far it has opened over the room's set eye (1 in the room's views: the window holds its own light against it, `outside/quad.ts`).
 */
export interface Eye {
  seenH: number;
  dark: boolean;
  near: number;
  day: number;
  gain: number;
}

/** How far the eye `nr` near has opened over the room's set eye. */
const gainOf = (w: World, nr: number, day: number): number => (w.held.eye.seen / NIGHT_EYE ** (1 - day)) ** nr;

/**
 * (the local eye's night key is the room's: low-key, pools of lamp light. From the board view in it is the day's: the metered eye has
 * already put the board's mean where it reads, and the local eye lifts the parts in the case's shade round it, `BOARD_EYE`)
 */
const eyeAt = (w: World, nr: number, day: number): void => {
  const dayHigh = DAY_HIGH + (HIGH_C - DAY_HIGH) * nr,
    lit = Math.max(Math.min(1, day / KEY_DAY), nr);
  w.stage.post.setEye(
    (NIGHT_EYE ** (1 - day)) ** (1 - nr) * w.held.eye.seen ** nr,
    MID ** lit * NIGHT_KEY ** (1 - lit),
    dayHigh + (NIGHT_HIGH - dayHigh) * (1 - day),
  );
};

/** (How near the eye is, by the height shown at the machine: the same picture reads the same whatever its target.) */
export const eyeStep = (w: World, hour: number): Eye => {
  const { post } = w.stage;
  const seenH = seenHeight(w.held, w.cam.view),
    { dark } = w.live.lens;
  // (the local eye is out while the power lens darkens the picture, or it would lift the dark back up)
  post.setDark(dark);
  post.setReach(seenH);
  // (the set eye and the metered one blend in log over the zoom; the metered one eases toward its reading over about half a second)
  const near = 1 - roomness(seenH);
  const day = daylight(hour);
  eyeAt(w, near, day);
  return { seenH, dark, near, day, gain: gainOf(w, near, day) };
};

/** The menu's picture stands: the eye is there, the lamps are full, and no part and no case panel moves. */
const stands = ({ cam, held, clock }: World): boolean =>
  cam.menu &&
  behindMenu.peek() &&
  clock.revealed &&
  clock.lamps === 1 &&
  settled(cam.view, cam.goal) &&
  !moving(held.moves);

/**
 * The still of the player's own room for the first frame of the next visit (`app/boot.ts`): the menu's picture itself, once in each stay in the menu, when it
 * has stood for `STILL_REST_MS`. Copied right after the frame's draw, in the same task: the buffer is not kept.
 */
export const stillStep = (w: World, now: number, draw: boolean): void => {
  const { clock, stage } = w;
  if (!stands(w)) {
    clock.movedAt = now;
    clock.stillDue ||= !w.cam.menu || !clock.revealed;
    return;
  }
  if (!clock.stillDue || now - clock.movedAt < STILL_REST_MS) {
    return;
  }
  if (!draw) {
    stage.demand.ask();
    return;
  }
  clock.stillDue = false;
  void saveStill(stage.canvas, stillOf(w.held.desk?.caseTier ?? 0));
};
