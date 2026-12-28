// The room as the eye and its target may use it (docs/render/interact.md "Camera"). The eye keeps a margin off the walls, and a PC on the desk is as deep as that margin
// asks. One on a shelf or on the floor stands nearer to its wall: there the boxes go on to its board and to its foot, so a flight to a part of it is as close as on the desk.
import { Box3, Vector3 } from 'three';
import { boxOut } from '@/core/render/three/standview';
import type * as cameraTypes from '@/core/render/three/camera';
import { clampView, eyeOf } from '@/core/render/three/camera';
import { CASE_FRONT, CASE_Z, eyeRoom } from '@/features/room/render/three/roomplan';
import { CASE, FOOT } from '../../layout/layout';
import type { PcSpot } from '../machine/spot';
import type { Held } from './held';
import type { OrbitView } from './types';

type Room = cameraTypes.Room;

/** How near a PC's own back plane (z) the eye goes, as on the desk; its target goes to the back of the case. */
const EYE_Z = 3600;

const AT = new Vector3();

const TURN = 2 * Math.PI,
  /** An angle as the nearest one to 0. */
  near0 = (a: number): number => a - TURN * Math.round(a / TURN);

/** The case of the PC in focus, from its own depth `z0` on, in the room. */
const caseBox = (at: PcSpot['at'], z0: number): Box3 =>
  boxOut(
    at,
    new Box3(new Vector3(CASE.x, -(CASE.y + CASE.h + FOOT), z0), new Vector3(CASE.x + CASE.w, -CASE.y, CASE_FRONT)),
  );

/** The room, and what the PC in focus adds to it from its own depth `z0` on (away from the desk and the bench alone). */
function withPc({ machine }: Pick<Held, 'machine'>, z0: number): Room {
  const room = eyeRoom();
  if (!machine || machine.spot.id === 'desk' || machine.spot.id === 'bench') {
    return room;
  }
  const { min, max } = caseBox(machine.spot.at, z0);
  return {
    x0: Math.min(room.x0, min.x),
    x1: Math.max(room.x1, max.x),
    y0: Math.min(room.y0, min.y),
    y1: Math.max(room.y1, max.y),
    z0: Math.min(room.z0, min.z),
    z1: Math.max(room.z1, max.z),
  };
}

/** Where the eye may stand. */
export const eyeBox = (held: Pick<Held, 'machine'>): Room => withPc(held, EYE_Z);
/** Where its target may be. */
export const aimBox = (held: Pick<Held, 'machine'>): Room => withPc(held, CASE_Z);

/** The view with its angles held as a flight has them: round the way the desk looks, or round the PC in focus when the view looks at that one's front. */
export function heldAngles({ machine }: Pick<Held, 'machine'>, v: OrbitView): OrbitView {
  const turn = machine?.spot.at.turn ?? 0,
    off = near0(v.yaw - turn),
    about = Math.abs(off) < Math.abs(near0(v.yaw)) ? v.yaw - off : v.yaw - near0(v.yaw);
  const c = clampView({ ...v, yaw: v.yaw - about });
  return { ...c, yaw: c.yaw + about };
}

/** The least turn between two tries of `beforeCase`, and how many. */
const TURN_BY = 0.05,
  TRIES = 24;

/**
 * `keep(v)`, the view `v` with its eye in the room. By a wall at the side of the case the way out is short, and the eye would come so near that it is in the case: the
 * view then turns to the front of the case until the eye is before it. A view that is meant to be in the case stays.
 */
export function beforeCase(
  { machine }: Pick<Held, 'machine'>,
  v: OrbitView,
  keep: (v: OrbitView) => OrbitView,
): OrbitView {
  const kept = keep(v);
  if (!machine || machine.spot.id === 'desk' || machine.spot.id === 'bench') {
    return kept;
  }
  const box = caseBox(machine.spot.at, CASE_Z),
    within = (x: OrbitView): boolean => box.containsPoint(AT.copy(eyeOf(x)));
  if (!within(kept) || within(v)) {
    return kept;
  }
  const off = near0(v.yaw - machine.spot.at.turn);
  for (let i = 1; i <= TRIES; i++) {
    const next = keep({ ...v, yaw: v.yaw - Math.sign(off) * Math.min(Math.abs(off), i * TURN_BY) });
    if (!within(next)) {
      return next;
    }
  }
  return kept;
}
