// `npm run bench:play -- <save.json> [out.json] [--firefox] [--headed] [--preset high|ultra] [--size 2560x1440] [--dpr 1] [--scale 1] [--fps 60] [--free] [--ms 3000] [--settle 8000] [--only room,shop] [--shots dir]`:
// plays a player's own save in the optimized build, every machine on, and measures the frames that the player sees, the slowest first. It needs no dev
// hook, so it reads what players run. It drives the page with keys and the real pointer. A server must answer on PORT (4173): `vite preview` for the
// optimized build (or a dev server). `--free`: no frame limit and no vsync, so the numbers say how much room is left. The report gives, for each scene,
// the frames a second, the middle, 95th, 99th percentile and the slowest frame, the frames over 17.5, 25 and 50 ms, and the page's own work a frame.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, firefox } from 'playwright-core';
import { record, store, watch } from './bench-play-probe.mjs';
import { scenesOf } from './bench-play-scenes.mjs';

/** @typedef {import('./bench-play-probe.mjs').Played} Played */

const args = process.argv.slice(2);
const flag = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : (args[i + 1] ?? fallback);
};
const has = (/** @type {string} */ name) => args.includes(`--${name}`);
const files = args.filter((a, i) => a.endsWith('.json') && !(args[i - 1] ?? '').startsWith('--'));
const [saveFile = '', outFile = ''] = files;
if (saveFile === '') {
  throw new Error('name a save: npm run bench:play -- <save.json>');
}
const [W = Number.NaN, H = Number.NaN] = flag('size', '2560x1440').split('x').map(Number);
const DPR = Number(flag('dpr', '1')),
  MS = Number(flag('ms', '3000')),
  SETTLE = Number(flag('settle', '8000')),
  FREE = has('free'),
  FF = has('firefox'),
  ONLY = flag('only', '')
    .split(',')
    .filter((s) => s !== ''),
  SHOTS = flag('shots', '');
const envPort = process.env.PORT ?? '';
const url = `http://localhost:${envPort === '' ? 4173 : envPort}/`;

const PRESETS = {
  high: { msaa: 4, ao: 2, bloom: 2, shadows: 3, textures: 2, filtering: 8, live: 2 },
  ultra: { msaa: 8, ao: 3, bloom: 2, shadows: 4, textures: 3, filtering: 16, live: 3 },
};
const preset = flag('preset', 'high').toLowerCase() === 'ultra' ? PRESETS.ultra : PRESETS.high;
const graphics = {
  ...preset,
  scale: Number(flag('scale', '1')),
  lights: 0,
  lightShadows: 1,
  particles: 2,
  brightness: 1,
  auto: false,
  fps: FREE ? 0 : Number(flag('fps', '60')),
  v: 6,
};

const launch = async () => {
  if (FF) {
    return firefox.launch({
      headless: !has('headed'),
      firefoxUserPrefs: { 'webgl.force-enabled': true, ...(FREE ? { 'layout.frame_rate': 0 } : {}) },
    });
  }
  return chromium.launch({
    headless: !has('headed'),
    channel: 'chrome',
    args: [
      '--enable-gpu',
      '--use-angle=d3d11',
      '--ignore-gpu-blocklist',
      '--enable-gpu-rasterization',
      ...(FREE ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []),
    ],
  });
};

const at = (/** @type {number[]} */ sorted, /** @type {number} */ k) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * k))] ?? 0;
const one = (/** @type {number} */ v) => Math.round(v * 10) / 10;
const add = (/** @type {number[]} */ values) => {
  let all = 0;
  for (const v of values) {
    all += v;
  }
  return all;
};

/** The figures of one scene. @param {Played} played */
const figures = ({ frames, work, long }) => {
  const f = frames.toSorted((a, b) => a - b),
    w = work.toSorted((a, b) => a - b),
    /** the slowest hundredth */
    worst = f.slice(-Math.max(1, Math.ceil(f.length / 100)));
  return {
    fps: one((1000 * f.length) / Math.max(1, add(f))),
    low1: one((1000 * worst.length) / Math.max(1, add(worst))),
    p50: one(at(f, 0.5)),
    p95: one(at(f, 0.95)),
    p99: one(at(f, 0.99)),
    max: one(f.at(-1) ?? 0),
    over17: f.filter((x) => x > 17.5).length,
    over25: f.filter((x) => x > 25).length,
    over50: f.filter((x) => x > 50).length,
    frames: f.length,
    work50: one(at(w, 0.5)),
    work99: one(at(w, 0.99)),
    longMs: add(long),
  };
};

/** The game, open on the save with every machine on. @param {import('playwright-core').Browser} browser */
const open = async (browser) => {
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
  const page = await context.newPage();
  page.on('pageerror', (e) => {
    console.log('page error:', e.message);
  });
  await page.addInitScript(store, { save: readFileSync(saveFile, 'utf8'), picture: graphics });
  await page.addInitScript(record);
  await page.addInitScript(watch);
  await page.goto(url);
  await page.click('.mm-btn:has-text("Continue")', { timeout: 120_000 });
  const start = page.locator('.hud-fleet button:has-text("Start all")');
  await page.waitForSelector('.hud-fleet', { timeout: 60_000 });
  await page.waitForTimeout(4000);
  if ((await start.count()) > 0) {
    await start.click();
  }
  // (the machines boot, and their screens and lamps come on)
  await page.waitForTimeout(SETTLE);
  return page;
};

const TITLES = [
  'fps',
  'low1',
  'p50',
  'p95',
  'p99',
  'max',
  'over17',
  'over25',
  'over50',
  'frames',
  'work50',
  'work99',
  'longMs',
];

const browser = await launch();
try {
  const page = await open(browser);
  if (SHOTS !== '') {
    mkdirSync(SHOTS, { recursive: true });
  }
  console.log('scene'.padEnd(14) + TITLES.map((t) => t.padStart(8)).join(''));
  /** @type {Record<string, ReturnType<typeof figures>>} */
  const scenes = {};
  for (const [name, pre, run] of scenesOf(page, { W, H })) {
    if (ONLY.length > 0 && !ONLY.some((o) => name.startsWith(o))) {
      continue;
    }
    await pre();
    // (the shop's scenes count every frame of the page: the room rests behind it)
    await page.evaluate(`__play.start(${name.startsWith('shop')})`);
    await run(MS);
    /** @type {Played} */
    const played = await page.evaluate('__play.stop()');
    const r = figures(played);
    scenes[name] = r;
    console.log(
      name.padEnd(14) +
        Object.values(r)
          .map((v) => String(v).padStart(8))
          .join(''),
    );
    if (SHOTS !== '') {
      await page.screenshot({ path: path.join(SHOTS, `${name.replaceAll(' ', '-')}.png`) });
    }
  }
  if (outFile !== '') {
    writeFileSync(path.resolve(outFile), JSON.stringify({ when: new Date().toISOString(), graphics, scenes }, null, 1));
  }
} finally {
  await browser.close();
}
