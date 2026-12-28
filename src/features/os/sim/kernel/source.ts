// The kernel's source for each OS tier. Here are its title, the vectors, the boot (`kmain`) and the main loop (`kloop`, `kpoll`); the rest is in the source.*.ts files, in the order it is emitted.

import {
  DISPLAY_BASE,
  KDATA_BASE,
  KERNEL_VEC_CORES,
  KSLOT,
  KSLOT_BYTES,
  OS_HEADER_BASE,
  PAGED_TABLES,
  PCH_BASE,
  PCH_REG,
  PchPhase,
} from '@/core/sim/memmap';
import { status } from '../asmtext';
import { nicRings, nicStart } from '../nicdriver';
import { C1BUSY, KWORK, NIC_EV, RUNNING, jobTableFor, kdataEndFor } from './layout';
import { DATA_END_MANY, placesFor } from './places';
import { jobTableWalk } from './shared';
import { findSlotAsm, kflashAsm, kicopyAsm, kioutAsm, krunAsm } from './source.ingest';
import { bootMemoryAsm } from './source.start';
import type { SourceCtx, SourceOpts } from './types';

/** The options of `kernelSource` and the places that follow from them. */
const sourceCtx = (o: SourceOpts): SourceCtx => {
  const { paged, pre, smp, wide = false } = o;
  /** Where the job table is and where it ends: the tiers with a frame map (OS 3 and up) keep it above the frame map (`JT_BASE`), the others at `KDATA_BASE`. */
  const tier = 1 + Number(paged) + Number(pre); // the preemptive kernels are paged too
  const table = jobTableFor(tier);
  const KEND = wide ? DATA_END_MANY : kdataEndFor(tier, smp);
  return {
    ...o,
    at: placesFor(smp, wide),
    jt: jobTableWalk(pre),
    KD: table.base,
    JT_END: table.base + table.slots * KSLOT_BYTES,
    TBL: PAGED_TABLES,
    KEND,
    KEND_PAGE: (KEND + 255) & ~255,
    smp2: smp && !pre, // core 1 of the multicore OS 2
  };
};

/** `kernelSource`: a part of its code. */
const kernelTitle = (ctx: SourceCtx): string => {
  const { paged, pre, smp, thr } = ctx;
  if (pre) {
    if (thr) {
      return '# OS v4 kernel (preemptive on every core, threaded jobs)';
    }
    if (smp) {
      return '# OS v3 kernel (preemptive on every core)';
    }
    return '# OS v3 kernel (preemptive: several programs, each in its own address space)';
  }
  if (smp) {
    return '# OS v2 kernel (paged, two cores: one program per core)';
  }
  if (paged) {
    return '# OS v2 kernel (paged: one address space per program)';
  }
  return '# OS v1 kernel (single-task resident)';
};

/** `kernelSource`: the boot: clear the kernel's data, set up the memory and the other cores, then the network card. */
const bootAsm = (ctx: SourceCtx): string[] => {
  const { pre, KD, JT_END, KEND } = ctx;
  return [
    'kmain:',
    '  li sp, 65536',
    `  li s0, ${PCH_BASE}`,
    `  li t0, ${KDATA_BASE}`,
    `  li t1, ${KEND}`,
    'kzero:',
    '  sw zero, 0(t0)',
    '  addi t0, t0, 4',
    '  bne t0, t1, kzero',
    ...(pre
      ? [`  li t0, ${KD}`, `  li t1, ${JT_END}`, 'kzjt:', '  sw zero, 0(t0)', '  addi t0, t0, 4', '  bne t0, t1, kzjt']
      : []),
    ...bootMemoryAsm(ctx),
    ...nicRings(pre),
    ...(pre ? ['  j nc_start'] : nicStart(false)),
  ];
};

/**
 * The boot of the preemptive kernels comes last in the image and is used once. The image may reach into the network card's area there (`NICA`): the first thing the
 * resident part does (`nc_start`) is to clear that area.
 */
const bootLastAsm = (ctx: SourceCtx): string[] => (ctx.pre ? bootAsm(ctx) : []);

/** Where the timer's interrupt goes on core 0. */
const timerEntry = ({ pre, smp, wide }: SourceCtx): string => {
  if (!pre) {
    return 'ktimeout';
  }
  if (wide === true) {
    return 'kfault'; // (not used: a server's cores have stubs in RAM, stubs.ts)
  }
  return smp ? 'ktimer_c0' : 'ktimer';
};

/** The vectors of the second core and up: `KERNEL_SECONDARY` = + 20, then each core's timer and page-fault entries. */
const coreVectorsAsm = ({ pre, smp, wide }: SourceCtx): string[] => {
  if (!smp || !pre) {
    return [];
  }
  const cores = Array.from({ length: wide === true ? 0 : KERNEL_VEC_CORES }, (_, c) => c);
  return [
    'k_sec_vec:',
    '  j k3entry',
    'k_spare_vec:',
    '  j kfault',
    ...cores.flatMap((c) => [`k_tvec${c}:`, `  j ktimer_c${c}`]),
    ...cores.flatMap((c) => [`k_pvec${c}:`, `  j kpf_c${c}`]),
  ];
};

/** `kernelSource`: the code from `k_entry` on. */
const kEntryAsm = (ctx: SourceCtx): string[] => {
  const { pre, smp, smp2, wide } = ctx;
  return [
    kernelTitle(ctx),
    'k_entry:',
    '  j kmain',
    'k_done_vec:', // KERNEL_DONE = KERNEL_BASE + 4: the ROM epilogue lands here when a job ends
    '  j kdone',
    'k_fault_vec:', // KERNEL_FAULT = KERNEL_BASE + 8: the CPU is sent here when a job wrote to protected memory
    '  j kfault',
    'k_pf_vec:', // KERNEL_PAGEFAULT = KERNEL_BASE + 12: the MMU sends the CPU here on a page fault
    smp && pre && wide !== true ? '  j kpf_c0' : '  j kpf',
    'k_timer_vec:', // KERNEL_TIMER = KERNEL_BASE + 16: the timer went off, the end of a slice (OS 3 and up) or of a job's time
    `  j ${timerEntry(ctx)}`,
    ...(smp2 ? ['k_sec_vec:', '  j k2entry', 'k_pf1_vec:', '  j kpf1'] : []), // KERNEL_SECONDARY = + 20, KERNEL_PAGEFAULT1 = + 24
    ...coreVectorsAsm(ctx),
    ...(pre ? nicStart(true) : bootAsm(ctx)),
    'kloop:',
    ...(pre ? [`  sw zero, ${KWORK}(zero)`] : []), // what happens from here on is for the next turn
    `  li s0, ${PCH_BASE}`,
    `  li s3, ${OS_HEADER_BASE}`,
    `  lw s1, ${PCH_REG.BOOT_DEV}(s0)`,
  ];
};

/** `kernelSource`: the code from `kpoll` on. */
const kpollAsm = (ctx: SourceCtx): string[] => {
  const { pre, smp2 } = ctx;
  return [
    // the network driver: segments that came in, results that go out. OS 3 and up (interrupts on) run it when the handler or the end of a network job has set the flag; the others poll on each pass.
    ...(pre
      ? [`  lw t0, ${NIC_EV}(zero)`, '  beq t0, zero, knoev', `  sw zero, ${NIC_EV}(zero)`, '  call knic', 'knoev:']
      : ['  call knic']),
    `  lw t0, ${PCH_REG.PHASE}(s0)`,
    `  li t1, ${PchPhase.OsIdle}`,
    '  beq t0, t1, kpoll',
    ...(pre ? [`  lw t2, ${RUNNING}(zero)`, '  bne t2, zero, kpoll'] : []), // programs still running: the phase stays "running"
    ...(smp2 ? [`  lw t2, ${C1BUSY}(zero)`, '  bne t2, zero, kpoll'] : []), // core 1 still runs a job
    `  sw t1, ${PCH_REG.PHASE}(s0)`,
    `  li a3, ${DISPLAY_BASE}`,
    ...status('OS READY', 'a3'),
    'kpoll:',
    `  lw t0, ${PCH_REG.STATUS}(s0)`,
    '  andi t1, t0, 1',
    '  beq t1, zero, krun', // no key in the port
    '  andi t1, t0, 8',
    '  beq t1, zero, krun', // not enumerated yet
    `  lw a0, ${PCH_REG.KEY_ID}(s0)`,
    '  call find_slot',
    `  lw t0, ${PCH_REG.STATUS}(s0)`,
    '  beq a0, zero, knew',
    `  lw t1, ${KSLOT.STATE}(a0)`,
    '  li t2, 4',
    '  bne t1, t2, krun', // queued or running: nothing to do for this key
    '  andi t1, t0, 2',
    '  bne t1, zero, kfree', // the flash landed: the slot is free again
    '  andi t1, t0, 16',
    '  bne t1, zero, krun', // flash in progress
    '  call kflash',
    '  j kloop',
    'kfree:', // (a job that the game took back ends here too, `claimJob`)
    `  sw zero, ${KSLOT.STATE}(a0)`,
    '  j kloop',
    'knew:',
    '  andi t1, t0, 2',
    '  bne t1, zero, krun', // the key already holds a result (not one of ours)
    '  call kingest',
    '  j kloop',
  ];
};

/** The kernel's source: `paged` is OS 2, which gives each program an address space (docs/VM.md) instead of guarding the OS with the memory protection unit. */
export function kernelSource(o: SourceOpts): string {
  const ctx = sourceCtx(o);
  return [
    ...kEntryAsm(ctx),
    ...kpollAsm(ctx),
    ...krunAsm(ctx),
    ...kflashAsm(ctx),
    ...kicopyAsm(ctx),
    ...kioutAsm(ctx),
    ...findSlotAsm(ctx),
    ...bootLastAsm(ctx),
  ].join('\n');
}
