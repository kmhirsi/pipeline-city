// What the tests of the keys in the room share (`keys.test.ts`): a room with only its heap, a game step by step, and what they read off it.
import { Vector3 } from 'three';
import { key as keySnap } from '@/core/ui/testdata';
import { DESK_Y } from '@/features/board/render/layout/layout';
import { makeHeap } from './heap';
import { lookOf } from '../usbkey/kinds';
import { deskPlace } from './heapkeys';
import { HEAP_MAX } from './heapslots';
import { mailStep, setKeys } from './keys';
import { RoomParts } from './parts';
import type { Form, KeyHeap, KeySnap, Matrix4 } from './types';

const DT = 1 / 60;

export const logKey = (id: number): KeySnap => keySnap({ id, type: 'log' });

/** A room with its heap, the queue on it and a key in the port. */
export function roomWith(tray: readonly KeySnap[], plugged: KeySnap | null = null): { room: RoomParts; heap: KeyHeap } {
  const room = new RoomParts();
  const heap = makeHeap(-DESK_Y);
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
export function placeOf(room: RoomParts, heap: KeyHeap, id: number): Vector3 {
  const { x, y, z } = deskPlace(room, heap, id).end.at;
  return new Vector3(x, y, z);
}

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

/** One key of each form (`formOf`), with its form. */
export const oneOfEach = (): [KeySnap, Form][] =>
  [...[5, 6, 7, 8, 9].map((id) => logKey(id)), keySnap({ id: 10, type: 'secure' })].map((k) => [k, lookOf(k).form]);

/** Where key `k` stands on each frame near the port: on its way in, or out of it to its letter (`out`). */
export function poses(k: KeySnap, out: boolean): Matrix4[] {
  const { room } = out ? roomWith([], k) : roomWith([k]),
    all: Matrix4[] = [];
  setKeys(room, [], out ? null : k);
  for (let i = 0; i < 60; i++) {
    const key = (out ? room.flights : room.carries)[0]?.key;
    key?.updateMatrix();
    all.push(...(key ? [key.matrix.clone()] : []));
    mailStep(room, 0, DT);
  }
  return all;
}
