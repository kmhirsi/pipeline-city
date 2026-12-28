import { expect, test } from 'vitest';
import { DataUtils } from 'three';
import { donors, gridFile } from './grid';

test('a point inside a thing takes the light of the open points nearest to it, an open one its own', () => {
  // (three points in a row, two rows: the middle one of the first row is in the bed)
  const open = Uint8Array.from([1, 0, 1, 1, 1, 1]);
  expect(donors(open, [3, 1, 2])).toStrictEqual([[0], [0, 2, 4], [2], [3], [4], [5]]);
  expect(donors(Uint8Array.from([1, 0, 0]), [3, 1, 1])).toStrictEqual([[0], [0], [0]]);
});

test('the file holds each group, side and point in order, as half floats', () => {
  const light = Float32Array.from({ length: 6 * 2 * 3 }, (_, i) => i),
    file = gridFile({ groups: [light, light.map((v) => v / 2)], open: Uint8Array.from([1, 1]), size: [2, 1, 1] });
  expect(file).toHaveLength(2 * light.length);
  const read = Array.from(file, (h) => DataUtils.fromHalfFloat(h));
  expect(read.slice(0, light.length)).toStrictEqual([...light]);
  expect(read.slice(light.length)).toStrictEqual(Array.from(light, (v) => v / 2));
});
