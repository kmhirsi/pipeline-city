import { expect, test, vi } from 'vitest';
import type * as threeTypes from 'three';
import { inlinePool } from '@/core/render/three/aopool';
import type * as aopoolTypes from '@/core/render/three/aopool';
import { isMesh } from '@/core/render/three/nodes';
import { vertexAo } from '@/core/render/three/vertexao';
import { Room3D } from './room3d';

// The room of a loaded save takes its baked occlusion from the workers (`world/gameload.ts`), the one built in one go casts it on the page. The
// picture is the same only if the numbers are.

type Shares = Float32Array | null;

/** The open shares of each mesh under `root`, in the tree's order (null: a mesh without any). */
function sharesOf(root: threeTypes.Object3D): Shares[] {
  const out: Shares[] = [];
  root.traverse((o) => {
    if (isMesh(o)) {
      const a: unknown = o.geometry.attributes['_ao']?.array;
      out.push(a instanceof Float32Array ? new Float32Array(a) : null);
    }
  });
  return out;
}

/** The same numbers, one by one? (A matcher reads the room's million values for minutes.) */
const same = (a: Shares, b: Shares): boolean =>
  a === null || b === null ? a === b : a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

/** How many meshes hold a cast with shares between shut and open. */
const countOf = (all: readonly Shares[]): number => all.filter((a) => a?.some((v) => v > 0 && v < 1) === true).length;

/** The places of the meshes whose shares differ. */
const unlike = (a: readonly Shares[], b: readonly Shares[]): number[] =>
  a.flatMap((x, i) => (same(x, b[i] ?? null) ? [] : [i]));

/** The tree again with geometry of its own, a shared one shared again: the same room, before its cast. */
function twin(root: threeTypes.Object3D): threeTypes.Object3D {
  const copy = root.clone(true),
    made = new Map<threeTypes.BufferGeometry, threeTypes.BufferGeometry>();
  copy.traverse((o) => {
    if (isMesh(o)) {
      const g = o.geometry,
        own = made.get(g) ?? g.clone();
      made.set(g, own);
      o.geometry = own;
    }
  });
  return copy;
}

// (fewer rays from each point, the same for both casts: with all of them the test takes over two minutes)
vi.mock(import('@/core/render/three/cloth/occlusion'), async (orig) => {
  const was = await orig();
  return { ...was, occlusion: (mesh, o) => was.occlusion(mesh, { ...o, rays: 6 }) };
});

const seen = vi.hoisted(() => ({ sync: [] as (Float32Array | null)[], pooled: [] as (Float32Array | null)[] }));
vi.mock(import('@/core/render/three/vertexao'), async (orig) => {
  const was = await orig();
  return {
    ...was,
    vertexAoPooled: async (root, pool, slice) => {
      const page = twin(root);
      vertexAo(page);
      seen.sync = sharesOf(page);
      const n = await was.vertexAoPooled(root, pool, slice);
      seen.pooled = sharesOf(root);
      return n;
    },
  };
});

/** A pool whose jobs and answers go over as a worker's messages do. */
function worker(): aopoolTypes.AoPool {
  const inner = inlinePool();
  return {
    run: async (job) => structuredClone(await inner.run(structuredClone(job))),
    dispose: vi.fn<() => void>(),
  };
}

test('the workers cast the same occlusion of the whole room as the page, to the bit', async () => {
  await Room3D.make(
    null,
    async () => {
      await Promise.resolve();
    },
    {
      slice: async () => {
        await Promise.resolve();
      },
      pool: worker(),
    },
  );
  expect(countOf(seen.sync)).toBeGreaterThan(50);
  expect(seen.pooled).toHaveLength(seen.sync.length);
  expect(unlike(seen.pooled, seen.sync)).toStrictEqual([]);
}, 180_000);
