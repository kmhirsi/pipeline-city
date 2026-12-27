// The room's lamps behind the menu (`lamps.ts`): out behind a screen of the menu and while the room is changed, on in the game.
import { afterEach, expect, test } from 'vitest';
import { snap } from '@/core/ui/testdata';
import { standIn } from '../firstSnapshot';
import { behindMenu, snapshot, starting } from '../store';
import { lampsMove, lampsStep, menuUnder } from './lamps';

/** The lamps once they have had their time. */
const later = (): number => {
  let on = 1;
  for (let i = 0; i < 120; i++) {
    on = lampsStep(1 / 60);
  }
  return on;
};

afterEach(() => {
  menuUnder.value = false;
  standIn.value = false;
  behindMenu.value = false;
  starting.value = false;
  snapshot.value = null;
  later();
});

test('go down behind a screen of the menu, and come up again', () => {
  expect(later()).toBe(1);
  menuUnder.value = true;
  expect(lampsMove()).toBe(true);
  expect(later()).toBe(0);
  expect(lampsMove()).toBe(false);
  menuUnder.value = false;
  expect(later()).toBe(1);
});

test('are out while the room waits for the game that was chosen', () => {
  starting.value = true;
  expect(later()).toBe(0);
  snapshot.value = snap({});
  starting.value = false;
  expect(later()).toBe(1);
});

test('stay on while the saved PC is built after the page has loaded, also when Continue waits for it', () => {
  behindMenu.value = true;
  expect(later()).toBe(0);
  standIn.value = true;
  expect(later()).toBe(1);
  starting.value = true;
  expect(later()).toBe(1);
});

test('stay on in a game, whatever opens', () => {
  snapshot.value = snap({});
  menuUnder.value = true;
  expect(later()).toBe(1);
});
