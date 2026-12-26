import { expect, test } from 'vitest';
import { verdict } from './flame-empty.mjs';

const steady = Array.from({ length: 200 }, (_, i) => i * 10);

test('trusts a PC whose empty page keeps its frames', () => {
  expect(verdict(steady, 33)).toBe('empty page: 0 of 1990 ms lost in freezes, longest frame 10 ms');
});

test('warns when the empty page freezes too', () => {
  const late = [...steady, 2490];
  expect(verdict(late, 33)).toContain('500 of 2490 ms');
  expect(verdict(late, 33)).toContain('THE PC ITSELF FREEZES');
});
