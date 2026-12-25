// The cables that the next patch changes, made before it (`ahead.ts`): settled a few steps at a time, then skinned and merged.
import { Group } from 'three';
import { mergeSiblingsSteps } from '@/core/render/three/merge';
import { UnsettledError, hangSteps, settledOnly } from '@/core/render/three/ropesettle';
import type * as ropeTypes from '@/core/render/three/ropetypes';
import { aheadEnd, aheadStart } from './keep';
import type { MachineParts, RoomGeo, Snapshot } from './types';
import { buildCables } from './wiring';

/** A step of the cables of `next`: false at the end. A cable that has not settled gives its spec. */
function cableStep(run: Generator<void>): ropeTypes.RopeSpec | boolean {
  try {
    return settledOnly(() => run.next()).done !== true;
  } catch (error) {
    if (error instanceof UnsettledError) {
      return error.spec;
    }
    throw error;
  }
}

/** All the cables of `next` in turn, the ones that stay as empty stand-ins of themselves. Gives the first one that has not settled, or null. */
function* cablePass(next: MachineParts, s: Snapshot, geo: RoomGeo): Generator<void, ropeTypes.RopeSpec | null> {
  for (const map of [next.runs, next.built]) {
    map.clear();
  }
  next.wires = new Group();
  const run = buildCables(next, s, geo);
  try {
    for (let step = cableStep(run); step !== false; step = cableStep(run)) {
      if (step !== true) {
        return step;
      }
      yield;
    }
    return null;
  } finally {
    // (a card fades its own lead from the moment it is built: not these)
    for (const u of next.unfade.values()) {
      u();
    }
    next.unfade.clear();
  }
}

/** The most cables that are settled one after the other: past it the patch settles the rest itself. */
const PASSES = 40;

/** The cables that change: each settled a few steps at a time, then skinned and merged. */
export function* cableSteps(m: MachineParts, next: MachineParts, at: { s: Snapshot; geo: RoomGeo }): Generator<void> {
  aheadStart(m, next);
  for (let i = 0; i < PASSES; i++) {
    const spec = yield* cablePass(next, at.s, at.geo);
    if (!spec) {
      yield* mergeSiblingsSteps(next.wires);
      break;
    }
    yield* hangSteps(spec);
  }
  aheadEnd(next);
}
