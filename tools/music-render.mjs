// `node tools/music-render.mjs [--out <folder>] [--seconds <n>] [--piece <n>] [--key <0-11>] [--moods menu,working]`: plays the music of the game without the game.
// It runs the real conductor and the real players (src/app/audio/band/) in an OfflineAudioContext of headless Chrome, one run per mood, and prints per mood:
// the integrated loudness (LUFS, BS.1770) at the default sliders, the peak, the notes that sound at once and the time the render took.
// `--out`: writes one WAV per mood. `--piece`: starts at that piece (0 to 4). `MIX.music.moodDb` is set from these numbers.
// env: CHROME_PATH (default: the installed Chrome). exit: 0 done; 1 a peak reaches full scale; 3 setup problem
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const ROOT = path.resolve(import.meta.dirname, '..');
const { values: args } = parseArgs({
  options: {
    out: { type: 'string', default: '' },
    seconds: { type: 'string', default: '98.5' },
    piece: { type: 'string', default: '0' },
    key: { type: 'string', default: '5' },
    moods: { type: 'string', default: 'menu,off,idle,working,overload,trouble,paused' },
  },
});

/** One biquad over a channel. */
function filter(/** @type {Float64Array} */ x, /** @type {number[]} */ [b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0]) {
  const y = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) {
    y[i] = b0 * (x[i] ?? 0) + b1 * (x[i - 1] ?? 0) + b2 * (x[i - 2] ?? 0) - a1 * (y[i - 1] ?? 0) - a2 * (y[i - 2] ?? 0);
  }
  return y;
}
// The K weighting of BS.1770 at 48 kHz: the shelf of the head, then the high pass.
const SHELF = [1.53512486, -2.691696189, 1.198392811, -1.690659293, 0.732480774];
const HIGH = [1, -2, 1, -1.990047455, 0.99007225];

/** The loudness of the mean of these powers (LUFS). */
const lufs = (/** @type {number[]} */ of) => -0.691 + 10 * Math.log10(of.reduce((a, b) => a + b, 0) / of.length);

/** The integrated loudness of 16-bit stereo (LUFS): blocks of 0.4 s every 0.1 s, with the gates of BS.1770. */
function loudness(/** @type {Buffer} */ pcm) {
  const n = pcm.length / 4;
  const power = new Float64Array(n + 1);
  for (const c of [0, 1]) {
    const x = Float64Array.from({ length: n }, (_, i) => pcm.readInt16LE(4 * i + 2 * c) / 32_768);
    const y = filter(filter(x, SHELF), HIGH);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      sum += (y[i] ?? 0) ** 2;
      power[i + 1] = (power[i + 1] ?? 0) + sum;
    }
  }
  const blocks = [];
  for (let i = 0; i + 19_200 <= n; i += 4800) {
    blocks.push(((power[i + 19_200] ?? 0) - (power[i] ?? 0)) / 19_200);
  }
  const loud = blocks.filter((b) => lufs([b]) > -70);
  const gate = lufs(loud) - 10;
  return lufs(loud.filter((b) => lufs([b]) > gate));
}

function wav(/** @type {Buffer} */ pcm) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(48_000, 24);
  h.writeUInt32LE(192_000, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

const chrome = process.env['CHROME_PATH'] ?? '';
const vite = await createServer({ root: ROOT, logLevel: 'error', server: { port: 0, hmr: false } });
await vite.listen();
const browser = await chromium
  .launch({ headless: true, ...(chrome === '' ? { channel: 'chrome' } : { executablePath: chrome }) })
  .catch(async (/** @type {unknown} */ error) => {
    console.log('Chrome did not start:', error instanceof Error ? error.message : String(error));
    await vite.close();
    process.exit(3);
  });
let code = 0;
try {
  const page = await browser.newPage();
  const url = vite.resolvedUrls?.local[0] ?? '';
  // Any plain file of the server gives the page its origin: the game itself does not start.
  await page.goto(`${url}audio/music/music-spec.json`);
  await page.addScriptTag({ type: 'module', url: '/tools/music-render-page.ts' });
  await page.waitForFunction(() => '__renderMusic' in globalThis);
  if (args.out !== '') {
    mkdirSync(args.out, { recursive: true });
  }
  /** @type {import('./music-render-page').RenderJob['mood'][]} */
  const all = ['menu', 'off', 'idle', 'working', 'overload', 'trouble', 'paused'];
  const wanted = args.moods.split(',');
  for (const mood of all.filter((m) => wanted.includes(m))) {
    const job = { mood, seconds: Number(args.seconds), piece: Number(args.piece), key: Number(args.key) };
    const got = await page.evaluate(async (j) => globalThis.__renderMusic(j), job);
    const pcm = Buffer.from(got.b64, 'base64');
    const peakDb = 20 * Math.log10(got.peak);
    if (got.peak >= 1) {
      code = 1;
    }
    console.log(
      `${mood.padEnd(9)} ${loudness(pcm).toFixed(1)} LUFS  peak ${peakDb.toFixed(1)} dB  ${got.notes} notes, ${got.most} at once  rendered in ${(got.tookMs / 1000).toFixed(1)} s`,
    );
    if (args.out !== '') {
      writeFileSync(path.resolve(args.out, `piece${args.piece}-${mood}.wav`), wav(pcm));
    }
  }
} finally {
  await browser.close();
  await vite.close();
}
process.exit(code);
