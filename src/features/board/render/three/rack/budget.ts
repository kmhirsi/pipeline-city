// Work in steps, a little a picture (docs/render/rack.md "The cost").

import { workMs } from '@/app/boot';

/** How long a picture may spend on a model of a server (ms): the step that passes it is the last. */
export const BUILD_MS = 4;

/** Takes steps of `run` for `ms` milliseconds (longer behind the loading picture): the step that passes them is the last. Null: there is more to do. */
export function runFor<T>(run: Generator<void, T>, ms: number): { value: T } | null {
  const until = performance.now() + workMs(ms);
  let step = run.next();
  while (step.done !== true && performance.now() < until) {
    step = run.next();
  }
  return step.done === true ? { value: step.value } : null;
}
