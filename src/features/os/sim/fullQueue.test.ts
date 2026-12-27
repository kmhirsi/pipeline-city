// A full job table and a key that waits in the port: the kernel cannot take the key, so it must go on and start the jobs. It takes the key when a slot is free.

import { describe, expect, it } from 'vitest';
import {
  BLOCK_BYTES,
  IRQ,
  JOB_ROW,
  JobState,
  KSLOT,
  KSLOT_BYTES,
  OS_HEADER_BASE,
  OS_SPOOL_MAP,
} from '@/core/sim/memmap';
import { must } from '@/core/sim/must';
import { generate } from '@/features/jobs/sim/gen';
import type { Game } from '@/worker/game/game';
import { rig } from '@/worker/game/testkit';
import { jobTableFor, JT_TOP } from '.';

const until = (g: Game, done: () => boolean, max = 6000): void => {
  for (let t = 0; t < max && !done(); t++) {
    g.advanceBaseTick();
  }
  expect(done()).toBe(true);
};

/** A machine with this OS that is up and idle, and one key in the tray. */
function booted(os: string, cpu: string): Game {
  const g = rig('nvme2', { cpu, ram: 'ram4', os: false });
  for (const id of ['board3', 'psu2', 'cooler2', 'rad2', os]) {
    const bought = g.purchase(id);
    expect(bought.ok && g.install(bought.invId).ok).toBe(true);
  }
  for (const c of g.missingCables()) {
    g.connectCable(c);
  }
  g.powerButton();
  until(g, () => g.currentPhase() === 'idle-os');
  return g;
}

/** The slots of the job table that the queue may use, as the kernel sees them. */
function tableOf(g: Game) {
  const { deviceId, spec } = must(g.os, 'the OS');
  const { bus } = g.machine;
  const { base } = jobTableFor(spec.tier),
    slots = must(g.snapshot().os, 'the OS in the snapshot').queueSlots;
  const at = (k: number): number => base + k * KSLOT_BYTES;
  const states = (): number[] => Array.from({ length: slots }, (_, k) => bus.load32(at(k) + KSLOT.STATE));
  /** Puts slots in a state at once, and wakes the kernel. */
  const set = (state: number, first = 0, last = slots): void => {
    for (let k = first; k < last; k++) {
      bus.store32(at(k) + KSLOT.STATE, state);
    }
    g.machine.raise(IRQ.USB);
  };
  const fill = (): void => {
    const { program } = generate('cli.log', 3, { row: JOB_ROW, hosted: true });
    const drive = must(
      g.board.devices.find((d) => d.id === deviceId),
      'the OS drive',
    );
    for (let k = 0; k < slots; k++) {
      const lba = bus.load32(OS_HEADER_BASE + 4 * (OS_SPOOL_MAP + k));
      expect(lba * BLOCK_BYTES).toBeGreaterThan(0);
      g.diskFor(drive).poke(lba, new Uint8Array(program.buffer, program.byteOffset, program.length * 4));
      bus.store32(at(k) + KSLOT.KEY, 9000 + k);
      bus.store32(at(k) + KSLOT.LEN, program.length);
      bus.store32(at(k) + KSLOT.LBA, lba);
      bus.store32(at(k) + KSLOT.SEQ, k + 1);
      bus.store32(at(k) + KSLOT.LIMIT, 5_000_000);
    }
    const top = spec.tier >= 3 ? at(slots) : bus.load32(JT_TOP);
    bus.store32(JT_TOP, top);
  };
  return { states, set, fill };
}

describe('a full job table and a key that waits', () => {
  it.each([
    { os: 'os1', cpu: 'cpu2' },
    { os: 'os2', cpu: 'cpu2' },
    { os: 'os2', cpu: 'cpu2d' },
    { os: 'os3', cpu: 'cpu2' },
    { os: 'os3', cpu: 'cpu2d' },
    { os: 'os4', cpu: 'cpu2d' },
  ])('$os on $cpu starts the jobs, and takes the key when a slot is free', ({ os, cpu }) => {
    const g = booted(os, cpu);
    const { states, set, fill } = tableOf(g);
    fill();
    set(JobState.Result);
    const key = must(g.trayKeyIds()[0], 'a key');
    expect(g.plugKey(key).ok).toBe(true);
    for (let t = 0; t < 60; t++) {
      g.advanceBaseTick();
    }
    set(JobState.Queued);
    until(g, () => states().every((s) => s === JobState.Result));
    expect(g.kernelJobs().some((j) => j.key === key)).toBe(false);
    set(JobState.Free, 0, 1);
    until(g, () => g.completed === 1);
    until(g, () => g.pluggedKey() === null);
  });
});
