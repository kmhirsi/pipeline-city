import { configDefaults, defineConfig } from 'vitest/config';
import preactPreset from '@preact/preset-vite';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { HEAVY_TESTS } from './tools/heavy-tests.ts';

const BROWSER_TESTS = '**/*.browser.test.ts';
const EXCLUDE = [...configDefaults.exclude, '**/.claude/**'];

// The short git hash of this build, shown as the build line (src/core/ui/build.ts). The dev server reads 'dev'.
function buildHash(): string {
  try {
    return (
      execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim() || 'unknown'
    );
  } catch {
    return 'unknown';
  }
}

/** The gated tests in Chrome: one dev server and one Chrome for the whole run, and one file at a time (two at once time out on each other). */
const BROWSER = {
  extends: true as const,
  test: {
    name: 'browser',
    sequence: { groupOrder: 3 },
    include: [BROWSER_TESTS],
    globalSetup: ['src/app/layout.globalSetup.ts'],
    fileParallelism: false,
    testTimeout: 240_000,
  },
};
// (vitest puts this variable above `fileParallelism`)
if ((process.env.T44_BROWSER ?? '') !== '') {
  delete process.env.VITEST_MAX_WORKERS;
}

/** The build's name for the scripts, and for the first script in index.html (as %VITE_BUILD%). */
const buildNames = (name: string): Record<string, string> => ({
  __BUILD__: JSON.stringify(name),
  'import.meta.env.VITE_BUILD': JSON.stringify(name),
});

/**
 * Pixi asks the canvas at its import if it can multiply, by reading a picture back: the page's first task then waits 0.1 s or more for the GPU process. Every
 * browser with WebGL 2 can.
 */
const pixiKnows = {
  name: 'pixi-knows-the-canvas',
  apply: 'build' as const,
  transform: (code: string, id: string): string | null =>
    id.includes('canUseNewCanvasBlendModes')
      ? code.replace('let canUseNewCanvasBlendModesValue;', 'let canUseNewCanvasBlendModesValue = true;')
      : null,
};

// base './' so the build works from any path (GitHub Pages, file://, artifact)
export default defineConfig(({ command }) => ({
  base: './',
  // Per checkout, not in node_modules: swarm worktrees share one node_modules through a link (docs/agents/board.json shareDeps).
  cacheDir: '.cache/vite',
  plugins: [preactPreset(), pixiKnows],
  resolve: { alias: { '@': fileURLToPath(new URL('src', import.meta.url)) } },
  worker: { format: 'es' },
  define: buildNames(command === 'serve' ? 'dev' : buildHash()),
  // Tests. The default pool (forks) fails on this checkout ("reading 'config'"), so every run uses vmThreads.
  // Three projects: `fast` (the bulk, under a minute), `heavy` (the slow 3D and long simulations, few workers so they do not time
  // out on each other) and `browser` (Chrome, one file at a time; skipped unless T44_BROWSER=1). See `npm run test:fast`.
  test: {
    pool: 'vmThreads',
    exclude: EXCLUDE,
    projects: [
      {
        extends: true,
        test: {
          name: 'fast',
          sequence: { groupOrder: 1 },
          exclude: [...EXCLUDE, ...HEAVY_TESTS, BROWSER_TESTS],
          // A test that takes 2 s alone can pass the 5 s default when all workers are busy.
          testTimeout: 15_000,
          hookTimeout: 30_000,
        },
      },
      {
        extends: true,
        test: {
          name: 'heavy',
          sequence: { groupOrder: 2 },
          include: [...HEAVY_TESTS],
          maxWorkers: 6,
          testTimeout: 400_000,
          hookTimeout: 120_000,
        },
      },
      BROWSER,
    ],
  },
}));
