// The ducts of the shelves: as far up as a PC stands, and past a small switch.
import { expect, test } from 'vitest';
import { BAYS, SHELF } from '@/features/room/render/three/spots';
import { DUCT, ducts } from './skirtruns';

const top = (switches: readonly ('w' | 'a')[]): number | undefined => {
  const [duct] = ducts({ pcs: ['w-low', 'w-mid'], switches });
  return duct && duct.max[1] - BAYS.w.at.y;
};

test('the duct of a shelf goes over its highest PC, and as high as its small switch', () => {
  expect(top([])).toBe(SHELF.tops[1] + DUCT.over);
  expect(top(['a'])).toBe(SHELF.tops[1] + DUCT.over);
  expect(top(['w'])).toBe(DUCT.atSwitch);
});
