// What the tests of the keys in the room share (`keys.test.ts`): a room with only its heap, a game step by step, and what they read off it.
import { Group, InstancedMesh, Mesh } from 'three';
import { key as keySnap } from '@/core/ui/testdata';
import { DESK_Y } from '@/features/board/render/layout/layout';
import { keyGeos, keyMats, slotPose } from './heap';
import { HEAP_MAX, heapSlots } from './heapslots';
import { mailStep, setKeys } from './keys';
import { RoomParts } from './parts';
import type { KeyHeap, KeySnap, Vector3 } from './types';

const DT = 1 / 60;
/** (built once: every room of the tests has the same heap) */
const GEOS = keyGeos(),
  MATS = keyMats(),
  SLOTS = heapSlots();

export const logKey = (id: number): KeySnap => keySnap({ id, type: 'log' });

/** A room with its heap, the queue on it and a key in the port. */
export function roomWith(tray: readonly KeySnap[], plugged: KeySnap | null = null): { room: RoomParts; heap: KeyHeap } {
  const room = new RoomParts();
  const heap: KeyHeap = {
    g: new Group(),
    parts: GEOS.map((geo, i) => new InstancedMesh(geo, MATS[i], HEAP_MAX)),
    hit: new Mesh(),
    slots: SLOTS,
    top: -DESK_Y,
  };
  room.heap = heap;
  setKeys(room, tray, plugged);
  return { room, heap };
}

/** Step `secs` with the game paused; where the first carried key is on each frame. */
export function play(room: RoomParts, secs: number): Vector3[] {
  return Array.from({ length: Math.round(secs / DT) }, () => {
    mailStep(room, 0, DT);
    return room.carries.slice(0, 1).map((c) => c.key.position.clone());
  }).flat();
}

/** Key `id`'s place on the heap. */
export const placeOf = (room: RoomParts, heap: KeyHeap, id: number): Vector3 =>
  slotPose(heap, room.slotOf.get(id) ?? -1).p;

/** How far the first and the last of `ps` are from `to`. */
export const endsFrom = (ps: readonly Vector3[], to: Vector3): [number, number] => [
  ps[0]?.distanceTo(to) ?? Infinity,
  ps.at(-1)?.distanceTo(to) ?? Infinity,
];

export const largestStep = (ps: readonly Vector3[]): number =>
  Math.max(...ps.slice(1).map((p, i) => p.distanceTo(ps[i] ?? p)));

/** The nearest two carried keys come to each other until one of them is there. */
export function nearest(room: RoomParts): number {
  let gap = Infinity;
  while (room.carries.length > 1) {
    const [a, b] = room.carries.map((c) => c.key.position);
    gap = Math.min(gap, a && b ? a.distanceTo(b) : Infinity);
    mailStep(room, 0, DT);
  }
  return gap;
}

/** Where key `id` of a full heap is on each frame of its way into the port. */
export function wayIn(id: number): Vector3[] {
  const tray = Array.from({ length: HEAP_MAX }, (_, i) => logKey(i + 1)),
    { room } = roomWith(tray);
  setKeys(
    room,
    tray.filter((k) => k.id !== id),
    logKey(id),
  );
  return play(room, 1);
}
