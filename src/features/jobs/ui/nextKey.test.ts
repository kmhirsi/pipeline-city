import { describe, expect, it } from 'vitest';
import { heapId } from './nextKey';

const key = (id: number, runnable = true): { id: number; runnable: boolean } => ({ id, runnable });

describe('a press on the heap of client keys', () => {
  it('means the first key that the machine can run, wherever on the heap the press is', () => {
    expect(heapId({ tray: [key(3, false), key(5), key(6)], plugged: null })).toBe('key:5');
    expect(heapId({ tray: [key(3, false)], plugged: null })).toBe('key:3');
  });

  it('means the queue with a key in the port, with no key, and before the game is there', () => {
    expect(heapId({ tray: [key(5)], plugged: key(4) })).toBe('tray');
    expect(heapId({ tray: [], plugged: null })).toBe('tray');
    expect(heapId(null)).toBe('tray');
  });
});
