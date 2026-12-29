import { beforeEach, describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { BLOCK_BYTES } from '@/core/sim/memmap';
import { cableHop } from '@/features/network/sim/traffic';
import { dataDrive, filesOn, hold, refusal } from '@/features/storage/sim/drives.testkit';
import { fleetRig } from '@/worker/game/fleet.testkit';
import { Game } from '@/worker/game/game';
import { parseSave } from '@/worker/game/save';
import { staysWhy } from '@/worker/game/site/leave';
import { datasetBytes } from './contracts';

const driveOf = (g: Game): string =>
  must(
    g.board.devices.find((d) => d.spec === 'nvme2'),
    'the drive for data',
  ).id;
const ticks = (g: Game, n: number, until: () => boolean = () => false): void => {
  for (let i = 0; i < n && !until(); i++) {
    g.advanceBaseTick();
  }
};
const filesIn = (g: Game) => must(g.disks.get(driveOf(g)), 'a drive').fs;
const copies = (g: Game): number => filesIn(g).list('dataset').length;

describe('the data of a contract moves', () => {
  let first: Game;
  let second: Game;

  beforeEach(() => {
    const [a, b] = fleetRig(['pc'], { economy: { baseDemandPerTick: 0, startQueue: [] } });
    first = must(a, 'the first PC');
    second = must(b, 'the second PC');
    dataDrive(first);
    dataDrive(second);
    first.biz.lvl = 12;
    hold(first, driveOf(first), { blocks: 16, readEvery: 100 });
  });

  const contract = () => must(first.contracts[0], 'the contract');
  /** Moves the data to the drive of this machine; the reason when it cannot. */
  const moveTo = (g: Game): string => {
    const done = g.moveContract(contract().id, driveOf(g));
    return refusal(done);
  };
  const start = (): void => {
    expect(moveTo(second)).toBe('');
  };

  it('to another machine: the bytes go over the cable, and the client reads from the new drive', () => {
    start();
    ticks(first, 5);
    expect(contract().machine).toBeUndefined();
    expect(first.biz.copies.get(cableHop(1, 'up'))).toBeGreaterThan(0);
    expect(first.netUtilisation()).toBeGreaterThan(0);
    ticks(first, 600, () => !contract().move);
    const c = contract(),
      disk = must(second.disks.get(c.deviceId), 'the new drive'),
      [run] = must(disk.fs.file(c.fileId), 'the file').extents;
    expect(c).toMatchObject({ machine: 2, deviceId: driveOf(second) });
    const at = must(run, 'its room').first * BLOCK_BYTES;
    expect(disk.data.slice(at, at + BLOCK_BYTES)).toStrictEqual(datasetBytes(5, 16).slice(0, BLOCK_BYTES));
    expect(copies(first)).toBe(0);
    ticks(first, 1);
    expect(first.biz.copies.size).toBe(0);
    const { served } = c;
    ticks(first, 400);
    expect(contract().served).toBeGreaterThan(served);
    expect(contract().missed).toBe(0);
  });

  it('power loss at the new machine: the copy waits, the old drive serves, and it goes on', () => {
    start();
    ticks(first, 10);
    second.powerButton();
    ticks(first, 1);
    const { done } = must(contract().move, 'the move');
    ticks(first, 200);
    expect(must(contract().move, 'the move').done).toBe(done);
    expect(first.contractsSnap().active[0]?.move?.wait).toMatch(/is off/u);
    expect(contract().missed).toBe(0);
    second.powerButton();
    ticks(first, 2000, () => !contract().move);
    expect(contract().machine).toBe(2);
  });

  it('a stop, or a new drive that is gone, leaves the data where it is and frees the room', () => {
    start();
    expect(copies(second)).toBe(1);
    const { id } = contract();
    expect(refusal(first.cancelMove(id))).toBe('');
    expect(copies(second)).toBe(0);
    start();
    const { fileId } = must(contract().move, 'the move');
    filesIn(second).remove(fileId);
    ticks(first, 1);
    expect(contract().move).toBeUndefined();
    expect(contract().machine).toBeUndefined();
    expect(first.contracts).toHaveLength(1);
  });

  it('the end of the contract takes both copies away', () => {
    start();
    first.settleContract(contract(), 'completed');
    expect([copies(first), copies(second)]).toStrictEqual([0, 0]);
  });

  it('refuses a full drive, the same drive, a drained machine and a second move', () => {
    const files = filesIn(second),
      most = files.freeBlocks() - 4;
    expect(moveTo(first)).toMatch(/already/u);
    const filler = must(files.create('x', 'dataset', most), 'the filler');
    expect(moveTo(second)).toMatch(/free blocks/u);
    files.remove(filler.id);
    second.draining = true;
    expect(moveTo(second)).toMatch(/takes no new clients/u);
    second.draining = false;
    start();
    expect(moveTo(second)).toMatch(/moves already/u);
  });

  it('a machine that is drained later still gets the rest of the copy', () => {
    start();
    second.draining = true;
    ticks(first, 600, () => !contract().move);
    expect(contract().machine).toBe(2);
  });

  it('a machine cannot be sold while the data is on it or on its way to it', () => {
    start();
    expect(staysWhy(second)).toMatch(/on their way/u);
    ticks(first, 600, () => !contract().move);
    expect(staysWhy(second)).toMatch(/move it to another machine/u);
  });

  it('a save keeps the move, and it goes on after the load', () => {
    start();
    ticks(first, 10);
    const back = Game.fromSave(parseSave(first.toSave()));
    const saved = must(back.contracts[0], 'the contract');
    expect(saved.move).toStrictEqual(contract().move);
    for (const g of back.biz.machines) {
      g.powerButton();
      filesOn(g);
    }
    ticks(back, 3000, () => !saved.move);
    expect(saved.machine).toBe(2);
    expect(saved.missed).toBeLessThan(5);
  });

  it('a damaged move in a save is refused', () => {
    start();
    const save = first.toSave();
    Object.assign(must(save.contracts?.active[0]?.move, 'the move'), { machine: 9 });
    expect(() => parseSave(save)).toThrow(/move\.machine/u);
  });
});
