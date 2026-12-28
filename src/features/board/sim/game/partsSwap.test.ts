// A part that waits for a job goes in, also on a machine whose clients never let the queue run empty.
import { assert, beforeAll, describe, expect, it } from 'vitest';
import { ECONOMY } from '@/features/economy/sim/economy';
import { JobState } from '@/core/sim/memmap';
import { netRig, rig } from '@/worker/game/testkit';
import { Game } from '@/worker/game/game';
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
  g.purchase('fan120');
  return { g, fan: { invId: g.inventory.find((i) => i.spec === 'fan120')?.id ?? '', slotId: 'cooler0.fan0' } };
}

describe('a fan', () => {
  it('that a button fits is plugged in too', () => {
    const { g, fan } = bareTower();
    expect(g.fitParts([fan]).ok).toBe(true);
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
    expect(g.powered).toBe(true);
    expect(g.osDrives().map((d) => g.disks.get(d.id)?.mount)).toStrictEqual(['clean', 'clean']);
  });
});
