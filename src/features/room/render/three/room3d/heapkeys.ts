// The heap as the room keeps it (`keys.ts`, `keyhand.ts`): each waiting key's place on it, and the heap drawn again as keys leave it and come to it.
import { nextKey } from '@/features/jobs/ui/nextKey';
import { lanyardColour } from '../../desk/props/props';
import { drawHeap, keyModel, slotPose } from './heap';
import { slotFor } from './heapslots';
import type { DeskPlace, Group, KeyHeap, KeySnap, P3, RoomParts } from './types';

/** Draw the heap again: the keys that have a place and are not in the air or in the hand, named for the pick by the key a click takes, if that one lies there. */
export function redraw(room: RoomParts): void {
  const { tray, plugged } = room.held,
    flying = new Set(
      [...room.flights.filter((f) => !f.out && !f.taken), ...room.carries, ...(room.hand ? [room.hand] : [])].map(
        (f) => f.id,
      ),
    ),
    lying = tray.flatMap((k) => {
      const slot = room.slotOf.get(k.id) ?? -1;
      return slot < 0 || flying.has(k.id) ? [] : [{ slot, col: lanyardColour(k) }];
    }),
    next = plugged ? undefined : nextKey(tray);
  // (a next key that is still in its letter: the letter stands for it, `makeFlight`)
  drawHeap(room, lying, next && !flying.has(next.id) ? `key:${next.id}` : 'tray');
}

/** A client's key as it is held: its model with its lanyard's colour. */
export const keyOf = (k: KeySnap): Group => keyModel(lanyardColour(k));

/** Give each key a place on the heap (a key keeps its place while it waits or is carried), and free the places of the keys that left. */
export function placeKeys(room: RoomParts, tray: readonly KeySnap[]): void {
  const ids = new Set([...tray, ...room.carries].map((k) => k.id));
  for (const id of room.slotOf.keys()) {
    if (!ids.has(id)) {
      room.slotOf.delete(id);
    }
  }
  for (const k of tray) {
    if ((room.slotOf.get(k.id) ?? -1) < 0) {
      const taken = new Set(room.slotOf.values());
      room.slotOf.set(k.id, slotFor(k.id, taken));
    }
  }
}

/** Where key `id` comes to lie when its letter still brings it; null: no letter has it. A flight of the camera aims there. */
export function landingOf(room: RoomParts, id: number): P3 | null {
  const coming = room.flights.some((f) => f.id === id && !f.out && !f.taken);
  return coming && room.heap ? deskPlace(room, room.heap, id).end.at : null;
}

/** Key `id`'s place on the heap as an end of a way: it comes down onto it. With no place it goes to the heap's first one, and fades there. */
export function deskPlace(room: RoomParts, h: KeyHeap, id: number): DeskPlace {
  const slot = room.slotOf.get(id) ?? -1,
    { p, q } = slotPose(h, Math.max(0, slot));
  return { end: { at: { x: p.x, y: p.y, z: p.z }, from: { x: 0, y: 700, z: 0 } }, q, fade: slot < 0 };
}
