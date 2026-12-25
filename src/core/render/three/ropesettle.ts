// The cables that hang still (docs/render/three.md): each settled once (`rope.ts`) and kept by its spec, at once or a few steps at a time.
import { must } from '../must';
import { Rope, met } from './rope';
import type { RopeSpec, V3 } from './ropetypes';

/** The steps `hang` takes. */
const ITER = 420;

/** The cables settled lately, by their spec: a rebuild hangs again only the ones whose ends or surroundings changed. */
const SETTLED = new Map<string, V3[]>();
const SETTLED_MAX = 400;

/** What a settled cable is kept under: only the boxes it can meet are in it (a part that comes or goes elsewhere hangs no cable again). */
const keyOf = (s: RopeSpec): string => JSON.stringify({ ...s, solids: met(s) });

function keepSettled(key: string, p: V3[]): void {
  SETTLED.delete(key);
  SETTLED.set(key, p);
  if (SETTLED.size > SETTLED_MAX) {
    SETTLED.delete(must(SETTLED.keys().next().value, 'settled cable'));
  }
}

/** A cable that has not settled yet, asked for in `settledOnly`: `spec` is what to settle first (`hangSteps`). */
export class UnsettledError extends Error {
  override name = 'UnsettledError';

  constructor(readonly spec: RopeSpec) {
    super('a cable that has not settled yet');
  }
}

let only = false;

/** `run`, in which `hang` settles nothing: a cable not settled yet throws `UnsettledError`. */
export function settledOnly<T>(run: () => T): T {
  only = true;
  try {
    return run();
  } finally {
    only = false;
  }
}

/** The Verlet steps (`hang`): a rope stepped until its points come to rest. */
function settle(s: RopeSpec): V3[] {
  const rope = new Rope(s);
  rope.step(ITER);
  return rope.points();
}

/** The settled cable, from `a` to `b` (or to its free end). */
export function hang(s: RopeSpec): V3[] {
  const key = keyOf(s),
    had = SETTLED.get(key);
  if (!had && only) {
    throw new UnsettledError(s);
  }
  const p = had ?? settle(s);
  keepSettled(key, p);
  return p.map(([x, y, z]): V3 => [x, y, z]);
}

/** Steps of a cable between two yields of `hangSteps`. */
const STRIDE = 15;

/** Settles the cable of `s` a few steps at a time, so that `hang` has it at once: the same curve. */
export function* hangSteps(s: RopeSpec): Generator<void> {
  const rope = new Rope(s);
  for (let k = 0; k < ITER && !rope.step(Math.min(STRIDE, ITER - k)); k += STRIDE) {
    yield;
  }
  keepSettled(keyOf(s), rope.points());
}
