// The memory timing that a processor sees, from the sticks on its board.

import type { DramSettings } from '@/features/memory/sim/dram';
import { requireDefined } from './requireDefined';
import type * as specsTypes from './specs';

/** An installed RAM stick and its miss penalty in CPU cycles. */
export interface Stick {
  ram: specsTypes.RamSpec;
  penalty: number;
}

/**
 * The DRAM the CPU reaches: as many banks as the weakest stick has, the slowest stick's timing (docs/RAM.md): an activate costs the stick's latency, the open
 * row a share of it, a conflict half as much again. `mine`: the sticks of one processor, which make its channels.
 */
export function dramConfig(
  sticks: readonly Stick[],
  mine: readonly Stick[],
  mc: NonNullable<specsTypes.CpuSpec['memory']>,
): DramSettings {
  // the first of the sticks with the highest penalty
  const slow = requireDefined(sticks.toSorted((a, b) => b.penalty - a.penalty)[0], 'slowest RAM stick');
  const r = slow.ram,
    k = Math.max(0.01, slow.penalty / Math.max(1, r.latency)); // RAM ticks -> CPU cycles for this clock ratio
  const cy = (t: number) => Math.max(1, Math.ceil(t * k));
  let channels = 1;
  let lanes = 0; // a DDR5 stick brings two sub-channels
  for (const s of mine) {
    lanes += s.ram.subChannels ?? 1;
  }
  while (channels * 2 <= Math.min(mc.channels, lanes)) {
    channels *= 2;
  }
  return {
    channels,
    banks: Math.min(...sticks.map((s) => s.ram.banks)),
    bankGroups: Math.min(...sticks.map((s) => s.ram.bankGroups)),
    rowBytes: r.rowBytes,
    tCL: cy(r.tCL),
    tRCD: cy(r.tRCD),
    tRP: cy(r.tRP),
    burst: cy(r.burst),
    ccdS: cy(r.burst),
    ccdL: cy(r.burst * 2),
    refreshEvery: 6000,
    tRFC: cy(r.tRCD + r.tRP),
    policy: mc.policy,
  };
}
