import { expect, test, vi } from 'vitest';
import { roomy } from '@/app/graphicsTier';
import { ArtShelf } from './artshelf';

const tile = (): object => ({});

test('a computer with much memory, or many cores where the browser hides the memory, has room', () => {
  expect(roomy({ memoryGb: 32, cores: 8 })).toBe(true);
  expect(roomy({ memoryGb: 8, cores: 24 })).toBe(true);
  expect(roomy({ memoryGb: 0, cores: 24 })).toBe(true);
  expect(roomy({ memoryGb: 4, cores: 24 })).toBe(false);
  expect(roomy({ memoryGb: 8, cores: 8 })).toBe(false);
  expect(roomy({ memoryGb: 0, cores: 0 })).toBe(false);
});

test('keeps the tiles that have room and frees the oldest first', () => {
  const shelf = new ArtShelf(10, () => true),
    [a, b, c] = [tile(), tile(), tile()],
    [dropA, dropB, dropC] = [vi.fn<() => void>(), vi.fn<() => void>(), vi.fn<() => void>()];
  shelf.put(a, 4, dropA);
  shelf.put(b, 4, dropB);
  expect(dropA).not.toHaveBeenCalled();
  shelf.put(c, 4, dropC);
  expect(dropA).toHaveBeenCalledOnce();
  expect(shelf.take(a)).toBe(false);
  expect(shelf.take(b)).toBe(true);
  expect(shelf.take(b)).toBe(false);
  expect(shelf.take(c)).toBe(true);
  expect(dropB).not.toHaveBeenCalled();
  expect(dropC).not.toHaveBeenCalled();
});

test('keeps nothing on a computer with little memory', () => {
  const shelf = new ArtShelf(10, () => false),
    a = tile(),
    drop = vi.fn<() => void>();
  shelf.put(a, 1, drop);
  expect(drop).toHaveBeenCalledOnce();
  expect(shelf.take(a)).toBe(false);
});
