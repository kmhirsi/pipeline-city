// The client keys in the room: the heap on the desk (`heap.ts`), one key a waiting job, each on a place of its own; a new key's letter that
// brings it onto the heap, and a finished key's letter that takes it back out of the USB port (`flight.ts`, `mailStep`).
import { Quaternion, Vector3 } from 'three';
import { disposeTree } from '@/core/render/three/geometry';
import { USB_PORT } from '@/features/board/render/layout/layout';
import { nextKey } from '@/features/jobs/ui/nextKey';
import { lanyardColour } from '../../desk/props/props';
import { BOARD_Z } from '../roomplan';
import { makeFlight, poseFlight, stageAt } from './flight';
import { drawHeap, slotPose } from './heap';
import { slotFor } from './heapslots';
import type { Flight, KeySnap, RoomParts } from './types';

/** A plugged key's end of the path: its centre with the plug seated in the port, pulled out west first; lying on its side as the port holds it. */
const PORT_END = {
  at: { x: USB_PORT.x - 380, y: -(USB_PORT.y + USB_PORT.h / 2), z: BOARD_Z + 600 },
  from: { x: -900, y: 0, z: 0 },
};
const PORT_Q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);

/** Draw the heap again: the keys that have a place and are not in the air, named for the pick by the key a click takes. */
function redraw(room: RoomParts): void {
  const { tray, plugged } = room.held,
    flying = new Set(room.flights.filter((f) => !f.out).map((f) => f.id)),
    lying = tray.flatMap((k) => {
      const slot = room.slotOf.get(k.id) ?? -1;
      return slot < 0 || flying.has(k.id) ? [] : [{ slot, col: lanyardColour(k) }];
    }),
    next = plugged ? undefined : nextKey(tray);
  drawHeap(room, lying, next ? `key:${next.id}` : 'tray');
}

/** Take a letter away: off the room and its meshes freed. */
function drop(f: Flight): void {
  for (const o of [f.env, f.key]) {
    o.removeFromParent();
    disposeTree(o);
  }
}

/** Give each key a place on the heap (a key keeps its place while it waits), and free the places of the keys that left. */
function placeKeys(room: RoomParts, tray: readonly KeySnap[]): void {
  const ids = new Set(tray.map((k) => k.id));
  for (const id of room.slotOf.keys()) {
    if (!ids.has(id)) {
      room.slotOf.delete(id);
    }
  }
  for (const k of tray) {
    if (!room.slotOf.has(k.id)) {
      const taken = new Set(room.slotOf.values());
      room.slotOf.set(k.id, slotFor(k.id, taken));
    }
  }
}

/** The letters a change of the queue starts: one for each new key (onto its place), one for a key that left the port and the queue (back out). */
function startFlights(room: RoomParts, tray: readonly KeySnap[], gone: { id: number; col: string } | null): void {
  const ids = new Set(tray.map((k) => k.id)),
    keep = room.flights.filter((f) => f.out || ids.has(f.id));
  for (const f of room.flights.filter((x) => !keep.includes(x))) {
    drop(f);
  }
  room.flights = keep;
  const h = room.heap;
  if (!room.known || !h) {
    return;
  }
  for (const k of tray) {
    const slot = room.slotOf.get(k.id) ?? -1;
    if (!room.known.has(k.id) && slot >= 0) {
      const { p, q } = slotPose(h, slot),
        end = { at: { x: p.x, y: p.y, z: p.z }, from: { x: 0, y: 700, z: 0 } };
      room.flights.push(makeFlight(room.keys, { id: k.id, col: lanyardColour(k), end, q }, false));
    }
  }
  if (gone && !ids.has(gone.id)) {
    room.flights.push(makeFlight(room.keys, { ...gone, end: PORT_END, q: PORT_Q }, true));
  }
}

/** The keys as the snapshot has them: the queue (`tray`, oldest first) on the heap, and the key in the port. */
export function setKeys(room: RoomParts, tray: readonly KeySnap[], plugged: KeySnap | null): void {
  const key = `${tray.map((k) => `${k.id}:${k.type}`).join(',')}|${plugged?.id ?? '-'}`;
  if (key === room.keysKey) {
    return;
  }
  room.keysKey = key;
  const was = room.held.plugged,
    gone = was && was.id !== plugged?.id ? was : null;
  placeKeys(room, tray);
  startFlights(room, tray, gone);
  room.known = new Set(tray.map((k) => k.id));
  room.held = { tray, plugged: plugged ? { id: plugged.id, col: lanyardColour(plugged) } : null };
  redraw(room);
}

/** The mail, on the game's clock (it stops with the pause): each letter a step; a letter that is over leaves, and its key lies on the heap. */
export function mailStep(room: RoomParts, t: number): void {
  if (room.flights.length === 0 || !room.heap) {
    return;
  }
  const stage = stageAt(room.heap.top),
    over = room.flights.filter((f) => poseFlight(f, t, stage));
  if (over.length === 0) {
    return;
  }
  for (const f of over) {
    drop(f);
  }
  room.flights = room.flights.filter((f) => !over.includes(f));
  redraw(room);
}
