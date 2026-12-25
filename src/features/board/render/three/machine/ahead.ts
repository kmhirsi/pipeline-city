/* oxlint-disable import/max-dependencies -- it runs the steps of a build and of a patch, each in its own module */
// What the next patch builds, made before it a slice at a time (`Machine3D.prepare`), while the machine stands as it is: the parts that come, each
// merged alone, and the cables that change, settled and skinned. The patch (`patch.ts`) then takes them, so the frame that changes the machine builds
// nothing. It works on a copy of the machine's lists (`nextOf`, next.ts): nothing of the machine that shows is touched.
import { Group } from 'three';
import { lowDetail } from '@/core/render/three/detail';
import { mergeSiblingsSteps } from '@/core/render/three/merge';
import { shareMaterials } from '@/core/render/three/sharing';
import { buildPart, cardAhead } from '../parts';
import { cableSteps } from './aheadcables';
import { cablesStay } from './cables';
import { diffOf } from './diff';
import { keyOf, markSpin } from './keys';
import { partContext, relist } from './list';
import { nextOf } from './next';
import { endsLoop } from './patch-loop';
import { solidsOf, stash } from './ready';
import type { DeviceSnap, MachineParts, PartContext, RoomGeo, Snapshot } from './types';

/** One part that comes, built and merged alone as the patch would do it, into `next` and in the machine's stash. */
function* partSteps(
  m: MachineParts,
  next: MachineParts,
  { d, ctx }: { d: DeviceSnap; ctx: PartContext },
): Generator<void> {
  const b = buildPart(d, yield* cardAhead(d, ctx));
  yield;
  for (const s of b.spins) {
    markSpin(s);
  }
  // (it stands where it will: the machine's own place)
  const holder = new Group();
  holder.applyMatrix4(m.root.matrixWorld);
  // (one at a time: a part may have no body, and `add()` of nothing is an error)
  for (const r of b.roots) {
    holder.add(r);
  }
  const solids = solidsOf(b);
  const o = { skip: b.keep, apart: [...b.fades, ...b.apart] };
  yield* mergeSiblingsSteps(holder, { ...o, pbr: true });
  yield;
  shareMaterials(holder, { ...o, across: lowDetail() });
  holder.remove(...b.roots);
  stash(m, d, { build: b, solids });
  next.parts.set(keyOf(d), b);
  for (const [ob, box] of solids) {
    next.solids.set(ob, box);
  }
  yield;
}

/**
 * What the patch to the snapshot `s` builds, a slice at a time. Nothing for a change it is not made for: the lens that splits the parts is on, or
 * the liquid loop hangs again (its hoses go round the new parts).
 */
export function* prepareSteps(m: MachineParts, s: Snapshot, geo: RoomGeo): Generator<void> {
  if (m.powerOn || !m.merged) {
    return;
  }
  const { gone, came } = diffOf(m, s),
    both = [...gone, ...came],
    next = nextOf(m, s);
  for (const d of gone) {
    next.parts.delete(keyOf(d));
  }
  if (both.some((d) => endsLoop(d))) {
    return;
  }
  const ctx = partContext(next);
  for (const d of came) {
    yield* partSteps(m, next, { d, ctx });
  }
  relist(next);
  if (!cablesStay(next, both)) {
    yield* cableSteps(m, next, { s, geo });
  }
}
