// The world's view at the boot (board3d.ts): the menu or the game, the view it starts at, and the network lens's flight.
import { played } from '@/app/store';
import type { OrbitView } from '@/core/render/three/camera';
import { PlugFinder } from '../plugnear';
import { watchNetLens } from './netFlight';
import { menuView } from './menuview';
import { overview } from './view';
import type { Cam, Core, Grip, Scope } from './world';

/** A view for the moment the camera is made: the real one needs the camera (`menuView` and `overview` read it), and replaces it at once. */
const BLANK: OrbitView = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 26, height: 1 };

/** The view of the built world: the menu's (no pointer) or the game's overview. */
export function openScope(c: Core): Scope {
  const menu = !played.peek();
  c.stage.canvas.style.pointerEvents = menu ? 'none' : ''; // (the main menu's room is a picture: no hover, no click, no zoom)
  const cam: Cam = {
    unclamped: false,
    menu,
    view: BLANK,
    goal: BLANK,
    hand: 0,
    flying: false,
    pending: null,
    atOverview: false,
    held: null,
    fitKey: '',
    netGoal: null,
    netBack: null,
    revKey: '',
  };
  const grip: Grip = {
    plugs: new PlugFinder(),
    busy: false,
    depth: 1,
    pinch: null,
    round: null,
    walk: { ahead: 0, side: 0, up: 0, run: false },
    walked: false,
    stale: false,
  };
  const s: Scope = { ...c, cam, grip };
  const view = menu ? menuView(s) : overview(s);
  cam.view = view;
  cam.goal = view;
  watchNetLens(s);
  return s;
}
