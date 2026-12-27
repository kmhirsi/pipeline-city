import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { snapshot } from '@/app/store';
import { holdActive, laptopOpen } from '@/core/ui/state';
import { Game } from '@/worker/game/game';
import { onKey } from './laptopKeys';
import * as laptop from './laptopState';

/** Presses a key, and says whether the laptop kept it for itself. */
function press(key: string, over: { ctrlKey?: boolean } = {}): boolean {
  const stopPropagation = vi.fn<() => void>();
  onKey({
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    preventDefault: vi.fn<() => void>(),
    stopPropagation,
    ...over,
  });
  return stopPropagation.mock.calls.length > 0;
}

beforeEach(() => {
  snapshot.value = new Game({ seed: 1, preassembled: true, startLevel: 5 }).snapshot();
  laptop.openLaptop('accounts');
});
afterEach(() => {
  holdActive.value = false;
  laptop.closeLaptop();
  snapshot.value = null;
});

describe('the keys of the open laptop', () => {
  it('escape shuts it and goes no further, so the menu stays shut', () => {
    expect(press('Escape')).toBe(true);
    expect(laptopOpen.value).toBe(false);
  });

  it("the digits 1 to 4 switch its screens, the others are the dock's", () => {
    expect(press('2')).toBe(true);
    expect(laptop.laptopApp.value).toBe('market');
    // (the servers come at a later level)
    expect(press('4')).toBe(true);
    expect(press('5')).toBe(false);
    expect(press('1', { ctrlKey: true })).toBe(false);
    expect(laptop.laptopApp.value).toBe('market');
  });

  it('a message that holds the clock has the keys first', () => {
    holdActive.value = true;
    expect(press('Escape')).toBe(false);
    expect(laptopOpen.value).toBe(true);
  });
});
