import { afterEach, describe, expect, it, vi } from 'vitest';
import { EarlyMass, startMassing } from './massworker';
import { seenPlan } from './seen';
import { buffersOf, packRings } from './towers/masspack';
import type * as masspackTypes from './towers/masspack';
import { massNow } from './towers/rings';
import type * as typesTypes from './towers/types';

// (a few buildings: the whole city takes seconds)
vi.mock(import('./seen'), async (load) => {
  const seen = await load(),
    plan = seen.seenPlan();
  return { ...seen, seenPlan: () => ({ ...plan, blocks: plan.blocks.slice(0, 12) }) };
});

// (it stops once the game shows: `endworker.test.ts`)
vi.mock(import('@/core/render/three/endworker'), async (load) => ({
  ...(await load()),
  endWorker: (w) => {
    w.terminate();
  },
}));

const noTurn = async (): Promise<void> => {
  await Promise.resolve();
};

/** The buildings at Low, as the page builds them. */
function here(): Pick<EarlyMass['mass'], 'rings' | 'washes'> {
  const washes: typesTypes.SignWash[] = [],
    { blocks, seen } = seenPlan();
  return { rings: massNow(blocks, washes, { detail: 'low', seen }), washes };
}

/** What the worker posts, as the page gets it. */
function posted(): masspackTypes.PackedMass {
  const { rings, washes } = here(),
    packed = packRings(rings);
  return structuredClone({ rings: packed, washes }, { transfer: buffersOf(packed) });
}

/** The rings in plain numbers (an array of the worker's is of another realm here): their arrays, their balls and where their buildings start. */
const inNumbers = (rings: EarlyMass['mass']['rings']): string =>
  JSON.stringify(packRings(rings), (_key, value: unknown) =>
    ArrayBuffer.isView(value) ? Object.values(value) : value,
  );

/** A worker that answers each message with `type` and `data`. */
function workerThat(type: 'message' | 'error', data: () => unknown): { stopped: () => number } {
  let stops = 0;
  class Fake extends EventTarget {
    postMessage(): void {
      queueMicrotask(() => {
        this.dispatchEvent(new MessageEvent(type, { data: data() }));
      });
    }
    terminate(): void {
      stops += this instanceof Fake ? 1 : 0;
    }
  }
  vi.stubGlobal('Worker', Fake);
  return { stopped: () => stops };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the buildings from a worker', () => {
  it('are the ones the page builds, to the bit, and the worker stops', async () => {
    const { stopped } = workerThat('message', posted);
    startMassing('low');
    const early = new EarlyMass('low', noTurn),
      page = here();
    await early.start();
    expect(early.mass.rings).toStrictEqual([]);
    await early.whole();
    expect(stopped()).toBe(1);
    expect(inNumbers(early.mass.rings)).toBe(inNumbers(page.rings));
    expect(early.mass.washes).toStrictEqual(page.washes);
  });

  it('are built on the page when the worker fails', async () => {
    workerThat('error', () => null);
    startMassing('low');
    const early = new EarlyMass('low', noTurn);
    await early.start();
    await early.whole();
    expect(inNumbers(early.mass.rings)).toBe(inNumbers(here().rings));
  });

  it('are built on the page when a worker built those of another detail', async () => {
    workerThat('message', posted);
    startMassing('high');
    const early = new EarlyMass('low', noTurn);
    await early.start();
    expect(early.mass.rings).toHaveLength(here().rings.length);
  });
});
