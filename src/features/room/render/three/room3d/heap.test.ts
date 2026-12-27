import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import { key as keySnap } from '@/core/ui/testdata';
import { heapDetail, settleHeap } from './heap';
import { setKeys } from './keys';
import { logKey, roomWith } from './keys.testkit';
import type { KeyHeap } from './types';

const drawn = (h: KeyHeap): number => must(h.keys.geometry.index, 'its corners').count;

const TYPES = ['log', 'calc', 'secure', 'scan', 'db', 'page', 'gpu', 'npu', 'hpc-reduce', 'checksum'],
  full = TYPES.map((type, i) => keySnap({ id: i + 1, type }));

describe('the heap', () => {
  it('has the bounds of the keys on it, also when it was measured empty first', () => {
    const { room, heap } = roomWith([]),
      box = (): Box3 => new Box3().setFromObject(heap.g);
    expect(box().isEmpty()).toBe(true);
    // the pointer and the tutorial's flight find a key by these bounds
    setKeys(room, [logKey(1)], null);
    room.flights = [];
    room.keysKey = '';
    setKeys(room, [logKey(1)], null);
    expect(box().isEmpty()).toBe(false);
    expect(heap.g.userData['id']).toBe('key:1');
  });

  it('is one draw, near and from afar, with less in it from afar', () => {
    const { room, heap } = roomWith(full),
      far = drawn(heap);
    heapDetail(room, 1);
    expect(heap.g.children).toHaveLength(1);
    expect(drawn(heap)).toBeGreaterThan(far * 4);
    heapDetail(room, 0.01);
    expect(drawn(heap)).toBe(far);
  });

  it('stands on the desk: no corner is in the wood, and each heap has one on it', () => {
    const { heap, room } = roomWith(full);
    heapDetail(room, 1);
    const { min } = new Box3().setFromObject(heap.keys);
    expect(min.y - heap.top).toBeGreaterThan(-14);
    expect(min.y - heap.top).toBeLessThan(4);
  });

  it('settles when the key under one goes, and then stands still', () => {
    const { room, heap } = roomWith(full);
    setKeys(room, full.slice(1), must(full[0], 'a key'));
    for (let i = 0; i < 90; i++) {
      settleHeap(heap, 1 / 60);
    }
    for (const { at, rest } of heap.lying) {
      expect(at.p.distanceTo(rest.p)).toBeLessThan(1);
    }
    expect(heap.keys.userData['live']).toBe(false);
  });
});
