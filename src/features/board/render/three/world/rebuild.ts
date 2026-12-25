// The room and the machine built again from the snapshot (board3d.ts `rebuild`): a new room when its tiers change; when the machine's key does,
// the machine follows (`follow.ts`: a patch or a new machine, with the parts' motions), else only the cables that moved hang again. A new board or
// case is built beside the old one, plays its way out before the change and its way in after it (`shellmove.ts`, `shellbuild.ts`).
import { fitting } from '@/app/interaction';
import type { Room3D } from '@/features/room/render/three/room3d';
import type { Snapshot } from '@/worker/protocol';
import { machineKey } from '../machine3d';
import { current, roomAt } from './build';
import { followMachine, keepMachine, partsMove, stepParts } from './follow';
import { freeReplaced, madeFor } from './oldroom';
import { newRoom, takeBuild } from './roomswap';
import type * as roomswapTypes from './roomswap';
import { shellArrives, shellAsks, shellLeaves, shellPlays, shellShut } from './shellmove';
import type * as shellmoveTypes from './shellmove';
import type { Core } from './world';

export { shellShut } from './shellmove';

type Made = roomswapTypes.Made;

/** The cables and keys a rebuild added or removed: a root in `cheaps` takes them in its sync (`cheap` skips it). */
function syncCheaps({ held }: Core, room: Room3D): void {
  for (const r of [room.root, held.machine?.root, held.next?.m.root]) {
    if (r) {
      held.cheaps.get(r)?.sync();
    }
  }
}

/** What the snapshot tells the room and the dies, whatever stands. */
function tell(c: Core, s: Snapshot | null, room: Room3D | null): void {
  c.live.chips.update(s);
  room?.setKeys(s?.tray ?? [], s?.plugged ?? null);
}

/** The room for the tiers `at`: the one that stands, the one built beside it (`shell`), or one built now. */
function roomFor(
  c: Core,
  at: ReturnType<typeof roomAt>,
  from: { made: Made | null; shell: shellmoveTypes.Shell },
): Room3D {
  const { held } = c;
  if (from.shell?.build) {
    takeBuild(c, from.shell.build, at);
  }
  return at.key === held.roomKey && held.room ? held.room : newRoom(c, at, from.made);
}

/**
 * `roomOnly`: the boot builds the room, lets the page take a turn, then calls again for the machine. `made`: the room the boot built a step
 * at a time (`Room3D.make`), and the key it was built for: it stands in for the new room unless the snapshot has moved on meanwhile.
 */
export function rebuild(c: Core, roomOnly = false, made: Made | null = null): void {
  const { held } = c;
  const s = current(c),
    at = roomAt(s),
    kept = madeFor(made, at.key);
  // (a new board or case: the old one leaves once the new one is built beside it, and the new one then comes in)
  const shell = shellLeaves(c, s, at.key);
  held.inGame = s !== null;
  if (shell === 'wait') {
    tell(c, s, held.room); // (the old machine lives on meanwhile)
    return;
  }
  const room = roomFor(c, at, { made: kept, shell });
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
  tell(c, s, room);
  syncCheaps(c, room);
  c.stage.demand.ask(); // (a save loaded, a part fitted, a plug in or out)
}

/**
 * One frame of the parts that go in and come out (`partplay.ts`): once the ones on their way out are out, or a new board or case is ready, the
 * machine follows the snapshot. True: a part moves now, or waits its turn to.
 */
export function movesStep(c: Core, dt: number): boolean {
  freeReplaced(c);
  if (stepParts(c, dt) || shellAsks(c)) {
    rebuild(c);
  }
  // (a case lifts with its side panel shut)
  c.held.machine?.holdShut(shellShut(c));
  // (the PC's tag says that a new board or case is made ready and moves in)
  fitting.value = c.held.build !== null || shellPlays(c);
  return partsMove(c);
}
