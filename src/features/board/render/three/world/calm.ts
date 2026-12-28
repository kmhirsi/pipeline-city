// When the loading picture may go (docs/render/load.md "The menu always answers"): all that the saved game has stands, its programs have linked and its pictures
// are drawn, the room's light has settled, and the last frames were quick. So the first menu the player sees answers at once.
import { firstWaits, titleWakes } from '@/app/firstSnapshot';
import { stillAsked } from '@/app/menu/stillTool';
import { REVEAL_MS } from './consts';
import { besideStands } from './pcask';
import { buildsAside } from './pcs';
import type { World } from './world';

/** So many frames in a row, each under this long (ms), and the page is calm. */
const CALM_FRAMES = 5,
  CALM_MS = 34;
/** A page that never has them (a weak device) waits this long for them (ms). */
const WAIT_MS = 1500;

let quick = 0,
  last = 0,
  since: number | null = null;

/** Does all that the game has stand, with nothing on its way? */
const allStands = (w: World): boolean => {
  const { held, stage } = w;
  return !firstWaits() && !titleWakes.peek() && !buildsAside(held) && besideStands(w) && stage.bakes.size === 0;
};

/** Behind the loading picture the room is drawn this often (ms) while it is built: what it draws with goes to the graphics card, and the build has the time. */
const DRAW_MS = 300;
let drawn = -Infinity;
/** Does this frame go without a picture? Not once all stands: those are the frames that are timed. */
export function unseen({ clock }: Pick<World, 'clock'>, now: number): boolean {
  if (clock.revealed || since !== null || now - drawn > DRAW_MS) {
    drawn = now;
    return false;
  }
  return true;
}

let first = true;
/** The first picture is drawn in two frames, the city and then the room: in one, the graphics card held the loading picture for 0.3 s. */
export function cityAlone(): boolean {
  const was = first;
  first = false;
  drawn = was ? -Infinity : drawn;
  return was;
}

/** One frame behind the loading picture. True: it may go. */
export function calmStep(w: World, now: number): boolean {
  const { held, stage, clock } = w,
    lit = held.probed && held.bounces === 0 && !stage.probe.busy,
    took = now - last;
  last = now;
  since = lit && (stillAsked() !== undefined || allStands(w)) ? (since ?? now) : null;
  quick = since !== null && took < CALM_MS ? quick + 1 : 0;
  if (quick < CALM_FRAMES) {
    stage.demand.ask(); // (a frame that draws nothing says nothing)
  }
  return quick >= CALM_FRAMES || now - (since ?? now) > WAIT_MS || now - clock.linkedAt > REVEAL_MS;
}
