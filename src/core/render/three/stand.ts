// Where a thing stands in the room and which way it looks (docs/ROOM_PLACES.md): the way from its own points to the room's and back. A thing's own frame has x to the
// right of who looks at its front, y up, z out of its back; a turn of 0 is the desk's PC, which looks out of the glass wall. Pure.
import type { OrbitView } from './camera';
import type { V3 } from './rope';

/** The place of a thing's own origin (world), and its turn about the vertical (rad): 0 looks toward +z, a quarter toward +x. */
export interface Stand {
  x: number;
  y: number;
  z: number;
  turn: number;
}

/** Where it stands at the origin: its own points are the room's. */
export const HOME: Readonly<Stand> = { x: 0, y: 0, z: 0, turn: 0 };

/** A direction of its own frame, in the room. */
export function turned([x, y, z]: V3, turn: number): V3 {
  const c = Math.cos(turn),
    s = Math.sin(turn);
  return [x * c + z * s, y, z * c - x * s];
}

/** A point of its own frame, in the room. */
export function outOf(at: Stand, p: V3): V3 {
  const [x, y, z] = turned(p, at.turn);
  return [at.x + x, at.y + y, at.z + z];
}

/** A point of the room, in its own frame. */
export const into = (at: Stand, [x, y, z]: V3): V3 => turned([x - at.x, y - at.y, z - at.z], -at.turn);

/** A thing that stands in the frame of another one: where it stands in the room. */
export function within(at: Stand, own: Stand): Stand {
  const [x, y, z] = outOf(at, [own.x, own.y, own.z]);
  return { x, y, z, turn: at.turn + own.turn };
}

/** A view of the room as the thing at `at` has it. */
export function seenFrom(v: OrbitView, at: Stand): OrbitView {
  const [x, y, z] = into(at, [v.x, v.y, v.z]);
  return { ...v, x, y, z, yaw: v.yaw - at.turn };
}

/** A view of its own points, in the room. */
export function seenAt(v: OrbitView, at: Stand): OrbitView {
  const [x, y, z] = outOf(at, [v.x, v.y, v.z]);
  return { ...v, x, y, z, yaw: v.yaw + at.turn };
}
