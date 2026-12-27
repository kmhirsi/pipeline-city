// A card of a server goes from one job to the next at once (OS.md "One card, one job"), and the programs that can run do not wait for a core that sleeps.
import { describe, expect, it } from 'vitest';
import { GPU_REG, JOB_ROW, JobState, KERNEL_BASE } from '@/core/sim/memmap';
import { assemble } from '@/features/cpu/sim/asm';
import { serverRig, submitAll, until } from '@/features/cpu/sim/multicore/serverkit';
import { must } from '@/features/cpu/sim/must';
import { generate } from '@/features/jobs/sim/gen';
import type { Game } from '@/worker/game/game';
import { lastLine } from '@/worker/game/kernel.testkit';
import { PCB, PCBS } from './layout';
import { placesFor } from './places';

const booted = (os: string): Game => {
  const g = serverRig({ cpu: 'cpus1', sockets: 1, os, more: ['gpus1'] });
  g.powerButton();
  until(g, () => g.currentPhase() === 'idle-os');
  return g;
};

const cardJob = (g: Game, template: string, seed: number): { program: Uint32Array; want: string } => {
  const { program, meta } = generate(template, seed, { row: JOB_ROW, scale: 2, hosted: true, gpu: g.gpuTarget() });
  return { program, want: lastLine(meta.expectedText) };
};

const cardAt = (g: Game): number => must(g.gpuTarget(), 'a graphics card').base;
const owner = (g: Game): number => g.machine.bus.load32(cardAt(g) + GPU_REG.OWNER);

/** The contexts that jobs have now. */
const taken = (g: Game, os: string): number =>
  Array.from({ length: placesFor(os === 'os4', true).contexts }, (_, c) =>
    g.machine.bus.load32(PCBS + c * PCB.BYTES + PCB.SLOT),
  ).filter((slot) => slot !== 0).length;

/** On OS 3 one thread asks for the card and then faults, on OS 4 the second thread faults while the first one waits for the card. */
const SYSTEMS = [
  { os: 'os3', head: '' },
  { os: 'os4', head: 'addi zero, zero, 2\n  bne a0, zero, late' },
];
const TEMPLATES = ['gpu.vadd', 'gpu.saxpy', 'gpu.vadd', 'gpu.saxpy', 'gpu.vadd', 'gpu.saxpy'];

describe.each(SYSTEMS)('the card of a server with $os', { timeout: 60_000 }, ({ os, head }) => {
  it('goes to the next job that waits as soon as its job ends', () => {
    const g = booted(os);
    const jobs = TEMPLATES.map((t, k) => cardJob(g, t, 11 + k));
    const { states, text } = submitAll(
      g,
      jobs.map((j) => j.program),
    );
    const owners: number[] = [];
    until(g, () => {
      owners.push(owner(g));
      return states().every((s) => s === JobState.Result);
    });
    expect(jobs.map((_, k) => text(k))).toStrictEqual(jobs.map((j) => j.want));
    const used = owners.slice(
      owners.findIndex((o) => o !== 0),
      owners.findLastIndex((o) => o !== 0),
    );
    expect(used.filter((o) => o === 0).length / used.length).toBeLessThan(0.02);
  });

  it('is not waited for by a job that was killed', () => {
    const g = booted(os);
    const long = cardJob(g, 'gpu.mandel', 11),
      next = cardJob(g, 'gpu.vadd', 12);
    const bad = assemble(`${head}
  li t0, ${cardAt(g)}
  lw t1, 0(t0)
late:
  li t0, 3000
count:
  addi t0, t0, -1
  bne t0, zero, count
  li t0, ${KERNEL_BASE}
  sw zero, 0(t0)`).program;
    const { states, text } = submitAll(g, [long.program, bad, next.program]);
    until(g, () => states().every((s) => s === JobState.Result));
    expect([0, 1, 2].map((k) => text(k))).toStrictEqual([long.want, 'SEGFAULT', next.want]);
    until(g, () => g.currentPhase() === 'idle-os');
    expect(taken(g, os)).toBe(0);
    expect(owner(g)).toBe(0);
  });
});

describe('threads and the card of a server', { timeout: 60_000 }, () => {
  it('two jobs of eight threads and the jobs of the card all end on eight logical cores', () => {
    const g = booted('os4');
    const threads = [31, 32].map((seed) => {
      const { program, meta } = generate('hpc.fft', seed, { row: JOB_ROW, scale: 2, hosted: true });
      return { program, want: lastLine(meta.expectedText) };
    });
    const jobs = [...threads, cardJob(g, 'gpu.vadd', 11), cardJob(g, 'gpu.saxpy', 12), cardJob(g, 'gpu.vadd', 13)];
    const { states, text } = submitAll(
      g,
      jobs.map((j) => j.program),
    );
    until(g, () => states().every((s) => s === JobState.Result), 20_000);
    expect(jobs.map((_, k) => text(k))).toStrictEqual(jobs.map((j) => j.want));
    until(g, () => g.currentPhase() === 'idle-os');
    expect(taken(g, 'os4')).toBe(0);
  });
});
