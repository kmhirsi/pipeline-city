// The next patch of the shown machine, made ahead a little each frame (`Machine3D.prepare`): while the parts that go play their way out, or, for a part
// that only comes, in the few frames before it stands in the machine. Its programs start to link too. The machine then follows the snapshot
// (`follow.ts`) in a frame that builds nothing.
import type { Machine3D } from '../machine3d';
import { linkAhead } from './links';
import type * as buildTypes from './build';
import type { Core } from './world';

type Snap = NonNullable<ReturnType<typeof buildTypes.current>>;

export interface Ahead {
  /** The key (`machineKey`) of the change, and the machine it is made for. */
  key: string;
  m: Machine3D;
  run: Generator<void> | null;
  /** The machine waits for it to follow the snapshot. */
  asked: boolean;
  /** It is made: the machine follows in the next frame, not in the one that ended it. */
  ripe: boolean;
}

/** What it takes of a frame (ms): with parts that move, and with none. */
const BESIDE = 4,
  ALONE = 8;

function* steps({ held, stage }: Core, m: Machine3D, build: Generator<void>): Generator<void> {
  yield* build;
  yield;
  // (Low draws cheaper materials, made once the parts stand: the ones here are not what it draws)
  if (held.cheaps.size === 0) {
    yield* linkAhead(stage, m.prepared);
  }
}

/** The change to `key` is made ahead from now on. Nothing for one that no patch makes (`Machine3D.patch`). */
export function startAhead(c: Core, m: Machine3D, { key, s }: { key: string; s: Snap }): Ahead {
  const { held } = c,
    had = held.ahead;
  if (had?.key === key && had.m === m) {
    return had;
  }
  dropAhead(c);
  const build = held.room ? m.prepare(s, held.room.geo) : null,
    next: Ahead = { key, m, run: build && steps(c, m, build), asked: false, ripe: false };
  held.ahead = next;
  return next;
}

/** The change does not come, or it is made. */
export function dropAhead({ held }: Core): void {
  held.ahead?.run?.return(null);
  held.ahead?.m.unprepare();
  held.ahead = null;
}

/** Is all of it made? If not, the frame asks for the machine once it is (`stepAhead`). */
export function aheadMade(a: Ahead): boolean {
  a.asked = a.run !== null;
  return !a.asked;
}

/** One frame of it. True, once: it is made, and the machine waits for it. */
export function stepAhead(c: Core, moves: boolean): boolean {
  const { ahead: a, machine } = c.held;
  if (a?.ripe === true) {
    a.ripe = false;
    a.run = null;
    return a.asked;
  }
  if (!a?.run) {
    return false;
  }
  if (a.m !== machine) {
    dropAhead(c); // (another machine took its place)
    return a.asked;
  }
  const end = performance.now() + (moves ? BESIDE : ALONE);
  do {
    if (a.run.next().done === true) {
      a.ripe = true;
      return false;
    }
  } while (performance.now() < end);
  return false;
}
