/// <reference lib="webworker" />
import { runFarJob } from './farjob';
import type * as types from './types';

// The worker of the far PCs' shapes (`../job.ts`): it works out the shape in each message and sends it back (by transfer).
// the DOM lib types `self` as a window: in this module it is the worker's scope
declare const self: DedicatedWorkerGlobalScope;

self.addEventListener('message', (e: MessageEvent<{ id: number; job: types.ShapeJob }>) => {
  const { id, job } = e.data;
  try {
    const out = runFarJob(job);
    self.postMessage({ id, out }, [
      out.pos.buffer,
      out.uv.buffer,
      out.normal.buffer,
      out.kind.buffer,
      out.index.buffer,
      out.picks.buffer,
    ]);
  } catch (error) {
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker's postMessage takes no target origin
    self.postMessage({ id, error: String(error) });
  }
});
