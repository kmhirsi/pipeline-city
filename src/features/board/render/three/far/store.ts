// The far PCs' models (docs/render/farpc.md "How it is made"), one for all the PCs of the same parts: made one at a time, a little a frame, and freed when no PC
// has those parts any more.
import { runFor } from '../rack/budget';
import type { FarModel } from './model';

/** One model: on its way (`run`), there, or failed (then the full machines draw on). */
interface Entry {
  run: Generator<unknown, FarModel> | null;
  model: FarModel | null;
}

/** What a frame may spend on a model on its way (ms). */
const FAR_MS = 3;

/** How a model is made: its steps, and what frees what they took when they do not come to the end. */
export interface Making {
  steps: Generator<unknown, FarModel>;
  drop: () => void;
}

export class FarStore {
  private readonly entries = new Map<string, Entry>();
  private drop: (() => void) | null = null;

  /** `gone` is told of a model about to be freed. */
  constructor(private readonly gone: (m: FarModel) => void) {}

  /** Does a model come now? */
  get busy(): boolean {
    return [...this.entries.values()].some((e) => e.run !== null);
  }

  /** Is this model there, on its way or failed? */
  has(key: string): boolean {
    return this.entries.has(key);
  }

  /** The model of these parts, once it is there. */
  get(key: string): FarModel | null {
    return this.entries.get(key)?.model ?? null;
  }

  /** Starts a model. One comes at a time (`busy`). */
  start(key: string, { steps, drop }: Making): void {
    this.entries.set(key, { run: steps, model: null });
    this.drop = drop;
  }

  /** One frame of the model on its way. Returns whether there was one. */
  step(ms = FAR_MS): boolean {
    for (const e of this.entries.values()) {
      if (e.run) {
        this.work(e, e.run, ms);
        return true;
      }
    }
    return false;
  }

  private work(e: Entry, run: Generator<unknown, FarModel>, ms: number): void {
    try {
      const done = runFor(untilWait(run), ms);
      if (done?.value) {
        e.model = done.value;
        e.run = null;
        this.drop = null;
      }
    } catch (error) {
      e.run = null;
      this.drop?.();
      this.drop = null;
      // oxlint-disable-next-line eslint/no-console -- the full machine draws on: nothing else tells why
      console.warn('no far PC was made:', error);
    }
  }

  /** Frees what no PC has any more: `wanted`, the keys of the PCs that stand still. The last idle model stays (its programs stay linked) while there is any. */
  prune(wanted: ReadonlySet<string>): void {
    const idle = [...this.entries].filter(([key, e]) => !wanted.has(key) && (e.model === null || e.model.idle)),
      kept = wanted.size > 0 ? idle.findLast(([, e]) => e.model) : undefined;
    for (const [key, e] of idle) {
      if (key !== kept?.[0]) {
        this.free(key, e);
      }
    }
  }

  private free(key: string, { run, model }: Entry): void {
    this.entries.delete(key);
    if (model) {
      this.gone(model);
      model.dispose();
    }
    if (run) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the run ends with no model: nothing reads what it gives
      run.return(undefined as never);
      this.drop?.();
      this.drop = null;
    }
  }

  /** The model on its way is not made. */
  stop(): void {
    for (const [key, e] of this.entries) {
      if (e.run) {
        this.free(key, e);
      }
    }
  }

  /** Frees all. */
  clear(): void {
    for (const [key, e] of this.entries) {
      this.free(key, e);
    }
  }
}

/** The steps of `run` up to its next wait: those of one frame. It gives the model at the end, or null. */
function* untilWait(run: Generator<unknown, FarModel>): Generator<void, FarModel | null> {
  for (;;) {
    const x = run.next();
    if (x.done === true) {
      return x.value;
    }
    if (x.value === 'wait') {
      return null;
    }
    yield;
  }
}
