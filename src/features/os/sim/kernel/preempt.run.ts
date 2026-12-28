// The preemptive kernel: the contexts of a job just started, and the switch to it.

import {
  DISPLAY_BASE,
  INTC_BASE,
  INTC_REG,
  KSLOT,
  MAX_THREADS_PER_JOB,
  PCH_REG,
  PchPhase,
  USER_BASE,
} from '@/core/sim/memmap';
import { claimJob, status } from '../asmtext';
import { KWORK, PCB, PCBS, RUNNING, SET_LOW } from './layout';
import { takeContextsAsm } from './many';
import { wakeIdle } from './preempt.pick';
import { ADDI_OP, clearRow, roff } from './shared';
import type { PreemptCtx } from './types';

/** The job counts as running from here on, or `kst_gone` when the game took it back while its program was read; its context comes next. t0 = its slot (clobbers t1 to t3 and a3). */
const goAsm = ({ K }: PreemptCtx): string[] => [
  `  li t2, ${PchPhase.OsRun}`,
  `  sw t2, ${PCH_REG.PHASE}(s0)`,
  `  li a3, ${DISPLAY_BASE}`,
  ...status('RUNNING JOB', 'a3'),
  `  lw t0, ${K + 4}(zero)`, // the status text used t0
  ...claimJob('t0', 't2'),
  '  beq t2, zero, kst_gone',
  `  li t1, ${RUNNING}`,
  '  li t2, 1',
  '  amoadd t2, t2, (t1)',
  `  sw zero, ${KSLOT.DEAD}(t0)`,
];

/** The game took the job in slot t0 back: the slot is free, the contexts and the memory go back (`kst_full`), and `KWORK` makes the kernel look for the next job before it rests. */
const goneAsm = ({ thr, at }: PreemptCtx): string[] => [
  'kst_gone:',
  `  sw zero, ${KSLOT.STATE}(t0)`,
  `  sw sp, ${KWORK}(zero)`,
  ...(thr && at.many !== null ? [`  li t1, ${at.many.used}`, '  sub t2, zero, s2', '  amoadd t2, t2, (t1)'] : []),
  '  j kst_full',
];

/** Goes to `kst_full` when there are fewer free contexts than the job has threads (s2). A server keeps their number. */
const freeContextsAsm = ({ at }: PreemptCtx): string[] =>
  at.many === null
    ? [
        '  li t0, 0',
        `  li t1, ${PCBS}`,
        `  li t4, ${at.kernelPcb}`,
        'kst_cf:',
        `  lw t2, ${PCB.SLOT}(t1)`,
        '  bne t2, zero, kst_cn',
        `  lw t2, ${PCB.CORE}(t1)`,
        '  bne t2, zero, kst_cn',
        '  addi t0, t0, 1',
        'kst_cn:',
        `  addi t1, t1, ${PCB.BYTES}`,
        '  bne t1, t4, kst_cf',
        '  blt t0, s2, kst_full', // not enough free contexts: the job waits
      ]
    : takeContextsAsm(at.many);

/** `preemptive`: the code from `kst_t1` on. */
const kstT1Asm = (ctx: PreemptCtx): string[] => {
  const { K } = ctx;
  return [
    // T from the program's first word (the nop addi zero, zero, T), one context per thread: free ones, all sharing the address space
    `  lw t1, ${K + 16}(zero)`,
    `  lw t1, ${SET_LOW + 4 * 16}(t1)`, // its first page
    '  srli t1, t1, 8',
    '  slli t1, t1, 8',
    '  lw t1, 0(t1)',
    '  andi t2, t1, 32767',
    `  li t3, ${ADDI_OP}`,
    '  li s2, 1',
    '  bne t2, t3, kst_t1',
    '  srli t2, t1, 15',
    '  beq t2, zero, kst_t1',
    `  li t3, ${MAX_THREADS_PER_JOB + 1}`,
    '  bge t2, t3, kst_t1',
    '  mv s2, t2',
    'kst_t1:',
    `  sw s2, ${K + 32}(zero)`,
    ...freeContextsAsm(ctx),
    ...goAsm(ctx),
    `  sw s2, ${KSLOT.LIVE}(t0)`,
    `  li a3, ${PCBS}`, // the next context to look at
    '  li s2, 0',
    'kst_c:',
  ];
};

/** `preemptive`: the code from `kst_cf2` on. */
const kstCf2Asm = (ctx: PreemptCtx): string[] => {
  const { K, at } = ctx;
  return [
    '  mv t1, a3',
    'kst_cf2:',
    `  lw t2, ${PCB.SLOT}(t1)`,
    '  bne t2, zero, kst_cx',
    `  lw t2, ${PCB.CORE}(t1)`,
    '  beq t2, zero, kst_cok',
    'kst_cx:',
    `  addi t1, t1, ${PCB.BYTES}`,
    '  j kst_cf2',
    'kst_cok:',
    `  addi a3, t1, ${PCB.BYTES}`,
    ...(at.many === null ? [] : [`  lw t3, ${at.many.top}(zero)`, '  bge t3, a3, 8', `  sw a3, ${at.many.top}(zero)`]),
    ...clearRow('t1', 0, PCB.BYTES / 16),
    '  li t2, 65536',
    '  beq s2, zero, kst_s0',
    '  slli t2, s2, 12',
    '  li t3, 524288',
    '  add t2, t2, t3', // thread k > 0: its stack is above the heap, 0x80000 + k x 4K (threadStackTop)
    'kst_s0:',
    `  sw t2, ${roff('sp')}(t1)`,
    `  sw s2, ${PCB.TIDX}(t1)`,
    `  sw s2, ${roff('a0')}(t1)`,
    `  lw t2, ${K + 32}(zero)`,
    `  sw t2, ${roff('a1')}(t1)`,
    `  li t2, ${USER_BASE}`,
    `  sw t2, ${PCB.PC}(t1)`,
    `  lw t2, ${K + 16}(zero)`,
    `  sw t2, ${PCB.TABLE}(t1)`,
  ];
};

/** `preemptive`: a part of its code. */
const kstT1ThrAsm = (ctx: PreemptCtx): string[] => {
  const { K } = ctx;
  return [
    `  sw t0, ${PCB.SLOT}(t1)`, // last: now the scheduler may take it
    '  addi s2, s2, 1',
    `  lw t2, ${K + 32}(zero)`,
    '  bne s2, t2, kst_c',
  ];
};

/** `preemptive`: the code from `kst_cf` on. A context is not the job's slot: the job table has more slots than there are contexts, so the job takes the first free one. */
const kstPAsm = (ctx: PreemptCtx): string[] => {
  const { K, at } = ctx;
  return [
    `  li t1, ${PCBS}`,
    `  li t4, ${at.kernelPcb}`,
    'kst_cf:',
    '  beq t1, t4, kst_full', // no free context: the job waits
    `  lw t2, ${PCB.SLOT}(t1)`,
    `  lw t3, ${PCB.CORE}(t1)`,
    '  or t2, t2, t3',
    `  addi t1, t1, ${PCB.BYTES}`,
    '  bne t2, zero, kst_cf',
    `  addi t1, t1, ${-PCB.BYTES}`,
    `  sw t1, ${K}(zero)`,
    ...clearRow('t1', 0, PCB.BYTES / 16),
    '  li t2, 65536',
    `  sw t2, ${roff('sp')}(t1)`,
    `  li t2, ${USER_BASE}`,
    `  sw t2, ${PCB.PC}(t1)`,
    `  lw t2, ${K + 16}(zero)`,
    `  sw t2, ${PCB.TABLE}(t1)`,
    ...goAsm(ctx),
    `  lw t1, ${K}(zero)`,
    `  sw t0, ${PCB.SLOT}(t1)`, // last: now the scheduler may take it
  ];
};

/** `preemptive`: a part of its code. */
export const kstRunAsm = (ctx: PreemptCtx): string[] => {
  const { smp, thr, at } = ctx;
  const wakePc = thr ? ['  mv t4, s2', '  call kwt4'] : wakeIdle('one', 'kst_w');
  const wake = at.many === null ? wakePc : ['  call kwidle'];
  return [
    // its context(s)
    ...(thr ? [...kstT1Asm(ctx), ...kstCf2Asm(ctx), ...kstT1ThrAsm(ctx)] : kstPAsm(ctx)),
    ...(smp
      ? [
          // a core with nothing to do takes the job. Under the lock: a core that is just going idle has either seen the job or is in `IDLE` by now
          `  li a0, ${INTC_BASE}`,
          `  sw zero, ${INTC_REG.CTRL}(a0)`,
          '  call klk',
          ...wake,
          '  call kuk',
          '  li t0, 1',
          `  sw t0, ${INTC_REG.CTRL}(a0)`,
        ]
      : []),
    ...(smp
      ? [
          // the rest of the kernel's turn has been done: look for another queued job, unless something came up
          `  lw t0, ${KWORK}(zero)`,
          '  bne t0, zero, kloop',
          '  j krun',
        ]
      : [
          // the job runs now: another one cannot go faster by being ready early. The kernel looks for it when this one ends or its slice is over
          `  sw sp, ${KWORK}(zero)`,
          `  li t0, ${INTC_BASE}`,
          `  sw zero, ${INTC_REG.CTRL}(t0)`,
          '  j kpp0',
        ]),
    ...goneAsm(ctx),
  ];
};
