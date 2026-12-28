/// <reference lib="webworker" />
import { seenPlan } from '../seen';
import { buffersOf, packRings } from './masspack';
import type * as masspackTypes from './masspack';
import { massNow } from './rings';
import type { CityDetail, SignWash } from './types';

// Builds the city's buildings off the page's thread (`../massworker.ts`): the message is their detail, and the answer their rings, by transfer.
// the DOM lib types `self` as a window: in this module it is the worker's scope
declare const self: DedicatedWorkerGlobalScope;

self.addEventListener('message', ({ data: detail }: MessageEvent<CityDetail>) => {
  const washes: SignWash[] = [],
    { blocks, seen } = seenPlan(),
    rings = packRings(massNow(blocks, washes, { detail, seen })),
    answer: masspackTypes.PackedMass = { rings, washes };
  self.postMessage(answer, buffersOf(rings));
});
