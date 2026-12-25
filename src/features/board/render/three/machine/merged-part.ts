// One part built and merged alone, a slice at a time, off the machine: for the next patch (`ahead.ts`), or for its programs (`world/part-kit.ts`).
import { Group } from 'three';
import type * as threeTypes from 'three';
import { lowDetail } from '@/core/render/three/detail';
import { mergeSiblingsSteps } from '@/core/render/three/merge';
import { shareMaterials } from '@/core/render/three/sharing';
import { buildPart, cardAhead } from '../parts';
import { markSpin } from './keys';
import { solidsOf } from './ready';
import type { DeviceSnap, Object3D, PartBuild, PartContext, RopeSolid } from './types';

export interface MergedPart {
  build: PartBuild;
  /** The boxes the cables go round, taken before the merge. */
  solids: Map<Object3D, RopeSolid>;
  /** What the part's roots stand in. */
  holder: Group;
}

/** The part `d`, built and merged as the patch would do it, in a holder that stands at `at`: the machine's own place. */
export function* mergedPart(d: DeviceSnap, ctx: PartContext, at: threeTypes.Matrix4): Generator<void, MergedPart> {
  const build = buildPart(d, yield* cardAhead(d, ctx));
  yield;
  for (const s of build.spins) {
    markSpin(s);
  }
  const holder = new Group();
  holder.applyMatrix4(at);
  // (one at a time: a part may have no body, and `add()` of nothing is an error)
  for (const r of build.roots) {
    holder.add(r);
  }
  const solids = solidsOf(build),
    o = { skip: build.keep, apart: [...build.fades, ...build.apart] };
  yield* mergeSiblingsSteps(holder, { ...o, pbr: true });
  yield;
  shareMaterials(holder, { ...o, across: lowDetail() });
  return { build, solids, holder };
}
