// Renders the mock pages of this folder to `../mocks/<page>.jpg`.
// Run from the repo root: `node docs/pipeline-city-nav-ui/mock-sources/render.mjs [page ...]`.
// A page taller than the screen (the before/after sheet) is saved whole.
import { mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(path.join(process.cwd(), 'x.js'));
const { chromium } = require('playwright-core');

const dir = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(dir, '..', 'mocks');
mkdirSync(out, { recursive: true });
const all = readdirSync(dir)
  .filter((f) => f.endsWith('.html'))
  .map((f) => f.slice(0, -5))
  .toSorted((a, b) => b.localeCompare(a));
const pages = process.argv.length > 2 ? process.argv.slice(2) : all;

const browser = await chromium.launch({
  headless: true,
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--allow-file-access-from-files'],
});
try {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  page.on('requestfailed', (r) => console.log('MISSING', r.url()));
  for (const name of pages) {
    await page.goto(pathToFileURL(path.join(dir, `${name}.html`)).href);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    const file = path.join(out, `${name}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 92, fullPage: true });
    console.log('saved', file);
  }
} finally {
  await browser.close();
}
