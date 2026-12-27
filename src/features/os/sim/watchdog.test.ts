// The watchdog (OS.md "The watchdog"): a job that runs past its time limit is killed on every OS and on every core, and the jobs beside it and after it run on.
import { assert, describe, expect, it } from 'vitest';
import { assemble } from '@/features/cpu/sim/asm';
import { generate } from '@/features/jobs/sim/gen';
import { JOB_ROW, ROM_DONE_VECTOR } from '@/core/sim/memmap';
import { KFAULT_LATE } from '@/features/os/sim';
import { ECONOMY } from '@/features/economy/sim/economy';
import { idle, lastLine, machine, submit, until } from '@/worker/game/kernel.testkit';
import { rig } from '@/worker/game/testkit';

ECONOMY.levelGating = false;
ECONOMY.caseGating = false;

const isTimeout = (l: { kind: string; text: string }): boolean => l.kind === 'fault' && l.text.startsWith('timeout:');

const LOOP = assemble('spin:\n  j spin').program;
/** Two threads (OS 4), and none of them ends. The other tiers run the first word as a nop. */
const LOOP_2 = assemble('addi zero, zero, 2\nspin:\n  j spin').program;
/** A job that does honest work for `turns` turns of a loop: 1 to 4 cycles each. */
const burn = (turns: number): Uint32Array =>
  assemble(
    `li t0, ${turns}\nspin:\n  addi t0, t0, -1\n  bne t0, zero, spin\n  li t0, ${ROM_DONE_VECTOR}\n  jalr zero, t0, 0`,
  ).program;

const LIMIT = 40_000;

const MACHINES = [
  { os: 'os1', cpu: 'cpu1' },
  { os: 'os2', cpu: 'cpu2' },
  { os: 'os2', cpu: 'cpu2d' },
  { os: 'os3', cpu: 'cpu2' },
  { os: 'os3', cpu: 'cpu2d' },
  { os: 'os4', cpu: 'cpu2d' },
] as const;

describe('the watchdog', { timeout: 60_000 }, () => {
  it.each(MACHINES)('$os on a $cpu kills the jobs that loop for ever, and only those', ({ os, cpu }) => {
    const g = machine(os, cpu);
    const good = generate('cli.calc', 7, { row: JOB_ROW, scale: 4, hosted: true });
    const want = lastLine(good.meta.expectedText);
    const jobs = [LOOP, good.program, LOOP_2, good.program].map((program) => ({ program, limit: LIMIT }));
    const { results, allDone, killed } = submit(g, os, jobs);
    until(g, allDone);
    expect(results()).toStrictEqual(['SEGFAULT', want, 'SEGFAULT', want]);
    expect(killed()).toBe(2 * (KFAULT_LATE + 1)); // each of them counted once, as a kill and as a timeout
    expect(g.snapshot().log.some(isTimeout)).toBe(true);
    expect(g.currentPhase()).not.toBe('error');
  });

  it.each(MACHINES)('$os on a $cpu lets a job run to just below its limit, and for ever without one', ({ os, cpu }) => {
    const g = machine(os, cpu);
    const { allDone, killed } = submit(g, os, [
      { program: burn(8000), limit: LIMIT },
      { program: burn(50_000), limit: 0 },
    ]);
    until(g, allDone);
    expect(killed()).toBe(0);
  });

  it('a job on a USB key that loops for ever ends with no pay, and the log says why', () => {
    const g = rig('ssd1');
    g.powerButton();
    until(g, idle(g));
    const [id] = g.trayKeyIds();
    assert.exists(id);
    expect(g.plugKey(id).ok).toBe(true);
    assert.exists(g.pchKey);
    g.pchKey.program = LOOP; // what a bit flip on the way can make of it
    const { money } = g;
    until(g, () => g.pluggedKey() === null);
    expect({ money: g.money, completed: g.completed, outcome: g.jobLog.at(-1)?.outcome }).toStrictEqual({
      money,
      completed: 0,
      outcome: 'failed',
    });
    const lines = g.snapshot().log.map((l) => l.text);
    expect(lines).toContain(`timeout: job on key ${id} ran far past its expected time and was killed by the OS`);
    expect(lines.some((l) => l.startsWith('memory fault'))).toBe(false);
  });
});
