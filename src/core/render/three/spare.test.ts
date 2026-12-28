import { expect, test } from 'vitest';
import { frameTook, spareTime } from './spare';

test('gives time after a short frame, and now and then on a computer that has none', () => {
  frameTook(4);
  expect(spareTime(1000)).toBe(true);
  expect(spareTime(1000), 'one a frame').toBe(false);
  frameTook(4);
  expect(spareTime(1016)).toBe(true);
  frameTook(30);
  expect(spareTime(1050)).toBe(false);
  expect(spareTime(1410)).toBe(false);
  expect(spareTime(1420)).toBe(true);
  frameTook(30);
  expect(spareTime(1450)).toBe(false);
  frameTook(4);
  expect(spareTime(1460)).toBe(true);
});
