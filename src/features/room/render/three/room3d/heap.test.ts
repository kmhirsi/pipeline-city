import { Box3, Group, InstancedMesh, Mesh } from 'three';
import { expect, test } from 'vitest';
import { drawHeap, keyGeos, keyMats } from './heap';
import { HEAP_MAX, heapSlots } from './heapslots';
import { RoomParts } from './parts';
import type { KeyHeap } from './types';

test('the heap has the bounds of the keys on it, also when it was measured empty first', () => {
  const room = new RoomParts(),
    mats = keyMats(),
    g = new Group();
  const heap: KeyHeap = {
    g,
    parts: keyGeos().map((geo, i) => new InstancedMesh(geo, mats[i], HEAP_MAX)),
    hit: new Mesh(),
    slots: heapSlots(),
    top: 0,
  };
  g.add(...heap.parts);
  room.heap = heap;
  const box = (): Box3 => new Box3().setFromObject(g);
  drawHeap(room, [], 'tray');
  expect(box().isEmpty()).toBe(true);
  // the pointer and the tutorial's flight find a key by these bounds
  drawHeap(room, [{ slot: 0, col: '#ff0000' }], 'key:1');
  expect(box().isEmpty()).toBe(false);
  expect(g.userData['id']).toBe('key:1');
});
