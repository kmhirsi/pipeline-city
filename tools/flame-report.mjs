// What `tools/flame.mjs` writes: the page with the flame graphs (`flame-view.html`), and the lines it prints.
import { readFileSync } from 'node:fs';
import { flameOfSamples, flameOfSpans, frameTimes, freezes, within } from './flame-sum.mjs';

/** @typedef {import('./flame-read.mjs').Recording} Recording */
/** @typedef {import('./flame-read.mjs').Span} Span */
/** @typedef {import('./flame-read.mjs').Sample} Sample */
/** @typedef {import('./flame-sum.mjs').Freeze} Freeze */

/** A flame graph keeps a box over this share of the recording; a chart of a freeze keeps a span over this many ms. */
const LEAST_SHARE = 0.0002,
  LEAST_MS = 0.2;
/** The page shows this many freezes, the longest, each with this many ms on both sides. */
const MOST = 12,
  ROUND = 20;

/** The spans over `LEAST_MS`. @param {Span[]} spans @returns {Span[]} */
const large = (spans) =>
  spans
    .filter((s) => s.ms >= LEAST_MS)
    .map(({ name, at, ms, wait, kids }) => ({ name, at, ms, wait, kids: large(kids) }));

/** The samples in time order as spans: samples with the same callers are one span. @param {Sample[]} samples @param {number} [row] @returns {Span[]} */
export function spansOfSamples(samples, row = 0) {
  /** @type {Span[]} */
  const out = [];
  let from = 0;
  while (from < samples.length) {
    const name = samples[from]?.stack[row];
    let to = from + 1;
    while (to < samples.length && samples[to]?.stack[row] === name) {
      to += 1;
    }
    const run = samples.slice(from, to),
      [first] = run;
    if (first && name !== undefined && name !== '(idle)') {
      const ms = run.reduce((a, s) => a + s.ms, 0);
      out.push({ name, at: first.at, ms, wait: 0, kids: spansOfSamples(run, row + 1) });
    }
    from = to;
  }
  return out;
}

/** The time a lane is busy. @param {{ spans: Span[] }} lane */
const busy = ({ spans }) => spans.reduce((a, s) => a + s.ms, 0);

/** The lanes of a freeze's chart: each thread's work, and its script, the busiest first. @param {Recording} recording @param {Freeze} freeze */
const lanesOf = ({ threads }, { at, ms }) => {
  const from = at - ROUND,
    to = at + ms + ROUND,
    wide = { from, ms: to - from };
  return threads
    .flatMap(({ name, spans, samples }) => {
      const script = samples.filter((s) => s.at + s.ms > from && s.at < to);
      return [
        { name, ...wide, spans: large(within(spans, from, to)) },
        { name: `${name}, script`, ...wide, spans: large(spansOfSamples(script)) },
      ].filter((lane) => lane.spans.length > 0);
    })
    .toSorted((a, b) => busy(b) - busy(a));
};

const summary = (/** @type {Recording} */ recording) => {
  const { n, fps, p50, p99, max } = frameTimes(recording.frames);
  return `${n} frames, ${fps.toFixed(1)} fps, median ${p50.toFixed(1)} ms, p99 ${p99.toFixed(1)} ms, longest ${max.toFixed(0)} ms`;
};

const longestFirst = (/** @type {Freeze[]} */ list) => list.toSorted((a, b) => b.ms - a.ms);

/** For the page's JSON: a number keeps three decimals. */
const short = (/** @type {string} */ _, /** @type {unknown} */ v) =>
  typeof v === 'number' ? Math.round(v * 1000) / 1000 : v;

/** The threads that a frame goes through come first. */
const FIRST = ['GPU process', 'Page'];
const byRank = (/** @type {{ name: string }} */ a, /** @type {{ name: string }} */ b) =>
  FIRST.indexOf(b.name) - FIRST.indexOf(a.name);

/** The page. @param {string} title @param {Recording} recording @param {number} over */
export function page(title, recording, over) {
  const { frames, threads, ms } = recording,
    least = ms * LEAST_SHARE;
  const data = {
    title,
    summary: summary(recording),
    ms,
    over,
    frames: frames.slice(0, -1).map((at, i) => [at, (frames[i + 1] ?? at) - at]),
    threads: threads.toSorted(byRank).map(({ name, spans, samples }) => ({
      name,
      spans: flameOfSpans(within(spans, 0, ms), least),
      script: samples.length > 0 ? flameOfSamples(samples, least) : null,
    })),
    freezes: longestFirst(freezes(recording, over))
      .slice(0, MOST)
      .map((f) => ({ at: f.at, ms: f.ms, lanes: lanesOf(recording, f) })),
  };
  const json = JSON.stringify(data, short).replaceAll('<', String.raw`\u003c`);
  return readFileSync(new URL('flame-view.html', import.meta.url), 'utf8').replace('/*DATA*/', () => json);
}

/** The lines to print: the frames, each thread's time, and the longest freezes with the thread that held each. @param {string} title @param {Recording} recording @param {number} over */
export function lines(title, recording, over) {
  const { threads, ms } = recording,
    found = freezes(recording, over),
    lost = found.reduce((a, f) => a + f.ms, 0),
    out = [`${title}: ${summary(recording)}`];
  const share = (/** @type {number} */ v) => `${((v / ms) * 100).toFixed(0).padStart(3)} %`;
  for (const { name, spans } of threads) {
    const all = flameOfSpans(within(spans, 0, ms));
    out.push(`  ${name.padEnd(18)} works ${share(all.ms - all.wait)}, waits in its work ${share(all.wait)}`);
  }
  out.push(`  freezes over ${over} ms: ${found.length}, ${lost.toFixed(0)} ms in all`);
  for (const f of longestFirst(found).slice(0, 6)) {
    out.push(`  ${f.ms.toFixed(0)} ms at ${(f.at / 1000).toFixed(2)} s`);
    for (const { thread, ran, waited, deepest } of f.parts) {
      if (ran + waited > f.ms * 0.2) {
        const where = deepest.slice(-4).join(' > ');
        out.push(`    ${thread.padEnd(18)} ran ${ran.toFixed(0)}, waited ${waited.toFixed(0)}: ${where}`);
      }
    }
  }
  return out;
}
