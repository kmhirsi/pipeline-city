// The server's kernels (docs: features/cpu/SOCKETS.md): 8 to 32 logical cores on one processor or two. Every program gives the text it should, and gives its memory back.
import { describe, expect, it } from 'vitest';
import { DISPLAY_BASE, DISPLAY_COLS, JOB_ROW, JobState, ROM_DONE_VECTOR } from '@/core/sim/memmap';
import { generate } from '@/features/jobs/sim/gen';
import type { Game } from '@/worker/game/game';
import { assemble } from '../asm';
import { must } from '../must';
import type * as serverkitTypes from './serverkit';
import { framesInUse, serverRig, submitAll, until } from './serverkit';

type ServerParts = serverkitTypes.ServerParts;

type Job = readonly [template: string, seed: number, scale: number];

/** The last line of a text that is not empty: what the job row holds at the end. */
const lastLine = (text: string): string =>
  text
    .split('\n')
    .map((l) => l.trim())
    .findLast((l) => l !== '') ?? '';

/** Long and short programs of one line each, and some with threads. */
const mix = (n: number, long = 14): Job[] => {
  const kinds: readonly (readonly [template: string, scale: number])[] = [
    ['cli.sort', long],
    ['cli.sort', long],
    ['hpc.reduce', 4],
    ['cli.scan', 2],
  ];
  return Array.from({ length: n }, (_, k): Job => {
    const [template, scale] = must(kinds[k % kinds.length], 'a kind');
    return [template, 31 + k, scale];
  });
};

/** A program that counts for a long time and then writes OK. */
const COUNTER = assemble(`
    li t0, 15000
  count:
    addi t0, t0, -1
    bne t0, zero, count
    li t1, ${DISPLAY_BASE + JOB_ROW * DISPLAY_COLS}
    li t2, 19279
    sw t2, 0(t1)
    li t0, ${ROM_DONE_VECTOR}
    jalr zero, t0, 0`).program;

const booted = (parts: ServerParts): Game => {
  const g = serverRig(parts);
  g.powerButton();
  until(g, () => g.currentPhase() === 'idle-os');
  return g;
};

function run(parts: ServerParts, jobs: readonly Job[]) {
  const g = booted(parts);
  const before = framesInUse(g);
  const gens = jobs.map(([t, seed, scale]) => generate(t, seed, { row: JOB_ROW, scale, hosted: true }));
  const { states, text } = submitAll(
    g,
    gens.map((x) => x.program),
  );
  const took = until(g, () => states().every((s) => s === JobState.Result), 40_000);
  until(g, () => g.currentPhase() === 'idle-os');
  return {
    texts: gens.map((_, k) => text(k)),
    expected: gens.map((x) => lastLine(x.meta.expectedText)),
    leaked: framesInUse(g) - before,
    faults: g.snapshot().faults,
    signature: [took, ...g.machine.cores.map((c) => `${c.intc.taken}/${c.mmu.hits}/${c.mmu.misses}`)].join(','),
  };
}

describe('the kernels of a server', { timeout: 120_000 }, () => {
  it.each([
    { cpu: 'cpus1', sockets: 1, os: 'os4' },
    { cpu: 'cpus2', sockets: 1, os: 'os4' },
    { cpu: 'cpus3', sockets: 1, os: 'os3' },
    { cpu: 'cpus3', sockets: 2, os: 'os3' },
    { cpu: 'cpus3', sockets: 2, os: 'os4' },
  ])('run 40 programs on $cpu x $sockets with $os', (parts) => {
    const r = run(parts, mix(40));
    expect(r.texts).toStrictEqual(r.expected);
    expect(r.leaked).toBe(0);
    expect(r.faults).toBe(0);
  });

  it('three jobs of 8 threads on 8 logical cores run one after the other, and all of them end', () => {
    const jobs = ['hpc.bfs', 'hpc.fft', 'hpc.bfs'].map((template, k): Job => [template, 5 + k, 1]);
    const r = run({ cpu: 'cpus1', sockets: 1, os: 'os4' }, jobs);
    expect(r.texts).toStrictEqual(r.expected);
  });

  it('at most two jobs of 8 threads run on 16 logical cores, so that no thread waits for one with no core', () => {
    const g = booted({ cpu: 'cpus3', sockets: 1, os: 'os4' });
    const gens = [5, 6, 7, 8].map((seed) => generate('hpc.bfs', seed, { row: JOB_ROW, scale: 1, hosted: true }));
    const { states, text } = submitAll(
      g,
      gens.map((x) => x.program),
    );
    let most = 0;
    until(g, () => {
      most = Math.max(most, states().filter((s) => s === JobState.Running).length);
      return states().every((s) => s === JobState.Result);
    });
    expect(most).toBe(2);
    expect(gens.map((_, k) => text(k))).toStrictEqual(gens.map((x) => lastLine(x.meta.expectedText)));
  });

  it.each(['os3', 'os4'])('keep 32 logical cores at work at once, each with its own line of text (%s)', (os) => {
    const g = booted({ cpu: 'cpus3', sockets: 2, os });
    const jobs = Array.from({ length: 34 }, () => COUNTER),
      { states, text } = submitAll(g, jobs);
    let most = 0;
    until(g, () => {
      most = Math.max(most, g.machine.cores.filter((c) => !c.intc.parked).length);
      return states().every((s) => s === JobState.Result);
    });
    expect(most).toBe(32);
    expect(jobs.map((_, k) => text(k))).toStrictEqual(jobs.map(() => 'OK'));
  });

  it('do the same twice', () => {
    const parts = { cpu: 'cpus2', sockets: 2 };
    expect(run(parts, mix(12)).signature).toBe(run(parts, mix(12)).signature);
  });

  it('idle the same whether the loop is counted or run', () => {
    const [counted, full] = [true, false].map((on) => {
      const g = booted({ cpu: 'cpus2', sockets: 2 });
      g.machine.spin.on = on;
      // (as many cycles a tick as an idle PC: at a server's own rate a tick has too few rounds of the loop to count)
      g.cfg.serverRate = { base: g.cfg.firmwareBoost, core: 0 };
      g.applyBoost();
      for (let t = 0; t < 200; t++) {
        g.machine.advanceBaseTick();
      }
      const { states } = submitAll(g, [COUNTER, COUNTER, COUNTER]);
      until(g, () => states().every((s) => s === JobState.Result));
      const { mem, second, spin, ram, cores } = g.machine;
      const clocks = [mem?.now, mem?.portBusy, second?.mem.now, second?.mem.portBusy];
      return { seen: [clocks, cores.map((c) => [c.engine?.cycle, c.intc.parkedCycles]), ram], skipped: spin.skipped };
    });
    expect(counted?.seen).toStrictEqual(full?.seen);
    expect(counted?.skipped).toBeGreaterThan(5000);
  });

  it('run with the sticks at one processor only', () => {
    const r = run({ cpu: 'cpus1', sockets: 2, sticks: [2, 0] }, mix(8, 2));
    expect(r.texts).toStrictEqual(r.expected);
  });
});

describe('an older OS on a server', { timeout: 120_000 }, () => {
  it.each([
    { os: 'os1', programs: 1 },
    { os: 'os2', programs: 2 },
    { os: 'os3', programs: 32 },
    { os: 'os4', programs: 32 },
  ])('$os starts and runs $programs programs at once', ({ os, programs }) => {
    const g = booted({ cpu: 'cpus3', sockets: 2, os });
    expect(g.osProgramSlots(must(g.os, 'an OS').spec)).toBe(programs);
  });
});
