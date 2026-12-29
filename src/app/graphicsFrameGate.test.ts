import { expect, test } from 'vitest';
import { FrameGate } from './graphicsFrameGate';

/** Runs a loop on a screen of `hz` for `s` seconds; a drawn frame keeps the page busy for `workMs(t)`. The gaps between drawn frames, in refreshes. */
function steps(at: { hz: number; fps: number; s: number; workMs?: (t: number) => number }): { t: number; n: number }[] {
  const gate = new FrameGate(),
    ms = 1000 / at.hz,
    out: { t: number; n: number }[] = [];
  let last = 0,
    free = 0;
  for (let i = 1; i * ms < at.s * 1000; i++) {
    const t = i * ms;
    if (t < free || !gate.ready(t, at.fps)) {
      continue; // (the page still works on a frame: no tick)
    }
    out.push({ t, n: Math.round((t - last) / ms) });
    last = t;
    const work = at.workMs?.(t) ?? 0;
    gate.drew(work);
    free = t + work;
  }
  return out;
}

const kinds = (list: { t: number; n: number }[], from = 1000): number[] =>
  [...new Set(list.filter((x) => x.t > from).map((x) => x.n))].toSorted((a, b) => a - b);
/** In each 40 frames three of 100 ms and six of 15 ms, the others 1 ms. */
function standstills(): () => number {
  let frame = 0;
  return () => {
    const i = (frame % 40) % 14;
    frame += 1;
    return [100, 15, 15][i] ?? 1;
  };
}
/** 11 ms a frame and 16 ms in every third for 50 s, then 5 ms. */
function thirds(): (t: number) => number {
  let frame = 0;
  return (t) => {
    frame += 1;
    const heavy = frame % 3 === 0 ? 16 : 11;
    return t < 50_000 ? heavy : 5;
  };
}
/** The work of a frame at `t` (ms): 8 ms for 5 s and light after it, 8 ms from the first second to the sixth, a hitch of 60 ms each
 * half second, 20 ms at the start and again after a minute. */
const heavyFirst = (t: number): number => (t < 5000 ? 8 : 2),
  heavyMiddle = (t: number): number => (t > 1000 && t < 6000 ? 8 : 1),
  hitches = (t: number): number => (t % 500 < 7 ? 60 : 2),
  slowStarts = (t: number): number => (t % 60_000 < 1500 ? 20 : 2);

test('shows each frame for the same number of refreshes, the most that are not under the limit', () => {
  expect(kinds(steps({ hz: 160, fps: 60, s: 4 }))).toStrictEqual([2]);
  expect(kinds(steps({ hz: 165, fps: 60, s: 4 }))).toStrictEqual([2]);
  expect(kinds(steps({ hz: 240, fps: 60, s: 4 }))).toStrictEqual([4]);
  expect(kinds(steps({ hz: 59.94, fps: 60, s: 4 }))).toStrictEqual([1]);
  expect(kinds(steps({ hz: 119.88, fps: 60, s: 4 }))).toStrictEqual([2]);
  expect(kinds(steps({ hz: 120.5, fps: 60, s: 4 }))).toStrictEqual([2]);
  expect(kinds(steps({ hz: 144, fps: 60, s: 4 }))).toStrictEqual([2]);
  expect(kinds(steps({ hz: 160, fps: 120, s: 4 }))).toStrictEqual([1]);
  expect(kinds(steps({ hz: 60, fps: 120, s: 4 }))).toStrictEqual([1]);
});

test('takes one refresh more when the machine does not hold the step, so the step is even again', () => {
  // (8 ms of work on a refresh of 6.25 ms)
  const list = steps({ hz: 160, fps: 120, s: 8, workMs: () => 8 });
  expect(kinds(list, 2000)).toStrictEqual([2]);
});

test('goes back to the faster step when the work gets light', () => {
  const list = steps({ hz: 160, fps: 120, s: 30, workMs: heavyFirst });
  expect(kinds(list, 25_000)).toStrictEqual([1]);
});

test('knows the screen while a busy page skips most refreshes', () => {
  // (8 ms of work a frame for 5 s, on a refresh of 6.25 ms: most ticks are 12.5 ms apart)
  const list = steps({ hz: 160, fps: 60, s: 9, workMs: heavyMiddle });
  expect(kinds(list)).toStrictEqual([2]);
});

test('is at the full step soon after a slow start, also a second time once the step held', () => {
  // (20 ms of work at the start, and again after a minute)
  const list = steps({ hz: 160, fps: 60, s: 72, workMs: slowStarts });
  expect(kinds(list, 8000).length).toBeGreaterThan(1);
  expect(
    kinds(
      list.filter((x) => x.t < 60_000),
      8000,
    ),
  ).toStrictEqual([2]);
  expect(kinds(list, 69_000)).toStrictEqual([2]);
});

test('keeps the step through a few late frames', () => {
  const list = steps({ hz: 160, fps: 120, s: 8, workMs: hitches }),
    one = list.filter((x) => x.n === 1).length;
  expect(one).toBeGreaterThan(900);
});

test('is at the full step soon after a long heavy time: its own work took the step, and fits it again', () => {
  // (50 s with 16 ms in every third frame: the tries that failed meanwhile have made the wait 48 s)
  const list = steps({ hz: 160, fps: 60, s: 70, workMs: thirds() });
  expect(kinds(list, 52_500)).toStrictEqual([2]);
});

test('keeps the step through a few standstills among some late frames, not when every frame stands still', () => {
  const mixed = steps({
    hz: 160,
    fps: 60,
    s: 20,
    workMs: standstills(),
  });
  expect(mixed.filter((x) => x.n === 3).length).toBeLessThan(mixed.length / 4);
  const slow = steps({ hz: 160, fps: 120, s: 20, workMs: () => 60 });
  expect(kinds(slow, 5000)).toStrictEqual([10]);
});
