import { expect, test } from 'vitest';
import { DESK_Y } from '@/features/board/render/layout/layout';
import { stageAt } from './flight';
import { heapSlots } from './heapslots';
import { keyWay } from './keyway';
import { along, outWay } from './keyway.testkit';
import { letterEnd } from './mailpath';
import type { KeyWay } from './types';

const TOP = -DESK_Y,
  STEPS = 80;

/** The sharpest turn (degrees) between two steps of a way. */
function sharpest(w: KeyWay): number {
  const ps = along(w, STEPS),
    dirs = ps.slice(1).map((p, i) => p.clone().sub(ps[i] ?? p)),
    turns = dirs.slice(1).map((d, i) => d.angleTo(dirs[i] ?? d));
  return (Math.max(...turns) * 180) / Math.PI;
}

test('a key turns over in a round arc on its way from the letter to any place of the heap', () => {
  const from = letterEnd(stageAt(TOP, false)),
    ways = heapSlots().map((s) => keyWay(from, { at: { x: s.x, y: TOP, z: s.z }, from: { x: 0, y: 700, z: 0 } }));
  expect(ways).toHaveLength(10);
  expect(Math.max(...ways.map((w) => sharpest(w)))).toBeLessThan(30);
});

test('a finished key goes round the corner of the case with no sharp turn', () => {
  expect(sharpest(outWay())).toBeLessThan(30);
});

test('a letter that goes out rests clear of one that comes in', () => {
  expect(stageAt(TOP, false).x - stageAt(TOP, true).x).toBeGreaterThan(2000);
});
