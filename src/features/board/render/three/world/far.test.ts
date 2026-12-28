// When a still PC draws as its far model, and when its machine is back (`far.ts`).
import { assert, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Group, PerspectiveCamera } from 'three';
import { setLayoutTier } from '../../layout/layout';
import { FarStore } from '../far/store';
import type { FarModel } from '../far/model';
import { drawsItself, farStep, leaveFar } from './far';
import { twoPcs } from './pcs.testkit';

beforeEach(() => {
  setLayoutTier(2, 2);
});
afterEach(() => {
  setLayoutTier(0, 0);
});

const isModel = (x: unknown): x is FarModel => typeof x === 'object' && x !== null && 'close' in x;

/** The room with PC 2 at rest, its model there, and the eye so far that a unit is `px` pixels. */
function room() {
  const world = twoPcs(),
    { c, two } = world,
    camera = new PerspectiveCamera(30, 1, 1, 1e7),
    calls = {
      add: vi.fn<() => number>(() => 0),
      remove: vi.fn<() => void>(),
      close: vi.fn<(slot: number, whole: boolean) => void>(),
      set: vi.fn<() => void>(),
    },
    model: unknown = { root: new Group(), scale: 0.03, side: 1024, idle: false, ...calls },
    store = new FarStore(vi.fn<() => void>());
  assert(isModel(model));
  vi.spyOn(store, 'get').mockReturnValue(model);
  vi.spyOn(store, 'has').mockReturnValue(true);
  c.held.far.store = store;
  Object.assign(c.stage, { camera, H: 1000, renderer: { getPixelRatio: () => 1 } });
  /** One frame with a unit at the case `px` pixels wide. */
  const frame = (px: number, dt = 0.3): void => {
    camera.position.set(two.root.position.x + 500, two.root.position.y + 500, two.root.position.z + 500);
    camera.position.z += 1000 / (2 * Math.tan(Math.PI / 12) * px);
    farStep(c, dt);
  };
  return { ...world, calls, frame };
}

/** The room with PC 2 as a far one. */
function gone() {
  const r = room();
  for (let i = 0; i < 8; i++) {
    r.frame(0.02);
  }
  return r;
}

describe('a still PC seen from far', () => {
  it('fades to its far model once it has stood still a while, and then its machine draws no more', () => {
    const { c, two, frame, calls } = room();
    frame(0.02);
    expect(calls.add).not.toHaveBeenCalled();
    for (let i = 0; i < 4; i++) {
      frame(0.02);
    }
    frame(0.02, 0.05);
    expect(calls.add).toHaveBeenCalledOnce();
    expect(drawsItself(c.held, two)).toBe(two.root.visible);
    frame(0.02);
    expect([two.root.visible, drawsItself(c.held, two)]).toStrictEqual([false, false]);
    expect(calls.close).toHaveBeenLastCalledWith(0, true);
  });

  it('stays its machine from near, and has a band where nothing changes', () => {
    const near = room();
    for (let i = 0; i < 8; i++) {
      near.frame(0.05);
    }
    expect(near.calls.add).not.toHaveBeenCalled();
    const { two, frame, calls } = gone();
    frame(0.05);
    expect(two.root.visible).toBe(false);
    frame(0.06, 0.05);
    expect(two.root.visible).toBe(true);
    expect(calls.remove).not.toHaveBeenCalled();
    frame(0.06);
    expect(calls.remove).toHaveBeenCalledOnce();
  });

  it('is its machine at once as the focus comes to it', () => {
    const { c, two, frame } = gone();
    Object.assign(c.held, { machine: two, other: null });
    frame(0.02, 0.05);
    expect(two.root.visible).toBe(true);
  });

  it('waits while it has the room’s pair of lights: without them every lit program links again', () => {
    const r = room();
    r.c.held.lamps = r.two;
    for (let i = 0; i < 8; i++) {
      r.frame(0.02);
    }
    expect(r.calls.add).not.toHaveBeenCalled();
  });

  it('leaves its place when it goes from the room', () => {
    const { c, two, calls } = gone();
    leaveFar(c.held, two);
    expect(calls.remove).toHaveBeenCalledWith(0);
    expect([two.root.visible, c.held.far.seats.size]).toStrictEqual([true, 0]);
  });
});
