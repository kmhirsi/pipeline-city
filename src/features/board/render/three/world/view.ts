/* oxlint-disable import/max-dependencies -- what every view is fitted to */
// The views (board3d.ts): the eye kept in the room and out of the furniture, a rect fitted in the part of the screen the HUD leaves free,
// and the overview, the board's and the die's views.
import { viewInset } from '@/app/hover';
import { fitRect, panBy } from '@/core/render/three/camera';
import { keepInside, keepWhole } from '@/core/render/three/sight';
import { seenAt } from '@/core/render/three/stand';
import { BOARD_Z, CASE_D, CASE_Z, FLOOR_LANTERN, VIEW_TOP } from '@/features/room/render/three/roomplan';
import { sideFrom } from '@/features/room/render/three/spots';
import { CASE, CASE_IN, DIE, ROUTER_SPOT, TRAY } from '../../layout/layout';
import { FLAT, LOOK_Z, ROOM_ANGLE, TARGET_Z0 } from './consts';
import { aimBox, beforeCase, eyeBox } from './eyebox';
import { atDesk, spotOf } from './pcs';
import type { Scope } from './world';
import type { Box, OrbitView, WholeOpts } from './types';

export const aspect = ({ stage }: Scope): number => stage.W / stage.H;
/**
 * The reference's framing: front on, a little from above, from the lantern on the bench's west end to the drawers, from the old window head to the desk's
 * drawers. Its west end is that far out for the picture: the bookcase and its plants frame the left side, a strip of the east
 * wall closes the right one, and the frame's east edge cuts the bedside drawer and not the bed's headboard.
 */
const roomRect = ({ held }: Scope): Box => {
  const g = held.room?.geo;
  if (!g) {
    throw new Error('the overview frames the room once it is built');
  }
  const x0 = FLOOR_LANTERN.x - 1000,
    y0 = Math.min(TRAY.y, ROUTER_SPOT.y, VIEW_TOP) - 1200;
  return { x: x0, y: y0, w: Math.max(g.desk.x1, CASE.x + CASE.w) + 1200 - x0, h: g.ys + 7000 - y0 };
};
/**
 * A framed view (a flight's, never one the player's hand sets) with its eye in the room (the walls hide all outside it) and out of the
 * furniture: a goal may narrow its fov back (`restore`), the eased view only widens. `toward`: the y a flight goes to (`keepWhole`).
 */
export const keeping = (s: Scope, restore: boolean, toward?: number): WholeOpts => ({
  targetZ0: TARGET_Z0,
  fovBase: ROOM_ANGLE.fov,
  restore,
  blocks: s.held.blocks,
  toward,
  aim: aimBox(s.held),
});
export const inRoom = (s: Scope, v: OrbitView, restore = true): OrbitView =>
  import.meta.env.DEV && s.cam.unclamped
    ? v
    : beforeCase(s.held, v, (x) => keepInside(x, eyeBox(s.held), keeping(s, restore)));
/** How a rect is fitted (`fitRect`): its depth, the angles it is seen at, and the share of the free window it fills. */
export interface Fit {
  z: number;
  from: Pick<OrbitView, 'yaw' | 'pitch' | 'fov'>;
  margin: number;
}
/** `fitRect` for the part of the screen the HUD leaves free (`viewInset`): the rect centres in it, and fills it by the margin. */
export const inFree = ({ stage }: Scope, r: Box, fit: Fit): OrbitView => {
  const { W, H } = stage,
    i = viewInset.peek(),
    fw = Math.max(50, W - i.left - i.right),
    fh = Math.max(50, H - i.top - i.bottom);
  const v = fitRect(r, fit.z, { aspect: fw / fh, from: fit.from, margin: fit.margin }),
    height = (v.height * H) / fh,
    k = height / H;
  return panBy({ ...v, height }, (-(i.left - i.right) / 2) * k, ((i.top - i.bottom) / 2) * k);
};
/** A view of a wide rect with its eye in the room, slid as little as it takes (`keepWhole`). */
export const wholeInRoom = (s: Scope, v: OrbitView): OrbitView =>
  import.meta.env.DEV && s.cam.unclamped ? v : keepWhole(v, eyeBox(s.held), keeping(s, true));
/**
 * The overview shows the whole room in the part of the screen the HUD leaves free. A tall card at the bottom (the tutorial's, 360 px at 1920 x 1080) moves its
 * target to a height where the desk's top stands between the target and the eye: `keepWhole` slides it a little, `keepInside` would shrink the view to a sliver.
 */
export const overview = (s: Scope): OrbitView => {
  const rect = atDesk(s.held, () => roomRect(s));
  return wholeInRoom(s, inFree(s, rect, { z: LOOK_Z, from: ROOM_ANGLE, margin: 0.9 }));
};
/** A view of the layout's points on the PC in focus, wherever it stands. */
export const atPc = ({ held }: Scope, v: OrbitView): OrbitView => seenAt(v, spotOf(held));
/** `inFree` for a rect of the PC in focus, seen from the side its place is open to. */
export function inPc(s: Scope, r: Box, fit: Fit): OrbitView {
  const yaw = fit.from.yaw + sideFrom(s.held.machine?.spot.id ?? 'desk');
  return atPc(s, inFree(s, r, { ...fit, from: { ...fit.from, yaw } }));
}
/** The whole case of the PC in focus, as the room is seen: a little from above. */
export const caseView = (s: Scope): OrbitView =>
  inPc(s, CASE, { z: CASE_Z + CASE_D / 2, from: ROOM_ANGLE, margin: 0.72 });
export const boardView = (s: Scope): OrbitView => inPc(s, CASE_IN, { z: BOARD_Z, from: FLAT, margin: 0.95 });
// close enough that the cooler and the lid have faded (`DEVICE_LOD.die.fade`) and the die's names read
export const cpuView = (s: Scope): OrbitView => inPc(s, DIE, { z: BOARD_Z + 200, from: FLAT, margin: 0.95 });
