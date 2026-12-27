// The menu's camera (`shot.ts`): the live room must lie on its still at every window size, so what it sees depends on the shape of the window alone.
import { expect, test } from 'vitest';
import { menuShot } from './shot';

test('a wider window sees the same picture, and more at its sides', () => {
  expect(menuShot(16 / 9, 6860)).toStrictEqual(menuShot(21 / 9, 6860));
});

test('an upright window has a frame of its own', () => {
  expect(menuShot(390 / 844, 6860).fov).not.toBe(menuShot(16 / 9, 6860).fov);
});

test('the eye follows a higher desk half of the way', () => {
  expect(menuShot(1.8, 4860).y - menuShot(1.8, 6860).y).toBeCloseTo(1000, 6);
});
