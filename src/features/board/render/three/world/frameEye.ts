// The frame's eye (board3d.ts): it adapts, as a camera's exposure does (`src/features/room/light.md`), set in the room's views and metered
// from the board view in; and the still of the room the next boot screen shows.
import { saveStill } from '@/app/boot';
import { applyView, distanceOf, heightAt, settled } from '@/core/render/three/camera';
import { HIGH_C, MID } from '@/core/render/three/localeye';
import { roomness } from '@/core/render/three/post';
import { daylight } from '@/features/room/render/three/roomplan';
import { DAY_HIGH, KEY_DAY, LOOK_Z, NIGHT_EYE, NIGHT_HIGH, NIGHT_KEY, STILL_MS, STILL_REST_MS } from './consts';
import { machineHeight } from './machineview';
import { moving } from './partplay';
import { aspect, overview } from './view';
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
  const seenH = machineHeight(w.cam.view),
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

/** The frame's own draw is the still (`stillStep` said so): copied right after it, in the same task. */
export const keepStill = (w: World): void => {
  void saveStill(w.stage.canvas);
};

/** The eye rests: where it goes, held by no turn; no part and no plug is carried, and none plays its way in or out. A still taken now holds no motion back. */
const resting = ({ cam, grip, hands, held }: World): boolean => {
  const { kind } = hands.hand;
  return (
    !cam.flying &&
    !grip.busy &&
    !grip.walked &&
    settled(cam.view, cam.goal) &&
    !moving(held.moves) &&
    !hands.lift.busy &&
    (kind === null || kind === '')
  );
};

/**
 * A still of the room for the next boot screen: always from the overview's fixed angle, whatever the player looks at. Taken only once the eye
 * has rested for `STILL_REST_MS` (`resting`): its draw holds the frame for some tens of ms, a hitch in a flight, a turn, a drag or between the
 * steps of a job, unseen in a picture that stands. At the overview the frame's own draw is the still: true, and `frame` copies it after the draw. From another view it is a draw of
 * its own, before the frame's (which paints over it), in the same task: the buffer is not kept, so it is copied right after the draw.
 * (not while the power lens darkens the picture: the title would show the dark)
 */
export const stillStep = (w: World, p: { now: number; on: boolean; msaa: number; eye: Eye }): boolean => {
  const { stage, clock, cam } = w,
    { now, eye } = p,
    { camera, renderer, scene, post } = stage;
  if (!resting(w)) {
    clock.movedAt = now;
  }
  const due = now - clock.stillAt > STILL_MS && now - clock.movedAt > STILL_REST_MS;
  if (!(clock.revealed && p.on && !eye.dark && due)) {
    return false;
  }
  clock.stillAt = now;
  if (cam.atOverview) {
    return true;
  }
  const ov = overview(w),
    h = heightAt(ov, LOOK_Z),
    nr = 1 - roomness(h);
  applyView(camera, ov, aspect(w));
  post.setReach(h);
  eyeAt(w, nr, eye.day);
  const focus = { at: distanceOf(ov), shows: ov.height };
  w.held.room?.drawOutside(renderer, scene, { camera, samples: p.msaa, focus, gain: gainOf(w, nr, eye.day) });
  post.render();
  void saveStill(stage.canvas);
  applyView(camera, cam.view, aspect(w));
  post.setReach(eye.seenH);
  eyeAt(w, eye.near, eye.day);
  return false;
};
