// Out-of-order engine, ported in behaviour from legacy/src/b2.js (EngOoO):
//   fetch queue -> decode -> dispatch (rename via RAT, allocate ROB + scheduler slots) -> scheduler -> units -> ROB -> in-order commit
// Units: ALU0, ALU1 (1 cycle), MUL (3), LSU (load hit 2, miss 2 + missPenalty, forwarded 2, store 1; one memory op at a time).
// Per step (one cycle), back to front: COMMIT (up to `width` finished instructions, in order; stores write memory here),
// EXECUTE (units count down; finished results become visible, control ops resolve and squash younger work),
// ISSUE (oldest ready scheduler entry first), DISPATCH, decode refill, FETCH.
//
// Architectural state (registers, memory) changes only at commit, so it is precise at every halt:
//  - loads that could have side effects or fault (device addresses, unaligned or out of range) wait until they are the
//    oldest instruction in the ROB; wrong-path work can never touch a device;
//  - loads wait for every older store to have executed (conservative disambiguation), then forward from the youngest
//    older store that fully covers them, or wait for the store to commit if it only partly overlaps (or is a device store);
//  - ecall halts when it commits; younger work is squashed.
//
// Full SMT (docs/MULTICORE.md section 5): a core with `threads: 2` runs both threads in the pipeline at once. Each thread is a "lane" with its own fetch queue
// (half of the configured one), decode slots, RAT and half of the ROB; the scheduler, the units, the load/store unit and the caches are shared. Fetch serves one lane
// per cycle (the one with fewer instructions in flight), dispatch and commit take from either lane, issue picks the oldest ready entry of both. A mispredict or a page
// fault squashes only its own lane; an ecall ends only its thread. With one lane every step is the plain engine's.
//
// Internals use pool slots (allocated from a free list, because ids of squashed wrong-path instructions leave gaps);
// `slotId[slot]` is the dynamic instruction id shown in the view. The view's id arrays are derived from the slot
// queues once per cycle (snapshot).
//
// The engine is a chain of classes, one file per part of the cycle (the chain is listed in ooostate.ts). This file holds
// the threads, the reset and the cycle itself.

import type { Core } from '../core';
import type { ThreadPlace } from './fetch';
import { OooFront } from './ooofetch';
import { countUp, Os } from './ooostate';
import { mix } from './spin';
import { Counter, UNIT_COUNT } from './view';
import type { SpinMark } from '@/core/sim/spin';

export type { OooSettings } from './ooosettings';

export class OooEngine extends OooFront {
  /** The thread `drained`, `pc`, `holdFetch` and `redirect` speak for. */
  private cur = 0;

  /** Nothing in the fetch queue, decode, or the ROB (units and the scheduler only hold ROB entries): of the thread chosen with `selectThread`. */
  get drained(): boolean {
    const L = this.lane(this.cur);
    return L.robN === 0 && L.fqN === 0 && L.dqN === 0;
  }
  override get pc(): number {
    return this.lane(this.cur).pc;
  }
  override holdFetch(on: boolean): void {
    this.lane(this.cur).hold = on;
  }
  override redirect(pc: number): void {
    this.lane(this.cur).pc = pc >>> 0;
  }

  // ---- threads (full SMT) ----
  readonly concurrent = true;
  selectThread(t: number): void {
    this.cur = t;
  }
  threadHalted(t: number): boolean {
    return this.lane(t).halted;
  }

  override places(): ThreadPlace[] {
    return this.cores.map((_, t) => ({ pc: this.lane(t).pc, over: this.lane(t).halted }));
  }
  override resume(places: readonly ThreadPlace[], cycle: number): void {
    super.resume(places, cycle);
    for (const [t, { pc, over }] of places.entries()) {
      const L = this.lane(t);
      L.reset(pc);
      L.halted = over;
    }
  }

  addThread(core: Core): void {
    const t = this.cores.length;
    if (t >= this.lanes.length) {
      throw new RangeError(
        `at most ${this.lanes.length} threads on this core (the engine was built for ${this.lanes.length})`,
      );
    }
    this.cores.push(core);
    this.lane(t).reset(core.entry);
    this.rcap = Math.floor(this.robSize / this.cores.length);
    this.fqCap = Math.floor(this.fetchQueueSize / this.cores.length);
    this.ov.lanes = this.cores.length;
    this.ov.robCap = this.rcap;
    this.ov.fetchCap = this.fqCap;
  }

  protected override onReset(): void {
    this.slotId.fill(-1);
    this.ost.fill(Os.Free);
    this.prodSA.fill(-1);
    this.prodSB.fill(-1);
    this.rsPos.fill(-1);
    this.rsS.fill(-1);
    this.unitS.fill(-1);
    for (const L of this.lanes) {
      L.reset(this.fetchPc);
    }
    for (let i = 0; i < this.freeSlots.length; i++) {
      this.freeSlots[i] = i;
    }
    this.freeN = this.freeSlots.length;
    this.rsN = 0;
    this.rcap = this.robSize;
    this.fqCap = this.fetchQueueSize;
    this.cur = 0;
    this.snapshot();
  }

  protected override pipelineKey(key: number): number {
    let h = mix(key, this.rsN);
    for (let t = 0; t < this.cores.length; t++) {
      const L = this.lane(t);
      h = mix(mix(h, L.pc), (L.stopped ? 1 : 0) | (L.hold ? 2 : 0) | (L.halted ? 4 : 0));
      h = mix(mix(mix(h, L.fw[0] ?? 0), L.fw[1] ?? 0), L.fw[2] ?? 0);
      h = mix(mix(mix(h, L.fqN), L.dqN), L.robN);
      for (let k = 0; k < L.robN; k++) {
        h = this.slotKey(h, this.robSlot(L, k));
      }
    }
    for (let u = 0; u < UNIT_COUNT; u++) {
      const s = this.unitS[u] ?? -1;
      h = s < 0 ? mix(h, -1) : mix(this.slotKey(h, s), this.ov.unitLeft[u] ?? 0);
    }
    return h;
  }

  private slotKey(h: number, s: number): number {
    return mix(mix(mix(h, this.pool.pc[s] ?? 0), this.ost[s] ?? 0), this.pool.state[s] ?? 0);
  }

  override spinRepeat(m: SpinMark, times: number): number {
    const t = this.cores.findIndex((c) => !c.intc.parked);
    countUp(this.ov.threadRetired, t, times * this.moved(m, Counter.Retired));
    countUp(this.ov.threadIssued, t, times * this.moved(m, Counter.Issued));
    return super.spinRepeat(m, times);
  }

  step(): void {
    if (this.isHalted) {
      return;
    }
    this.cycleNo++;
    const v = this.ov;
    const c = v.counters;
    countUp(c, Counter.Cycles);
    v.beginCycle(this.cycleNo);
    v.stall.fill(0);
    if (!this.commitStage()) {
      return;
    }
    this.executeStage();
    this.issueStage();
    this.dispatchStage();
    this.decodeStage();
    this.fetchStage();
    this.markTimeline();
    countUp(c, Counter.RobOccupancySum, this.robTotal());
    countUp(c, Counter.SchedOccupancySum, this.rsN);
    this.snapshot();
  }
}
