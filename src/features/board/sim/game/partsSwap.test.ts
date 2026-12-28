// A part that waits for a job goes in, also on a machine whose clients never let the queue run empty.
import { assert, beforeAll, describe, expect, it } from 'vitest';
import { ECONOMY } from '@/features/economy/sim/economy';
import { JobState } from '@/core/sim/memmap';
import { netRig, rig } from '@/worker/game/testkit';
import { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';
import type { FitPart } from '@/worker/protocol';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
});

/** Runs `ticks` base ticks with a queue that is never empty; gives the tick at which `done` came true, or null. */
function busy(g: Game, ticks: number, done: () => boolean): number | null {
  for (let t = 0; t < ticks; t++) {
    for (let more = g.offersQ.waiting().length; more < 4; more++) {
      g.enqueue({ template: 'web.dns', scale: 4, net: true });
    }
    g.advanceBaseTick();
    if (done()) {
      return t;
    }
  }
  return null;
}

function pass(g: Game, ticks: number): void {
  for (let t = 0; t < ticks; t++) {
    g.advanceBaseTick();
  }
}

/** Buys one of `spec`, and gives its id in Parts. */
function bought(g: Game, spec: string): string {
  g.money = 1e6;
  expect(g.purchase(spec).ok).toBe(true);
  const item = g.inventory.findLast((i) => i.spec === spec);
  assert.exists(item);
  return item.id;
}

const faults = (g: Game): string[] => g.log.filter((l) => l.kind === 'fault').map((l) => l.text);

const reasonOf = (r: Result): string => (r.ok ? '' : r.reason);

/** The game as its save file gives it back. */
function reloaded(g: Game): Game {
  const file = JSON.stringify(g.toSave());
  return Game.fromSave(JSON.parse(file));
}

/** The first key that comes to the tray. */
function firstKey(g: Game): number {
  for (let t = 0; t < 400 && g.trayKeyIds().length === 0; t++) {
    g.advanceBaseTick();
  }
  const [key] = g.trayKeyIds();
  assert.exists(key);
  return key;
}

const onAndIdle = (): Game => new Game({ seed: 1, economy: { levelGating: false }, preassembled: true });

/** A PC whose second drive has files of a client on it. */
function withClientFiles(): { g: Game; drive: string; slot: string } {
  const g = rig('nvme2', { cpu: 'cpu2', ram: 'ram2' });
  if (g.powered) {
    g.powerButton();
  }
  assert.exists(g.os);
  g.os.spec = { ...g.os.spec, fsTier: 2 };
  expect(g.install(bought(g, 'ssd1')).ok).toBe(true);
  g.powerButton();
  const dev = g.board.devices.find((d) => d.spec === 'ssd1');
  assert.exists(dev);
  expect(g.disks.get(dev.id)?.fs.create('c1', 'dataset', 2)).not.toBeNull();
  return { g, drive: dev.id, slot: dev.slot };
}

function busyRig(): { g: Game; invId: string } {
  const g = netRig('ssd1', { economy: { baseDemandPerTick: 0 } });
  const atWork = (): boolean => g.kernelJobs().some((j) => j.state === JobState.Running);
  expect(busy(g, 400, () => g.kernelJobs().length >= 3 && atWork())).not.toBeNull();
  g.money = 1e6;
  expect(g.purchase('ram1').ok).toBe(true);
  const item = g.inventory.find((i) => i.spec === 'ram1');
  assert.exists(item);
  expect(g.swapInstall(item.id)).toMatchObject({ ok: true, pending: true });
  return { g, invId: item.id };
}

/** A machine that runs with a bare tower heatsink, and the order that puts the bought fan on it. */
function bareTower(): { g: Game; fan: Required<FitPart> } {
  const g = new Game({ seed: 3, economy: { startMoney: 50_000, levelGating: false }, preassembled: true });
  g.purchase('cooler1');
  g.fitParts(g.inventory.filter((i) => i.spec === 'cooler1').map((i) => ({ invId: i.id })));
  pass(g, 3);
  g.purchase('fan120');
  return { g, fan: { invId: g.inventory.find((i) => i.spec === 'fan120')?.id ?? '', slotId: 'cooler0.fan0' } };
}

describe('a fan', () => {
  it('that a button fits is plugged in too', () => {
    const { g, fan } = bareTower();
    expect(g.fitParts([fan]).ok).toBe(true);
    pass(g, 3);
    expect([g.powered, g.cables['cpufan']]).toStrictEqual([true, true]);
  });

  it('that the hand puts in waits for its cable', () => {
    const { g, fan } = bareTower();
    expect(g.swapInstall(fan.invId, fan.slotId).ok).toBe(true);
    expect(g.cables['cpufan']).toBe(false);
  });
});

describe('a queued part on a machine with clients online', () => {
  it('goes in when the jobs at work are done, though more of them wait, and the machine works on', () => {
    const { g } = busyRig();
    expect(busy(g, 400, () => g.pendingSwaps.length === 0)).not.toBeNull();
    expect([g.powered, g.snapshot().startsIn]).toStrictEqual([false, 3]);
    pass(g, 3);
    expect(g.powered).toBe(true);
    expect(g.snapshot().devices.some((d) => d.spec === 'ram1')).toBe(true);
    const before = g.netCount.delivered;
    expect(busy(g, 2000, () => g.netCount.delivered > before + 2)).not.toBeNull();
  });

  it('lets the kernel start jobs again when the player cancels it', () => {
    const { g, invId } = busyRig();
    g.applyPendingSwap();
    expect(g.pendingSwaps).toHaveLength(1);
    expect(g.cancelSwap(invId).ok).toBe(true);
    const before = g.netCount.delivered;
    expect(busy(g, 2000, () => g.netCount.delivered > before + 2)).not.toBeNull();
    expect(g.inventory.some((i) => i.id === invId)).toBe(true);
  });
});

describe('a new drive', () => {
  it('that a button fits is formatted while the machine is off for it, so it holds data at once', () => {
    const g = rig('nvme2', { cpu: 'cpu2', os: false, ram: 'ram2', economy: { baseDemandPerTick: 0 } }),
      fit = (spec: string) => {
        g.purchase(spec);
        return g.fitParts(g.inventory.filter((i) => i.spec === spec).map((i) => ({ invId: i.id })));
      };
    expect(fit('os2')).toStrictEqual({ ok: true });
    expect(g.powerButton().ok).toBe(true);
    expect(fit('ssd1')).toMatchObject({ ok: true });
    pass(g, 3);
    expect(g.powered).toBe(true);
    expect(g.osDrives().map((d) => g.disks.get(d.id)?.mount)).toStrictEqual(['clean', 'clean']);
  });
});

describe('the machine is off while its parts change', () => {
  it('for three ticks, and the snapshot says so', () => {
    const g = onAndIdle();
    expect(g.swapInstall(bought(g, 'cpu1'))).toMatchObject({ ok: true, pending: false });
    expect(g.snapshot()).toMatchObject({ powered: false, phase: 'off', pipe: null, startsIn: 3 });
    pass(g, 2);
    expect(g.powered).toBe(false);
    pass(g, 1);
    expect(g.powered).toBe(true);
    expect(g.snapshot().startsIn).toBeUndefined();
  });

  it('one more part in that moment shares the restart', () => {
    const g = onAndIdle(),
      offs = (): number => g.log.filter((l) => l.text === 'powered off').length;
    g.swapInstall(bought(g, 'cpu1'));
    pass(g, 2);
    expect(g.swapInstall(bought(g, 'ram1')).ok).toBe(true);
    pass(g, 2);
    expect(g.powered).toBe(false);
    pass(g, 1);
    expect([g.powered, offs()]).toStrictEqual([true, 1]);
  });

  it('a press on power starts it at once, and only once', () => {
    const g = onAndIdle();
    g.swapInstall(bought(g, 'cpu1'));
    expect(g.powerButton()).toMatchObject({ ok: true, powered: true });
    g.powerButton();
    pass(g, 5);
    expect(g.powered).toBe(false);
  });

  it('a part taken out by hand in that moment keeps it off', () => {
    const g = onAndIdle();
    g.swapInstall(bought(g, 'cpu1'));
    const ram = g.board.devices.find((d) => d.spec === 'ram0');
    assert.exists(ram);
    expect(g.uninstall(ram.id).ok).toBe(true);
    pass(g, 5);
    expect(g.powered).toBe(false);
  });

  it('a start that fails is told, and is not tried again', () => {
    const g = onAndIdle();
    g.swapInstall(bought(g, 'cpu1'));
    g.disconnectCable('atx');
    pass(g, 5);
    expect(g.powered).toBe(false);
    expect(faults(g).filter((t) => t.includes('cannot start'))).toHaveLength(1);
  });

  it('a save of that moment has the new part in, and loads off as every save does', () => {
    const g = onAndIdle();
    g.swapInstall(bought(g, 'cpu1'));
    const back = reloaded(g);
    expect(back.board.devices.some((d) => d.spec === 'cpu1')).toBe(true);
    expect(back.inventory.filter((i) => i.spec === 'cpu1')).toHaveLength(0);
    pass(back, 5);
    expect(back.powered).toBe(false);
    expect(back.powerButton().ok).toBe(true);
  });
});

describe('a part that waits', () => {
  it('names the jobs it waits for, and goes in at once when the player does not wait', () => {
    const { g } = busyRig(),
      { swapWait } = g.snapshot();
    expect(swapWait?.jobs.length).toBeGreaterThan(0);
    expect(g.hurrySwap().ok).toBe(true);
    expect([g.powered, g.pendingSwaps.length, g.snapshot().swapWait]).toStrictEqual([false, 0, undefined]);
    expect(g.snapshot().devices.some((d) => d.spec === 'ram1')).toBe(true);
    const before = g.netCount.delivered;
    expect(busy(g, 2000, () => g.netCount.delivered > before + 2)).not.toBeNull();
  });

  it('refuses the press when nothing waits', () => {
    expect(onAndIdle().hurrySwap().ok).toBe(false);
  });

  it('does not wait on a machine that the player switched off with its key in', () => {
    const g = onAndIdle();
    const key = firstKey(g);
    expect(g.plugAndBoot(key).ok).toBe(true);
    expect(g.swapInstall(bought(g, 'cpu1'))).toMatchObject({ pending: true });
    g.powerButton();
    pass(g, 1);
    expect([g.pendingSwaps.length, g.powered]).toStrictEqual([0, false]);
  });
});

describe('a drive of a PC with files of clients', () => {
  it('comes out only when the player accepts the loss', () => {
    const { g, drive } = withClientFiles();
    g.powerButton();
    expect(g.snapshot().storage.find((d) => d.deviceId === drive)?.pull?.loses).toContain('1 dataset');
    expect(reasonOf(g.uninstall(drive))).toContain('would be lost');
    expect(g.uninstall(drive, true).ok).toBe(true);
  });

  it('is not swapped out, and the machine does not go off for it', () => {
    const { g, slot } = withClientFiles();
    const r = g.swapInstall(bought(g, 'ssd1'), slot);
    expect(reasonOf(r)).toContain('would be lost');
    expect(g.swapMany([{ invId: bought(g, 'ssd1'), slotId: slot, name: 'SSD' }]).ok).toBe(false);
    expect(g.powered).toBe(true);
  });

  it('is not wiped with its OS before the player accepts it', () => {
    const { g } = withClientFiles();
    g.powerButton();
    assert.exists(g.os);
    g.disks.get(g.os.deviceId)?.fs.create('c2', 'dataset', 2);
    expect(g.uninstallOs().ok).toBe(false);
    expect(g.uninstallOs(true).ok).toBe(true);
  });
});

describe('the hold on the kernel', () => {
  it('does not harm the job that runs on the first OS, whose memory protection guards the boot header', () => {
    const g = netRig('ssd1');
    expect(g.os?.spec.tier).toBe(1);
    const runs = (): boolean => g.kernelJobs().some((j) => j.state === JobState.Running);
    expect(busy(g, 2000, runs)).not.toBeNull();
    const before = g.completed;
    expect(g.swapInstall(bought(g, 'cpu2'))).toMatchObject({ ok: true, pending: true });
    expect(busy(g, 4000, () => g.pendingSwaps.length === 0)).not.toBeNull();
    expect(faults(g)).toStrictEqual([]);
    expect(g.completed).toBeGreaterThan(before);
  });
});
