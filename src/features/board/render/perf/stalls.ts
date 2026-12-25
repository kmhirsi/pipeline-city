// Why the processor lost cycles, from the engine's counters (`COUNTER_NAMES`).

import type { EngineConfig } from '@/features/cpu/sim/engines';
import { percentMetric, shareOf } from './metric';
import type { PerfMetric } from './types';
import type { CounterWindow } from './window';

/** The counters that add up to the cycles in which nothing new could start, and what each means. */
const CAUSES: readonly (readonly [key: string, text: string])[] = [
  ['stallCache', 'waiting for memory'],
  ['stallData', 'waiting for earlier results'],
  ['stallLoad', 'waiting for a loaded value'],
  ['stallFlush', 'wrong branch guesses'],
  ['stallStruct', 'waiting for the memory port'],
  ['stallIFetch', 'finding the next instruction'],
  ['stallL2Port', 'waiting for the shared cache'],
  ['stallSwitch', 'changing threads'],
];

/** The most instructions one core can finish in a cycle: its issue width. The unpipelined engine takes five cycles for each. */
export function maxIpc(e: EngineConfig): number {
  if (e.kind === 'unpipelined') {
    return 0.2;
  }
  if (e.kind === 'inorder') {
    return e.width ?? 1;
  }
  if (e.kind === 'ooo') {
    return e.width ?? 2;
  }
  return e.kind === 'inorder2' ? 2 : 1;
}

/** The share of core 0's width that did no work. An out-of-order core works on during a stall, so a stall costs no more than this. */
const unused = (w: CounterWindow, e: EngineConfig): number =>
  1 - shareOf(w.grew('retired'), w.grew('cycles') * maxIpc(e));

/** The share of core 0's cycles lost, and the cause that cost most. */
export function stallOf(w: CounterWindow, e: EngineConfig): { share: number; cause: string | null } {
  let lost = 0,
    most = 0,
    cause: string | null = null;
  for (const [key, text] of CAUSES) {
    const n = w.grew(key);
    lost += n;
    if (n > most) {
      most = n;
      cause = text;
    }
  }
  return { share: Math.min(unused(w, e), shareOf(lost, w.grew('cycles'))), cause };
}

/** The share of core 0's cycles lost to RAM: the cache stalls without the ones that the L2 cache answered. */
export function ramWait(w: CounterWindow, e: EngineConfig): number {
  const l2 = e.kind === 'ref' ? 0 : w.grew('l2Hits') * (e.l2Penalty ?? 2);
  return Math.min(unused(w, e), shareOf(w.grew('stallCache') - l2, w.grew('cycles')));
}

/** The lost cycles in the player's words, without the RAM's (`ramWait`): the row, and the counters that it adds up. */
const ROWS: readonly (readonly [key: string, label: string, counters: readonly string[]])[] = [
  ['time.caches', 'Waiting for the caches', ['stallCache', 'stallL2Port']],
  ['time.results', 'Waiting for a result', ['stallData', 'stallLoad', 'stallStruct']],
  ['time.guesses', 'Wrong guesses', ['stallFlush']],
  ['time.fetch', 'Finding instructions', ['stallIFetch', 'stallSwitch']],
];

/** Where core 0's cycles went, as shares that add up to 1. The row of the RAM is the same number as the RAM's own wait. */
export function timeOf(w: CounterWindow, e: EngineConfig): PerfMetric[] {
  const { share } = stallOf(w, e);
  const ram = Math.min(share, ramWait(w, e));
  const ramCycles = Math.min(w.grew('stallCache'), ram * w.grew('cycles'));
  const lost = ROWS.map(([key, label, counters]) => {
    const n = counters.reduce((sum, c) => sum + w.grew(c), 0);
    return { key, label, n: key === 'time.caches' ? n - ramCycles : n };
  });
  const all = lost.reduce((sum, r) => sum + r.n, 0);
  return [
    percentMetric('time.working', 'Working', 1 - (all > 0 ? share : ram)),
    percentMetric('time.ram', 'Waiting for the RAM', ram),
    ...lost.map((r) => percentMetric(r.key, r.label, (share - ram) * shareOf(r.n, all))),
  ];
}
