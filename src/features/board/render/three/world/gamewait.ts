// The world between two games (rebuild.ts): what stands while a game is on its way, and what was built for it (`gameload.ts`) once it is there.
import { behindMenu, starting } from '@/app/store';
import type { Snapshot } from '@/worker/protocol';
import { dropGame } from './gameload';
import { followBeside } from './pcask';
import { followFocus } from './pcswap';
import { dropBuild } from './shellbuild';
import type * as shellbuildTypes from './shellbuild';
import type { Core } from './world';

type ShellBuild = shellbuildTypes.ShellBuild;

/**
 * A game is on its way and its first snapshot has not come: the world of the title, or of the game before it, stands until then. The game before is
 * over all the same: its PC beside goes, and so does what was built for it. True: nothing is built now.
 */
export function gameWaits(c: Core, s: Snapshot | null): boolean {
  if (s || !(starting.peek() || behindMenu.peek()) || !c.held.machine) {
    return false;
  }
  followFocus(c);
  dropBuild(c);
  c.held.inGame = false;
  followBeside(c);
  return true;
}

/** What stands ready for `s`, the first snapshot of a game (null: the title after one), whose room key is `key`. Null: nothing does, and it is built now. */
export function gameReady(c: Core, s: Snapshot | null, key: string): ShellBuild | null {
  const b = c.held.game;
  if (s && c.held.inGame) {
    return null; // (the game goes on while the title is built)
  }
  if (b?.state === 'built' && b.key === key && b.machine) {
    c.held.game = null;
    dropBuild(c); // (a new case on its way, as the player left)
    return b;
  }
  dropGame(c);
  return null;
}

/** The game's picture is a new one: its programs link before it is drawn, and the room's light settles again (as a room built now, `newRoom`). */
export function firstPicture({ held }: Core, { room }: ShellBuild): void {
  if (!room) {
    return; // (a new machine alone: all it draws by has linked)
  }
  held.bounces = 3;
  held.probed = false;
  held.warmed = false;
}
