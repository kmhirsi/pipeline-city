import { assert, describe, expect, it } from 'vitest';
import { read } from './flame-read.mjs';
import { spansOfSamples } from './flame-report.mjs';
import { flameOfSamples, flameOfSpans, frameTimes, freezes } from './flame-sum.mjs';
import { FRAME_MARK } from './flame-trace.mjs';

const PAGE = { pid: 1, tid: 10 },
  GPU = { pid: 2, tid: 20 };
/** A span: when it starts, how long it takes and how long its thread ran in it (ms). */
const span = (on: typeof PAGE, name: string, [at, ms, ran]: [number, number, number]) => ({
  ...on,
  ph: 'X',
  name,
  ts: at * 1000,
  dur: ms * 1000,
  tdur: ran * 1000,
});
const thread = (on: typeof PAGE, name: string) => ({ ...on, ph: 'M', name: 'thread_name', ts: 0, args: { name } });
const frame = (at: number) => ({ ...PAGE, ph: 'I', name: FRAME_MARK, ts: at * 1000 });
const node = (id: number, functionName: string, parent?: number) => ({ id, parent, callFrame: { functionName } });

/** Frames at 100, 110, 310 and 320 ms: a freeze of 200 ms, while the GPU process waits in a flush. */
const TRACE = [
  thread(PAGE, 'CrRendererMain'),
  thread(GPU, 'CrGpuMain'),
  thread({ pid: 3, tid: 30 }, 'CrRendererMain'),
  ...[100, 110, 310, 320].map((at) => frame(at)),
  span(PAGE, 'task', [102, 4, 4]),
  span(GPU, 'flush', [115, 190, 5]),
  span(GPU, 'draw', [116, 180, 2]),
  { ...PAGE, ph: 'P', name: 'Profile', id: '0x1', ts: 0, args: { data: { startTime: 100_000 } } },
  {
    ...PAGE,
    ph: 'P',
    name: 'ProfileChunk',
    id: '0x1',
    ts: 0,
    args: {
      data: {
        cpuProfile: { nodes: [node(1, '(root)'), node(2, 'tick', 1), node(3, 'sort', 2)], samples: [2, 3] },
        timeDeltas: [1000, 2000],
      },
    },
  },
  {
    ...PAGE,
    ph: 'P',
    name: 'ProfileChunk',
    id: '0x1',
    ts: 0,
    args: { data: { cpuProfile: { nodes: [node(4, '(idle)', 1)], samples: [4] }, timeDeltas: [3000] } },
  },
];

describe('read', () => {
  it('names the page and the GPU process, and leaves out the threads of other pages', () => {
    expect(read(TRACE).threads.map((t) => t.name)).toStrictEqual(['Page', 'GPU process']);
  });

  it('nests a span in the one that holds it, and tells its waiting from its work', () => {
    const [, gpu] = read(TRACE).threads;
    expect(gpu?.spans).toMatchObject([{ name: 'flush', at: 15, wait: 185, kids: [{ name: 'draw', wait: 178 }] }]);
  });

  it('joins the pieces of a script profile, each sample until the next one', () => {
    const [page] = read(TRACE).threads;
    expect(page?.samples).toMatchObject([
      { at: 1, ms: 2, stack: ['tick'] },
      { at: 3, ms: 3, stack: ['tick', 'sort'] },
      { at: 6, stack: ['(idle)'] },
    ]);
  });

  it('throws on a trace with no frame', () => {
    expect(() => read([thread(PAGE, 'CrRendererMain')])).toThrow(/no frame/u);
  });
});

describe('the sums', () => {
  const recording = read(TRACE),
    [page] = recording.threads;
  assert.exists(page);

  it('finds the freeze, and the thread that waited in it', () => {
    const [f, ...more] = freezes(recording, 33);
    expect(more).toHaveLength(0);
    expect(f).toMatchObject({ at: 10, ms: 200 });
    expect(f?.parts[1]).toMatchObject({ thread: 'GPU process', waited: 185, ran: 5, deepest: ['flush', 'draw'] });
  });

  it('adds up the same stacks, and leaves out the idle time', () => {
    const root = flameOfSamples(page.samples);
    expect(root).toMatchObject({ ms: 5, kids: [{ name: 'tick', ms: 5, kids: [{ name: 'sort', ms: 3 }] }] });
    expect(flameOfSpans([...page.spans, ...page.spans]).kids).toMatchObject([{ name: 'task', ms: 8 }]);
  });

  it('gives the frame times', () => {
    expect(frameTimes(recording.frames)).toMatchObject({ n: 3, p50: 10, max: 200 });
  });

  it('draws samples in time order as nested spans', () => {
    expect(spansOfSamples(page.samples)).toMatchObject([
      { name: 'tick', at: 1, ms: 5, kids: [{ name: 'sort', at: 3, ms: 3 }] },
    ]);
  });
});
