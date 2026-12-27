// What an engine offers so that the idle loop of its kernel can be counted instead of run (core/sim/spin.ts).
// A field that is new in an engine and decides what it does next goes into its `pipelineKey`; one that only counts goes into `spinRepeat`.

import { EngineBase } from './base';
import { Counter } from './view';
import type { SpinMark, Spinner } from '@/core/sim/spin';

/** Mixes one more number into a key. */
export const mix = (h: number, x: number): number => Math.imul(h ^ x, 0x01_00_01_93) + (h >>> 15);

/**
 * Counters that stand still in a loop that does not go to the memory sticks or the page tables: what those cost depends on the time (a refresh). The first caches may miss: a
 * round leaves in a set the lines it used last, so the same round again leaves the same lines.
 */
const FAR = [
  Counter.L2Misses,
  Counter.RowHits,
  Counter.RowEmpty,
  Counter.RowConflicts,
  Counter.TlbMisses,
  Counter.PageFaults,
];

export abstract class EngineSpin extends EngineBase implements Spinner {
  get spinner(): Spinner {
    return this;
  }

  /** What is in the pipeline, mixed into `h`. */
  protected abstract pipelineKey(h: number): number;

  spinKey(): number {
    let h = mix(this.fetchPc, this.fetchThread);
    h = mix(h, (this.fetchIdle ? 1 : 0) | (this.hold ? 2 : 0) | (this.isHalted ? 4 : 0));
    h = mix(mix(mix(h, this.iWaitPc), this.iWait), this.seqPc);
    for (const c of this.cores) {
      for (const x of c.regs) {
        h = mix(h, x);
      }
      const { intc } = c;
      h = mix(mix(h, intc.pending), intc.mask);
      h = mix(h, (intc.ie ? 1 : 0) | (intc.parked ? 2 : 0) | (c.mmu.enabled ? 4 : 0) | (c.mpu.enabled ? 8 : 0));
      h = mix(h, c.irqWait);
    }
    return this.pipelineKey(h);
  }

  spinMark(): SpinMark {
    return { cycle: this.cycleNo, counters: Float64Array.from(this.v.counters), predictor: this.pred.dump() };
  }

  spinHeld(m: SpinMark): boolean {
    return (
      FAR.every((k) => this.v.counters[k] === m.counters[k]) && this.pred.dump().every((x, i) => x === m.predictor[i])
    );
  }

  spinRepeat(m: SpinMark, times: number): number {
    const c = this.v.counters;
    const lookups = times * this.moved(m, Counter.L2PortBusy);
    this.cycleNo += times * (this.cycleNo - m.cycle);
    for (let k = 0; k < c.length; k++) {
      c[k] = (c[k] ?? 0) + times * this.moved(m, k);
    }
    return lookups;
  }

  /** What a counter has counted since the mark. */
  protected moved(m: SpinMark, counter: number): number {
    return (this.v.counters[counter] ?? 0) - (m.counters[counter] ?? 0);
  }
}
