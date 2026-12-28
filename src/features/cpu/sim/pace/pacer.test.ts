// A machine goes from its pipelines to paced engines and back at any moment (features/cpu/MULTICORE.md "A machine out of view runs at a learned pace"): the
// programs must not notice. Registers and memory are those of the reference interpreter, whatever the moments are.

import { describe, expect, it, vi } from 'vitest';
import { Machine, Prng } from '@/core/sim';
import { INTC_BASE, INTC_REG, IRQ, TIMER_BASE, TIMER_REG } from '@/core/sim/memmap';
import { assemble } from '../asm';
import { createEngine } from '../engines';
import type * as engineTypes from '../engines';
import { DATA_BASE, genData, genProgram } from '../engines/testgen';
import { runRef } from '../engines/testutil';
import { PacedEngine } from './paced';
import { Pacer } from './pacer';
import { PaceTable } from './table';
import type * as tableTypes from './table';

/** A map that is sure of itself: the pacer changes over as soon as it may. */
class SureTable extends PaceTable {
  // oxlint-disable-next-line eslint/class-methods-use-this -- it replaces the one of the map
  override knows(): boolean {
    return true;
  }
}

const WORK: tableTypes.Workload = { name: 'work', run: 1, enough: 100 };
const CACHES = { cacheLines: 8, icacheLines: 4, missPenalty: 12, l2Lines: 16 };
const WIDE = { width: 2, robSize: 16, schedSize: 8, fetchQueue: 8 };
const KINDS = {
  unpipelined: { kind: 'unpipelined' },
  'in order': { kind: 'inorder', forwarding: true, ...CACHES },
  'in order without forwarding': { kind: 'inorder', forwarding: false },
  'out of order': { kind: 'ooo', ...WIDE, ...CACHES },
  'out of order with threads': { kind: 'ooo', ...WIDE, ...CACHES, threads: 2 },
} satisfies Record<string, engineTypes.EngineConfig>;
const ALL = Object.entries(KINDS);

const pacerOf = (m: Machine, table: PaceTable = new SureTable()): Pacer =>
  new Pacer({ machine: m, workloadOf: () => WORK, table: () => table });

/** Runs `m` until its programs are over. At random moments somebody looks at it or away; `each` comes before a cycle. Returns how often it changed over. */
function runLookedAt(m: Machine, r: Prng, each: (cycle: number) => void = () => null): number {
  const pacer = pacerOf(m);
  let next = 0,
    changes = 0,
    was = false;
  for (let i = 0; !m.cores.every((c) => c.engine?.halted === true); i++) {
    if (i > 200_000) {
      throw new Error('did not halt');
    }
    if (i === next) {
      pacer.begin(r.next() < 0.6);
      next = i + 1 + r.nextInt(80);
    }
    each(i);
    m.stepCpu();
    changes += pacer.paced === was ? 0 : 1;
    was = pacer.paced;
  }
  return changes;
}

function put(m: Machine, data: Uint8Array): void {
  m.ram.set(data, DATA_BASE);
}

const HANDLER = `
isr:
  sw t0, 0xf00(zero)
  sw t1, 0xf04(zero)
  li t0, ${INTC_BASE}
  li t1, ${1 << IRQ.NIC}
  sw t1, ${INTC_REG.ACK}(t0)
  lw t1, 0xf08(zero)
  addi t1, t1, 1
  sw t1, 0xf08(zero)
  lw t0, 0xf00(zero)
  lw t1, 0xf04(zero)
  iret
`;
/** Counts to 2000 in memory with interrupts on. */
const COUNTS = `
  la t0, isr
  li t1, ${INTC_BASE}
  sw t0, ${INTC_REG.VECTOR}(t1)
  li t0, ${1 << IRQ.NIC}
  sw t0, ${INTC_REG.MASK}(t1)
  li t0, 1
  sw t0, ${INTC_REG.CTRL}(t1)
  li s0, 2000
  li s1, 0x2000
again:
  lw t0, 0(s1)
  addi t0, t0, 1
  sw t0, 0(s1)
  addi s0, s0, -1
  bne s0, zero, again
  ecall
`;
/** Adds 1 to a shared word 200 times, then waits until both threads are done. */
const TEAM = assemble(`
  li s1, 0x2000
  li s0, 200
  li t0, 1
again:
  amoadd t1, t0, (s1)
  addi s0, s0, -1
  bne s0, zero, again
wait:
  lw t1, 0(s1)
  li t2, 400
  bne t1, t2, wait
  ecall
`).program;

const word = (m: Machine, a: number): number => new DataView(m.ram.buffer).getInt32(a, true);

/** Runs `m` with an interrupt now and then, while it counts. Returns how many there were. */
function runInterrupted(m: Machine, r: Prng): number {
  let raised = 0;
  runLookedAt(m, r, (i) => {
    if (i > 200 && i % 150 === 0 && word(m, 0x20_00) < 1900) {
      m.intc.raise(IRQ.NIC);
      raised++;
    }
  });
  return raised;
}

/** Its timer wakes it from its sleep 30 times; between two of them it goes round and does nothing. */
const SLEEPS = `
  la t0, isr
  li t1, ${INTC_BASE}
  sw t0, ${INTC_REG.VECTOR}(t1)
  li t0, ${1 << IRQ.TIMER}
  sw t0, ${INTC_REG.MASK}(t1)
  li t0, 1
  sw t0, ${INTC_REG.CTRL}(t1)
  li t0, ${TIMER_BASE}
  li t1, 700
  sw t1, ${TIMER_REG.INTERVAL}(t0)
wait:
  lw t1, 0xf08(zero)
  li t2, 30
  bne t1, t2, wait
  ecall
`;

/** Runs two cores for 30 ticks of the clock, out of view. `alone`: whether the clock says that nothing but the processor has work. */
function runTicks(alone: boolean): unknown {
  const m = new Machine({ cores: 2, cpuRate: { mul: 1296, div: 1 } }),
    sleeps = assemble(SLEEPS + HANDLER.replace(String(1 << IRQ.NIC), String(1 << IRQ.TIMER))).program;
  m.attach(createEngine(KINDS['in order']), sleeps);
  m.attachCore(1, createEngine(KINDS['in order']), { program: TEAM, entry: 0x10_00, stackTop: m.ram.length - 0x10_00 });
  const pacer = pacerOf(m);
  if (!alone) {
    vi.spyOn(m.clock, 'alone').mockReturnValue(0);
  }
  for (let t = 0; t < 30; t++) {
    pacer.begin(true);
    m.clock.advanceBaseTick();
  }
  return {
    ram: m.ram,
    clock: [m.clock.subTicks, m.clock.ticks('cpu'), m.mem?.now],
    cores: m.cores.map(({ regs, engine, intc, timer }) => ({
      regs,
      counters: engine instanceof PacedEngine ? [...engine.view.counters] : [],
      cycle: engine?.cycle,
      taken: [intc.taken, intc.parkedCycles, timer.count, timer.fired],
    })),
  };
}

describe('a machine at a learned pace', () => {
  it('does the same when the clock does not call it for each cycle', () => {
    const called = runTicks(false);
    expect(called).toHaveProperty('cores.0.taken.3', 30);
    expect(runTicks(true)).toStrictEqual(called);
  });
});

describe('a machine that goes to a learned pace and back', () => {
  it.each(ALL)('%s: random programs end as on the reference', (_, kind) => {
    let changes = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const src = genProgram(seed, 40, true),
        ref = runRef(src, genData(seed)),
        m = new Machine();
      m.attach(createEngine(kind), assemble(src).program);
      put(m, genData(seed));
      changes += runLookedAt(m, new Prng(seed));
      expect([...m.regs], `seed ${seed}`).toStrictEqual(ref.regs);
      expect(m.ram.slice(0, ref.mem.length), `seed ${seed}`).toStrictEqual(ref.mem);
    }
    expect(changes).toBeGreaterThan(12);
  });

  it.each(ALL)('%s: every interrupt is taken once', (_, kind) => {
    for (let seed = 1; seed <= 10; seed++) {
      const m = new Machine();
      m.attach(createEngine(kind), assemble(COUNTS + HANDLER).program);
      const raised = runInterrupted(m, new Prng(seed));
      expect(word(m, 0x20_00)).toBe(2000);
      expect(raised).toBeGreaterThan(3);
      expect(word(m, 0xf_08)).toBe(raised);
    }
  });

  it.each([KINDS['in order'], KINDS['out of order with threads']])(
    '$kind: two threads of a core that wait for each other',
    (kind) => {
      for (let seed = 1; seed <= 10; seed++) {
        const m = new Machine({ cores: 2 });
        m.attach(createEngine(kind), TEAM);
        m.attachThread(1, 0, { program: TEAM, entry: 0x10_00, stackTop: m.ram.length - 0x10_00 });
        expect(runLookedAt(m, new Prng(seed))).toBeGreaterThan(0);
        expect(word(m, 0x20_00)).toBe(400);
      }
    },
  );

  it('two cores that wait for each other', () => {
    const m = new Machine({ cores: 2 });
    m.attach(createEngine(KINDS['in order']), TEAM);
    m.attachCore(1, createEngine(KINDS['in order']), {
      program: TEAM,
      entry: 0x10_00,
      stackTop: m.ram.length - 0x10_00,
    });
    expect(runLookedAt(m, new Prng(3))).toBeGreaterThan(0);
    expect(word(m, 0x20_00)).toBe(400);
  });
});
