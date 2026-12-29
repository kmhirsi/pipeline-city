// One order sets a machine up after a new drive or OS: one restart, and the files of clients stay.
import { assert, beforeAll, describe, expect, it } from 'vitest';
import { ECONOMY } from '@/features/economy/sim/economy';
import { datasetBytes } from '@/features/economy/sim/contracts';
import { JobState } from '@/core/sim/memmap';
import { Game } from '@/worker/game/game';
import { netRig, rig } from '@/worker/game/testkit';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
});

function pass(g: Game, ticks: number): void {
  for (let t = 0; t < ticks; t++) {
    g.advanceBaseTick();
  }
}

/** Buys one of `spec`, and gives its id in Parts. */
function bought(g: Game, spec: string): string {
  g.money = 1e6;
  const r = g.purchase(spec);
  assert(r.ok);
  return r.invId;
}

function reloaded(g: Game): Game {
  const text = JSON.stringify(g.toSave());
  return Game.fromSave(JSON.parse(text));
}

const starts = (g: Game): number => g.log.filter((l) => l.text === 'powered on').length;

const slotOf = (g: Game, spec: string): string => g.board.devices.find((d) => d.spec === spec)?.slot ?? '';

/** The free place that the part takes. */
const freeFor = (g: Game, invId: string): string => g.inventorySnap().find((i) => i.id === invId)?.freeSlots[0] ?? '';

/** The place of a memory stick: a free one, or the first one. */
const stickPlace = (g: Game, invId: string): string => freeFor(g, invId) || 'dimm0';

/** The drive that the OS is on. */
const homeOf = (g: Game): string => g.os?.deviceId ?? '';

const homeSlot = (g: Game): string | undefined => g.osDrive(homeOf(g))?.slot;

const idIn = (g: Game, slot: string): string => g.board.devices.find((d) => d.slot === slot)?.id ?? '';

/** The refusal of an order, or what it did. */
function said(r: ReturnType<Game['setUp']>): string {
  return r.ok ? 'done' : r.reason;
}

const SEED = 77;

/** A PC on Paged OS 2.0 that runs and is idle, with a file of a client on its OS drive (`id`, of 6 blocks). */
function paged(): { g: Game; file: number } {
  const g = rig('nvme2', { cpu: 'cpu2', ram: 'ram2' });
  assert(g.uninstallOs().ok);
  assert(g.install(bought(g, 'os2')).ok);
  g.progress.poweredOn = true;
  assert(g.powerButton().ok);
  const disk = g.disks.get(g.os?.deviceId ?? ''),
    file = disk?.fs.create('c1', 'dataset', 6, { seed: SEED });
  assert.exists(file);
  disk?.fs.write(file.id, datasetBytes(SEED, 6));
  return { g, file: file.id };
}

/** The file of the client, wherever the OS drive has it now. */
const readOf = (g: Game, deviceId: string, file: number): Uint8Array | null =>
  g.disks.get(deviceId)?.fs.read(file) ?? null;

/** A PC with clients online and a job at work. */
function atWork(): Game {
  const g = netRig('ssd1', { economy: { baseDemandPerTick: 0 } });
  for (let t = 0; t < 400 && !g.kernelJobs().some((j) => j.state === JobState.Running); t++) {
    if (g.offersQ.waiting().length < 4) {
      g.enqueue({ template: 'web.dns', scale: 4, net: true });
    }
    g.advanceBaseTick();
  }
  assert(g.kernelJobs().some((j) => j.state === JobState.Running));
  return g;
}

describe('a better OS in the place of the old one', () => {
  it('keeps the files of clients on the drive, and the old one goes to Parts', () => {
    const { g, file } = paged(),
      drive = homeOf(g),
      stick = bought(g, 'ram3'),
      n = starts(g);
    const r = g.setUp({
      order: { os: { invId: bought(g, 'os3'), slotId: slotOf(g, 'nvme2') } },
      parts: [{ invId: stick, slotId: stickPlace(g, stick) }],
    });
    expect(r).toMatchObject({ ok: true });
    pass(g, 4);
    expect([g.powered, g.os?.spec.id, g.os?.deviceId, starts(g) - n]).toStrictEqual([true, 'os3', drive, 1]);
    expect(readOf(g, drive, file)).toStrictEqual(datasetBytes(SEED, 6));
    expect(g.inventory.filter((i) => i.spec.startsWith('os')).map((i) => i.spec)).toStrictEqual(
      ['os2', 'os1'].toSorted(),
    );
  });

  it('comes back from a save with its room and the files', () => {
    const { g, file } = paged(),
      stick = bought(g, 'ram3');
    g.setUp({
      order: { os: { invId: bought(g, 'os3'), slotId: slotOf(g, 'nvme2') } },
      parts: [{ invId: stick, slotId: stickPlace(g, stick) }],
    });
    const back = reloaded(g);
    expect([back.os?.spec.id, back.os?.homeSlots]).toStrictEqual(['os3', g.os?.homeSlots]);
    expect(readOf(back, homeOf(back), file)).toStrictEqual(datasetBytes(SEED, 6));
  });

  it('is refused before the machine goes off when the memory is too small', () => {
    const { g } = paged(),
      why = g.setUp({ order: { os: { invId: bought(g, 'os3'), slotId: slotOf(g, 'nvme2') } } });
    expect(said(why)).toMatch(/needs 256K of RAM/u);
    expect([g.powered, g.os?.spec.id]).toStrictEqual([true, 'os2']);
  });

  it('is refused when it cannot keep the files of clients', () => {
    const { g } = paged(),
      os = g.inventory.find((i) => i.spec === 'os1');
    assert.exists(os);
    const why = g.setUp({ order: { os: { invId: os.id, slotId: slotOf(g, 'nvme2') } } });
    expect(said(why)).toMatch(/cannot keep the files of clients/u);
  });

  it('is refused when the files leave no room for it', () => {
    const { g } = paged(),
      disk = g.disks.get(homeOf(g));
    assert.exists(disk);
    expect(disk.fs.create('c2', 'dataset', disk.fs.freeBlocks())).not.toBeNull();
    const stick = bought(g, 'ram3'),
      why = g.setUp({
        order: { os: { invId: bought(g, 'os4'), slotId: slotOf(g, 'nvme2') } },
        parts: [{ invId: stick, slotId: stickPlace(g, stick) }],
      });
    expect(said(why)).toMatch(/no room for .* beside the files/u);
    expect(disk.fs.list('dataset')).toHaveLength(2);
  });
});

describe('a new drive', () => {
  it('takes the OS over in the restart that fits it, and the files stay on the old drive', () => {
    const { g, file } = paged(),
      old = homeOf(g),
      invId = bought(g, 'nvme2'),
      slotId = freeFor(g, invId),
      n = starts(g);
    expect(g.setUp({ order: { os: { invId: null, slotId } }, parts: [{ invId, slotId }] })).toMatchObject({
      ok: true,
      pending: false,
    });
    pass(g, 4);
    expect([g.powered, starts(g) - n]).toStrictEqual([true, 1]);
    expect(homeSlot(g)).toBe(slotId);
    expect(readOf(g, old, file)).toStrictEqual(datasetBytes(SEED, 6));
    expect(g.disks.get(old)?.fs.list('os')).toHaveLength(0);
  });

  it('for files only holds no waiting jobs, and is formatted at the start', () => {
    const { g } = paged(),
      invId = bought(g, 'nvme2'),
      slotId = freeFor(g, invId);
    g.setUp({ order: { drives: [{ slotId, use: 'data' }] }, parts: [{ invId, slotId }] });
    pass(g, 4);
    const id = idIn(g, slotId);
    expect(g.disks.get(id)?.mount).toBe('clean');
    expect(g.spoolPlan.map((p) => p.deviceId)).not.toContain(id);
  });

  it('brings the memory that is still to buy, and is not paid when the order cannot be done', () => {
    const { g } = paged(),
      os = bought(g, 'os3'),
      slotId = slotOf(g, 'nvme2'),
      { money } = g;
    expect(g.setUp({ order: { os: { invId: os, slotId: 'sata7' } }, buy: [{ id: 'ram3', slotId: 'dimm1' }] }).ok).toBe(
      false,
    );
    expect(g.money).toBe(money);
    expect(g.setUp({ order: { os: { invId: os, slotId } }, buy: [{ id: 'ram3', slotId: 'dimm1' }] }).ok).toBe(true);
    expect(g.money).toBeLessThan(money);
    pass(g, 4);
    expect([g.powered, g.os?.spec.id]).toStrictEqual([true, 'os3']);
  });
});

describe('a set-up on a machine at work', () => {
  it('waits for the job, and shares one restart with a part that waits', () => {
    const g = atWork(),
      n = starts(g),
      fan = bought(g, 'ram1'),
      invId = bought(g, 'nvme2'),
      slotId = freeFor(g, invId);
    expect(g.swapInstall(fan)).toMatchObject({ ok: true, pending: true });
    expect(g.setUp({ order: { os: { invId: null, slotId } }, parts: [{ invId, slotId }] })).toMatchObject({
      ok: true,
      pending: true,
    });
    expect(g.snapshot().setUp).toStrictEqual({ os: { invId: null, slotId } });
    expect(g.sell(invId).ok).toBe(false);
    pass(g, 200);
    expect([g.powered, starts(g) - n, g.pendingSwaps.length, g.setUpWaits]).toStrictEqual([true, 1, 0, null]);
    expect(homeSlot(g)).toBe(slotId);
    expect(g.inventory.some((i) => i.id === fan)).toBe(false);
  });

  it('does not wait when the player says so, and a cancel leaves all as it was', () => {
    const g = atWork(),
      invId = bought(g, 'nvme2'),
      slotId = freeFor(g, invId),
      ask = { order: { os: { invId: null, slotId } }, parts: [{ invId, slotId }] };
    expect(g.setUp(ask)).toMatchObject({ pending: true });
    expect(g.cancelSwap()).toMatchObject({ ok: true });
    expect([g.setUpWaits, g.pendingSwaps.length, g.powered]).toStrictEqual([null, 0, true]);
    expect(g.setUp({ ...ask, now: true })).toMatchObject({ ok: true, pending: false });
    expect(g.powered).toBe(false);
    pass(g, 4);
    expect([g.powered, homeSlot(g)]).toStrictEqual([true, slotId]);
  });

  it('changes its mind: the later order for a drive counts', () => {
    const g = atWork(),
      invId = bought(g, 'nvme2'),
      slotId = freeFor(g, invId),
      parts = [{ invId, slotId }];
    g.setUp({ order: { os: { invId: null, slotId } }, parts });
    g.setUp({ order: { drives: [{ slotId, use: 'shared' }] }, parts });
    expect(g.setUpWaits).toStrictEqual({ drives: [{ slotId, use: 'shared' }] });
    expect(g.pendingSwaps).toHaveLength(1);
    g.cancelSwap(invId);
    expect(g.setUpWaits).toBeNull();
  });

  it('that has no part to fit waits and restarts too', () => {
    const g = atWork(),
      invId = bought(g, 'nvme2'),
      slotId = freeFor(g, invId);
    g.setUp({ order: { drives: [{ slotId, use: 'shared' }] }, parts: [{ invId, slotId }], now: true });
    pass(g, 60);
    expect(g.powered).toBe(true);
    expect(g.setUp({ order: { os: { invId: null, slotId } }, now: true })).toMatchObject({ ok: true });
    pass(g, 4);
    expect([g.powered, homeSlot(g)]).toStrictEqual([true, slotId]);
  });
});

describe('changes that wait, in a save', () => {
  it('come back and are done while the machine is off', () => {
    const g = atWork(),
      stick = bought(g, 'ram1'),
      invId = bought(g, 'nvme2'),
      slotId = freeFor(g, invId);
    g.swapInstall(stick);
    g.setUp({ order: { os: { invId: null, slotId } }, parts: [{ invId, slotId }] });
    const back = reloaded(g);
    expect(back.toSave().waiting).toStrictEqual(g.toSave().waiting);
    expect(back.pendingSwaps).toHaveLength(2);
    pass(back, 1);
    expect([back.powered, back.pendingSwaps.length]).toStrictEqual([false, 0]);
    expect(homeSlot(back)).toBe(slotId);
    expect(back.inventory.some((i) => [stick, invId].includes(i.id))).toBe(false);
    expect(back.powerButton().ok).toBe(true);
  });

  it('of a wrong shape are refused, and an old save has none', () => {
    const save = rig('ssd1').toSave();
    expect(Game.fromSave(save).setUpWaits).toBeNull();
    expect(() => Game.fromSave({ ...save, waiting: { setUp: { os: 3 } } })).toThrow(/"waiting"/u);
  });
});
