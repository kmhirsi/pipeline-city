// The room behind the main menu (docs/render/load.md "The menu is the room"): its view (`app/menu/shot.ts`), the case that shows its inside, the day that
// stands at the picture's hour, and the one move of the eye from the menu into the game and back.
import { MENU_HOUR, menuShot } from '@/app/menu/shot';
import { distanceOf, eyeOf } from '@/core/render/three/camera';
import { DOOR_SEES } from '../casedoor';
import { atDesk } from './pcs';
import type { MachineParts } from '../machine/types';
import type { OrbitView, Scope } from './types';

/** The menu's view on the window as it is. */
export const menuView = ({ stage, held }: Scope): OrbitView =>
  menuShot(
    stage.W / stage.H,
    atDesk(held, () => held.room?.geo.ys ?? 0),
  );

/** How long the move takes (s). */
const MOVE_S = 2.6;
/** The longest step a frame of the move takes (s): a slow frame of a room that still settles must not eat it. */
const LONGEST_S = 0.034;

/** The move that runs: where it began, how far it is (0 to 1), and the goal it goes to. */
let from: OrbitView | null = null,
  t = 0,
  to: OrbitView | null = null;

/** The move is so far along when the game's HUD fades in. */
const NEAR = 0.42;
/** Where is the eye on its move: does it still run, and is it near? */
export function sweepAt(): 'far' | 'near' | null {
  if (!from) {
    return null;
  }
  return t < NEAR ? 'far' : 'near';
}

/** The eye moves from where it stands to the goal in one go, slow at both ends. (The game's own flights start at full speed: right for a click on a part, not for an entrance.) */
export function sweep(v: OrbitView): void {
  from = v;
  to = null;
  t = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0;
}

export const slowEnds = (k: number): number => k * k * k * (k * (k * 6 - 15) + 10);

/** Has the view another way to go now: the player's hand has it, or another flight has started? (The overview fits itself to the HUD that comes in: the same way.) */
const taken = ({ goal, flying, atOverview, menu }: Scope['cam']): boolean =>
  !menu && (!flying || (!atOverview && to !== null && goal !== to));

/** The view one frame on. Null: no move runs, or something else has the view (`taken`). */
export function sweepStep({ cam }: Scope, dt: number): OrbitView | null {
  if (!from || taken(cam)) {
    from = null;
    return null;
  }
  to = cam.goal;
  t = Math.min(1, t + Math.min(dt, LONGEST_S) / MOVE_S);
  const { goal } = cam;
  if (t >= 1) {
    from = null;
    return goal;
  }
  return between(from, goal, slowEnds(t));
}

/** The view a part `k` of the way from one to the other: the eye goes straight, and turns as it goes. */
export function between(one: OrbitView, two: OrbitView, k: number): OrbitView {
  const mix = (p: number, q: number): number => p + (q - p) * k,
    a = eyeOf(one),
    b = eyeOf(two),
    fov = mix(one.fov, two.fov),
    yaw = mix(one.yaw, two.yaw),
    pitch = mix(one.pitch, two.pitch),
    dist = mix(distanceOf(one), distanceOf(two)),
    c = Math.cos(pitch);
  return {
    x: mix(a.x, b.x) - dist * Math.sin(yaw) * c,
    y: mix(a.y, b.y) - dist * Math.sin(pitch),
    z: mix(a.z, b.z) - dist * Math.cos(yaw) * c,
    yaw,
    pitch,
    fov,
    height: 2 * dist * Math.tan((fov * Math.PI) / 360),
  };
}

/** The machine whose panel the menu holds open. */
let opened: MachineParts | null = null;

/** The menu shows (`on`) over the room, or the game goes on: a case with a steel side stands open for the picture, and the zoom decides again after. */
export function menuDoor({ held, clock }: Pick<Scope, 'held'> & { clock: { revealed: boolean } }, on: boolean): void {
  const { machine } = held,
    door = machine?.door;
  if (!machine || !door || DOOR_SEES[door.kind]) {
    return;
  }
  if (!on) {
    if (opened === machine) {
      door.manual = null;
    }
    opened = null;
    return;
  }
  if (opened !== machine) {
    // (a machine that comes while the menu shows is open from its first frame)
    if (opened || !clock.revealed) {
      door.t = 1;
    }
    opened = machine;
  }
  door.manual = true;
}

/** How fast the day runs to the menu's hour: its gap to 1/e in this many seconds, and at least this many hours a second. */
const RUN_S = 0.6,
  RUN_LEAST = 0.5;

/** The hours the day goes on in `dt` s while the menu shows, from `hour`: the short way to the picture's own, and it stands there. */
export function menuHours(hour: number, dt: number): number {
  const gap = ((((MENU_HOUR - hour + 12) % 24) + 24) % 24) - 12,
    far = Math.abs(gap),
    step = far * (1 - Math.exp(-dt / RUN_S)) + RUN_LEAST * dt;
  return Math.sign(gap) * Math.min(far, step);
}
