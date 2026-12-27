// What a new board or a new case brings, built beside the machine that stands (`shellmove.ts`): the old one stays on the screen and lives on, and
// its way out starts when the new one is ready. Nothing in the room depends on the board, so a new board keeps the room; the desk and what stands
// on it follow the case (`layout/deskBind.ts`), so a new case brings a new room, with the same city, light bake and textures. Both are built a slice
// at a time (`shellmake.ts`), with the layout switched for each slice (`shellaside.ts`).
import type { Snapshot } from '@/worker/protocol';
import { ChipQueue } from '../chipqueue';
import { machineKey } from '../machine3d';
import { uncheap } from './build';
import { freeRoom } from './oldroom';
import { deskFocused } from './pcs';
import { Aside } from './shellaside';
import type * as shellasideTypes from './shellaside';
import { makeShell } from './shellmake';
import type { Core } from './world';

export { movesOf } from './shelllinks';

export type ShellBuild = shellasideTypes.ShellBuild;

/** Does the room change with the key? It is one for every board of a case. */
export const sameRoom = (a: string, b: string): boolean => a.slice(a.indexOf('|')) === b.slice(b.indexOf('|'));

/** Frees what a build that nobody needs has made. */
export function freeBuild(c: Core, { machine, room }: ShellBuild): void {
  if (machine) {
    uncheap(c, machine.root);
    machine.dispose();
  }
  if (room) {
    freeRoom(c, room);
  }
}

/** The build on its way goes, if there is one (`held.build`): the swap is off, or another one takes its place. */
export function dropBuild(c: Core): void {
  const b = c.held.build;
  c.held.build = null;
  if (!b) {
    return;
  }
  const was = b.state;
  b.state = 'dropped';
  // (one that still builds is freed at its next slice)
  if (was !== 'builds') {
    freeBuild(c, b);
  }
}

/** The build ends, whatever way: the layout is the shown machine's again. One that fails shows the change at once (`shellLeaves`). */
async function run(c: Core, aside: Aside): Promise<void> {
  const { b } = aside;
  try {
    await makeShell(c, aside);
  } catch (error) {
    if (!aside.off) {
      b.state = 'failed';
      // oxlint-disable-next-line eslint/no-console -- the swap then shows at once, without its motion: nothing else tells why
      console.warn('a swap was not built beside the old machine:', error);
    }
  }
  if (aside.off) {
    freeBuild(c, b);
  }
  aside.back();
  c.stage.demand.ask();
}

/** Starts the build for the snapshot `s`, whose room key is `key`; the same build goes on. Another one on its way is dropped: the last change wins. */
export function buildAside(c: Core, s: Snapshot, key: string): ShellBuild {
  const { held } = c,
    mk = machineKey(s),
    whole = !sameRoom(key, held.at?.key ?? '');
  if (held.build?.key === key && held.build.mk === mk) {
    return held.build;
  }
  dropBuild(c);
  const b: ShellBuild = {
    key,
    mk,
    whole,
    newRoom: whole && deskFocused(held),
    chips: new ChipQueue(),
    room: null,
    machine: null,
    programs: [],
    state: 'builds',
  };
  held.build = b;
  void run(c, new Aside(c, b, s));
  return b;
}

/** Is the build ready to take the old one's place, or failed? The frame then asks for the swap (`movesStep`). */
export const buildReady = (b: ShellBuild | null): boolean => b?.state === 'built' || b?.state === 'failed';
