// The kernel's source: the memory set up at boot, by OS tier (the frame map and the other cores, the second core of OS 2, the protection unit of OS 1).

import {
  INTC_BASE,
  INTC_REG,
  IRQ,
  KSLOT_BYTES,
  KERNEL_BASE,
  KERNEL_PAGEFAULT,
  MMU_BASE,
  MMU_REG,
  MPU_BASE,
  MPU_REG,
  OS_HEADER_BASE,
  PAGED_TABLES,
  PCH_REG,
  PteBit,
  USER_BASE,
} from '@/core/sim/memmap';
import {
  ARENA1,
  CURP,
  FMAP,
  FMAP_FIRST,
  FRAME_END,
  FRAME_FIRST,
  FREE_FRAMES,
  HINT,
  JT_BASE,
  JT_TOP,
  NFRAMES,
  PCB,
  PC_CURP,
  RESERVED_FRAME,
  SETS_AT,
  SET_BYTES,
  SET_LOW,
  SET_OS,
  OS_PAGES,
  SMPON,
  SMP_MIN_FRAMES,
  kdataEndFor,
} from './layout';
import { poolInit3 } from './preempt.blocks';
import { poolInit } from './blocks';
import { fixedTables } from './paging';
import type { Places } from './places';
import { clearLines } from './shared';
import { core0Vectors, writeStubsAsm } from './stubs';
import { watchVector } from './watchdog';
import type { SourceCtx } from './types';

/** At boot: the sets of page tables, with the entries that are the same for every program. */
const tableSetsAsm = (at: Places): string[] => [
  `  li t0, ${SETS_AT}`,
  `  li t1, ${at.setsEnd}`,
  ...clearLines('kts0', 't0', 't1'),
  `  li t0, ${SETS_AT}`,
  'kts1:',
  `  addi t1, t0, ${SET_LOW}`,
  `  addi t3, t1, ${4 * 16}`,
  `  li t2, ${PteBit.Valid | PteBit.Exec}`,
  'kts2:', // the ROM: read, run
  '  sw t2, 0(t1)',
  '  addi t1, t1, 4',
  '  addi t2, t2, 256',
  '  bne t1, t3, kts2',
  // the OS: read and run, and only what a program runs of it when it ends: the vectors, and the first lines of `kdone` (after them the addresses are physical)
  `  li t1, ${KERNEL_BASE + (PteBit.Valid | PteBit.Exec)}`,
  `  sw t1, ${SET_OS + 4 * ((KERNEL_BASE >> 8) - OS_PAGES)}(t0)`,
  '  la t1, kdone',
  '  srli t1, t1, 8',
  `  addi t2, t1, ${-OS_PAGES}`,
  '  slli t2, t2, 2',
  '  add t2, t2, t0',
  '  slli t1, t1, 8',
  `  addi t1, t1, ${PteBit.Valid | PteBit.Exec}`,
  `  sw t1, ${SET_OS}(t2)`,
  '  addi t1, t1, 256',
  `  sw t1, ${SET_OS + 4}(t2)`,
  `  addi t0, t0, ${SET_BYTES}`,
  `  li t1, ${at.setsEnd}`,
  '  bne t0, t1, kts1',
];

/** `kernelSource`: the code from `knf` on. */
const knf3Asm = (at: Places): string[] => [
  // how many frames the machine has (the PCH knows the installed RAM), at most the 20-bit virtual space
  `  lw t0, ${PCH_REG.RAM_KB}(s0)`,
  '  slli t0, t0, 2',
  `  li t1, ${FRAME_END}`,
  '  blt t0, t1, knf',
  '  mv t0, t1',
  'knf:',
  `  sw t0, ${NFRAMES}(zero)`,
  `  li t1, ${FMAP_FIRST}`,
  `  sw t1, ${HINT}(zero)`,
  `  li t1, ${JT_BASE + KSLOT_BYTES}`,
  `  sw t1, ${JT_TOP}(zero)`,
  `  li t2, ${(PAGED_TABLES >> 8) - FRAME_FIRST + at.poolFirstFrame - at.osFramesEnd}`, // the free small frames: below the OS's, and above them up to the first 16K block
  `  sw t2, ${at.jobFrames + FREE_FRAMES}(zero)`,
  // the frame map: zero, then reserve the OS's frames and everything beyond the RAM
  `  li t0, ${FMAP}`,
  `  li t1, ${FMAP + 4 * FRAME_END}`,
  'kmz0:',
  '  sw zero, 0(t0)',
  '  addi t0, t0, 4',
  '  bne t0, t1, kmz0',
  `  li t3, ${RESERVED_FRAME}`,
  `  li t0, ${FMAP + 4 * (PAGED_TABLES >> 8)}`,
  `  li t1, ${FMAP + 4 * at.osFramesEnd}`,
  'kmr0:',
  '  sw t3, 0(t0)',
  '  addi t0, t0, 4',
  '  bne t0, t1, kmr0',
  `  lw t2, ${NFRAMES}(zero)`,
  '  slli t0, t2, 2',
  `  li t4, ${FMAP}`,
  '  add t0, t0, t4',
  `  li t1, ${FMAP + 4 * FRAME_END}`,
  '  bge t0, t1, kmr1',
  'kmr2:',
  '  sw t3, 0(t0)',
  '  addi t0, t0, 4',
  '  bne t0, t1, kmr2',
  'kmr1:',
  ...poolInit3(at),
  ...tableSetsAsm(at),
  ...writeStubsAsm(at),
];

/** `kernelSource`: what the first context, the page faults and the interrupts need. The kernel's context runs with physical addresses; translation is for the programs. */
const kt3Asm = (ctx: SourceCtx): string[] => {
  const { smp, at } = ctx,
    vectors = core0Vectors(at);
  return [
    `  li t0, ${at.kernelPcb}`,
    `  sw t0, ${smp ? at.coreBlocks + PC_CURP : CURP}(zero)`,
    ...(smp ? ['  li t3, 1', `  sw t3, ${PCB.CORE}(t0)`] : []), // core 0 runs the kernel's context
    `  li t2, ${MMU_BASE}`,
    `  li t0, ${vectors.fault}`,
    `  sw t0, ${MMU_REG.VECTOR}(t2)`,
    '  li t1, 1',
    `  li t2, ${INTC_BASE}`,
    `  li t0, ${vectors.timer}`,
    `  sw t0, ${INTC_REG.VECTOR}(t2)`,
    `  li t0, ${(1 << IRQ.TIMER) | (1 << IRQ.NIC) | (1 << IRQ.USB) | (smp ? 1 << IRQ.IPI : 0)}`,
    `  sw t0, ${INTC_REG.MASK}(t2)`, // the timer, the NIC and the USB port (core 0 takes the devices' lines)
    `  sw t1, ${INTC_REG.CTRL}(t2)`, // interrupts on: the timer only fires while a program runs, the NIC's line whenever it has something
  ];
};

/** `kernelSource`: a part of its code. */
const wakeCoresAsm = (ctx: SourceCtx): string[] => {
  const { smp } = ctx;
  return smp
    ? [
        `  lw t3, ${INTC_REG.CORES}(t2)`,
        '  li t4, 1',
        '  sll t4, t4, t3',
        '  addi t4, t4, -2',
        `  sw t4, ${INTC_REG.IPI}(t2)`,
      ]
    : [];
};

/** `kernelSource`: the boot of OS 2: how many frames there are, core 1's arena, the page tables and the page-fault handler. */
const pagedMemoryAsm = (ctx: SourceCtx): string[] => {
  const { smp, TBL, KEND_PAGE } = ctx;
  return [
    `  lw t0, ${PCH_REG.RAM_KB}(s0)`,
    '  slli t0, t0, 2',
    `  li t1, ${FRAME_END}`,
    '  blt t0, t1, knf',
    '  mv t0, t1',
    'knf:',
    '  li t1, 256',
    '  blt t1, t0, knt', // no RAM above the OS: the last frame for a program is below the tables
    `  li t0, ${TBL >> 8}`,
    'knt:',
    `  sw t0, ${NFRAMES}(zero)`,
    ...(smp
      ? [
          // a second core and the RAM for its arena: jobs go to core 1 when it is free
          `  li t2, ${INTC_BASE}`,
          `  lw t1, ${INTC_REG.CORES}(t2)`,
          '  li t2, 2',
          '  blt t1, t2, ksm',
          `  li t2, ${SMP_MIN_FRAMES}`,
          '  blt t0, t2, ksm',
          '  li t1, 1',
          `  sw t1, ${SMPON}(zero)`,
          ...fixedTables('f1', ARENA1, KEND_PAGE), // core 1's page tables
          'ksm:',
        ]
      : []),
    ...poolInit(smp),
    ...fixedTables('f', TBL, KEND_PAGE), // the page tables' entries that no job changes
    // the MMU sends page faults to kpf
    `  li t2, ${MMU_BASE}`,
    `  li t0, ${KERNEL_PAGEFAULT}`,
    `  sw t0, ${MMU_REG.VECTOR}(t2)`,
    ...watchVector,
  ];
};

/** `kernelSource`: the code from `knf` on. */
export const bootMemoryAsm = (ctx: SourceCtx): string[] => {
  const { paged, pre } = ctx;
  if (pre) {
    return [...knf3Asm(ctx.at), ...kt3Asm(ctx), ...wakeCoresAsm(ctx)];
  }
  if (paged) {
    return pagedMemoryAsm(ctx);
  }
  return [
    // memory protection: the boot ROM, and the OS's own header, kernel and job table, are not the jobs' to write
    `  li t2, ${MPU_BASE}`,
    `  li t0, ${USER_BASE}`,
    `  sw zero, ${MPU_REG.R0_LO}(t2)`,
    `  sw t0, ${MPU_REG.R0_HI}(t2)`,
    `  li t0, ${OS_HEADER_BASE}`,
    `  sw t0, ${MPU_REG.R1_LO}(t2)`,
    `  li t0, ${kdataEndFor(1)}`,
    `  sw t0, ${MPU_REG.R1_HI}(t2)`,
    ...watchVector,
  ];
};
