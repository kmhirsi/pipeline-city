import { assert, expect, test } from 'vitest';
import { titleWakes } from '@/app/firstSnapshot';
import { calmStep, unseen } from './calm';
import { newClock } from './clock';
import { twoPcs } from './pcs.testkit';
import type { World } from './world';

const isWorld = (x: unknown): x is World => typeof x === 'object' && x !== null && 'clock' in x && 'stage' in x;

/** A world whose light has settled, with `bakes` pictures to draw. */
function settled(bakes: number) {
  const { c } = twoPcs(),
    stage = { ...c.stage, bakes: { size: bakes }, probe: { busy: false } },
    w: unknown = { ...c, stage, clock: { ...newClock(), linkedAt: 0 } };
  Object.assign(c.held, { probed: true, bounces: 0 });
  assert(isWorld(w));
  return { w, stage };
}

/** The first of `n` frames, `ms` apart from `from` on, that lets the loading picture go; -1: none. */
const goesAt = (w: World, { from, ms, n }: { from: number; ms: number; n: number }): number =>
  Array.from({ length: n }, (_, i) => calmStep(w, from + i * ms)).indexOf(true);

test('waits for the pictures and the machines that start up, then for some quick frames', () => {
  const { w, stage } = settled(3);
  expect(goesAt(w, { from: 0, ms: 16, n: 20 })).toBe(-1);
  expect([unseen(w, 1000), unseen(w, 1016), unseen(w, 1400)], 'it draws now and then').toStrictEqual([
    false,
    true,
    false,
  ]);
  stage.bakes.size = 0;
  titleWakes.value = true;
  expect(goesAt(w, { from: 1500, ms: 16, n: 20 })).toBe(-1);
  titleWakes.value = false;
  expect(goesAt(w, { from: 2000, ms: 16, n: 20 })).toBe(5);
  expect(unseen(w, 2100), 'the frames that are timed are drawn').toBe(false);
});

test('goes in the end on a computer that has no quick frames', () => {
  const { w } = settled(1);
  expect(goesAt(w, { from: 3000, ms: 100, n: 5 })).toBe(-1);
  expect(goesAt(settled(0).w, { from: 4000, ms: 100, n: 30 })).toBe(16);
});

test('goes at the latest 20 s after the programs have linked', () => {
  expect(calmStep(settled(1).w, 20_001)).toBe(true);
});
