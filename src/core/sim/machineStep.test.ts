// A parked core rests: its cycles are counted, not stepped, and an interrupt finds it in the state and at the cycle it would have found it.

import { describe, expect, it } from 'vitest';
import { assemble } from '../../features/cpu/sim/asm';
import { createEngine } from '../../features/cpu/sim/engines';
import { Machine } from '.';
import { INTC_BASE, INTC_REG, IRQ } from './memmap';
import { must } from './must';

const HANDLER = 0x4_00;
const COUNT = 0x30_00;

/** Counts and parks again. */
const second = assemble(`
    li t0, ${INTC_BASE}
    li t1, ${1 << IRQ.IPI}
    sw t1, ${INTC_REG.ACK}(t0)
    li t3, ${COUNT}
    lw t2, 0(t3)
    addi t2, t2, 1
    sw t2, 0(t3)
    sw t1, ${INTC_REG.PARK}(t0)
    iret`).program;

/** Works for a while, then wakes the other core, again and again. */
const first = assemble(`
    li s0, ${INTC_BASE}
    li s1, 2
    li s2, 12
  next:
    li t1, 150
  spin:
    addi t1, t1, -1
    bne t1, zero, spin
    sw s1, ${INTC_REG.IPI}(s0)
    addi s2, s2, -1
    bne s2, zero, next
    ecall`).program;

/** The parked core after each cycle. `look`: make the machine look at every core in every cycle. */
function run(kind: 'inorder' | 'ooo', look: boolean): { states: string[]; count: number } {
  const m = new Machine({ ramSize: 0x40_00, cores: 2 });
  const engine = (): ReturnType<typeof createEngine> =>
    createEngine(kind === 'ooo' ? { kind, width: 2 } : { kind, forwarding: true });
  m.attach(engine(), first);
  m.attachCore(1, engine(), { program: second, entry: HANDLER, stackTop: 0x38_00 });
  m.parkCore(1, HANDLER);
  const { intc } = must(m.cores[1], 'core 1');
  const states: string[] = [];
  for (let i = 0; i < 6000; i++) {
    if (look) {
      m.hub.version++;
    }
    m.stepCpu();
    states.push(`${intc.parked} ${intc.parkedCycles} ${intc.taken} ${intc.pending} ${m.bus.core}`);
  }
  return { states, count: new DataView(m.ram.buffer).getInt32(COUNT, true) };
}

describe('a parked core', () => {
  it.each(['inorder', 'ooo'] as const)('gives the same cycles whether it is looked at or not (%s)', (kind) => {
    const rested = run(kind, false);
    expect(rested.count).toBeGreaterThan(5);
    expect(rested).toStrictEqual(run(kind, true));
  });
});
