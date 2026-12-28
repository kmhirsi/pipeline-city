// What the stills of the main menu are taken from (`tools/menu-stills.mjs`), as a hash: the camera and the hour, and the room's light bake. A test holds the
// stills to it (`tools/menu-stills.test.ts`), so a new bake never stands behind an old picture.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

/** The rooms a still is taken of: a new game's, and a game's with the case of each tier on its desk. index.html picks one by the save. */
export const ROOMS = ['new', 'case0', 'case1', 'case2', 'case3'];
/** The shapes of the window (`app/menu/shot.ts`, `SHOTS`), and the stills' size: index.html gives the picture the same proportions. */
export const SHAPES = { wide: { w: 2592, h: 1080 }, tall: { w: 1040, h: 1300 } };
/** Both layers of a still: index.html lights the dark room with pieces of the lit one. */
export const LIGHTS = ['dark', 'lit'];

/** The files of all stills. */
export const STILLS = ROOMS.flatMap((room) =>
  Object.keys(SHAPES).flatMap((shape) => LIGHTS.map((light) => `${room}-${shape}-${light}.webp`)),
);

const SHOT = 'src/app/menu/shot.ts',
  BAKE = 'public/bake/room';

/**
 * The first hex digits of the hash of `data`.
 * @param {Uint8Array | string} data
 */
export const hashOf = (data) => createHash('sha1').update(data).digest('hex').slice(0, 12);

/**
 * A source file without its comments, its spaces and its `export` words: a new comment does not make a new picture.
 * @param {string} text
 */
const bare = (text) => text.replaceAll(/\/\*[\s\S]*?\*\/|\/\/.*|\bexport\b|\s+/gu, '');

/**
 * A file of the bake as the hash takes it: the manifest without the names of the WebPs, which hold the same bytes as the PNGs.
 * @param {string} dir
 * @param {string} f
 */
function lightOf(dir, f) {
  const file = readFileSync(path.join(dir, f));
  return f === 'manifest.json' ? file.toString('utf8').replaceAll(/,\s*"webp": "[^"]*"/gu, '') : file;
}

/**
 * The hash of what the stills are taken from.
 * @param {string} root the repo's folder
 */
export function sourceHash(root) {
  const dir = path.join(root, BAKE),
    files = readdirSync(dir)
      .filter((f) => !f.endsWith('.webp'))
      .toSorted(),
    shot = readFileSync(path.join(root, SHOT), 'utf8');
  const parts = [hashOf(bare(shot)), ...files.map((f) => `${f}:${hashOf(lightOf(dir, f))}`)];
  return hashOf(parts.join('\n'));
}
