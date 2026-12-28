/* oxlint-disable import/max-dependencies -- the flight joins the desk's PC, the racks and the room */
// The network lens's flight (board3d.ts): it brings the camera in to the path from the plan's plate to the machine, and back when it ends.
import { networkLens } from '@/app/hover';
import type { Box } from '@/core/render/three/camera';
import { CASE_Z } from '@/features/room/render/three/roomplan';
import { CASE, ROUTER_SPOT } from '../../layout/layout';
import { roomPlates } from '../roomwall';
import { ROOM_ANGLE } from './consts';
import { flyBack, flyTo, flyToRoom } from './flights';
import { atDesk, spotOf } from './pcs';
import { flyToRack } from './rackview';
import { serverInView } from './serverview';
import { caseView, inFree, inRoom, wholeInRoom } from './view';
import type { Scope } from './world';

/** The network lens's window: the plan's plate, the router and the machine, so that the path reads from end to end (a margin above for the words). */
const netWindow = (c: Box): Box => {
  const { isp: p } = roomPlates(),
    r = ROUTER_SPOT,
    x0 = Math.min(p.x0, r.x, c.x) - 600,
    x1 = Math.max(p.x1, r.x + r.w, c.x + c.w) + 600;
  const y0 = Math.min(r.y, c.y) - 900,
    y1 = -p.y0 + 600;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

/** The view from which the lens took the camera: it goes back there when the lens ends. */
function leave({ cam }: Scope): void {
  cam.netBack = { view: cam.goal, overview: cam.atOverview };
}

/** With a server in view the path is its rack's: from the room the camera goes there, and else it stays where it is. */
function toRack(s: Scope, id: string): void {
  if (s.cam.atOverview) {
    leave(s);
    flyToRack(s, `rack.${id}`);
    s.cam.netGoal = s.cam.goal;
  }
}

/** The lens came on: fly in to its window when the view is farther out than that. */
function lensOn(s: Scope) {
  const { cam } = s,
    { x, y, turn } = spotOf(s.held),
    pc = { ...CASE, x: CASE.x + x, y: CASE.y - y };
  // (a PC that looks another way is not in one picture with the router: its own end of the path shows)
  const window = atDesk(s.held, () => netWindow(pc)),
    // (the desk's top stands between the middle of the window and the eye)
    to =
      turn === 0
        ? wholeInRoom(s, inFree(s, window, { z: CASE_Z, from: ROOM_ANGLE, margin: 0.86 }))
        : inRoom(s, caseView(s));
  if (cam.goal.height > to.height * 1.1) {
    leave(s);
    flyTo(s, to);
    cam.netGoal = cam.goal;
  }
}

/** The lens went off: back where the camera came from, if the player has not moved the view since. */
function lensOff(s: Scope) {
  const { cam } = s,
    kept = cam.goal === cam.netGoal,
    back = cam.netBack;
  cam.netGoal = null;
  cam.netBack = null;
  if (kept && back) {
    if (back.overview) {
      flyToRoom(s);
    } else {
      flyBack(s, back.view);
    }
  }
}

/**
 * The network lens brings the camera in to its window when the view is farther out than that (a view already as close, in the case or at the board, stays as the
 * player has it); when the lens ends and the player has not moved the view since, the camera goes back (`Cam.netGoal`, `Cam.netBack`).
 */
export function watchNetLens(s: Scope): void {
  networkLens.subscribe((on) => {
    if (s.cam.menu || !s.held.machine) {
      return;
    }
    const rack = serverInView()?.rack;
    if (on && rack) {
      toRack(s, rack.id);
    } else if (on) {
      lensOn(s);
    } else if (s.cam.netGoal) {
      lensOff(s);
    }
  });
}
