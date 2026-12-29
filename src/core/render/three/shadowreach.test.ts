// The lights the shadow cache knows (`shadowreach.ts`).
import { expect, test } from 'vitest';
import { DirectionalLight } from 'three';
import { drawsOwnMap, isOwn } from './shadowreach';

test('knows a light whose owner says when its map is drawn', () => {
  const lamp = new DirectionalLight(),
    city = new DirectionalLight();
  drawsOwnMap(city);
  expect([lamp, city].map((l) => isOwn(l))).toStrictEqual([false, true]);
});
