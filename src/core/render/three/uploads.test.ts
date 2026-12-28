import { assert, expect, test, vi } from 'vitest';
import { BufferAttribute, BufferGeometry, Group, Mesh, WebGLRenderer } from 'three';
import type * as threeTypes from 'three';
import { isMesh } from './nodes';
import { uploadSteps } from './uploads';

const shape = (bytes: number): threeTypes.BufferGeometry =>
  new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(bytes / 4), 3));

/** A renderer with no card. */
function bare(): threeTypes.WebGLRenderer {
  const r: unknown = Object.create(WebGLRenderer.prototype);
  assert(r instanceof WebGLRenderer);
  return r;
}

/** A renderer that notes the shapes of each draw, and how it stood then. */
function stub() {
  const draws: { shapes: threeTypes.BufferGeometry[]; drawn: boolean; clears: boolean; maps: boolean }[] = [];
  const r = Object.assign(bare(), {
    autoClear: true,
    shadowMap: { autoUpdate: true, needsUpdate: true },
    render: vi.fn<(root: threeTypes.Object3D) => void>((root) => {
      const meshes = root.children.filter((o) => isMesh(o));
      draws.push({
        shapes: meshes.map((m) => m.geometry),
        drawn: meshes.some((m) => [m.material].flat().some((x) => x.visible)),
        clears: r.autoClear,
        maps: r.shadowMap.autoUpdate || r.shadowMap.needsUpdate,
      });
    }),
  });
  return { r, draws };
}

test('sends each shape that shows once, some megabytes a step, and draws nothing', () => {
  const { r, draws } = stub(),
    big = [shape(3e6), shape(3e6), shape(3e6)],
    root = new Group(),
    hidden = new Mesh(shape(12));
  hidden.visible = false;
  root.add(...big.map((g) => new Mesh(g)), new Mesh(big[0]), hidden);
  expect([...uploadSteps(r, root)]).toHaveLength(1);
  expect(draws.map((d) => d.shapes)).toStrictEqual([big.slice(0, 2), big.slice(2)]);
  expect(draws.map(({ drawn, clears, maps }) => [drawn, clears, maps])).toStrictEqual([
    [false, false, false],
    [false, false, false],
  ]);
  expect([r.autoClear, r.shadowMap.autoUpdate, r.shadowMap.needsUpdate]).toStrictEqual([true, true, true]);
  expect([...uploadSteps(r, root)], 'they are there').toStrictEqual([]);
  expect(draws).toHaveLength(2);
});
