// The check `tools/flame.mjs` makes first: an empty page of the game's size, which only clears its picture. When this page freezes too,
// the PC holds the frames (a program that watches the graphics card does), and a freeze of the game means nothing.
import { H, W } from './bench3d-config.mjs';
import { frameTimes } from './flame-sum.mjs';

const EMPTY_MS = 5000,
  /** The picture's buffers are made in this time: it does not count. */
  WARM_MS = 1000,
  /** The page may lose this much of the time before the recording is in doubt. */
  MOST_LOST = 0.03;

/** In the page: the times of the frames of a cleared picture. @param {{ w: number, h: number, ms: number }} size @returns {Promise<number[]>} */
const clearedFrames = async ({ w, h, ms }) =>
  new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    document.body.append(canvas);
    canvas.width = w;
    canvas.height = h;
    const gl = canvas.getContext('webgl2');
    /** @type {number[]} */
    const times = [];
    const frame = (/** @type {number} */ t) => {
      times.push(t);
      gl?.clearColor((t / 1000) % 1, 0, 0, 1);
      gl?.clear(gl.COLOR_BUFFER_BIT);
      if (t - (times[0] ?? t) < ms) {
        requestAnimationFrame(frame);
      } else {
        resolve(times);
      }
    };
    requestAnimationFrame(frame);
  });

/** The line to print. @param {number[]} frames @param {number} over @returns {string} */
export function verdict(frames, over) {
  const { max } = frameTimes(frames),
    all = (frames.at(-1) ?? 0) - (frames[0] ?? 0);
  let lost = 0;
  for (const [i, t] of frames.entries()) {
    const ms = (frames[i + 1] ?? t) - t;
    lost += ms > over ? ms : 0;
  }
  const said = `empty page: ${lost.toFixed(0)} of ${all.toFixed(0)} ms lost in freezes, longest frame ${max.toFixed(0)} ms`;
  return lost > all * MOST_LOST
    ? `${said}\n  THE PC ITSELF FREEZES: do not trust the freezes below. Close what watches the graphics card (nvidia-smi) and measure again.`
    : said;
}

/** Measures the empty page. @param {import('playwright-core').Browser} browser @param {number} over */
export async function emptyPage(browser, over) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.goto('about:blank');
  const frames = await page.evaluate(clearedFrames, { w: W, h: H, ms: EMPTY_MS });
  await page.close();
  const [start = 0] = frames;
  return verdict(
    frames.filter((t) => t > start + WARM_MS),
    over,
  );
}
