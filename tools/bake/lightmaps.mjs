// `npm run bake:lm`: each light group's lightmap PNG in `public/bake/room/` as a KTX2 file beside it (`<group>.ktx2`) and as a lossless WebP
// (`<group>.webp`, `webp.mjs`), and the manifest's `ktx2` and `webp` names in the group (`src/features/room/light.md`, "Offline bakes"). The game
// loads the KTX2 below High (`loadBake`): a fifth of the download, a quarter of the GPU memory; at High the WebP, with the PNG's exact bytes. The PNG stays: it is the bake's own file, and the game's fallback. The receivers' UVs too:
// `meshes.packed` (gzip; the manifest's `uvs`) beside `meshes.bin`. `bake.mjs` does this for the groups it bakes; this tool does it for the files
// already there, with no Blender.
//   --mode etc1s|uastc   (etc1s: see `ktx2.mjs`)
//   --only a,b           only these groups
//   --out dir            write the files and the manifest there, not beside the PNGs (to look at a mode before it is the bake's)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { runnerImport } from 'vite';
import { gameMaps } from './ktx2.mjs';
import { readManifest } from './manifest.mjs';

const { join } = path;

const args = process.argv.slice(2);
/**
 * The value after `--<n>`, or `d`.
 * @param {string} n
 * @param {string} d
 */
const flag = (n, d) => {
  const i = args.indexOf(`--${n}`);
  if (i === -1) {
    return d;
  }
  const v = args[i + 1];
  if (v === undefined) {
    throw new Error(`--${n} needs a value`);
  }
  return v;
};
const MODE = flag('mode', 'etc1s'),
  ONLY = flag('only', '').split(',').filter(Boolean);
const root = fileURLToPath(new URL('../..', import.meta.url)),
  src = join(root, 'public/bake/room'),
  out = flag('out', src);
/** @type {{ module: typeof import('./rgbm'); dependencies: string[] }} */
const { module: rgbm } = await runnerImport(join(root, 'tools/bake/rgbm.ts'), { configFile: false, logLevel: 'warn' });
/** @type {{ module: typeof import('./atlas'); dependencies: string[] }} */
const { module: atlasLib } = await runnerImport(join(root, 'tools/bake/atlas.ts'), {
  configFile: false,
  logLevel: 'warn',
  resolve: { alias: { '@': join(root, 'src') } },
});
/** @type {{ module: typeof import('./halve'); dependencies: string[] }} */
const {
  module: { halve },
} = await runnerImport(join(root, 'tools/bake/halve.ts'), { configFile: false, logLevel: 'warn' });
mkdirSync(out, { recursive: true });
const manifest = readManifest(join(src, 'manifest.json'));
// (the texels the receivers read, as `bake.mjs` finds them: its padding is 4)
const uvs = readFileSync(join(src, 'meshes.bin')),
  keep = atlasLib.chartTexels(new Uint16Array(uvs.buffer.slice(uvs.byteOffset, uvs.byteOffset + uvs.byteLength)), {
    width: manifest.width,
    height: manifest.height,
    grow: 2,
  });
let png = 0,
  webp = 0,
  ktx = 0;
for (const g of manifest.groups) {
  if (ONLY.length > 0 && !ONLY.includes(g.id)) {
    continue;
  }
  const bytes = readFileSync(join(src, g.file)),
    { width, height, rgba } = rgbm.unpng(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  const { ktx2: file, webp: exact } = await gameMaps(g.id, { bytes: rgba, width, height, mode: MODE }, { keep, halve });
  writeFileSync(join(out, `${g.id}.ktx2`), file);
  g.ktx2 = `${g.id}.ktx2`;
  writeFileSync(join(out, `${g.id}.webp`), exact);
  g.webp = `${g.id}.webp`;
  png += bytes.length;
  ktx += file.byteLength;
  webp += exact.length;
  console.log(
    `${g.id.padEnd(8)} ${width}x${height}  PNG ${(bytes.length / 1024).toFixed(0)} KB -> WebP ${(exact.length / 1024).toFixed(0)} KB, ${MODE} ${(file.byteLength / 1024).toFixed(0)} KB`,
  );
}
// and the receivers' UVs gzipped (`BakeManifest.uvs`)
const gz = gzipSync(uvs, { level: 9 });
writeFileSync(join(out, 'meshes.packed'), gz);
manifest.uvs = 'meshes.packed';
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log(
  `${(png / 1_048_576).toFixed(2)} MB -> WebP ${(webp / 1_048_576).toFixed(2)} MB, ${(ktx / 1_048_576).toFixed(2)} MB (${MODE}); meshes.packed ${(gz.length / 1024).toFixed(0)} KB`,
);
