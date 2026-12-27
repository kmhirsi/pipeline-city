// A game that starts or a save that loads (docs/render/load.md "A game starts"): its room and its machine are built a slice at a time beside what stands,
// as a new case's are (`shellmake.ts`), behind the page's card. The first snapshot shows only then (`app/firstSnapshot.ts`), and they take their place at once.
import type { Snapshot } from '@/worker/protocol';
import { ChipQueue } from '../chipqueue';
import { machineKey } from '../machine3d';
import { roomAt } from './build';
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

/** Builds the world for the game's first snapshot `s`, of the PC `inView`; null: for the title, as the player leaves the game. One that fails, or that is not the desk's, is built when the game shows. */
export async function prepareGame(c: Core, s: Snapshot | null, inView: number): Promise<void> {
  const { held } = c;
  dropGame(c);
  if (!held.machine || !held.warmed || inView !== DESK_PC) {
    return;
  }
  const { key } = roomAt(s),
    whole = !sameRoom(key, held.roomKey),
    b: ShellBuild = {
      key,
      mk: machineKey(s),
      whole,
      newRoom: whole,
      chips: new ChipQueue(),
      room: null,
      machine: null,
      programs: [],
      state: 'builds',
    },
    aside = new Aside(c, b, s);
  held.game = b;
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
