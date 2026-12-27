// The watchdog (OS.md "The watchdog"): a job that runs past its time limit is killed on every OS and on every core, and the jobs beside it and after it run on.
import { assert, describe, expect, it } from 'vitest';
import { assemble } from '@/features/cpu/sim/asm';
import { generate } from '@/features/jobs/sim/gen';
import {
  BLOCK_BYTES,
  IRQ,
  JOB_ROW,
  JobState,
  KSLOT,
  KSLOT_BYTES,
  PCH_RESULT_WORDS,
  ROM_DONE_VECTOR,
} from '@/core/sim/memmap';
import { getOsSpec, JT_TOP, jobTableFor, KFAULT_LATE, KFAULTS, SPOOL_BLOCKS_PER_JOB } from '@/features/os/sim';
import { ECONOMY } from '@/features/economy/sim/economy';
import { Game } from '@/worker/game/game';
import { econ, rig } from '@/worker/game/testkit';

ECONOMY.levelGating = false;
ECONOMY.caseGating = false;

const until = (g: Game, done: () => boolean, max = 9000): void => {
  for (let t = 0; t < max && !done(); t++) {
    g.advanceBaseTick();
  }
  expect(done()).toBe(true);
};
const idle = (g: Game) => (): boolean => g.currentPhase() === 'idle-os';

/** The Enthusiast board with `cpu` and `os`, on and idle. */
function machine(os: string, cpu: string): Game {
  const g = new Game({ seed: 7, preassembled: true, economy: { ...econ([]), levelGating: false, caseGating: false } });
  g.money = 1_000_000;
  g.powerButton();
  const fit = (id: string): void => {
    const b = g.purchase(id);
    assert(b.ok, `purchase ${id}`);
    assert(g.install(b.invId).ok, `install ${id}`);
  };
  for (const id of ['board1', 'board2', 'board3', 'psu2', cpu, 'cooler2', 'rad2']) {
    fit(id);
  }
  for (const d of g.board.devices.filter((x) => x.spec.startsWith('ram'))) {
    g.uninstall(d.id);
  }
  for (const id of ['ram4', 'nvme2', os]) {
    fit(id);
  }
  g.powerButton();
  until(g, idle(g));
  return g;
}

interface Job {
  program: Uint32Array;
  limit: number;
}

/** The jobs in the kernel's table, as if they had been ingested, and what it says of them. */
function submit(g: Game, os: string, jobs: readonly Job[]) {
  const spec = getOsSpec(os);
  assert.exists(spec);
  const { base } = jobTableFor(spec.tier);
  const drive = g.board.devices.find((d) => d.id === g.os?.deviceId);
  assert.exists(drive);
  const spool = Math.ceil(spec.diskBytes / BLOCK_BYTES);
  const dv = new DataView(g.machine.ram.buffer);
  for (const [k, { program, limit }] of jobs.entries()) {
    const lba = spool + k * SPOOL_BLOCKS_PER_JOB,
      at = base + k * KSLOT_BYTES;
    g.diskFor(drive).poke(lba, new Uint8Array(program.buffer, program.byteOffset, program.length * 4));
    const words = { KEY: 100 + k, LEN: program.length, LBA: lba, SEQ: k + 1, LIMIT: limit, STATE: JobState.Queued };
    dv.setUint32(at + KSLOT.KEY, words.KEY, true);
    dv.setUint32(at + KSLOT.LEN, words.LEN, true);
    dv.setUint32(at + KSLOT.LBA, words.LBA, true);
    dv.setUint32(at + KSLOT.SEQ, words.SEQ, true);
    dv.setUint32(at + KSLOT.LIMIT, words.LIMIT, true);
    dv.setUint32(at + KSLOT.STATE, words.STATE, true);
  }
  const wake = (): void => {
    dv.setUint32(JT_TOP, base + jobs.length * KSLOT_BYTES, true); // the preemptive kernels sleep until a device has something for them
    g.machine.raise(IRQ.USB);
  };
  [undefined, undefined, undefined, wake, wake][spec.tier]?.();
  const result = (k: number): string =>
    Array.from({ length: PCH_RESULT_WORDS * 4 }, (_, i) => dv.getUint8(base + k * KSLOT_BYTES + KSLOT.RESULT + i))
      .map((c) => String.fromCodePoint(Math.max(32, c)))
      .join('')
      .trim();
  return {
    results: () => jobs.map((_, k) => result(k)),
    allDone: () => jobs.every((_, k) => dv.getUint32(base + k * KSLOT_BYTES + KSLOT.STATE, true) === JobState.Result),
    killed: () => dv.getUint32(KFAULTS, true),
  };
}

/** The last line of the text a generated job must print. */
const lastLine = (text: string): string => text.trim().split('\n').at(-1)?.trim() ?? '';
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
