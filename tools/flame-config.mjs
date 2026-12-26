// The flags of `tools/flame.mjs` (that file's header says what each one is). The page's own flags are in `bench3d-config.mjs`.
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const flag = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : (args[i + 1] ?? fallback);
};
const [first = ''] = args;

/** The folder to write to. */
export const FLAME_OUT = path.resolve(
  first === '' || first.startsWith('--') ? path.join(os.tmpdir(), 'pipeline-city-flame') : first,
);
export const FLAME_SCENES = flag('scene', 'room,board,cpu').split(',');
/** How long each scene is recorded (ms). */
export const FLAME_MS = Number(flag('ms', '5000'));
/** The game's frame limit. 0: none. */
export const FLAME_FPS = Number(flag('fps', '60'));
/** A gap between two frames over this many ms is a freeze. */
export const FLAME_OVER = Number(flag('over', '33'));
/** The screen's rate holds the frames, as for a player. */
export const FLAME_VSYNC = !args.includes('--no-vsync');
