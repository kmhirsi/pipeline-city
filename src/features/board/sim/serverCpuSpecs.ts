// The server processors (docs/SERVER_RACK.md, features/cpu/SOCKETS.md): many in-order cores at a lower clock than the PC's, a large shared cache, four memory channels.
// They take the `socket-s` of a server board, one or two of the same model.
// BALANCE IS A PLACEHOLDER: every number here is a round, plausible guess to be tuned by playing.

import type { DeviceSpec } from './specTypes';
import { cpuThermal } from './specThermal';

interface Model {
  id: string;
  tier: number;
  name: string;
  cores: number;
  price: number;
  /** Idle and full load, W. */
  watts: readonly [idle: number, load: number];
  clock: { min: number; base: number; max: number };
  /** Lines of the shared cache (a power of two): 16 bytes each. */
  l2Lines: number;
}

const model = (m: Model): DeviceSpec => ({
  id: m.id,
  kind: 'cpu',
  tier: m.tier,
  name: m.name,
  slot: 'socket-s',
  memory: { channels: 4, policy: 'adaptive' },
  mmu: { tlb: 16 },
  cores: m.cores,
  threads: 2,
  price: m.price,
  idleW: m.watts[0],
  loadW: m.watts[1],
  heatFactor: 1,
  clock: m.clock,
  thermal: cpuThermal,
  visual: 'cpu-server',
  engine: { kind: 'inorder', forwarding: true, cacheLines: 16, l2Lines: m.l2Lines, redirectPenalty: 2 },
});

/** The same for all three. Short jobs keep few cores busy, and then a real large processor runs as fast as a small one: with a lower clock the dearest part was the slowest. */
const CLOCK = { min: 1, base: 2.5, max: 3 };

/** From four cores to eight: each step has more cores, a larger cache and more power. */
export const SERVER_CPU_SPECS: DeviceSpec[] = [
  model({
    id: 'cpus1',
    tier: 1,
    name: 'Tiny-S4 (server, 4 cores, 8 threads)',
    cores: 4,
    price: 72_000,
    watts: [20, 95],
    clock: CLOCK,
    l2Lines: 128,
  }),
  model({
    id: 'cpus2',
    tier: 2,
    name: 'Tiny-S6 (server, 6 cores, 12 threads)',
    cores: 6,
    price: 108_000,
    watts: [26, 130],
    clock: CLOCK,
    l2Lines: 256,
  }),
  model({
    id: 'cpus3',
    tier: 3,
    name: 'Tiny-S8 (server, 8 cores, 16 threads)',
    cores: 8,
    price: 144_000,
    watts: [32, 165],
    clock: CLOCK,
    l2Lines: 256,
  }),
];
