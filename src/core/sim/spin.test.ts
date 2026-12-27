// An idle loop that is counted must leave the machine as the full run does: registers, memory, counters and cycles, also for what an interrupt finds afterwards.

import { assert, describe, expect, it } from 'vitest';
import { assemble } from '../../features/cpu/sim/asm';
import * as engines from '../../features/cpu/sim/engines';
import { MemSystem } from '../../features/memory/sim/memsys';
import { Machine } from '.';
import { INTC_BASE, INTC_REG, IRQ, STATUS_BASE } from './memmap';
import { must } from './must';

const FLAG = 0x30_00;
const RATE = { mul: 1296, div: 1 };

/** The start of a kernel: its interrupt handler counts at FLAG + 8 and goes back to the loop. */
const START = `
    j start
  handler:
    sw t0, ${FLAG + 16}(zero)
    sw t1, ${FLAG + 20}(zero)
    li t0, ${INTC_BASE}
    li t1, ${1 << IRQ.NIC}
    sw t1, ${INTC_REG.ACK}(t0)
    lw t1, ${FLAG + 8}(zero)
    addi t1, t1, 1
    sw t1, ${FLAG + 8}(zero)
    lw t0, ${FLAG + 16}(zero)
    lw t1, ${FLAG + 20}(zero)
    iret
  start:
    li s0, ${INTC_BASE}
    li t0, 4
    sw t0, ${INTC_REG.VECTOR}(s0)
    li t0, ${1 << IRQ.NIC}
    sw t0, ${INTC_REG.MASK}(s0)
    li t0, 1
    sw t0, ${INTC_REG.CTRL}(s0)`;

/** A kernel that polls: it looks at two flags, holds a lock for a moment and starts again. */
const POLLS = assemble(`${START}
  loop:
    lw t0, ${FLAG}(zero)
    bne t0, zero, loop
    sw zero, ${INTC_REG.CTRL}(s0)
    li t1, 1
    sw t1, ${FLAG + 4}(zero)
    lw t2, ${FLAG + 4}(zero)
    mul t2, t2, t1
    sw zero, ${FLAG + 4}(zero)
    sw t1, ${INTC_REG.CTRL}(s0)
    beq t2, t1, loop
    j loop`).program;

/** The same with a count: no round is like the one before. */
const COUNTS = assemble(`${START}
    li s1, 0
  loop:
    addi s1, s1, 1
    sw s1, ${FLAG}(zero)
    j loop`).program;

/** A round that writes to a device outside the core. */
const WRITES = assemble(`${START}
    li s1, ${STATUS_BASE}
  loop:
    sw s1, 0(s1)
    j loop`).program;

const ENGINES: Record<string, engines.EngineConfig> = {
  'in order': { kind: 'inorder', forwarding: true, cacheLines: 16, redirectPenalty: 2 },
  'in order, 2 wide': { kind: 'inorder2', forwarding: true, cacheLines: 16, redirectPenalty: 2 },
  'out of order': { kind: 'ooo', cacheLines: 16, redirectPenalty: 2 },
};

/** Ten ticks with an interrupt between some of them. `cores` 2: the second one is parked. */
function run(cfg: engines.EngineConfig, program: Uint32Array, { on, cores = 1 }: { on: boolean; cores?: number }) {
  const mem = new MemSystem({ lineBytes: 16, missPenalty: 12, l2Lines: 64, l2Penalty: 4 });
  const m = new Machine({ ramSize: 0x40_00, cpuRate: RATE, cores, ...(cores > 1 ? { mem } : {}) });
  const engine = engines.createEngine(cfg);
  assert(engine instanceof engines.InOrderEngine || engine instanceof engines.OooEngine);
  m.attach(engine, program);
  if (cores > 1) {
    m.attachCore(1, engines.createEngine(cfg), { program: new Uint32Array([0]), entry: 0x20_00, stackTop: 0x28_00 });
    m.parkCore(1, 0x20_00);
  }
  m.spin.on = on;
  const seen: unknown[] = [];
  for (let t = 0; t < 10; t++) {
    if (t % 4 === 3) {
      m.raise(IRQ.NIC);
    }
    m.advanceBaseTick();
    seen.push({
      cycle: engine.cycle,
      counters: Float64Array.from(engine.view.counters),
      regs: [...m.regs],
      parked: m.cores.map((c) => c.intc.parkedCycles),
      taken: m.intc.taken,
      latency: m.intc.lastLatency,
      ram: m.ram.slice(FLAG, FLAG + 32),
      mem: [mem.now, mem.portBusy],
      ticks: m.clock.ticks('cpu'),
    });
  }
  return { seen, skipped: m.spin.skipped };
}

describe('the idle loop, counted', () => {
  it.each(Object.entries(ENGINES))('leaves the machine as the full run does (%s)', (_, cfg) => {
    for (const cores of [1, 2]) {
      const counted = run(cfg, POLLS, { on: true, cores });
      const full = run(cfg, POLLS, { on: false, cores });
      expect(counted.skipped).toBeGreaterThan(5000);
      expect(full.skipped).toBe(0);
      expect(counted.seen).toStrictEqual(full.seen);
    }
  });

  it('is run in full when it changes something', () => {
    for (const program of [COUNTS, WRITES]) {
      const counted = run(must(ENGINES['in order'], 'the engine'), program, { on: true });
      expect(counted.skipped).toBe(0);
    }
  });
});
