// The entry stubs of the logical cores. An interrupt handler has no register to spare, so each core enters by code of its own that saves t0 in the core's block and leaves the block's address in it.
// The image for a PC holds the eight pairs. The server's boot writes its 32 pairs into RAM, as a real kernel does, because the image has no room for them.

import { KERNEL_PAGEFAULT, KERNEL_PVEC, KERNEL_TIMER, KERNEL_TVEC } from '@/core/sim/memmap';
import { PCORE_BYTES, PC_SCR } from './layout';
import { clearManyAsm } from './many';
import { STUB_BYTES } from './places';
import type * as places from './places';
import { wordOf } from './shared';

/** Where the page-fault stub starts in a pair, and the word of the block it saves t0 in: the third of the registers the handler borrows. */
const PF_STUB = STUB_BYTES / 2;
const PF_T0 = 8;

/** The stubs in the image: none on a server. */
export const stubsAsm = (at: places.Places): string[] =>
  at.stubs > 0
    ? []
    : Array.from({ length: at.cores }, (_, c) => {
        const blk = at.coreBlocks + c * PCORE_BYTES;
        return [
          `ktimer_c${c}:`,
          `  sw t0, ${blk + PC_SCR}(zero)`,
          `  li t0, ${blk}`,
          '  j ktimer',
          `kpf_c${c}:`,
          `  sw t0, ${blk + PF_T0}(zero)`,
          `  li t0, ${blk}`,
          '  j kpf',
        ];
      }).flat();

/** A woken core: t0 = the offset of its entries, t2 = where its interrupts go (s0 = the core). */
export const timerVectorAsm = (at: places.Places): string[] =>
  at.stubs > 0
    ? ['  slli t0, s0, 3', '  slli t2, s0, 4', '  add t0, t0, t2', `  addi t2, t0, ${at.stubs}`]
    : ['  slli t0, s0, 2', `  addi t2, t0, ${KERNEL_TVEC}`];

/** The same for its page faults. */
export const faultVectorAsm = (at: places.Places): string[] => [
  `  addi t2, t0, ${at.stubs > 0 ? at.stubs + PF_STUB : KERNEL_PVEC}`,
];

/** What one core's block adds to the words of the stubs: `sw t0, blk(zero)` has bits 4 and up of the immediate at bit 19, `li t0, blk` has the immediate at bit 15 (isa.ts). */
const NEXT_SW = (PCORE_BYTES >> 4) << 19;
const NEXT_LI = PCORE_BYTES << 15;

/** `rd` = the instruction that jumps to `label` (clobbers t2). */
const jump = (rd: string, label: string): string[] => [
  `  la ${rd}, ${label}`,
  `  slli ${rd}, ${rd}, 15`,
  `  li t2, ${wordOf('jalr zero, zero, 0')}`,
  `  add ${rd}, ${rd}, t2`,
];

/** At the boot of a server: its queues and the cores' blocks cleared and the stubs written (clobbers t0 to t4, a0 to a3, s2). */
export const writeStubsAsm = (at: places.Places): string[] => {
  if (at.stubs === 0) {
    return [];
  }
  return [
    ...clearManyAsm(at.many),
    `  li t0, ${at.coreBlocks}`,
    `  li t1, ${at.coreBlocks + at.cores * PCORE_BYTES}`,
    'kws0:',
    '  fill zero, 0(t0)',
    '  addi t0, t0, 16',
    '  bne t0, t1, kws0',
    ...jump('a2', 'ktimer'),
    ...jump('s2', 'kpf'),
    `  li a0, ${wordOf(`sw t0, ${at.coreBlocks + PC_SCR}(zero)`)}`,
    `  li a1, ${wordOf(`addi t0, zero, ${at.coreBlocks}`)}`,
    `  li a3, ${wordOf(`sw t0, ${at.coreBlocks + PF_T0}(zero)`)}`,
    `  li t0, ${at.stubs}`,
    `  li t1, ${at.stubs + at.cores * STUB_BYTES}`,
    `  li t2, ${NEXT_SW}`,
    `  li t3, ${NEXT_LI}`,
    'kws1:',
    ...['a0', 'a1', 'a2', 'a3', 'a1', 's2'].map((r, i) => `  sw ${r}, ${4 * i}(t0)`),
    '  add a0, a0, t2',
    '  add a3, a3, t2',
    '  add a1, a1, t3',
    `  addi t0, t0, ${STUB_BYTES}`,
    '  bne t0, t1, kws1',
  ];
};

/** Where core 0's timer and page faults go. */
export const core0Vectors = (at: places.Places): { timer: number; fault: number } =>
  at.stubs > 0 ? { timer: at.stubs, fault: at.stubs + PF_STUB } : { timer: KERNEL_TIMER, fault: KERNEL_PAGEFAULT };
