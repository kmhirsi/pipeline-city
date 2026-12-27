// A game that starts or a save that loads (docs/render/load.md "A game starts"): its room and its machine are built a slice at a time beside what stands,
// as a new case's are (`shellmake.ts`), behind the page's card. The first snapshot shows only then (`app/firstSnapshot.ts`), and they take their place at once.
import type { Snapshot } from '@/worker/protocol';
import { ChipQueue } from '../chipqueue';
import { machineKey } from '../machine3d';
import { roomAt } from './build';
import { freeRoom } from './oldroom';
import { DESK_PC } from './places';
import { Aside } from './shellaside';
import type * as shellasideTypes from './shellaside';
import { freeBuild, sameRoom } from './shellbuild';
import { makeShell } from './shellmake';
import type { Core } from './world';

type ShellBuild = shellasideTypes.ShellBuild;

/** What was built for a game that does not come goes. One that still builds is freed at its next slice. */
export function dropGame(c: Core): void {
  const b = c.held.game;
  c.held.game = null;
  if (!b) {
    return;
  }
  const was = b.state;
  b.state = 'dropped';
  if (was !== 'builds') {
    freeBuild(c, b);
  }
}

/** The end of the last build that started. */
let ended = Promise.resolve();

/** What was built before, when its room is the one that `key` asks for: the build that comes takes the room. */
function sameBefore({ held }: Core, key: string): ShellBuild | null {
  const b = held.game;
  return b !== null && b.whole && sameRoom(key, b.key) ? b : null;
}

/** The room of `b` once it stands. Null: `b` has failed, or it went meanwhile. */
async function roomOf(c: Core, b: ShellBuild): Promise<ShellBuild['room']> {
  if (b.state === 'builds') {
    await ended;
  }
  if (b.state !== 'built' || c.held.game !== b) {
    return null;
  }
  const { room } = b;
  b.room = null;
  return room;
}

/** A build for `s`, in the new room `room` when one stands ready. */
function newBuild({ held }: Core, s: Snapshot | null, room: ShellBuild['room']): ShellBuild {
  const { key } = roomAt(s),
    whole = !sameRoom(key, held.roomKey);
  return {
    key,
    mk: machineKey(s),
    whole,
    newRoom: whole && !room,
    chips: new ChipQueue(),
    room,
    machine: null,
    programs: [],
    state: 'builds',
  };
}

async function run(c: Core, aside: Aside): Promise<void> {
  const { b } = aside;
  try {
    await makeShell(c, aside, false);
  } catch (error) {
    if (!aside.off) {
      b.state = 'failed';
      // oxlint-disable-next-line eslint/no-console -- the world is then built in one go, as the game shows: nothing else tells why
      console.warn('a game was not built beside the title:', error);
    }
  }
  if (aside.off) {
    freeBuild(c, b);
  }
  aside.back();
}

/**
 * Builds the world for the game's first snapshot `s`, of the PC `inView`; null: the room of a new game, while the player chooses its kind (its machine comes
 * with the game). It resolves in any case. One that fails, or that is not the desk's, is built when the game shows.
 */
export async function prepareGame(c: Core, s: Snapshot | null, inView: number): Promise<void> {
  const { held } = c;
  if (!s && sameRoom(roomAt(s).key, held.roomKey)) {
    return; // (the room of a new game stands already)
  }
  const before = sameBefore(c, roomAt(s).key),
    room = before ? await roomOf(c, before) : null;
  dropGame(c);
  if (!held.machine || !held.warmed || inView !== DESK_PC) {
    if (room) {
      freeRoom(c, room);
    }
    return;
  }
  held.game = newBuild(c, s, room);
  ended = run(c, new Aside(c, held.game, s));
  await ended;
}
