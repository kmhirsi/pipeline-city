// For the tests of the kernels: a machine with an OS, and programs put straight in its job table.
import { assert, expect } from 'vitest';
import { BLOCK_BYTES, IRQ, JobState, KSLOT, KSLOT_BYTES, PCH_RESULT_WORDS } from '@/core/sim/memmap';
import { getOsSpec, JT_TOP, jobTableFor, KFAULTS, SPOOL_BLOCKS_PER_JOB } from '@/features/os/sim';
import { Game } from './game';
import { econ } from './testkit';

export const until = (g: Game, done: () => boolean, max = 9000): void => {
  for (let t = 0; t < max && !done(); t++) {
    g.advanceBaseTick();
  }
  expect(done()).toBe(true);
};
export const idle = (g: Game) => (): boolean => g.currentPhase() === 'idle-os';

/** The Enthusiast board with `cpu`, `os` and the accelerators `cards`, on and idle. */
export function machine(os: string, cpu: string, cards: readonly string[] = []): Game {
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
  const ram = cards.includes('tpm1') ? 'ram5' : 'ram4'; // (a TPM works with ECC memory only)
  for (const id of [ram, 'nvme2', os, ...cards]) {
    fit(id);
  }
  if (cards.includes('gpu1')) {
    assert(g.connectCable('pcie').ok, 'the power lead of the card');
  }
  g.powerButton();
  until(g, idle(g));
  return g;
}

export interface TestJob {
  program: Uint32Array;
  /** `KSLOT.LIMIT`; 0 is no limit. */
  limit: number;
}

/** What the kernel says of the jobs it was given. */
export interface Submitted {
  /** The last line each printed, or `SEGFAULT`. */
  results: () => string[];
  allDone: () => boolean;
  /** The word `KFAULTS`. */
  killed: () => number;
}

/** Puts the jobs in the kernel's table, as if they had been ingested. */
export function submit(g: Game, os: string, jobs: readonly TestJob[]): Submitted {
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
export const lastLine = (text: string): string => text.trim().split('\n').at(-1)?.trim() ?? '';
