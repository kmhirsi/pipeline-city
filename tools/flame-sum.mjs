// Sums a recording of `tools/flame.mjs`. Pure: the flame graph of each thread, and what each thread did in each freeze.

/** @typedef {import('./flame-read.mjs').Span} Span */
/** @typedef {import('./flame-read.mjs').Sample} Sample */
/** @typedef {import('./flame-read.mjs').Thread} Thread */
/**
 * @typedef {object} Flame a box of a flame graph: all the time with this stack
 * @property {string} name
 * @property {number} ms
 * @property {number} wait the part of `ms` its thread waited
 * @property {Flame[]} kids the largest first
 */
/** @typedef {{ thread: string; ran: number; waited: number; deepest: string[] }} Part a thread in a freeze: ms, and the stack that took most of it */
/** @typedef {{ at: number; ms: number; parts: Part[] }} Freeze */

/** @returns {Flame} */
const box = (/** @type {string} */ name) => ({ name, ms: 0, wait: 0, kids: [] });

const into = (/** @type {Flame} */ over, /** @type {string} */ name) => {
  const known = over.kids.find((k) => k.name === name);
  if (known) {
    return known;
  }
  const made = box(name);
  over.kids.push(made);
  return made;
};

/** Adds spans to a flame graph. @param {Flame} over @param {Span[]} spans */
const addSpans = (over, spans) => {
  for (const s of spans) {
    const f = into(over, s.name);
    f.ms += s.ms;
    f.wait += s.wait;
    addSpans(f, s.kids);
  }
};

/** Largest first, without the boxes under `least` ms. @param {Flame} f @param {number} least @returns {Flame} */
const trimmed = (f, least) => ({
  ...f,
  kids: f.kids
    .filter((k) => k.ms >= least)
    .toSorted((a, b) => b.ms - a.ms)
    .map((k) => trimmed(k, least)),
});

const total = (/** @type {{ ms: number }[]} */ list) => list.reduce((a, x) => a + x.ms, 0);

/** The flame graph of a thread's spans. @param {Span[]} spans @param {number} least */
export function flameOfSpans(spans, least = 0) {
  const root = box('all');
  addSpans(root, spans);
  root.ms = total(root.kids);
  root.wait = root.kids.reduce((a, k) => a + k.wait, 0);
  return trimmed(root, least);
}

const IDLE = new Set(['(idle)']);

/** The flame graph of a script thread's samples, its idle time left out. @param {Sample[]} samples @param {number} least */
export function flameOfSamples(samples, least = 0) {
  const root = box('all');
  for (const { ms, stack } of samples) {
    if (IDLE.has(stack[0] ?? '(idle)')) {
      continue;
    }
    root.ms += ms;
    let at = root;
    for (const name of stack) {
      at = into(at, name);
      at.ms += ms;
    }
  }
  return trimmed(root, least);
}

const overlap = (/** @type {{ at: number; ms: number }} */ s, /** @type {number} */ from, /** @type {number} */ to) =>
  Math.max(0, Math.min(s.at + s.ms, to) - Math.max(s.at, from));

/** The spans of a window of time, cut to it. @param {Span[]} spans @param {number} from @param {number} to @returns {Span[]} */
export const within = (spans, from, to) =>
  spans
    .filter((s) => overlap(s, from, to) > 0)
    .map((s) => {
      const ms = overlap(s, from, to);
      return {
        name: s.name,
        at: Math.max(s.at, from),
        ms,
        wait: s.ms > 0 ? (s.wait * ms) / s.ms : 0,
        kids: within(s.kids, from, to),
      };
    });

/** Down from a box, the ones that hold most of its time. @param {Flame} f @returns {string[]} */
const deepest = (f) => {
  const [top] = f.kids;
  return top && top.ms >= f.ms * 0.5 ? [top.name, ...deepest(top)] : [];
};

/** What a thread did between two times. @param {Thread} thread @param {number} from @param {number} to @returns {Part} */
const partOf = ({ name, spans, samples }, from, to) => {
  const all = flameOfSpans(within(spans, from, to)),
    script = flameOfSamples(
      samples
        .filter((s) => overlap(s, from, to) > 0)
        .map((s) => ({ at: s.at, ms: overlap(s, from, to), stack: s.stack })),
    );
  return {
    thread: name,
    ran: all.ms - all.wait,
    waited: all.wait,
    deepest: script.ms >= all.ms * 0.5 ? deepest(script) : deepest(all),
  };
};

/** Each gap between two frames of over `over` ms, and what every thread did in it. @param {import('./flame-read.mjs').Recording} recording @param {number} over @returns {Freeze[]} */
export function freezes({ frames, threads }, over) {
  /** @type {Freeze[]} */
  const found = [];
  for (const [i, at] of frames.entries()) {
    const ms = (frames[i + 1] ?? at) - at;
    if (ms > over) {
      found.push({ at, ms, parts: threads.map((t) => partOf(t, at, at + ms)) });
    }
  }
  return found;
}

/** The frame times in short. @param {number[]} frames */
export function frameTimes(frames) {
  const gaps = frames
    .slice(1)
    .map((t, i) => t - (frames[i] ?? t))
    .toSorted((a, b) => a - b);
  const at = (/** @type {number} */ q) => gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * q))] ?? 0;
  const all = gaps.reduce((a, b) => a + b, 0);
  return {
    n: gaps.length,
    fps: all > 0 ? (gaps.length * 1000) / all : 0,
    p50: at(0.5),
    p99: at(0.99),
    max: at(1),
  };
}
