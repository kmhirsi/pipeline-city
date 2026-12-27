// The multicore OS 3: the big kernel lock and what the other logical cores run.

import { INTC_BASE, INTC_REG, IRQ, MMU_BASE, MMU_REG, TIMER_BASE, TIMER_REG } from '@/core/sim/memmap';
import { IDLE, KSTK, PC_CURP } from './layout';
import type { Places } from './places';
import { faultVectorAsm, stubsAsm, timerVectorAsm } from './stubs';

/** The interrupts of the other cores. */
const LINES = (1 << IRQ.TIMER) | (1 << IRQ.IPI);

/** `secondary3`: the code from `klk` on. */
const klkAsm = (at: Places): string[] => [
  // the big kernel lock for the scheduler: klk clobbers t1-t3, kuk t4
  'klk:',
  `  li t1, ${at.lock}`,
  '  li t2, 1',
  'klks:',
  '  lw t3, 0(t1)', // read first: spinning with amoswap would flood the shared L2 port and starve the holder
  '  bne t3, zero, klks',
  '  amoswap t3, t2, (t1)',
  '  bne t3, zero, klks',
  '  ret',
  'kuk:',
  `  li t4, ${at.lock}`,
  '  sw zero, 0(t4)',
  '  ret',
  // no context to run: back to the idle loop of this core
  'kpnone:',
  `  li t4, ${IDLE}`,
  '  li t3, 1',
  '  sll t3, t3, s0',
  '  amoadd t3, t3, (t4)',
  '  call kuk',
  `  li t2, ${TIMER_BASE}`,
  `  sw zero, ${TIMER_REG.INTERVAL}(t2)`, // nothing to time: the next interrupt is the one that brings work
  `  li t0, ${at.idlePcb}`,
  `  sw t0, ${at.coreBlocks + PC_CURP}(s1)`,
  `  li t2, ${MMU_BASE}`,
  `  sw zero, ${MMU_REG.CONTROL}(t2)`,
  '  slli t0, s0, 8',
  `  li sp, ${KSTK}`,
  '  sub sp, sp, t0',
  `  li t2, ${INTC_BASE}`,
  '  la t0, kidlec',
  `  sw t0, ${INTC_REG.EPC}(t2)`,
  '  iret',
  // a woken core: its vectors, row and timer, then idle
  'k3entry:',
  `  li t1, ${INTC_BASE}`,
  `  lw s0, ${INTC_REG.CORE_ID}(t1)`,
  '  slli t0, s0, 8',
  `  li sp, ${KSTK}`,
  '  sub sp, sp, t0',
  `  sw s0, ${INTC_REG.ROW_BASE}(t1)`,
  ...timerVectorAsm(at),
];

/** `secondary3`: the code from `kidlec` on. */
const kidlecAsm = (at: Places): string[] => [
  `  sw t2, ${INTC_REG.VECTOR}(t1)`,
  `  li t3, ${MMU_BASE}`,
  ...faultVectorAsm(at),
  `  sw t2, ${MMU_REG.VECTOR}(t3)`,
  `  li t2, ${LINES}`,
  `  sw t2, ${INTC_REG.MASK}(t1)`,
  '  slli t2, s0, 6',
  `  li t0, ${at.idlePcb}`,
  `  sw t0, ${at.coreBlocks + PC_CURP}(t2)`,
  `  li t2, ${IDLE}`,
  '  li t0, 1',
  '  sll t0, t0, s0',
  '  amoadd t0, t0, (t2)',
  `  li t0, ${1 << IRQ.IPI}`,
  `  sw t0, ${INTC_REG.ACK}(t1)`,
  '  li t0, 1',
  `  sw t0, ${INTC_REG.CTRL}(t1)`,
  'kidlec:',
  `  li t2, ${INTC_BASE}`,
  '  li t0, 1',
  `  sw t0, ${INTC_REG.PARK}(t2)`,
  '  j kidlec',
  ...stubsAsm(at),
];

/**
 * The multicore OS 3 (docs/OS.md "Preemption on every core"): what the other logical cores run. Each core has its own timer, vectors and block of scratch words
 * (`Places.coreBlocks`), and entry stubs that load the block's address (stubs.ts). A core without a context to run sits in `kidlec` parked and wakes for its timer or an IPI to look again.
 */
export function secondary3(at: Places): string[] {
  return [...klkAsm(at), ...kidlecAsm(at)];
}
