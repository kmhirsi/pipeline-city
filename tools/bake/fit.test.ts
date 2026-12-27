import { expect, test } from 'vitest';
import { fitIn } from './fit';

/** A quad's six corners from (`x`, 0), `w` wide and `h` high (0 to 1). */
const quad = (x: number, [w, h]: readonly [number, number], y = 0): Float32Array =>
  new Float32Array([x, y, x + w, y, x + w, y + h, x, y, x + w, y + h, x, y + h]);
const across = (uv: Float32Array, k: 0 | 1, size: number): [number, number] => {
  const v = [...uv].filter((_, i) => i % 2 === k).map((n) => n * size);
  return [Math.min(...v), Math.max(...v)];
};

test('puts a chart in the free texels, and lays a high one down in the new rows, pressed to them', () => {
  const used = new Uint8Array(100 * 40).fill(1);
  // (one hole, 20 x 20 from (50, 10))
  for (let y = 10; y < 30; y++) {
    used.fill(0, y * 100 + 50, y * 100 + 70);
  }
  const fresh = {
      width: 100,
      height: 100,
      utilization: 1,
      meshes: [
        { uv: quad(0.6, [0.12, 0.1]), chart: new Uint32Array(6).fill(1) },
        { uv: quad(0, [0.5, 0.8]), chart: new Uint32Array(6).fill(2) },
      ],
    },
    { width, height, meshes } = fitIn({ width: 100, height: 40, used }, fresh, {
      rows: 30,
      low: 30,
      padding: 2,
      first: 7,
    }),
    [small, large] = meshes.map(({ uv }) => ({ x: across(uv, 0, width), y: across(uv, 1, height) }));
  expect([width, height]).toStrictEqual([100, 70]);
  expect(small?.x[0]).toBeCloseTo(52);
  expect(small?.x[1]).toBeCloseTo(64);
  expect(small?.y[0]).toBeCloseTo(12);
  // the high one: 80 along the new rows, 24 of its 50 up them
  expect(large?.x[1]).toBeCloseTo(82);
  expect(large?.y[0]).toBeCloseTo(42);
  expect(large?.y[1]).toBeCloseTo(66);
  expect(meshes.map(({ chart }) => new Set(chart))).toStrictEqual([new Set([8]), new Set([7])]);
});

test('says so when a chart has no place', () => {
  const fresh = {
    width: 10,
    height: 10,
    utilization: 1,
    meshes: [{ uv: quad(0, [1, 0.2]), chart: new Uint32Array(6).fill(1) }],
  };
  expect(() =>
    fitIn({ width: 8, height: 8, used: new Uint8Array(64).fill(1) }, fresh, { rows: 8, low: 8, padding: 1, first: 1 }),
  ).toThrow('no free place');
});
