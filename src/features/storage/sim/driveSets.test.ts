// The drives of a server that runs: they go in and out, make sets, and a set goes on without one of them (../STORAGE.md).
import { beforeEach, describe, expect, it } from 'vitest';
import type { Game } from '@/worker/game/game';
import { ticks } from '@/worker/game/server.testkit';
import {
  dataServer,
  hold,
  inSlot,
  missedShare,
  mustMake,
  push,
  pushFormatted,
  rebuilt,
  refusal,
  untilUp,
} from './drives.testkit';

const PARITY = ['drive-bay4', 'drive-bay5', 'drive-bay6', 'drive-bay7'];

let g: Game;
beforeEach(() => {
  g = dataServer();
});

describe('a drive of a server that runs', () => {
  it('goes in, is formatted, holds data and comes out', () => {
    const id = push(g, 'drive-bay3');
    ticks(g, 2);
    expect(g.isMounted(id)).toBe(false);
    expect(refusal(g.formatDrive(id))).toBe('');
    expect(g.driveCanHold(id, 'dataset')).toBe(true);
    hold(g, id);
    expect(refusal(g.uninstall(id))).toContain('1 dataset');
    expect(refusal(g.uninstall(id, true))).toBe('');
    ticks(g, 2);
    expect(g.contracts).toHaveLength(0); // (the data is lost, and the client says so)
    expect(g.osUp()).toBe(true);
  });

  it('with the OS on it stays in', () => {
    const { id } = inSlot(g, 'drive-bay0');
    expect(refusal(g.uninstall(id, true))).toContain('the OS is installed');
  });

  it('is not pushed out by a new one while it holds data', () => {
    hold(g, pushFormatted(g, 'drive-bay3'));
    g.inventory.push({ id: 'new', spec: 'ssd1' });
    expect(refusal(g.install('new', 'drive-bay3'))).toContain('1 dataset');
  });
});

describe('a mirror of the OS drive', () => {
  beforeEach(() => {
    push(g, 'drive-bay1');
    mustMake(g, { kind: 'mirror', bays: ['drive-bay0', 'drive-bay1'] });
  });

  it('is made while the server runs, and takes over the OS', () => {
    expect(g.os?.deviceId).toBe('set0');
    ticks(g, 5);
    expect(g.osUp()).toBe(true);
    expect(g.osDrives().map((d) => d.id)).toStrictEqual(['set0']);
    expect(g.driveSets[0]?.disk.state).toBe('rebuilding');
    const took = rebuilt(g);
    expect(took).toBeGreaterThan(1500);
    expect(took).toBeLessThan(2500);
  });

  it('lets go of the drive with the first copy once the second is in step, not before', () => {
    const first = inSlot(g, 'drive-bay0').id;
    expect(refusal(g.uninstall(first, true))).toContain('last copy');
    rebuilt(g);
    expect(refusal(g.uninstall(first))).toBe('');
    ticks(g, 50);
    expect(g.osUp()).toBe(true);
    expect(g.driveSets[0]?.disk.state).toBe('degraded');
    push(g, 'drive-bay0');
    expect(g.driveSets[0]?.disk.state).toBe('rebuilding');
    rebuilt(g);
    expect(g.driveSets[0]?.disk.state).toBe('ok');
  });

  it('boots again from the drive that is left', () => {
    rebuilt(g);
    inSlot(g, 'drive-bay0').burnt = true;
    ticks(g, 3);
    expect(g.fault()).toBeNull();
    g.powerButton();
    expect(refusal(g.powerButton())).toBe('');
    untilUp(g);
    expect(g.osUp()).toBe(true);
  });

  it('a hot spare steps in by itself', () => {
    rebuilt(g);
    push(g, 'drive-bay5');
    expect(refusal(g.setSpareBay('drive-bay5', true))).toBe('');
    expect(g.osDrives().map((d) => d.id)).toStrictEqual(['set0']);
    inSlot(g, 'drive-bay1').burnt = true;
    ticks(g, 1);
    expect(g.driveSets[0]?.bays).toStrictEqual(['drive-bay0', 'drive-bay5']);
    expect(g.spareBays).toStrictEqual(['drive-bay1']);
    expect(g.driveSets[0]?.disk.state).toBe('rebuilding');
    expect(g.log.map((e) => e.text).join('\n')).toContain('the spare in drive bay 6');
  });

  it('cannot be taken apart under the OS', () => {
    expect(refusal(g.dropDriveSet('set0', true))).toContain('the OS is on Mirror 1');
  });
});

describe('parity', () => {
  beforeEach(() => {
    for (const bay of PARITY) {
      push(g, bay);
    }
  });

  it('keeps contracts through a dead drive and loses them with a second', () => {
    const id = mustMake(g, { kind: 'parity', bays: PARITY });
    hold(g, id);
    expect(g.contracts[0]).toMatchObject({ drive: 'Parity 1', mirrored: true });
    inSlot(g, 'drive-bay5').burnt = true;
    ticks(g, 5);
    expect(g.contracts).toHaveLength(1);
    expect(g.pullOf(inSlot(g, 'drive-bay6')).loses).toContain('1 dataset');
    inSlot(g, 'drive-bay6').burnt = true;
    ticks(g, 2);
    expect(g.contracts).toHaveLength(0);
    expect(g.osUp()).toBe(true);
    expect(refusal(g.dropDriveSet(id))).toBe('');
    expect(g.osDrives()).toHaveLength(5);
  });

  it('asks before it wipes data, and refuses the OS drive', () => {
    const { id } = inSlot(g, 'drive-bay4');
    g.formatDrive(id);
    hold(g, id);
    expect(refusal(g.makeDriveSet({ kind: 'parity', bays: PARITY }))).toContain('1 dataset');
    expect(refusal(g.makeDriveSet({ kind: 'parity', bays: ['drive-bay0', ...PARITY] }))).toContain('the OS is on');
    mustMake(g, { kind: 'parity', bays: PARITY, confirm: true });
    ticks(g, 2);
    expect(g.contracts).toHaveLength(0);
  });

  it('serves more reads than one drive, fewer without a drive', () => {
    const { id } = inSlot(g, 'drive-bay4');
    g.formatDrive(id);
    const single = missedShare(g, id),
      set = mustMake(g, { kind: 'parity', bays: PARITY }),
      healthy = missedShare(g, set);
    inSlot(g, 'drive-bay5').burnt = true;
    const degraded = missedShare(g, set);
    expect(healthy).toBeLessThan(single / 4);
    expect(degraded).toBeGreaterThan(healthy);
  });
});

describe('what cannot be a set', () => {
  it('a PC has no storage controller', () => {
    const pc = g.biz.first;
    expect(refusal(pc.makeDriveSet({ kind: 'mirror', bays: ['m20', 'm21'] }))).toContain('server');
    expect(refusal(pc.setSpareBay('m20', true))).not.toBe('');
    expect(pc.osDrives()).toStrictEqual(pc.board.devices.filter((d) => d.spec === 'ssd1'));
  });

  it('drives of two models', () => {
    push(g, 'drive-bay1');
    push(g, 'drive-bay3', 'nvme2');
    expect(refusal(g.makeDriveSet({ kind: 'mirror', bays: ['drive-bay1', 'drive-bay3'] }))).toContain('one model');
  });
});
