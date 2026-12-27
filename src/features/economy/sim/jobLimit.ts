// The time limit a client gives with its job, as a volunteer-computing server gives one: the work of the job, times what the parts of this PC need for it at worst. The OS kills a job that runs
// far past its expected time (src/features/os/OS.md "The watchdog").

import { findDevices, specOfDevice } from '@/features/board/sim';
import type * as boardTypes from '@/features/board/sim';
import type { Key } from '@/worker/game/internal';
import { jobTicks } from './jobTicks';

/** Any job may run this long, in CPU cycles: its start, its page faults and its output are not in the client's own run. */
const LEAST = 16_384;
/** The same in instructions, for what memory costs in it. */
const LEAST_STEPS = 64;
/** Cycles for one instruction of the client's own run, when memory costs nothing. */
const CYCLES_PER_STEP = 20;
/** A database touches much memory with few instructions, and the OS clears each page of it first. */
const CLEAR_CYCLES_PER_STEP = 100;
/** Cache misses in one instruction, at worst: a small processor that runs a network by itself misses every fifth time (`jobLimit.test.ts`). */
const MISSES_PER_STEP = 0.5;
/** Cycles for one tick a job is paid for, where it waits for a chip or a card: the processor's cycles pass, and it does nothing. An expected tick is about 107. */
const CYCLES_PER_TICK = 2000;

/** The CPU cycles of a cache miss on this PC at worst: the processor at its highest clock and the slowest stick at its lowest, as the player may turn both while a job waits. */
function missCycles(board: boardTypes.Board): number {
  const clocks = findDevices(board, 'cpu').map((d) => specOfDevice(d, 'cpu').clock.max);
  const waits = findDevices(board, 'ram').map((d) => {
    const { latency, clock } = specOfDevice(d, 'ram');
    return latency / clock.min;
  });
  return Math.max(0, ...clocks) * Math.max(0, ...waits);
}

/** The CPU cycles a job may run on the PC with this board: at least three times what an honest one takes there. */
export function jobLimit(key: Key, board: boardTypes.Board): number {
  const waits = key.cls === 'gpu' || key.cls === 'secure' ? CYCLES_PER_TICK * jobTicks(key) : 0;
  const steps = LEAST_STEPS + (key.cls === 'gpu' ? 0 : key.work); // (a picture takes the client's own run long to count, and its program only waits for the card)
  const perStep =
    CYCLES_PER_STEP + MISSES_PER_STEP * missCycles(board) + (key.cls === 'db' ? CLEAR_CYCLES_PER_STEP : 0);
  return Math.round(LEAST + perStep * steps + waits);
}
