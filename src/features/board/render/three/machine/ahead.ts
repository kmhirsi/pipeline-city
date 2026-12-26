/* oxlint-disable import/max-dependencies -- it runs the steps of a build and of a patch, each in its own module */
// What the next patch builds, made before it a slice at a time (`Machine3D.prepare`), while the machine stands as it is: the parts that come, each
// merged alone, and the cables that change, settled and skinned. The patch (`patch.ts`) then takes them, so the frame that changes the machine builds
// nothing. It works on a copy of the machine's lists (`nextOf`, next.ts): nothing of the machine that shows is touched.
import { cableSteps } from './aheadcables';
import { cablesStay } from './cables';
import { diffOf } from './diff';
import { settleHoses } from './hoses';
import { keyOf } from './keys';
import { partContext, relist } from './list';
import { mergedPart } from './merged-part';
import { nextOf } from './next';
import { endsLoop } from './patch-loop';
import { stash } from './ready';
import { radiatorIn } from './start';
import type { DeviceSnap, MachineParts, PartContext, RoomGeo, Snapshot } from './types';

/** One part that comes, built and merged alone as the patch would do it, into `next` and in the machine's stash. */
function* partSteps(
  m: MachineParts,
  next: MachineParts,
  { d, ctx }: { d: DeviceSnap; ctx: PartContext },
): Generator<void> {
  const { build, solids, holder } = yield* mergedPart(d, ctx, m.root.matrixWorld);
  holder.remove(...build.roots);
  stash(m, d, { build, solids });
  next.parts.set(keyOf(d), build);
  for (const [ob, box] of solids) {
    next.solids.set(ob, box);
  }
  yield;
}

/** What the patch to the snapshot `s` builds, a slice at a time. Nothing while the lens that splits the parts is on. */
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
  const loop = both.some((d) => endsLoop(d));
  if (loop) {
    next.rad = radiatorIn(s.devices);
  }
  const ctx = partContext(next);
  for (const d of came) {
    yield* partSteps(m, next, { d, ctx });
  }
  relist(next);
  if (loop) {
    yield* settleHoses(next);
  }
  if (!cablesStay(next, both)) {
    yield* cableSteps(m, next, { s, geo });
  }
}
