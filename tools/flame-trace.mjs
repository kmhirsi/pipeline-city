// The recording of `tools/flame.mjs`: a Chrome trace of every process (the page, its workers, the compositor, the GPU process), with V8's
// own samples of each script thread in it.

/**
 * @typedef {object} TraceEvent one event of Chrome's trace format (`ts`, `dur`, `tdur` in microseconds)
 * @property {string} ph
 * @property {string} name
 * @property {string} [cat]
 * @property {number} pid
 * @property {number} tid
 * @property {number} ts
 * @property {number} [dur] how long it took
 * @property {number} [tdur] how long its thread ran in it: the rest it waited
 * @property {string} [id]
 * @property {Record<string, unknown>} [args]
 */

/** The page marks each frame with this name, so the reader finds the frames and the page's process. */
export const FRAME_MARK = 'flame:frame';

const CATEGORIES = [
  '__metadata',
  'toplevel',
  'base',
  'gpu',
  'gpu.angle',
  'viz',
  'cc',
  'blink',
  'blink.user_timing',
  'devtools.timeline',
  'v8',
  'disabled-by-default-v8.cpu_profiler',
  'disabled-by-default-gpu.service',
];

/** In the page: a mark for each frame, from now on. @param {string} name */
export function markFrames(name) {
  const mark = () => {
    performance.mark(name);
    performance.clearMarks(name);
    requestAnimationFrame(mark);
  };
  requestAnimationFrame(mark);
}

/**
 * Records the whole browser during `steps`.
 * @param {import('playwright-core').Browser} browser
 * @param {() => Promise<unknown>} steps
 */
export async function record(browser, steps) {
  const cdp = await browser.newBrowserCDPSession();
  /** @type {TraceEvent[]} */
  const events = [];
  cdp.on('Tracing.dataCollected', ({ value }) => {
    for (const e of value) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Chrome's own trace format; the protocol types it as any object
      events.push(/** @type {TraceEvent} */ (/** @type {unknown} */ (e)));
    }
  });
  await cdp.send('Tracing.start', {
    transferMode: 'ReportEvents',
    traceConfig: { includedCategories: CATEGORIES, recordMode: 'recordAsMuchAsPossible' },
  });
  await steps();
  /** @type {Promise<void>} */
  const complete = new Promise((resolve) => {
    cdp.once('Tracing.tracingComplete', () => {
      resolve();
    });
  });
  await cdp.send('Tracing.end');
  await complete;
  await cdp.detach();
  return events;
}
