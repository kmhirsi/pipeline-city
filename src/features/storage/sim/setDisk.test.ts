import { describe, expect, it } from 'vitest';
import { Disk } from './disk';
import { SetDisk } from './setDisk';
import type * as setDiskTypes from './setDisk';

const SPEC = { capacityBytes: 64 * 1024, latencyTicks: 72, blockTicks: 36, queueDepth: 4 };
const drive = (): Disk => new Disk(SPEC.capacityBytes, SPEC.latencyTicks, SPEC.blockTicks, { queueDepth: 4 });

/** The files of clients that lost data. */
const lostFiles = (set: SetDisk): number => set.fs.list('dataset').filter((f) => f.lost).length;

/** A set with all its drives in step. */
function whole(kind: setDiskTypes.SetKind, size: number): { set: SetDisk; drives: Disk[] } {
  const set = new SetDisk(kind, size, SPEC),
    drives = Array.from({ length: size }, () => drive());
  set.mount = 'clean';
  for (const [k, d] of drives.entries()) {
    set.place(k, d, set.depth);
  }
  return { set, drives };
}

/** Works on the rebuild until the set is in step, and says how many device ticks that took. */
function rebuildAll(set: SetDisk): number {
  let n = 0;
  while (set.state === 'rebuilding' && n < 1e7) {
    set.rebuild(100);
    n += 100;
  }
  return n;
}

describe('a mirror', () => {
  it('holds one drive of data and reads from both', () => {
    const { set } = whole('mirror', 2);
    expect([set.capacityBytes, set.queueDepth, set.readRate, set.state, set.redundant]).toStrictEqual([
      SPEC.capacityBytes,
      8,
      2,
      'ok',
      true,
    ]);
    expect(set.xferTicks(0, false)).toBe(SPEC.blockTicks / 2);
    expect(set.xferTicks(0, true)).toBe(SPEC.blockTicks);
  });

  it('writes land on both drives', () => {
    const { set, drives } = whole('mirror', 2);
    set.noteWrite(3);
    expect(drives.map((d) => d.bytesWritten)).toStrictEqual([256, 256]);
    expect(drives.map((d) => d.wear[0])).toStrictEqual([1, 1]);
  });

  it('loses a block only when it is bad on both', () => {
    const { set, drives } = whole('mirror', 2);
    set.fs.create('c1', 'dataset', 16, { at: 8 });
    drives[0]?.failGroup(1);
    expect(lostFiles(set)).toBe(0);
    drives[1]?.failGroup(1);
    expect(lostFiles(set)).toBe(1);
  });

  it('keeps its data with one drive, and has two again after a rebuild', () => {
    const { set } = whole('mirror', 2);
    set.fs.create('c1', 'dataset', 16);
    set.place(1, null);
    set.settle();
    expect([set.state, set.redundant, set.readRate]).toStrictEqual(['degraded', false, 1]);
    const fresh = drive();
    set.place(1, fresh);
    expect([set.state, set.redundant, set.readRate]).toStrictEqual(['rebuilding', false, 0.75]);
    expect(rebuildAll(set)).toBeGreaterThan(set.depth * (SPEC.latencyTicks + SPEC.blockTicks));
    expect([set.state, set.redundant, set.rebuilt]).toStrictEqual(['ok', true, 1]);
    expect(fresh.bytesWritten).toBe(SPEC.capacityBytes);
    expect(lostFiles(set)).toBe(0);
  });

  it('fails when the drive with the last copy goes in the middle of a rebuild', () => {
    const { set } = whole('mirror', 2);
    set.fs.create('c1', 'dataset', 16);
    set.place(1, null);
    set.place(1, drive());
    set.rebuild(4000);
    set.place(0, null);
    set.settle();
    expect(set.state).toBe('failed');
    expect(lostFiles(set)).toBe(1);
  });
});

describe('parity over four drives', () => {
  it('holds three drives of data and reads from all four', () => {
    const { set } = whole('parity', 4);
    expect([set.capacityBytes, set.queueDepth, set.readRate]).toStrictEqual([3 * SPEC.capacityBytes, 16, 4]);
  });

  it('a write takes longer than on one drive, and wears two drives', () => {
    const { set, drives } = whole('parity', 4);
    expect(set.xferTicks(0, true)).toBeGreaterThan(SPEC.blockTicks);
    set.noteWrite(0);
    expect(drives.filter((d) => d.bytesWritten > 0)).toHaveLength(2);
  });

  it('spreads the parity over all the drives', () => {
    const { set, drives } = whole('parity', 4);
    for (let b = 0; b < set.blocks; b++) {
      set.noteWrite(b);
    }
    const [most, least] = [
      Math.max(...drives.map((d) => d.bytesWritten)),
      Math.min(...drives.map((d) => d.bytesWritten)),
    ];
    expect(most / least).toBeLessThan(1.02);
  });

  it('goes on slower without one drive, and fails without two', () => {
    const { set } = whole('parity', 4);
    set.fs.create('c1', 'dataset', 300);
    set.place(2, null);
    set.settle();
    expect([set.state, set.readRate, set.fs.lostBlocks()]).toStrictEqual(['degraded', 1, 0]);
    set.place(0, null);
    set.settle();
    expect(set.state).toBe('failed');
    expect(set.readRate).toBe(0);
    expect(lostFiles(set)).toBe(1);
  });

  it('puts a block together from the others, and loses it when two drives of the row are bad there', () => {
    const { set, drives } = whole('parity', 4);
    set.fs.create('c1', 'dataset', 24, { at: 0 });
    drives[1]?.failGroup(0);
    expect(lostFiles(set)).toBe(0);
    drives[3]?.failGroup(0);
    expect(lostFiles(set)).toBe(1);
  });
});

describe('taking over a drive', () => {
  it('has the files, the bytes and the state of the drive', () => {
    const old = drive(),
      set = new SetDisk('mirror', 2, SPEC);
    old.mount = 'clean';
    old.fs.create('os', 'os', 8, { at: 0 });
    old.poke(0, new Uint8Array([7, 8, 9]));
    set.adopt(old);
    set.place(0, old, set.depth);
    set.place(1, drive());
    expect([...set.data.subarray(0, 3)]).toStrictEqual([7, 8, 9]);
    expect(set.fs.list('os')).toHaveLength(1);
    expect([set.mount, set.state]).toStrictEqual(['clean', 'rebuilding']);
  });
});
