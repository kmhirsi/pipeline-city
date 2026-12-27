// Where the client keys lie on the desk: a loose heap in front of the PC case, each key on a place and turn of its own, some with an end over their
// neighbour's (`usbkey/heaprest.ts` says how high and how steep). No key covers what another one's label says (`heapslots.test.ts`). Pure.
import { TIP, solidsOf } from '../usbkey/dims';
import type { Form, Lying } from '../usbkey/types';

/** The heap's area on the desk top (layout x, room z): in front of the case's west half, clear of the mug, the mouse and the case's foot. */
export const HEAP = { x0: -4300, x1: -900, z0: 8450, z1: 10_950 } as const;

/** A key's place on the desk: its middle (layout x, room z) and its turn about the vertical (rad; 0 points its plug east). */
export interface Slot {
  x: number;
  z: number;
  a: number;
}

/** The places, the first ones near the heap's middle. They were searched for: a key leans on one other or two, so
 * the heap stays low, no key lies steep, and no label is under another key. */
const SLOTS: readonly Slot[] = [
  { x: -2930, z: 10_092, a: 0.29 },
  { x: -1751, z: 9976, a: -0.42 },
  { x: -1613, z: 9396, a: -0.21 },
  { x: -2583, z: 9214, a: -1.76 },
  { x: -3481, z: 9330, a: 0.19 },
  { x: -3024, z: 10_641, a: -0.09 },
  { x: -1610, z: 8970, a: 0.3 },
  { x: -3155, z: 8736, a: -0.02 },
  { x: -1796, z: 10_709, a: 0.01 },
  { x: -4005, z: 9960, a: -1.78 },
];
export const heapSlots = (): readonly Slot[] => SLOTS;
/** The most keys the heap draws: the queue's cap (`queueCap`, 10). */
export const HEAP_MAX = SLOTS.length;

/** A key this near to another one may lean on it, and stand before its label. */
const BESIDE = 700;

/**
 * The first free place of the heap (`taken`: the places of the other keys): a small queue lies together. It is clear of the place `next`, where the key
 * lies that a click takes, while there is such a one: that key stays easy to see. -1 when all are taken.
 */
export function slotFor(taken: ReadonlySet<number>, next?: number): number {
  const by = SLOTS[next ?? -1],
    free = SLOTS.flatMap((s, i) =>
      taken.has(i) ? [] : [{ i, clear: !by || Math.hypot(s.x - by.x, s.z - by.z) > BESIDE }],
    );
  return (free.find((f) => f.clear) ?? free[0])?.i ?? -1;
}

/** A key of this form in a place: the slot's middle is the middle of its length. */
export function lieAt({ x, z, a }: Slot, form: Form): Lying {
  const mid = (Math.min(...solidsOf(form).map((b) => b.x0)) + TIP) / 2;
  return { x: x - mid * Math.cos(a), z: z - mid * Math.sin(a), a, form };
}
