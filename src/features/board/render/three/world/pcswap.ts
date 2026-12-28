// The focus goes to another PC (pcs.ts), in one frame: the machine in focus stands still from now on, as its last snapshot has it, and the other one
// comes alive and follows the new snapshot, with no part's motion. Nothing is built: each PC keeps its machine.
import { LOD_PACE } from '@/core/render/three/partlod';
import { setLayoutTier } from '../../layout/layout';
import { cheap } from './build';
import { dropComing, freePc, startPc } from './pcbuild';
import { park } from './pcpark';
import { takeSeat } from './far';
import { isFull, spotOf, stillOf } from './pcs';
import type * as pcsTypes from './pcs';
import { DESK_PC } from './places';
import { serverInView, shownPc } from './serverview';
import type { Core } from './world';

/** The machine's stand-ins from afar are made a little a frame: all in one frame held it for 140 ms. */
function atPace({ partLod }: pcsTypes.FullPc['m']): void {
  if (partLod) {
    partLod.pace = LOD_PACE;
  }
}

/** The PC `pc` is in focus from now on; the snapshot comes next (`rebuild`). */
function wake(c: Core, pc: pcsTypes.FullPc): void {
  const { held, live, stage } = c,
    { m, at } = pc;
  held.swapAt = performance.now();
  held.swapFrom = spotOf(held);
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
  const { pc } = b,
    old = stillOf(held, pc.id);
  if (old) {
    takeSeat(held, old.m, pc.m);
    freePc(c, old); // (its parts changed, or it stood with no machine: it was built again)
  }
  held.coming = null;
  pc.cameAt = performance.now();
  held.others = [...held.others.filter((x) => x !== old), pc];
  atPace(pc.m);
  stage.scene.add(pc.m.root);
  cheap(c, pc.m.root);
  stage.shadows.reset();
  stage.demand.ask();
}

/** The focus goes to the PC `to`, which stands beside. */
function swap(c: Core, to: pcsTypes.FullPc): void {
  const { held } = c,
    rest = held.others.filter((pc) => pc !== to),
    was = park(c);
  held.others = was ? [...rest, was] : rest;
  wake(c, to);
}

/** No game: the title's room has the desk's PC alone. */
function home(c: Core): void {
  const { held } = c;
  dropComing(c);
  if (held.focus === DESK_PC) {
    return;
  }
  const first = stillOf(held, DESK_PC);
  if (first && isFull(first)) {
    swap(c, first);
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
  const to = stillOf(held, id);
  if (to && isFull(to)) {
    swap(c, to);
    held.snap = s;
    return true;
  }
  startPc(c, id, s);
  return false;
}

/** Is a PC built and ready to stand? */
export const pcAsks = ({ held }: Core): boolean => held.coming?.state === 'built';
