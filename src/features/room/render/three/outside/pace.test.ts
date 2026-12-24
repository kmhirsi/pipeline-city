import { expect, test } from 'vitest';
import { FAST, Pace, SLOW } from './pace';

/** Runs one frame for each time in `dts` (s a frame) from time `t0`: each frame's answer, and the last time. */
const run = (p: Pace, t0: number, dts: readonly number[]): { slow: boolean[]; t: number } => {
  let t = t0;
  const slow = dts.map((dt) => {
    t += dt;
    return p.tick(t);
  });
  return { slow, t };
};
/** 200 frames of `dt` seconds each. */
const at = (dt: number): number[] => Array.from({ length: 200 }, () => dt);
/** A GPU that falls behind: five short frames, then one that waits for all their work. */
const BEHIND = Array.from({ length: 40 }, () => [0.007, 0.007, 0.007, 0.007, 0.007, 0.4]).flat();

test('frames at 60 a second are not slow, and one long frame does not make them so', () => {
  const p = new Pace();
  const a = run(p, 0, at(1 / 60));
  expect(a.slow.at(-1)).toBe(false);
  expect(p.tick(a.t + 0.12)).toBe(false);
});

test('frames slower than SLOW become slow, and fast again only under FAST', () => {
  const p = new Pace();
  const a = run(p, 0, at(1 / 15));
  expect(a.slow.at(-1)).toBe(true);
  // between the two edges the beat holds
  const mid = (SLOW + FAST) / 2;
  const b = run(p, a.t, at(mid));
  expect(b.slow.at(-1)).toBe(true);
  expect(run(p, b.t, at(1 / 60)).slow.at(-1)).toBe(false);
  expect(run(new Pace(), 0, at(mid)).slow.at(-1)).toBe(false);
});

test('a GPU that falls behind (five short frames, then one long) is slow: the mean counts', () => {
  const { slow } = run(new Pace(), 0, BEHIND);
  expect(slow.slice(60).every(Boolean)).toBe(true);
});

test('a gap of the loop (a hidden page) is no frame time, nor is a clock that goes back', () => {
  const p = new Pace();
  const a = run(p, 0, at(1 / 60));
  expect(p.tick(a.t + 30)).toBe(false);
  expect(p.tick(a.t + 25)).toBe(false);
});
