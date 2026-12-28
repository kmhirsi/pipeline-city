// The window a flight to an id frames (board3d.ts `flyToId`): the target with room round it, a plug or a key close enough to grab, under the
// desk from under its top.
import type { Box3 } from 'three';
import { viewInset } from '@/app/hover';
import type { Box } from '@/core/render/three/camera';
import { findById } from '@/core/render/three/pick';
import { DESK_TOP, eyeRoom, packWest } from '@/features/room/render/three/roomplan';
import { frameOf, freeRect, real } from './anchors';
import { FLAT, OUTSIDE, ROOM_ANGLE } from './consts';
import type { Fit } from './view';
import type { Scope } from './world';

/**
 * The angle onto a target low under the desk (`y` its middle, `h` the window's height): from the west, where the backpack by the drawer unit does not
 * stand in front of the plates, and down only as much as the eye's lowest place asks (a lower eye would push the target out of the frame).
 */
export function lowAngle(y: number, h: number): Fit['from'] {
  const { fov } = ROOM_ANGLE,
    away = h / 2 / Math.tan((fov * Math.PI) / 360),
    up = (eyeRoom().y0 - y) / away;
  return { yaw: -0.3, pitch: Math.max(0.05, Math.asin(Math.min(0.5, up)) + 0.01), fov };
}

/**
 * The least height of a window that shows a thing whose foot is at `foot` (a plug on the floor). The room holds the view's target over the eye's lowest place
 * (`keepInside`), so the thing is under the middle of the screen: the window opens until it clears the HUD at the bottom.
 */
export function floorHeight(
  foot: number,
  { screen, top, bottom }: { screen: number; top: number; bottom: number },
): number {
  const below = Math.max(screen / 8, screen / 2 - bottom);
  return ((eyeRoom().y0 - foot) * (screen - top - bottom)) / below;
}

/**
 * Where a window under the desk centres to show a thing at `x`: no further east than the backpack leaves the eye its way back (from behind it
 * `keepInside` would shrink the view to a sliver of the wall). The window is wide: the thing still shows.
 */
export const beforePack = (x: number, geo: { desk: { x1: number } }): number => Math.min(x, packWest(geo) + 250);

/** The window a flight to `id` frames round its world box `box`, and how it is seen. */
export function windowFor(s: Scope, id: string, box: Box3): { rect: Box; fit: Fit } {
  const { machine, room } = s.held;
  const inCaseId = machine !== null && findById(machine.root, real(s, id)) !== null && !OUTSIDE.has(id),
    pad = id.startsWith('key:') ? 600 : 0;
  const f = freeRect(s),
    bw = box.max.x - box.min.x,
    bh = box.max.y - box.min.y,
    cy = (box.min.y + box.max.y) / 2;
  // the 2D window: at least 9500 wide with room round the target, as tall as the free area's shape asks
  // (a plug or a key is small: its window hugs it and what it goes to, so it reads at a size the pointer can grab)
  const small = id.startsWith('cable.') || id.startsWith('key:'),
    ext = Math.max(bw, bh);
  const minW = small ? Math.min(9500, Math.max(2500, ext * 2.5 + 800)) : 9500,
    margin = small ? Math.max(800, ext * 0.6) : 1800;
  let cw = Math.max(minW, bw + (small ? 2 * margin : 2200) + 2 * pad),
    ch = (cw * f.h) / f.w;
  if (ch < bh + margin + 2 * pad) {
    ch = bh + margin + 2 * pad;
    cw = (ch * f.w) / f.h;
  }
  // under the desk (the wall's sockets, the mains plugs) the desk's top hides the wall from above: look a little down, from under the top
  const underDesk = !inCaseId && room !== null && frameOf(s, id).turn === 0 && box.max.y < -(room.geo.ys + DESK_TOP);
  let from = ROOM_ANGLE,
    cx = (box.min.x + box.max.x) / 2;
  if (inCaseId) {
    from = FLAT;
  } else if (underDesk) {
    // (the HUD's inset moves the target down by this much: `inFree`)
    const { top, bottom } = viewInset.peek();
    ch = Math.max(ch, floorHeight(box.min.y, { screen: s.stage.H, top, bottom }));
    cw = Math.max(cw, (ch * f.w) / f.h);
    cx = beforePack(cx, room.geo);
    from = lowAngle(cy - (((bottom - top) / 2) * ch) / f.h, ch);
  }
  return { rect: { x: cx - cw / 2, y: -cy - ch / 2, w: cw, h: ch }, fit: { z: box.max.z, from, margin: 1 } };
}
