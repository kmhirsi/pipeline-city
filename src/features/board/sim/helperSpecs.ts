// The modules for the helper slot beside the CPU (HELPER.md), in catalog order. A board has one such slot: the player takes the cache or the coprocessor.
// BALANCE IS A PLACEHOLDER: every number here is a round, plausible guess to be tuned by playing.

import type { DeviceSpec } from './specTypes';

export const HELPER_SPECS: DeviceSpec[] = [
  {
    id: 'cache1',
    kind: 'helper',
    tier: 1,
    name: 'Cache module 32K',
    slot: 'helper',
    price: 2500,
    idleW: 1,
    loadW: 4,
    heatFactor: 1,
    thermal: { passive: 0.25, mass: 8, throttleC: 90, unstableC: 105, damageC: 120 },
    visual: 'helper-cache',
    cache: { lines: 2048, ways: 2, latency: 1 },
  },
  {
    id: 'fpu1',
    kind: 'helper',
    tier: 1,
    name: 'Maths coprocessor',
    slot: 'helper',
    price: 2500,
    idleW: 1,
    loadW: 6,
    heatFactor: 1,
    thermal: { passive: 0.25, mass: 8, throttleC: 90, unstableC: 105, damageC: 120 },
    visual: 'helper-fpu',
    fpu: { add: 6, mul: 8, div: 24 },
  },
];
