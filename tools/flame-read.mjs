// Reads a Chrome trace for `tools/flame.mjs`. Pure: the threads with their spans and their script samples, and the frames.
import { FRAME_MARK } from './flame-trace.mjs';

/** @typedef {import('./flame-trace.mjs').TraceEvent} TraceEvent */
/**
 * @typedef {object} Span a piece of work on a thread (ms from the start of the recording)
 * @property {string} name
 * @property {number} at
 * @property {number} ms
 * @property {number} wait the ms its thread did not run: it waited for a lock, the driver or the system
 * @property {Span[]} kids
 */
/** @typedef {{ at: number; ms: number; stack: string[] }} Sample what a script thread did for `ms`: its call stack, the outermost first */
/** @typedef {{ name: string; spans: Span[]; samples: Sample[] }} Thread */
/** @typedef {{ threads: Thread[]; frames: number[]; ms: number }} Recording `frames`: when each one began */
/** @typedef {{ functionName: string; url?: string; lineNumber?: number }} CallFrame */
/** @typedef {{ id: number; parent?: number; callFrame: CallFrame }} ProfileNode */
/** @typedef {{ cpuProfile?: { nodes?: ProfileNode[]; samples?: number[] }; timeDeltas?: number[]; startTime?: number }} ProfileData */

const threadKey = (/** @type {{ pid: number; tid: number }} */ e) => `${e.pid}:${e.tid}`;

const textIn = (/** @type {TraceEvent} */ e, /** @type {string} */ key) => {
  const v = e.args?.[key];
  return typeof v === 'string' ? v : '';
};

/** A span's name: a posted task goes by the function that posted it. */
const spanName = (/** @type {TraceEvent} */ e) => {
  const from = textIn(e, 'src_func');
  return from === '' ? e.name : `task of ${from}`;
};

/** The spans of one thread, each inside the one that holds it. @param {TraceEvent[]} events @param {number} t0 */
export function nest(events, t0) {
  /** @type {Span[]} */
  const roots = [];
  /** @type {Span[]} */
  const open = [];
  for (const e of events.toSorted((a, b) => a.ts - b.ts || (b.dur ?? 0) - (a.dur ?? 0))) {
    const ms = (e.dur ?? 0) / 1000;
    const wait = e.tdur === undefined ? 0 : Math.max(0, ms - e.tdur / 1000);
    /** @type {Span} */
    const span = { name: spanName(e), at: (e.ts - t0) / 1000, ms, wait, kids: [] };
    let top = open.at(-1);
    while (top && top.at + top.ms <= span.at) {
      open.pop();
      top = open.at(-1);
    }
    (top?.kids ?? roots).push(span);
    open.push(span);
  }
  return roots;
}

const place = (/** @type {CallFrame} */ { functionName, url = '', lineNumber = -1 }) => {
  const file = url.split('?')[0]?.split('/').at(-1) ?? '';
  const name = functionName === '' ? '(anonymous)' : functionName;
  return file === '' ? name : `${name} ${file}:${lineNumber + 1}`;
};

/** V8 sends the samples of a thread in pieces: a piece names only the nodes it adds. */
class Samples {
  /** @param {number} at the start of its profile (ms) */
  constructor(at) {
    this.at = at;
    /** @type {Map<number, string[]>} */
    this.stacks = new Map();
    /** @type {Sample[]} */
    this.list = [];
  }

  /** @param {ProfileData} data */
  add({ cpuProfile = {}, timeDeltas = [] }) {
    for (const { id, parent, callFrame } of cpuProfile.nodes ?? []) {
      const over = parent === undefined ? [] : (this.stacks.get(parent) ?? []);
      this.stacks.set(id, callFrame.functionName === '(root)' ? [] : [...over, place(callFrame)]);
    }
    for (const [i, id] of (cpuProfile.samples ?? []).entries()) {
      const ms = (timeDeltas[i] ?? 0) / 1000,
        last = this.list.at(-1);
      this.at += ms;
      // (a sample stands from its own time to the next one's)
      if (last) {
        last.ms = Math.max(0, this.at - last.at);
      }
      this.list.push({ at: this.at, ms: 0, stack: this.stacks.get(id) ?? [] });
    }
  }
}

/** The samples of each thread, by its key. @param {TraceEvent[]} events @param {number} t0 */
export function samplesOf(events, t0) {
  /** @type {Map<string, Samples>} */
  const byProfile = new Map();
  /** @type {Map<string, Sample[]>} */
  const byThread = new Map();
  for (const e of events) {
    if (e.name !== 'Profile' && e.name !== 'ProfileChunk') {
      continue;
    }
    const key = `${e.pid}:${e.id}`;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the shape V8 gives these two events
    const data = /** @type {ProfileData} */ (e.args?.['data'] ?? {});
    if (e.name === 'Profile') {
      const samples = new Samples(((data.startTime ?? e.ts) - t0) / 1000);
      byProfile.set(key, samples);
      byThread.set(threadKey(e), samples.list);
    } else {
      byProfile.get(key)?.add(data);
    }
  }
  return byThread;
}

const NAMES = new Map([
  ['CrRendererMain', 'Page'],
  ['DedicatedWorker thread', 'Worker'],
  ['Compositor', 'Page compositor'],
  ['CrGpuMain', 'GPU process'],
  ['VizCompositorThread', 'Screen compositor'],
]);

/** The name of each thread to show. Threads of other pages and Chrome's own upkeep have none. @param {TraceEvent[]} events @param {number} page */
function threadNames(events, page) {
  const gpu = events.find((e) => e.name === 'thread_name' && e.args?.['name'] === 'CrGpuMain')?.pid;
  /** @type {Map<string, string>} */
  const names = new Map();
  for (const e of events) {
    const name = NAMES.get(textIn(e, 'name'));
    if (e.name === 'thread_name' && name !== undefined && (e.pid === page || e.pid === gpu)) {
      names.set(threadKey(e), name);
    }
  }
  return names;
}

/** The recording in a trace. @param {TraceEvent[]} events @returns {Recording} */
export function read(events) {
  const marks = events.filter((e) => e.name === FRAME_MARK).toSorted((a, b) => a.ts - b.ts),
    [first] = marks,
    last = marks.at(-1);
  if (!first || !last) {
    throw new Error('the trace holds no frame of the page');
  }
  const t0 = first.ts,
    end = last.ts;
  const samples = samplesOf(events, t0);
  /** @type {Map<string, TraceEvent[]>} */
  const spans = new Map();
  for (const e of events) {
    if (e.ph === 'X' && e.ts + (e.dur ?? 0) >= t0 && e.ts <= end) {
      const key = threadKey(e),
        list = spans.get(key);
      if (list) {
        list.push(e);
      } else {
        spans.set(key, [e]);
      }
    }
  }
  const threads = [...threadNames(events, first.pid)].map(([key, name]) => ({
    name,
    spans: nest(spans.get(key) ?? [], t0),
    samples: (samples.get(key) ?? []).filter((s) => s.at >= 0),
  }));
  return { threads, frames: marks.map((e) => (e.ts - t0) / 1000), ms: (end - t0) / 1000 };
}
