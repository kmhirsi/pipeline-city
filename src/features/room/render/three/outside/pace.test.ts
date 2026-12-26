import { expect, test } from 'vitest';
import { Pace } from './pace';

/** Runs one frame for each time in `dts` (s a frame) from time `t0`; the last time. */
const run = (p: Pace, t0: number, dts: readonly number[]): number => {
  let t = t0;
  for (const dt of dts) {
    t += dt;
    p.tick(t);
  }
  return t;
};
/** 200 frames of `dt` seconds each. */
const at = (dt: number): number[] => Array.from({ length: 200 }, () => dt);
/** A GPU that falls behind: five short frames, then one that waits for all their work. */
const BEHIND = Array.from({ length: 40 }, () => [0.007, 0.007, 0.007, 0.007, 0.007, 0.4]).flat();

test('a GPU that falls behind (five short frames, then one long) is quick: a moving eye takes a picture over a few of them', () => {
  const p = new Pace();
  run(p, 0, BEHIND);
  expect(p.quick).toBe(true);
});

test('frames at the default limit are quick (53 a second on a 160 Hz screen), at 38 they are not, and one hitch does not end it', () => {
  const p = new Pace();
  const a = run(p, 0, at(1 / 38));
  expect(p.quick).toBe(false);
  const b = run(p, a, at(3 / 160));
  expect(p.quick).toBe(true);
  p.tick(b + 0.3);
  expect(p.quick).toBe(true);
  // between the two edges it holds
  const c = run(p, b + 0.3, at(1 / 45));
  expect(p.quick).toBe(true);
  run(p, c, at(1 / 38));
  expect(p.quick).toBe(false);
});

test('frames at 144 a second are rapid, at 60 they are not', () => {
  const p = new Pace();
  const a = run(p, 0, at(1 / 144));
  expect(p.rapid).toBe(true);
  // between the two edges it holds
  const b = run(p, a, at(1 / 100));
  expect(p.rapid).toBe(true);
  run(p, b, at(1 / 60));
  expect(p.rapid).toBe(false);
});

test('a gap of the loop (a hidden page) is no frame time, nor is a clock that goes back', () => {
  const p = new Pace();
  const a = run(p, 0, at(1 / 144));
  p.tick(a + 30);
  expect(p.rapid).toBe(true);
  p.tick(a + 25);
  expect(p.rapid).toBe(true);
});
