// The focus goes to the other PC (pcs.ts), in one frame: the machine in focus stands still from now on, as its last snapshot has it, and the other one
// comes alive and follows the new snapshot, with no part's motion. Nothing is built: each PC keeps its machine.
import { LOD_PACE } from '@/core/render/three/partlod';
import { setLayoutTier } from '../../layout/layout';
import { cheap } from './build';
import { dropComing, freePc, startPc } from './pcbuild';
import { park } from './pcpark';
import { spotOf } from './pcs';
import type * as pcsTypes from './pcs';
import { DESK_PC } from './places';
import { serverInView, shownPc } from './serverview';
import type { Core } from './world';

/** The machine's stand-ins from afar are made a little a frame: all in one frame held it for 140 ms. */
function atPace({ partLod }: pcsTypes.StillPc['m']): void {
  if (partLod) {
    partLod.pace = LOD_PACE;
  }
}

/** The PC `pc` is in focus from now on; the snapshot comes next (`rebuild`). */
function wake(c: Core, pc: pcsTypes.StillPc): void {
  const { held, live, stage } = c,
    { m, at } = pc;
  held.swapAt = performance.now();
  held.swapFrom = spotOf(held).clone();
  held.focus = pc.id;
  held.machine = m;
  held.machKey = pc.key;
  held.at = at;
  m.quiet = false;
  atPace(m);
  live.chips = pc.chips;
  live.fx.clear();
  setLayoutTier(at.tier, at.caseTier);
  held.fresh = true;
  stage.demand.ask();
}

/** The PC built beside stands in the room from now on. */
function standBeside(c: Core): void {
  const { held, stage } = c,
    b = held.coming;
  if (b?.state !== 'built' || !b.pc) {
    return;
  }
  if (held.other) {
    freePc(c, held.other); // (the room has a place for two)
  }
  held.coming = null;
  held.other = b.pc;
  atPace(b.pc.m);
  stage.scene.add(b.pc.m.root);
  cheap(c, b.pc.m.root);
  stage.shadows.reset();
  stage.demand.ask();
}

/** The focus goes to the PC that stands beside. */
function swap(c: Core): void {
  const { held } = c,
    to = held.other;
  if (to) {
    held.other = park(c);
    wake(c, to);
  }
}

/** No game: the title's room has the desk's PC alone. */
function home(c: Core): void {
  const { held } = c;
  dropComing(c);
  if (held.focus === DESK_PC) {
    return;
  }
  if (held.other?.id === DESK_PC) {
    swap(c);
  } else {
    held.focus = DESK_PC;
    held.machKey = '';
  }
}

/**
 * The PC in focus is the one the snapshot is of. False: that one does not stand yet, and the room lives on as it is until it is built (the frame asks
 * again then: `pcAsks`).
 */
export function followFocus(c: Core): boolean {
  const { held } = c,
    { id, s } = shownPc(held);
  if (!serverInView()) {
    held.aside = null;
  }
  if (!s) {
    home(c);
    held.snap = null;
    return true;
  }
  standBeside(c);
  if (id === held.focus) {
    held.snap = s;
    return true;
  }
  if (held.other?.id === id) {
    swap(c);
    held.snap = s;
    return true;
  }
  startPc(c, id, s);
  return false;
}

/** Is a PC built and ready to stand? */
export const pcAsks = ({ held }: Core): boolean => held.coming?.state === 'built';
