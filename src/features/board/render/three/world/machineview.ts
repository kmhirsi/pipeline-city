// How a view stands to the machine (board3d.ts): whether it looks at it, and the height it shows there. The player's eye goes anywhere in the room,
// so a view's own height says nothing of the machine.
import { eyeOf } from '@/core/render/three/camera';
import { axesOf } from '@/core/render/three/freelook';
import { CASE_FRONT } from '@/features/room/render/three/roomplan';
import { CASE } from '../../layout/layout';
import { LOOK_Z } from './consts';
import type { Box, OrbitView, P3 } from './types';

/** The view as a machine that stands at `spot` has it (its own points are the layout's). */
export const seenFrom = (v: OrbitView, { x, y, z }: P3): OrbitView => ({ ...v, x: v.x - x, y: v.y - y, z: v.z - z });

/** A view of the layout's points, for a machine that stands at `spot`. */
export const seenAt = (v: OrbitView, { x, y, z }: P3): OrbitView => ({ ...v, x: v.x + x, y: v.y + y, z: v.z + z });

const looksIn = ({ x, y, z }: OrbitView): boolean =>
  x >= CASE.x && x <= CASE.x + CASE.w && -y >= CASE.y && -y <= CASE.y + CASE.h && z > 0 && z < CASE_FRONT + 1000;

/** Does the view look at the machine (its target is in the case)? A look at a wall or the bed from close is no look at a die. */
export const atMachine = (v: OrbitView, spot: P3): boolean => looksIn(seenFrom(v, spot));

/**
 * The height a view shows at the machine (its part at `LOOK_Z`): straight in front of the case it is `heightAt`'s. An eye that looks past the
 * case, out of the window from beside it or with its back to it, sees the room, however near it stands: the height grows as it turns away.
 */
export const machineHeight = (v: OrbitView, { x, y, w, h }: Box = CASE): number => {
  const e = eyeOf(v),
    to = {
      x: Math.max(x, Math.min(x + w, e.x)) - e.x,
      y: Math.max(-y - h, Math.min(-y, e.y)) - e.y,
      z: Math.min(LOOK_Z, e.z) - e.z,
    },
    away = Math.max(1, Math.hypot(to.x, to.y, to.z)),
    { ahead } = axesOf(v),
    facing = Math.max(0.3, (ahead.x * to.x + ahead.y * to.y + ahead.z * to.z) / away);
  return (away / facing ** 3) * 2 * Math.tan((v.fov * Math.PI) / 360);
};
