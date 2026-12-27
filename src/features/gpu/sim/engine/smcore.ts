// One streaming multiprocessor of the SM engines (warp.ts has the machine's description): its warps, their scheduler,
// scoreboard and memory unit.

import * as code from '../isa/decoded';
import * as gpuref from '../isa/ref';
import type { GpuSmView, GpuWarpView } from './engine';
import type * as gpuMem from './memsys';

/** Cycles before the first issue (fetch and decode of the first instruction) and after the last (execute, write-back). */
const WARP_FILL = 2;
const WARP_DRAIN = 2;
/** Cycles a warp cannot issue after a taken branch. */
const WARP_BRANCH_PENALTY = 2;

type State = 'ready' | 'barrier' | 'done';

interface Warp {
  ref: gpuref.GpuRef;
  state: State;
  /** First cycle the warp may issue again (a taken branch, or a barrier it was released from). */
  nextIssue: number;
  /** Cycle at which each vector register's data is back (0 = not pending). */
  pending: number[];
  /** Why the warp could not issue in the last scheduler pass. */
  blocked: 'mem' | 'branch' | 'unit' | null;
  /** The instruction it issues next, once the scheduler has found it ready; null for a fetch that faults. */
  next: code.Decoded | null;
}

/** Whether the data of register `r` (null: none) is still on its way in `cycle`. */
const waits = (wp: Warp, r: number | null, cycle: number): boolean => r !== null && (wp.pending[r] ?? 0) > cycle;

function viewState(wp: Warp): GpuWarpView['state'] {
  if (wp.state !== 'ready') {
    return wp.state;
  }
  return wp.blocked === 'mem' ? 'wait-mem' : 'ready';
}

/** What an instruction that is not a memory access does to its warp's scheduling. */
function schedule(wp: Warp, { name, taken, cycle }: { name: string; taken: boolean; cycle: number }): void {
  if (name === 'jmp' || (name === 'bany' && taken)) {
    wp.nextIssue = cycle + 1 + WARP_BRANCH_PENALTY;
  } else if (name === 'bar') {
    wp.state = 'barrier';
  } else if (name === 'halt') {
    wp.state = 'done';
  }
}

/** What an SM is built from: `laneBase` is the card's number of its first lane. */
export interface SmCoreShape {
  index: number;
  mem: Uint32Array;
  memsys: gpuMem.GpuMemSystem;
  warps: number;
  warpLanes: number;
  laneBase: number;
  banks: number;
}

/** One streaming multiprocessor: its warps, scheduler and memory unit. */
export class SmCore {
  readonly index: number;
  readonly mem: Uint32Array;
  readonly memsys: gpuMem.GpuMemSystem;
  readonly nWarps: number;
  readonly warpLanes: number;
  readonly warps: Warp[];
  /** Instructions issued by each warp, and the SM's other counters (the engine adds them up). */
  readonly issued: number[];
  instructions = 0;
  conflictCycles = 0;
  idleLaneSlots = 0;
  stallCycles = 0;
  drainAt = 0;
  private last = -1;
  private memFree = 0;

  constructor(shape: SmCoreShape) {
    const { mem, warps, warpLanes, laneBase, banks } = shape;
    this.index = shape.index;
    this.mem = mem;
    this.memsys = shape.memsys;
    this.nWarps = warps;
    this.warpLanes = warpLanes;
    this.warps = Array.from({ length: warps }, (_, k): Warp => ({
      ref: new gpuref.GpuRef({
        lanes: warpLanes,
        memBytes: mem.length * 4,
        banks,
        mem,
        laneBase: laneBase + k * warpLanes,
      }),
      state: 'done',
      nextIssue: 0,
      pending: Array.from({ length: 8 }, () => 0),
      blocked: null,
      next: null,
    }));
    this.issued = Array.from({ length: warps }, () => 0);
  }

  get lanes(): number {
    return this.nWarps * this.warpLanes;
  }
  get done(): boolean {
    return !this.someAre('ready') && !this.someAre('barrier');
  }

  private someAre(state: State): boolean {
    for (const x of this.warps) {
      if (x.state === state) {
        return true;
      }
    }
    return false;
  }

  /** `activeLanes` = the launch's lanes that fall on this SM. */
  reset(pc: number, activeLanes: number): void {
    for (const [k, wp] of this.warps.entries()) {
      const n = Math.max(0, Math.min(this.warpLanes, activeLanes - k * this.warpLanes));
      wp.ref.reset(pc, n);
      wp.state = n > 0 ? 'ready' : 'done';
      wp.nextIssue = WARP_FILL;
      wp.pending.fill(0);
      wp.blocked = null;
    }
    this.last = -1;
    this.memFree = 0;
    this.drainAt = 0;
    this.instructions = 0;
    this.conflictCycles = 0;
    this.idleLaneSlots = 0;
    this.stallCycles = 0;
    this.issued.fill(0);
  }

  views(): GpuSmView {
    return {
      warps: this.warps.map((wp): GpuWarpView => ({
        pc: wp.ref.pc,
        mask: wp.ref.mask,
        stack: [...wp.ref.stack],
        state: viewState(wp),
      })),
    };
  }

  private peek(wp: Warp): code.Decoded | null {
    const { pc } = wp.ref;
    const word = pc % 4 === 0 && pc >= 0 ? this.mem[pc / 4] : undefined;
    return word === undefined ? null : code.decoded(word);
  }

  /** Whether the warp can issue its next instruction this cycle; records why not. */
  private ready(wp: Warp, cycle: number): boolean {
    wp.blocked = null;
    if (wp.state !== 'ready') {
      return false;
    }
    if (cycle < wp.nextIssue) {
      wp.blocked = 'branch';
      return false;
    }
    const d = this.peek(wp);
    wp.next = d;
    if (!d) {
      return true; // an illegal fetch faults when it issues
    }
    if (waits(wp, d.a, cycle) || waits(wp, d.b, cycle) || waits(wp, d.dest, cycle)) {
      wp.blocked = 'mem';
      return false;
    }
    if ((d.kind === 'ld' || d.kind === 'st') && this.memFree > cycle) {
      wp.blocked = 'unit';
      return false;
    }
    return true;
  }

  /** The scheduler: the next ready warp after the one that issued last (-1: none). */
  private pick(cycle: number): number {
    for (let n = 1; n <= this.nWarps; n++) {
      const k = (this.last + n + this.nWarps) % this.nWarps;
      const wp = this.warps[k];
      if (wp && this.ready(wp, cycle)) {
        return k;
      }
    }
    return -1;
  }

  /** Run card cycle `cycle` on this SM. Returns the instruction issued, or null. */
  step(cycle: number): gpuref.GpuStep | null {
    const k = this.pick(cycle);
    const wp = this.warps[k];
    if (!wp) {
      if (!this.done) {
        this.stallCycles++;
      }
      return null;
    }
    const { ref } = wp;
    const before = ref.pc;
    const s = ref.issue(wp.next ?? undefined);
    this.last = k;
    this.instructions++;
    this.issued[k] = (this.issued[k] ?? 0) + 1;
    this.idleLaneSlots += this.warpLanes - gpuref.popcount(s.mask);
    this.drainAt = Math.max(this.drainAt, cycle + 1 + WARP_DRAIN);

    // The timing is the SM's: the step is a new object each time, so it is finished here.
    s.startCycle = cycle;
    s.sm = this.index;
    s.warp = k;
    if (s.kind === 'ld' || s.kind === 'st') {
      this.access(wp, s, cycle);
    } else if (s.kind === 'br') {
      schedule(wp, { name: s.name, taken: ref.pc !== before + 4, cycle });
    } else if (s.kind === 'sys') {
      schedule(wp, { name: s.name, taken: false, cycle });
      this.release(cycle);
    }
    return s;
  }

  /** A load or store: the memory unit is busy for its rounds, a load's register waits for the data. */
  private access(wp: Warp, s: gpuref.GpuStep, cycle: number): void {
    const { lastAddrs } = wp.ref,
      acc = s.kind === 'ld' ? this.memsys.load(this.index, lastAddrs, cycle) : this.memsys.store(lastAddrs);
    this.memFree = cycle + acc.rounds;
    this.conflictCycles += acc.rounds - 1;
    if (s.dest !== null && acc.latency > 0) {
      wp.pending[s.dest] = cycle + acc.latency;
    }
    s.cost = acc.rounds;
    s.banks = acc.perBank;
    s.stall = acc.rounds > 1 ? 'bank' : null;
  }

  /** Let the warps go once every warp that is not done waits at the barrier. */
  private release(cycle: number): void {
    if (this.someAre('ready')) {
      return;
    }
    for (const x of this.warps) {
      if (x.state === 'barrier') {
        x.state = 'ready';
        x.nextIssue = cycle + 1;
      }
    }
  }
}
