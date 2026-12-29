/// <reference lib="webworker" />
import { AirSim } from './build';
import type { AirPlan } from './planTypes';
import { packed } from './sent';

// Solves the air of a PC off the page's thread (`flows.ts`): the message is its plan, and the answer the whole solved air, by transfer.
// the DOM lib types `self` as a window: in this module it is the worker's scope
declare const self: DedicatedWorkerGlobalScope;

/** More than all the fans of a PC take (ms). */
const ALL_MS = 1e6;

self.addEventListener('message', ({ data: plan }: MessageEvent<AirPlan>) => {
  const sim = new AirSim(plan);
  sim.run(ALL_MS);
  self.postMessage(sim, packed(sim));
});
