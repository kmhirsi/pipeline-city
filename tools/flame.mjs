// `npm run flame -- [out folder] [--scene room,board,cpu,running,orbit] [--ms 5000] [--fps 60] [--over 33] [--preset High] [--size 2560x1440] [--lowpower] [--no-vsync]`:
// flame graphs of the game on the real GPU, for every thread that a frame goes through: the page, its workers, the compositors and Chrome's
// GPU process. It records Chrome's trace with V8's samples in it, and writes for each scene `<scene>.html` (the flame graphs, and each freeze
// in time order; it opens alone) and `<scene>.trace.json` (for ui.perfetto.dev or chrome://tracing). It prints which thread held each
// freeze: a thread that waits is held by the driver, a lock or another process, and no change to its own code makes it faster.
// First it measures an empty page, and warns when the PC itself freezes.
// The screen's own rate holds the frames, as for a player, unless `--no-vsync` is set. It starts its own dev server on PORT (5197).
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { applySettings, checkedGl, openGame } from './bench3d-page.mjs';
import { launch, serve, stop } from './bench3d-server.mjs';
import { FLAME_FPS, FLAME_MS, FLAME_OUT, FLAME_OVER, FLAME_SCENES, FLAME_VSYNC } from './flame-config.mjs';
import { emptyPage } from './flame-empty.mjs';
import { read } from './flame-read.mjs';
import { lines, page as pageOf } from './flame-report.mjs';
import { sceneOf } from './flame-scenes.mjs';
import { FRAME_MARK, markFrames, record } from './flame-trace.mjs';

/** In the page: the frame limit (0: none). @param {number} fps */
async function limit(fps) {
  const { setGraphic } = await import('/src/app/graphics.ts');
  setGraphic('fps', fps);
}

/** Records each scene. @param {import('playwright-core').Browser} browser */
const flames = async (browser) => {
  const { page, errors } = await openGame(browser);
  await checkedGl(page);
  await applySettings(page);
  await page.evaluate(limit, FLAME_FPS);
  await page.evaluate(markFrames, FRAME_MARK);
  mkdirSync(FLAME_OUT, { recursive: true });
  for (const name of FLAME_SCENES) {
    const scene = sceneOf(page, name);
    await scene.pre();
    const events = await record(browser, async () => scene.run(FLAME_MS));
    const recording = read(events),
      file = path.join(FLAME_OUT, name);
    console.log(lines(name, recording, FLAME_OVER).join('\n'));
    writeFileSync(`${file}.html`, pageOf(`Pipeline City: ${name}`, recording, FLAME_OVER));
    writeFileSync(`${file}.trace.json`, JSON.stringify({ traceEvents: events }));
    console.log(`  saved ${file}.html`);
  }
  if (errors.length > 0) {
    console.log('page errors:', errors.slice(0, 4).join(' | '));
  }
};

const server = await serve();
const browser = await launch(FLAME_VSYNC);
try {
  console.log(await emptyPage(browser, FLAME_OVER));
  await flames(browser);
} finally {
  await stop(browser, server);
}
process.exit();
