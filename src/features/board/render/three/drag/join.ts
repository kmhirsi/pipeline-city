// Where the player let go of a shelf part, for the motion that takes it in (partmotion.ts `startMotion`): the part goes on from there, not from the far
// end of its own way. The carried copy (`carried.ts`) offers the point, and goes once a motion has taken it.
import { Box3, Vector3 } from 'three';
import type * as threeTypes from 'three';

/** Seconds the part takes to join its own way in. */
export const JOIN_S = 0.24;

let offered: { slot: string; at: threeTypes.Vector3 } | null = null;

/** The part for `slot` was let go with its middle at `at` (a world point). */
export function offerDrop(slot: string, at: threeTypes.Vector3): void {
  offered = { slot, at: at.clone() };
}

/** Nobody waits for the drop any more. */
export function dropDrop(): void {
  offered = null;
}

/** Does the drop still wait for its motion? */
export const dropWaits = (): boolean => offered !== null;

/** The drop for `slot`, once. */
function takeDrop(slot: string): threeTypes.Vector3 | null {
  if (slot === '' || offered?.slot !== slot) {
    return null;
  }
  const { at } = offered;
  offered = null;
  return at;
}

/** Shifts what a motion moves, `t` seconds into it, after each of its poses. */
export type Join = (t: number) => void;

/**
 * The way from the drop for `slot` to the motion's own: `objs`, posed as the motion starts, stand shifted to the drop point, and less so with the time.
 * Undefined when no drop waits for this socket.
 */
export function joinFrom(objs: readonly threeTypes.Object3D[], slot: string): Join | undefined {
  const at = objs.length > 0 ? takeDrop(slot) : null;
  if (!at) {
    return undefined;
  }
  const box = new Box3();
  for (const o of objs) {
    o.updateWorldMatrix(true, true);
    box.expandByObject(o);
  }
  const off = at.sub(box.getCenter(new Vector3()));
  return (t) => {
    const u = Math.min(1, t / JOIN_S),
      left = 1 - u * u * (3 - 2 * u);
    for (const o of objs) {
      o.position.addScaledVector(off, left);
    }
  };
}
