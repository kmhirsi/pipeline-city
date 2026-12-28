// The worker that works out the far PCs' shapes (`shape/farjob.worker.ts`): one for the page, started at the first PC and stopped when it has nothing to do. Without
// `Worker` (a test) the shape is worked out here.
import { runFarJob } from './shape/farjob';
import type * as shapeTypes from './shape/types';

type Job = shapeTypes.ShapeJob;
type Out = shapeTypes.ShapeOut;

interface Waiting {
  done: (out: Out) => void;
  fail: (e: Error) => void;
}

const waiting = new Map<number, Waiting>();
let worker: Worker | null = null,
  next = 0;

/** Nothing to do: the worker goes, with its memory. */
function rest(): void {
  if (waiting.size === 0) {
    worker?.terminate();
    worker = null;
  }
}

function start(): Worker {
  const w = new Worker(new URL('shape/farjob.worker.ts', import.meta.url), { type: 'module' });
  w.addEventListener('message', ({ data }: MessageEvent<{ id: number; out?: Out; error?: string }>) => {
    const x = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.out) {
      x?.done(data.out);
    } else {
      x?.fail(new Error(data.error ?? 'no shape'));
    }
    rest();
  });
  w.addEventListener('error', () => {
    for (const x of waiting.values()) {
      x.fail(new Error('the worker of the far PCs failed'));
    }
    waiting.clear();
    rest();
  });
  return w;
}

/** The shape of a far PC, worked out off the page's thread. The parts' corners go to the worker by transfer. */
export async function shapeOf(job: Job): Promise<Out> {
  if (typeof Worker === 'undefined') {
    return runFarJob(job);
  }
  worker ??= start();
  const w = worker,
    id = next++,
    held = new Set(job.parts.flatMap((p) => [p.pos.buffer, p.at.buffer, ...(p.index ? [p.index.buffer] : [])]));
  return new Promise((resolve, reject) => {
    waiting.set(id, { done: resolve, fail: reject });
    w.postMessage({ id, job }, [...held]);
  });
}
