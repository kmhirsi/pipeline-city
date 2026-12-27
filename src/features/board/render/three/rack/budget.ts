// Work in steps, a little a picture (docs/render/rack.md "The cost").

/** Takes steps of `run` for `ms` milliseconds: the step that passes them is the last. Null: there is more to do. */
export function runFor<T>(run: Generator<void, T>, ms: number): { value: T } | null {
  const until = performance.now() + ms;
  let step = run.next();
  while (step.done !== true && performance.now() < until) {
    step = run.next();
  }
  return step.done === true ? { value: step.value } : null;
}
