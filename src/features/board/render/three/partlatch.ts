// What moves at a socket while its part goes out or in (partmotion.ts): a stick's two latches and the CPU's load lever, which stay open while the
// part is away, and the fixings of `motion/fixings.ts` (screws, a slot's latch, a tray's grip, a drive's plugs), worked while the part holds still.
import type { Object3D } from 'three';
import { LEVER_OPEN } from './boardhw3d';
import { latchOpen, motionFor } from './buildmotion';
import { workFixings } from './motion/fixings';

export { fixingsOf } from './motion/fixings';

/** The latches that swing with a part of this socket: a stick's two socket latches, the CPU's load lever. */
export function latchesOf(root: Object3D, kind: string, slot: string): Object3D[] {
  const latches: Object3D[] = [];
  if (slot === '') {
    return latches;
  }
  root.traverse((o) => {
    if (kind === 'ram' && o.userData['dimm'] === slot) {
      latches.push(...o.children);
    } else if (kind === 'cpu' && o.userData['leverOf'] === slot) {
      latches.push(o);
    }
  });
  return latches;
}

/** Is this latch a socket's lever (`userData.leverOf`: the slot it holds) rather than a DIMM latch? */
function isLever(tag: unknown): boolean {
  return typeof tag === 'string' && tag !== '';
}

/** Some latches (a stick's socket latches, the CPU's load lever), `open` of the way open (0 shut, 1 open). */
export function turnLatches(latches: readonly Object3D[], open: number): void {
  for (const l of latches) {
    if (isLever(l.userData['leverOf'])) {
      l.rotation.y = LEVER_OPEN * open;
    } // (the load lever lifts about its long side)
    else {
      const end: unknown = l.userData['latchEnd'];
      l.rotation.x = (typeof end === 'number' ? end : 0) * 0.5 * open;
    }
  }
}

/**
 * What goes and comes with a part, at its place, and is another object: a drive's cables (`userData.along`: the drive's id). They fade with it and
 * hide with it, and do not travel.
 */
export function alongOf(root: Object3D, objs: readonly Object3D[]): Object3D[] {
  const ids = new Set(objs.map((o): unknown => o.userData['id']).filter((x) => typeof x === 'string')),
    out: Object3D[] = [];
  if (ids.size > 0) {
    root.traverse((o) => {
      const along: unknown = o.userData['along'];
      if (typeof along === 'string' && ids.has(along)) {
        out.push(o);
      }
    });
  }
  return out;
}

/** What a part hides in its socket and is drawn only while the part is off it (`userData.under`: the slot): the CPU socket's gold contacts. */
export function underOf(root: Object3D, kind: string, slot: string): Object3D[] {
  return kind === 'cpu' ? root.children.filter((o) => o.userData['under'] === slot) : [];
}

/** The fixings of a part and its socket stand as at `s` seconds along the way out of `kind`. */
export const workAt = (fixings: readonly Object3D[], kind: string, s: number): void => {
  workFixings(fixings, motionFor(kind), s);
};

/**
 * The socket `slot` stands ready for a part that waits its turn to go in: its latches are open, as the way in starts (the machine builds them shut
 * about a fitted part, and the part is still out of sight).
 */
export function readySocket(root: Object3D, kind: string, slot: string): void {
  turnLatches(latchesOf(root, kind, slot), latchOpen(motionFor(kind), 0, 'in'));
  for (const o of underOf(root, kind, slot)) {
    o.visible = true;
  }
}
