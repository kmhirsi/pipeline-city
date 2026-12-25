import { describe, expect, it } from 'vitest';
import { HEAP, HEAP_MAX, heapSlots, slotFor, touching } from './heapslots';

describe('heapSlots', () => {
  it('gives every key of the heap a place, the same each time', () => {
    const a = heapSlots();
    expect(a).toHaveLength(HEAP_MAX);
    expect(heapSlots()).toStrictEqual(a);
  });

  it('keeps every place inside the area and no two keys on each other', () => {
    const s = heapSlots();
    for (const [i, p] of s.entries()) {
      expect(p.x).toBeGreaterThan(HEAP.x0);
      expect(p.x).toBeLessThan(HEAP.x1);
      expect(p.z).toBeGreaterThan(HEAP.z0);
      expect(p.z).toBeLessThan(HEAP.z1);
      for (const q of s.slice(i + 1)) {
        expect(touching(p, q)).toBe(false);
      }
    }
  });
});

describe('slotFor', () => {
  it('starts from the key id and takes the next free place', () => {
    const first = slotFor(3, new Set());
    expect(slotFor(3, new Set())).toBe(first);
    expect(slotFor(3, new Set([first]))).toBe((first + 1) % HEAP_MAX);
  });

  it('gives -1 when every place is taken', () => {
    const all = new Set(Array.from({ length: HEAP_MAX }, (_, i) => i));
    expect(slotFor(1, all)).toBe(-1);
  });
});
