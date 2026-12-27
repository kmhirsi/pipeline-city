// The heap as the room keeps it (`keys.ts`, `keyhand.ts`): each waiting key's place on it, how the keys lie on each other, and the heap drawn again as keys
// leave it and come to it.
import { nextKey } from '@/features/jobs/ui/nextKey';
import { restAll } from '../usbkey/heaprest';
import { lookOf } from '../usbkey/kinds';
import { keyModel } from '../usbkey/model';
import { drawHeap } from './heap';
import { poseOf } from './heappose';
import { HEAP, lieAt, slotFor } from './heapslots';
import type { DeskPlace, Group, KeyHeap, KeyLook, KeySnap, P3, Pose, Rest, RoomParts } from './types';

const ANY: KeyLook = { form: 'slim', kind: 'other', no: 0 };
/** How key `id` looks. */
const lookIn = (h: KeyHeap, id: number): KeyLook => h.looks.get(id) ?? ANY;

/** The keys that a letter still brings, in their order. */
const coming = (room: RoomParts): number[] => room.flights.filter((f) => !f.out && !f.taken).map((f) => f.id);
/** The keys that have a place on the heap but are away from it: carried, or in the hand. */
const away = (room: RoomParts): number[] => [...room.carries, ...(room.hand ? [room.hand] : [])].map((f) => f.id);

/** How the keys `ids` lie, each on the ones before it. */
function restsOf(room: RoomParts, h: KeyHeap, ids: readonly number[]): Rest[] {
  return restAll(
    ids.map((id) =>
      lieAt(h.slots[Math.max(0, room.slotOf.get(id) ?? 0)] ?? { x: HEAP.x0, z: HEAP.z0, a: 0 }, lookIn(h, id).form),
    ),
  );
}

/** Draw the heap again: the keys that have a place and are not in the air or in the hand, named for the pick by the key a click takes, if that one lies there. */
export function redraw(room: RoomParts): void {
  const { heap: h } = room;
  if (!h) {
    return;
  }
  const { tray, plugged } = room.held,
    waits = new Set(tray.map((k) => k.id)),
    flying = new Set([...coming(room), ...away(room)]),
    ids = [...room.slotOf].filter(([id, slot]) => slot >= 0 && waits.has(id) && !flying.has(id)).map(([id]) => id),
    rests = restsOf(room, h, ids),
    lying = rests.map((r, i) => {
      const id = ids[i] ?? 0,
        rest = poseOf(r, h.top),
        // (from where it was, or from where it came down)
        at = h.lying.find((k) => k.id === id)?.at ?? h.landed.get(id) ?? { p: rest.p.clone(), q: rest.q.clone() };
      return { id, look: lookIn(h, id), at, rest };
    }),
    next = plugged ? undefined : nextKey(tray);
  h.landed.clear();
  // (a next key that is still in its letter: the letter stands for it, `makeFlight`)
  drawHeap(h, lying, next && !flying.has(next.id) ? `key:${next.id}` : 'tray');
}

/** A client's key as it is held: its model, of the heap's own material. */
export const keyOf = (h: KeyHeap, id: number): Group => keyModel(lookIn(h, id), h.keys.material);

/** Give each key a place on the heap (a key keeps its place while it waits or is carried), and free the places of the keys that left. */
export function placeKeys(room: RoomParts, tray: readonly KeySnap[]): void {
  const ids = new Set([...tray, ...room.carries].map((k) => k.id));
  for (const id of room.slotOf.keys()) {
    if (!ids.has(id)) {
      room.slotOf.delete(id);
    }
  }
  const next = nextKey(tray)?.id ?? -1;
  for (const k of tray) {
    if ((room.slotOf.get(k.id) ?? -1) < 0) {
      const taken = new Set(room.slotOf.values());
      room.slotOf.set(k.id, slotFor(taken, room.slotOf.get(next)));
    }
  }
}

/** Learn how the keys look, and forget the ones that are gone. */
export function learnLooks(room: RoomParts, h: KeyHeap, keys: readonly KeySnap[]): void {
  const stay = new Set(
    [
      ...keys,
      ...room.held.tray,
      ...(room.held.plugged ? [room.held.plugged] : []),
      ...room.carries,
      ...room.flights,
    ].map((k) => k.id),
  );
  for (const id of h.looks.keys()) {
    if (!stay.has(id)) {
      h.looks.delete(id);
    }
  }
  for (const k of keys) {
    h.looks.set(k.id, h.looks.get(k.id) ?? lookOf(k));
  }
}

/** Key `id` leaves its place on the heap: when it comes back, it lies on the others. */
export function leaves(room: RoomParts, id: number): void {
  const slot = room.slotOf.get(id);
  if (slot !== undefined) {
    room.slotOf.delete(id);
    room.slotOf.set(id, slot);
  }
}

/** Where key `id` comes to lie when its letter still brings it; null: no letter has it. A flight of the camera aims there. */
export function landingOf(room: RoomParts, id: number): P3 | null {
  return coming(room).includes(id) && room.heap ? deskPlace(room, room.heap, id).end.at : null;
}

/** How key `id` stands on the heap: where it lies now, or where it will, on the keys there and the ones that a letter brings before it. */
function poseIn(room: RoomParts, h: KeyHeap, id: number): Pose {
  const lies = h.lying.find((k) => k.id === id);
  if (lies) {
    return lies.at;
  }
  const first = coming(room),
    before = first.includes(id) ? first.slice(0, first.indexOf(id)) : first,
    ids = [...h.lying.map((k) => k.id), ...before.filter((k) => (room.slotOf.get(k) ?? -1) >= 0)],
    rest = restsOf(room, h, [...ids, id]).at(-1);
  return poseOf(rest ?? { x: HEAP.x0, z: HEAP.z0, a: 0, form: 'slim', y: 0, p: 0, r: 0 }, h.top);
}

/** Key `id`'s place on the heap as an end of a way: it comes down onto it. With no place it goes to the heap's first one, and fades there. */
export function deskPlace(room: RoomParts, h: KeyHeap, id: number): DeskPlace {
  const { p, q } = poseIn(room, h, id);
  return {
    end: { at: { x: p.x, y: p.y, z: p.z }, from: { x: 0, y: 700, z: 0 } },
    q: q.clone(),
    fade: (room.slotOf.get(id) ?? -1) < 0,
  };
}
