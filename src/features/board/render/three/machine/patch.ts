/* oxlint-disable import/max-dependencies -- the patch runs every step of a change, each in its own module */
// The machine's patch (machine3d.ts): bring it in line with a snapshot that differs from it by whole parts, with no new build.
import { PSU_COVER } from '../basement3d';
import { cablesAfter, noBoard } from './cables';
import { PATCH_MAX } from './consts';
import { keyOf } from './keys';
import type { MachineParts, RoomGeo, Snapshot } from './types';
import { diffOf, dropGone } from './diff';
import type * as diffTypes from './diff';
import { prepareSteps } from './ahead';
import { dropAhead } from './keep';
import { dropReady } from './ready';
import { mergeAdded, addCame } from './came';
import { refreshFanPicks } from './patch-fans';
import { dropHoses, endsLoop, hangHoses } from './patch-loop';
import { radiatorIn } from './start';

/** A fan, or a host of fans, came or went: their free spots change. */
const FAN_SPOTS: ReadonlySet<string> = new Set(['fan', 'cooler', 'vrm-sink', 'ram-sink']);

/** The shroud's cover at its seat, shown, as a build stands it: a supply's way out leaves it off (`outPhase`). It is built at the machine's origin. */
function seatCover(m: MachineParts): void {
  const cover = m.root.getObjectByName(PSU_COVER);
  if (cover) {
    cover.position.set(0, 0, 0);
    cover.rotation.set(0, 0, 0);
    cover.visible = true;
  }
}

/** The parts a patch to `s` changes, or null: the change is more than a patch makes. */
function patchOf(m: MachineParts, s: Snapshot): diffTypes.Diff | null {
  if (noBoard(m) || m.tiers !== `${s.boardTier}|${s.caseTier}`) {
    return null;
  }
  const diff = diffOf(m, s),
    n = diff.gone.length + diff.came.length;
  return n > PATCH_MAX || diff.gone.some((d) => !m.parts.has(keyOf(d))) ? null : diff;
}

/** `Machine3D.prepare`. */
export function prepare(m: MachineParts, s: Snapshot, geo: RoomGeo): Generator<void> | null {
  dropPrepared(m);
  return patchOf(m, s) ? prepareSteps(m, s, geo) : null;
}

/** What was built ahead for a patch that does not come goes. */
export function dropPrepared(m: MachineParts): void {
  dropReady(m);
  dropAhead(m);
}

/**
 * Bring the machine in line with a snapshot that differs from it by whole parts (Build my PC and the game: a fit or a removal builds no new
 * machine). A part that goes is taken out (`bury`) and its entries leave the shared lists; a part that comes is built alone and merged alone, as
 * the build does it; the sockets they take or free change their look; the hoses of a liquid loop hang again with a pump or a radiator, and the
 * cables with a part that touches one.
 * False, with nothing changed, when the change is more than that (a new board or case, another PC loaded): the caller builds the machine again.
 */
export function patch(m: MachineParts, s: Snapshot, geo: RoomGeo): boolean {
  const diff = patchOf(m, s);
  if (!diff) {
    return false;
  }
  const both = [...diff.gone, ...diff.came],
    loop = both.some((d) => endsLoop(d));
  if (loop) {
    dropHoses(m);
    m.rad = radiatorIn(s.devices);
  }
  const went = dropGone(m, diff);
  // (the game's live dies: the faces of the parts that went go with them, the parts that come bring their own)
  m.chips?.patchScene(s, went);
  const added = addCame(m, s, diff);
  if (loop) {
    hangHoses(m, added);
  }
  if (both.some((d) => FAN_SPOTS.has(d.kind))) {
    refreshFanPicks(m, s);
  }
  if (both.some((d) => d.kind === 'psu')) {
    seatCover(m);
  }
  mergeAdded(m, added);
  cablesAfter(m, { s, geo }, both);
  dropPrepared(m);
  return true;
}
