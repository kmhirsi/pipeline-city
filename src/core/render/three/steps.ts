// A build that runs in steps: a generator that yields where the frame may stop, and returns what it built.

/** All the steps of `run` at once: what it returns. */
export function whole<T>(run: Generator<void, T>): T {
  let step = run.next();
  while (step.done !== true) {
    step = run.next();
  }
  return step.value;
}
