/* oxlint-disable import/max-dependencies -- it asks each system what is to be built */
// The room and the machine built again from the snapshot (board3d.ts `rebuild`): a new room when its tiers change; when the machine's key does,
// the machine follows (`follow.ts`: a patch or a new machine, with the parts' motions), else only the cables that moved hang again. A new board or
// case is built beside the old one, plays its way out before the change and its way in after it (`shellmove.ts`, `shellbuild.ts`).
import { standIn } from '@/app/firstSnapshot';
import { fitting } from '@/app/interaction';
import { machineKey } from '../machine3d';
import { current, emptied, roomAt } from './build';
import { followMachine, keepMachine, partsMove, stepParts } from './follow';
import { firstPicture, gameReady, gameWaits } from './gamewait';
import { freeReplaced, madeFor } from './oldroom';
import { followBeside, nextBeside, pcAway } from './pcask';
import { moveFocused } from './pcmove';
import { spotOf } from './pcs';
import { followFocus, pcAsks } from './pcswap';
import { roomFor, tell } from './roomswap';
import type * as roomswapTypes from './roomswap';
import { facesRack } from './rackids';
import { shellArrives, shellAsks, shellLeaves, shellPlays, shellShut } from './shellmove';
import type { Core } from './world';

export { shellShut } from './shellmove';

type Made = roomswapTypes.Made;

/** The cables and keys a rebuild added or removed: a root in `cheaps` takes them in its sync (`cheap` skips it). */
function syncCheaps({ held }: Core, room: ReturnType<typeof roomFor>): void {
  for (const r of [room.root, held.machine?.root, held.next?.m.root]) {
    if (r) {
      held.cheaps.get(r)?.sync();
    }
  }
}

/**
 * `roomOnly`: the boot builds the room, lets the page take a turn, then calls again for the machine. `made`: the room the boot built a step
 * at a time (`Room3D.make`), and the key it was built for: it stands in for the new room unless the snapshot has moved on meanwhile.
 */
export function rebuild(c: Core, roomOnly = false, made: Made | null = null): void {
  const { held } = c;
  if (pcAway(c) || gameWaits(c, current(c)) || !followFocus(c)) {
    return; // (the PC in focus does not stand yet: the room lives on as it is)
  }
  const s = current(c),
    at = roomAt(s),
    kept = madeFor(made, at.key);
  // (a new board or case: the old one leaves once the new one is built beside it, and the new one then comes in)
  const game = gameReady(c, s, at.key),
    shell = game ? null : shellLeaves(c, s, at.key);
  held.inGame = s !== null;
  if (shell === 'wait') {
    tell(c, s, held.room); // (the old machine lives on meanwhile)
    return;
  }
  const room = roomFor(c, at, { made: kept, build: game ?? shell?.build ?? null });
  if (game) {
    firstPicture(c, game);
  }
  if (roomOnly) {
    return;
  }
  const mk = machineKey(s);
  if (mk !== held.machKey || !held.machine) {
    followMachine(c, { s, room }, mk);
  } else if (s) {
    keepMachine(c, s, room);
  } // a plug in or out: only its cable hangs again
  if (shell) {
    shellArrives(c, shell);
  }
  moveFocused(c);
  held.fresh = false;
  tell(c, s, room);
  followBeside(c);
  syncCheaps(c, room);
  c.stage.demand.ask(); // (a save loaded, a part fitted, a plug in or out)
}

/** The page loads: the room and the case of the saved game `s` are built first (null: no save, the title's own), and its PC once the menu stands (`gameload.ts`). */
export const bareComes = ({ held }: Core, s: ReturnType<typeof current>): void => {
  held.bare = s && emptied(s);
};
/** They stand, and the game that they are of has not shown yet. */
export const bareStands = ({ held }: Core): void => {
  standIn.value = held.bare !== null;
  held.bare = null;
  held.inGame = false;
};

/**
 * One frame of the parts that go in and come out (`partplay.ts`): once the ones on their way out are out, or a new board or case is ready, the
 * machine follows the snapshot. True: a part moves now, or waits its turn to.
 */
export function movesStep(c: Core, dt: number): boolean {
  freeReplaced(c);
  if (stepParts(c, dt) || shellAsks(c) || pcAsks(c)) {
    rebuild(c);
  }
  nextBeside(c);
  // (a case lifts with its side panel shut; open, the panel would stand before the full rack)
  c.held.machine?.holdShut(shellShut(c) || (spotOf(c.held).turn === 0 && facesRack(c)));
  // (the PC's tag says that a new board or case is made ready and moves in)
  fitting.value = c.held.build !== null || shellPlays(c);
  return partsMove(c);
}
