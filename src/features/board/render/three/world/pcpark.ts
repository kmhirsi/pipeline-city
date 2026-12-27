// The PC in focus comes to stand still (pcswap.ts): its motions and its builds end, and it shows its last snapshot from then on.
import { Machine3D, machineKey } from '../machine3d';
import { dropAhead } from './ahead';
import { cheap, uncheap } from './build';
import { finish } from './partplay';
import { lampsTo } from './pclamps';
import type * as pcsTypes from './pcs';
import { placeOf } from './places';
import { dropBuild } from './shellbuild';
import type { Core } from './world';

/** Every motion and every build of the machine in focus ends now. */
function settle(c: Core, m: Machine3D): void {
  const { held } = c;
  dropBuild(c);
  dropAhead(c);
  held.starting = null;
  held.shell = null;
  if (held.next) {
    uncheap(c, held.next.m.root);
    held.next.m.dispose();
    held.next = null;
  }
  held.moves.reel?.(m).stop();
  held.moves.next = null;
  finish(held.moves);
  held.moves.outKey = '';
}

/** The machine in focus as its last snapshot `s` has it: patched, or built again when the focus left in the middle of a new board or case. */
function last(c: Core, m: Machine3D, s: pcsTypes.StillPc['s']): Machine3D {
  const { held, stage, live } = c,
    geo = held.room?.geo;
  if (!geo || machineKey(s) === held.machKey || m.patch(s, geo)) {
    if (geo) {
      m.syncCables(s, geo);
    }
    return m;
  }
  const fresh = new Machine3D(s, geo, { q: stage.bakes, chips: live.chips, bench: placeOf(held.focus) });
  uncheap(c, m.root);
  stage.scene.remove(m.root);
  m.dispose();
  stage.scene.add(fresh.root);
  if (held.lamps === m) {
    lampsTo(held, fresh);
  }
  cheap(c, fresh.root);
  return fresh;
}

/** The machine in focus stands still from now on: what `held.other` keeps of it. */
export function park(c: Core): pcsTypes.StillPc | null {
  const { held, live } = c,
    { machine, snap: s, at } = held;
  if (!machine || !s || !at) {
    return null;
  }
  settle(c, machine);
  const m = last(c, machine, s);
  held.cheaps.get(m.root)?.sync();
  m.setOpen(false);
  m.closeDoor();
  m.holdDetail([]);
  m.quiet = true;
  live.chips.rest();
  return { id: held.focus, m, s, key: machineKey(s), at, chips: live.chips };
}
