import { afterEach, describe, expect, it } from 'vitest';
import { snapshot } from '@/app/store';
import { laptopOpen } from '@/core/ui/state';
import { Game } from '@/worker/game/game';
import * as laptop from './laptopState';

/** The snapshot of a new game at a level. */
function showLevel(startLevel: number): void {
  snapshot.value = new Game({ seed: 1, preassembled: true, startLevel }).snapshot();
}

afterEach(() => {
  laptop.closeLaptop();
  snapshot.value = null;
  laptop.laptopApp.value = 'accounts';
});

describe('opening the laptop', () => {
  it('the laptop stays shut before level 4', () => {
    showLevel(3);
    expect(laptop.openLaptop()).toBe(false);
    expect(laptopOpen.value).toBe(false);
  });

  it('level 4 opens the accounts, whatever screen is asked for', () => {
    showLevel(4);
    expect(laptop.openLaptop('marketing')).toBe(true);
    expect(laptopOpen.value).toBe(true);
    expect(laptop.laptopApp.value).toBe('accounts');
    laptop.showApp('market');
    expect(laptop.laptopApp.value).toBe('accounts');
  });

  it('level 5 opens every screen, and a second press shuts it', () => {
    showLevel(5);
    expect(laptop.openLaptop('market')).toBe(true);
    expect(laptop.laptopApp.value).toBe('market');
    laptop.toggleLaptop();
    expect(laptopOpen.value).toBe(false);
    laptop.toggleLaptop();
    expect(laptop.laptopApp.value).toBe('market');
  });

  it('the servers have a screen from the level that sells the rack', () => {
    showLevel(13);
    laptop.openLaptop('servers');
    expect(laptop.laptopApp.value).toBe('accounts');
    showLevel(14);
    laptop.showApp('servers');
    expect(laptop.laptopApp.value).toBe('servers');
  });
});

describe('the hints', () => {
  it('a hint that is put away stays away', () => {
    laptop.dismissHint('market');
    laptop.dismissHint('market');
    expect(laptop.hintsSeen.value.filter((x) => x === 'market')).toHaveLength(1);
  });
});
