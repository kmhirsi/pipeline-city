// `npm run menustills`: the pictures the page shows before any script runs (index.html, `#boot`; docs/render/load.md "The stills"). Run it again when the room
// changes: `menu-stills.test.ts` fails when the room's light bake or the menu's camera has changed since.
// It opens the game in a headless Chrome on the real GPU (the dev server) as the menu shows it, once with a new game's room and once with each case on the desk,
// and takes the live room behind the menu: with its lamps out (dark) and on (lit), for a wide window and for a tall one. So the live room lies on its still.
//   --only a,b    take these rooms alone (new, case0 to case3); the others stay
//   --out dir     write there instead of public/menu (to look at them first)
//   env: PORT (5197)
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAME_URL } from './bench3d-config.mjs';
import { launch, serve, stop } from './bench3d-server.mjs';
import { prepare, roomAlone, saveOf, webpOf } from './menu-stills-page.mjs';
import { LIGHTS, ROOMS, SHAPES, STILLS, sourceHash } from './menu-stills-source.mjs';
import { hasBoard, rendererName } from './shot-page.mjs';

/** @typedef {import('playwright-core').Browser} Browser */
/** @typedef {{ room: string, light: string, save: string | null }} Job */

/** (A dark still is one smooth shade with a bright window: it shows steps sooner than the lit one.) */
const QUALITY = 0.86;
/** The room's light, its programs, the PC's start and the wind's first moment settle in this time (ms). */
const SETTLE_MS = 12_000,
  RESIZE_MS = 4000;

const root = fileURLToPath(new URL('..', import.meta.url)),
  args = process.argv.slice(2);

/** @param {string} name */
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? '' : (args[i + 1] ?? '');
};
const out = option('out') === '' ? path.join(root, 'public/menu') : path.resolve(option('out')),
  only = option('only').split(',').filter(Boolean);

/** The save of the room's game; null for a new game's room. @param {Browser} browser @param {string} room */
async function saveFor(browser, room) {
  if (room === 'new') {
    return null;
  }
  const page = await browser.newPage();
  await page.goto(GAME_URL);
  const gl = await page.evaluate(rendererName);
  if (/swiftshader|llvmpipe|software/iu.test(gl)) {
    throw new Error(`the browser draws in software (${gl})`);
  }
  const save = await page.evaluate(saveOf, Number(room.slice(-1)));
  await page.close();
  return save;
}

/** One layer of a room, in every shape. @param {Browser} browser @param {Job} job */
async function take(browser, { room, light, save }) {
  const context = await browser.newContext({ viewport: { width: SHAPES.wide.w, height: SHAPES.wide.h } }),
    page = await context.newPage();
  page.on('pageerror', (e) => {
    console.log('[page]', e.message);
  });
  await context.addInitScript(prepare, { save, dark: light === 'dark' });
  await page.goto(GAME_URL);
  await page.waitForFunction(hasBoard, null, { timeout: 120_000 });
  await page.evaluate(roomAlone);
  await page.waitForTimeout(SETTLE_MS);
  for (const [shape, { w, h }] of Object.entries(SHAPES)) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(RESIZE_MS);
    const png = await page.screenshot(),
      webp = Buffer.from(await page.evaluate(webpOf, { png: png.toString('base64'), quality: QUALITY }), 'base64'),
      name = `${room}-${shape}-${light}.webp`;
    writeFileSync(path.join(out, name), webp);
    console.log(`${name}: ${(webp.length / 1024).toFixed(0)} KB`);
  }
  await context.close();
}

const server = await serve(),
  browser = await launch(true);
try {
  mkdirSync(out, { recursive: true });
  for (const room of ROOMS.filter((r) => only.length === 0 || only.includes(r))) {
    const save = await saveFor(browser, room);
    for (const light of LIGHTS) {
      await take(browser, { room, light, save });
    }
  }
  // (with `--only` the hash stands for all of them: the others must be there)
  if (STILLS.every((f) => existsSync(path.join(out, f)))) {
    writeFileSync(path.join(out, 'manifest.json'), `${JSON.stringify({ source: sourceHash(root) }, null, 1)}\n`);
  }
} finally {
  await stop(browser, server);
}
