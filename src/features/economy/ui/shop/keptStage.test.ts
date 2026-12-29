import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Object3D } from 'three';
import type { Viewer } from '@/core/render/three/viewer';

type FakeViewer = { [K in keyof Viewer]: ReturnType<typeof vi.fn<Viewer[K]>> };

const made: FakeViewer[] = [];
/** A viewer that draws its part at once. */
const mount = (): FakeViewer => {
  const viewer: FakeViewer = {
    setObject: vi.fn<Viewer['setObject']>((_o, drawn) => {
      drawn?.();
    }),
    setInsets: vi.fn<Viewer['setInsets']>(),
    rest: vi.fn<Viewer['rest']>(),
    reset: vi.fn<Viewer['reset']>(),
    setAutoTurn: vi.fn<Viewer['setAutoTurn']>(),
    resize: vi.fn<Viewer['resize']>(),
    dispose: vi.fn<Viewer['dispose']>(),
  };
  made.push(viewer);
  return viewer;
};
const firstMade = (): FakeViewer => {
  const [v] = made;
  if (!v) {
    throw new Error('no viewer was made');
  }
  return v;
};
const isElement = (x: unknown): x is HTMLElement => typeof x === 'object' && x !== null && 'append' in x;
/** An element that takes another, or leaves its place. */
function box(): HTMLElement {
  const el: unknown = { append: vi.fn<() => void>(), remove: vi.fn<() => void>() };
  if (!isElement(el)) {
    throw new Error('not an element');
  }
  return el;
}
const build = vi.fn<(id: string) => Object3D | null>((id) => (id === 'none' ? null : new Object3D()));

/** One opening of a showcase that shows `id`: whether the part has a model, and whether it was drawn. */
async function open(id: string, keeps = true) {
  const { mountStage } = await import('./keptStage'),
    stage = mountStage(mount, box(), keeps),
    drawn = vi.fn<() => void>(),
    has = stage.show(id, build, drawn);
  return { stage, drawn, has };
}

describe('the viewer of the shop', () => {
  beforeEach(() => {
    vi.resetModules();
    made.length = 0;
    build.mockClear();
    vi.stubGlobal('document', { createElement: box });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is one for all openings: it rests between them, and keeps its part', async () => {
    const one = await open('cpu1');
    one.stage.leave();
    expect(firstMade().rest).toHaveBeenLastCalledWith(true);
    const two = await open('cpu1');
    expect(made).toHaveLength(1);
    expect(firstMade().rest).toHaveBeenLastCalledWith(false);
    expect(build).toHaveBeenCalledOnce();
    expect(two.drawn).toHaveBeenCalledOnce();
    expect(firstMade().dispose).not.toHaveBeenCalled();
  });

  it('builds another part, and says when one has no model', async () => {
    const one = await open('cpu1');
    one.stage.leave();
    await expect(open('cpu2')).resolves.toMatchObject({ has: true });
    expect(build).toHaveBeenCalledTimes(2);
    await expect(open('none')).resolves.toMatchObject({ has: false });
  });

  it('is made again when the multisampling was turned on or off', async () => {
    const { graphics: now } = await import('@/app/graphics'),
      one = await open('cpu1');
    one.stage.leave();
    now.value = { ...now.peek(), auto: false, msaa: 0 };
    await open('cpu1');
    expect(made).toHaveLength(2);
    expect(firstMade().dispose).toHaveBeenCalledOnce();
  });

  it('of the Gallery goes with it', async () => {
    const { stage } = await open('cpu1', false);
    stage.leave();
    expect(firstMade().dispose).toHaveBeenCalledOnce();
  });
});
