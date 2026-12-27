// `npm run bench:fleet [-- <part of a row's name> [ms a row]]`: what a tick costs for one PC and for a business of several (src/worker/game/fleetBench.ts).
// It builds the code as the worker of the game is built (one bundle, minified by the same tool) and runs it here, about a minute for all rows. For a profile:
// node --cpu-prof --cpu-prof-dir=<dir> tools/bench-fleet.mjs "two + six" 8000
import { build } from 'vite';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = path.join(root, '.cache/bench-fleet');

/**
 * Whether the loaded module exports the bench's `main`.
 * @param {unknown} m
 * @returns {m is { main: (only?: string, ms?: number) => void }}
 */
const hasMain = (m) => typeof m === 'object' && m !== null && 'main' in m && typeof m.main === 'function';

await build({
  configFile: false,
  root,
  logLevel: 'error',
  resolve: { alias: { '@': path.join(root, 'src') } },
  build: {
    outDir,
    emptyOutDir: true,
    copyPublicDir: false,
    minify: !process.execArgv.includes('--cpu-prof'),
    lib: { entry: path.join(root, 'src/worker/game/fleetBench.ts'), formats: ['es'], fileName: 'fleet' },
  },
});
/** @type {unknown} */
const mod = await import(pathToFileURL(path.join(outDir, 'fleet.js')).href);
if (!hasMain(mod)) {
  throw new TypeError('fleetBench.ts exports no main');
}
const [only, ms] = process.argv.slice(2);
mod.main(only, ms === undefined ? undefined : Number(ms));
