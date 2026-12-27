// The driver of the cards (OS.md "One card, one job"): two jobs that want the same GPU or NPU have it one after the other, and a job that is killed leaves nothing behind on it.
import { describe, expect, it } from 'vitest';
import { assemble } from '@/features/cpu/sim/asm';
import { assembleGpu } from '@/features/gpu/sim/isa/asm';
import { generate } from '@/features/jobs/sim/gen';
import {
  CardCmd,
  GPU_BASE,
  GPU_MEM,
  GPU_REG,
  JOB_ROW,
  NPU_BASE,
  NPU_MEM,
  NPU_REG,
  NpuOp,
  TPM_BASE,
  TPM_REG,
  TpmCmd,
  USER_BASE,
} from '@/core/sim/memmap';
import { ECONOMY } from '@/features/economy/sim/economy';
import type { Game } from '@/worker/game/game';
import { lastLine, machine, submit, until } from '@/worker/game/kernel.testkit';

ECONOMY.levelGating = false;
ECONOMY.caseGating = false;

/** A job for the machine's cards: its program, and the line it must print. */
const job = (g: Game, template: string, seed: number) => {
  const { program, meta } = generate(template, seed, {
    row: JOB_ROW,
    scale: 2,
    hosted: true,
    gpu: g.gpuTarget(),
    npu: g.npuTarget(),
  });
  return { program, want: lastLine(meta.expectedText) };
};
const noLimit = (program: Uint32Array) => ({ program, limit: 0 });

const card = (g: Game): number => (g.gpuTarget() ?? g.npuTarget())?.base ?? 0;
/** What a job does with the module it uses before it is killed: a card kernel that never ends, a long list of descriptors, a long measurement. */
const START = {
  gpu1: (at: number): string[] => [
    `li t0, ${at}`,
    `li t1, ${assembleGpu('spin:\n  jmp spin').program[0] ?? 0}`,
    `sw t1, ${GPU_MEM}(t0)`,
    `sw zero, ${GPU_REG.KERNEL}(t0)`,
    `li t1, ${CardCmd.Launch}`,
    `sw t1, ${GPU_REG.CMD}(t0)`,
  ],
  npu1: (at: number): string[] => [
    `li t0, ${at + NPU_MEM}`,
    `li t1, ${NpuOp.Relu}`,
    'li t2, 400',
    'list:',
    'sw t1, 0(t0)',
    'addi t0, t0, 16',
    'addi t2, t2, -1',
    'bne t2, zero, list',
    `li t0, ${at}`,
    `sw zero, ${NPU_REG.DESC}(t0)`,
    'li t1, 400',
    `sw t1, ${NPU_REG.COUNT}(t0)`,
    `li t1, ${CardCmd.Launch}`,
    `sw t1, ${NPU_REG.CMD}(t0)`,
  ],
  tpm1: (): string[] => [
    `li t0, ${TPM_BASE}`,
    `li t1, ${USER_BASE}`,
    `sw t1, ${TPM_REG.ARG0}(t0)`,
    'li t1, 2000',
    `sw t1, ${TPM_REG.ARG1}(t0)`,
    `li t1, ${TpmCmd.Measure}`,
    `sw t1, ${TPM_REG.CMD}(t0)`,
  ],
} as const;
const MISALIGNED = 'lw t0, 1(zero)';
const killed = (g: Game, id: keyof typeof START, end: string): Uint32Array =>
  assemble([...START[id](card(g)), end].join('\n')).program;

/** A program that touches two cards, then loops for ever. */
const both = (first: number, second: number): Uint32Array =>
  assemble(`li t0, ${first}\nlw t1, 0(t0)\nli t0, ${second}\nlw t1, 0(t0)\nspin:\nj spin`).program;

/** The cycles since power-on, and those all the cores have slept. */
const coreTime = (g: Game) => ({
  parked: g.machine.cores.reduce((n, c) => n + c.intc.parkedCycles, 0),
  cycles: g.machine.cores[0]?.engine?.cycle ?? 0,
});

const ONE_CORE = [
  { os: 'os1', cpu: 'cpu1' },
  { os: 'os2', cpu: 'cpu2' },
  { os: 'os3', cpu: 'cpu2' },
] as const;
const TWO_CORES = [
  { os: 'os2', cpu: 'cpu2d' },
  { os: 'os3', cpu: 'cpu2d' },
  { os: 'os4', cpu: 'cpu2d' },
] as const;
const WORK = [
  { id: 'gpu1', templates: ['gpu.vadd', 'gpu.saxpy'] },
  { id: 'npu1', templates: ['npu.deep', 'npu.infer'] },
  { id: 'tpm1', templates: ['secure.verify', 'secure.measure'] }, // (shared: it runs the commands of the jobs one after the other)
] as const;
const on = <T extends object, U extends object>(machines: readonly T[], work: readonly U[]): (T & U)[] =>
  machines.flatMap((m) => work.map((w) => ({ ...m, ...w })));

describe('the cards', { timeout: 60_000 }, () => {
  it.each(on([ONE_CORE[2], ...TWO_CORES], WORK))(
    '$os on a $cpu: four jobs on one $id each print the right answer',
    ({ os, cpu, id, templates: [a, b] }) => {
      const g = machine(os, cpu, [id]);
      const jobs = [job(g, a, 11), job(g, b, 12), job(g, a, 13), job(g, b, 14)];
      const {
        results,
        allDone,
        killed: kills,
      } = submit(
        g,
        os,
        jobs.map(({ program }) => noLimit(program)),
      );
      until(g, allDone);
      expect(results()).toStrictEqual(jobs.map(({ want }) => want));
      expect(kills()).toBe(0);
    },
  );

  it.each(
    on([...ONE_CORE, ...TWO_CORES], [
      { id: 'gpu1', template: 'gpu.vadd' },
      { id: 'npu1', template: 'npu.infer' },
      { id: 'tpm1', template: 'secure.verify' },
    ] as const),
  )(
    '$os on a $cpu: a job killed while the $id works for it leaves it free for the next one',
    ({ os, cpu, id, template }) => {
      const g = machine(os, cpu, [id]);
      const good = job(g, template, 11);
      const { results, allDone } = submit(g, os, [
        noLimit(killed(g, id, MISALIGNED)),
        noLimit(good.program),
        { program: killed(g, id, 'spin:\nj spin'), limit: 20_000 },
        noLimit(good.program),
      ]);
      until(g, allDone);
      expect(results()).toStrictEqual(['SEGFAULT', good.want, 'SEGFAULT', good.want]);
    },
  );

  it.each([...ONE_CORE.slice(1), ...TWO_CORES])('$os on a $cpu: a job has one card, not two', ({ os, cpu }) => {
    const g = machine(os, cpu, ['gpu1']);
    const good = job(g, 'gpu.vadd', 11);
    const { results, allDone } = submit(g, os, [
      noLimit(both(GPU_BASE, NPU_BASE)),
      noLimit(both(NPU_BASE, GPU_BASE)),
      noLimit(good.program),
    ]);
    until(g, allDone);
    expect(results()).toStrictEqual(['SEGFAULT', 'SEGFAULT', good.want]);
  });

  it.each(TWO_CORES)('$os on a $cpu: a job that waits for the card leaves its core parked', ({ os, cpu }) => {
    const g = machine(os, cpu, ['gpu1']);
    const a = job(g, 'gpu.mandel', 11).program;
    const { allDone } = submit(g, os, [noLimit(a), noLimit(a)]);
    const from = coreTime(g);
    until(g, allDone);
    const to = coreTime(g);
    expect((to.parked - from.parked) / (to.cycles - from.cycles)).toBeGreaterThan(0.8);
  });
});
