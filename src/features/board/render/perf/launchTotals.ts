// The counters of a graphics card, added up over its launches.
//
// `GpuView.stats` belongs to the last launch and starts again with each. A launch that starts and ends between two snapshots (at a fast game speed) is not
// seen: the shares are those of the launches that were.

import type { GpuSnap } from '@/worker/game/game';

/** What it reads of a card. */
type Launch = Pick<GpuSnap, 'lanes' | 'sms' | 'phase' | 'launches' | 'stats'>;

/** Over the launches: lane slots that did work, lane slots offered, cycles lost to memory conflicts, and cycles (both summed over the SMs). */
interface Totals {
  used: number;
  slots: number;
  conflicts: number;
  cycles: number;
}

const ZERO: Totals = { used: 0, slots: 0, conflicts: 0, cycles: 0 };

/** The counters of the launch now. An SM issues one instruction a cycle, for the lanes of one warp: that is what the card can fill, not all its lanes. */
function totalsOf(g: Launch): Totals {
  const sms = Math.max(1, g.sms?.length ?? 1);
  const warps = Math.max(1, g.sms?.[0]?.warps.length ?? 1);
  const lanes = g.lanes / (sms * warps);
  const { instructions, idleLaneSlots, conflictCycles, cycles } = g.stats;
  return {
    used: instructions * lanes - idleLaneSlots,
    slots: cycles * sms * lanes,
    conflicts: conflictCycles,
    cycles: cycles * sms,
  };
}

/** Adds up the counters of a card's launches. */
export class LaunchTotals {
  private launch = -1;
  /** The part of the launch that is in the sum. */
  private seen: Totals = ZERO;
  private readonly sum: Totals = { ...ZERO };

  take(g: Launch): Totals {
    // until the launch has crossed the bus the counters are still those of the one before
    const now = g.phase === 'in' ? ZERO : totalsOf(g);
    if (this.launch === -1 || g.launches < this.launch) {
      this.seen = now; // the first look, or a reset: what ran before is not ours to count
    } else if (g.launches > this.launch) {
      this.seen = ZERO;
    }
    this.launch = g.launches;
    for (const k of ['used', 'slots', 'conflicts', 'cycles'] as const) {
      this.sum[k] += Math.max(0, now[k] - this.seen[k]);
    }
    this.seen = now;
    return { ...this.sum };
  }
}
