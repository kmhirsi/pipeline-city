// A server with drives, sets and contracts, for the tests (not a test file).

import { assert } from 'vitest';
import type { Game } from '@/worker/game/game';
import { serverRig } from '@/worker/game/server.testkit';

type Device = Game['board']['devices'][number];
type Offer = Game['contractOffers'][number];

/** A server that runs, in a business that takes contracts. */
export function dataServer(): Game {
  const g = serverRig();
  g.progress.poweredOn = true;
  g.biz.lvl = 12;
  return g;
}

/** The part in this slot. */
export function inSlot(g: Game, slot: string): Device {
  const d = g.board.devices.find((x) => x.slot === slot);
  assert.exists(d, slot);
  return d;
}

/** Why the command was refused, or '' when it was done. */
export const refusal = (r: { ok: boolean; reason?: string }): string => (r.ok ? '' : (r.reason ?? 'no reason'));

/** Puts a part into this slot, as the player does. Returns its device id. */
export function push(g: Game, slot: string, spec = 'ssd1'): string {
  const id = `inv${g.nextInvId++}`;
  g.inventory.push({ id, spec });
  assert.equal(refusal(g.install(id, slot)), '');
  return inSlot(g, slot).id;
}

/** A drive in this bay with a file system on it. */
export function pushFormatted(g: Game, bay: string, spec = 'ssd1'): string {
  const id = push(g, bay, spec);
  assert.equal(refusal(g.formatDrive(id)), '');
  return id;
}

/** An OS that stores files, as if the player had bought the better one. */
export function filesOn(g: Game): void {
  assert.exists(g.os);
  g.os.spec = { ...g.os.spec, fsTier: 2 };
}

/** Gives a PC that runs an NVMe drive for the data of clients, and starts it again. Returns the drive's device id. */
export function dataDrive(g: Game): string {
  assert.equal(refusal(g.powerButton()), '');
  filesOn(g);
  const id = pushFormatted(g, 'm20', 'nvme2');
  assert.equal(refusal(g.powerButton()), '');
  for (let i = 0; i < 1500 && !(g.driveUp(id) && g.linkUsable); i++) {
    g.advanceBaseTick();
  }
  return id;
}

export function mustMake(g: Game, order: Parameters<Game['makeDriveSet']>[0]): string {
  const r = g.makeDriveSet(order);
  assert(r.ok, refusal(r));
  return r.id;
}

/** A contract with fixed terms on this drive. */
export function hold(g: Game, deviceId: string, over: Partial<Offer> = {}): void {
  const o: Offer = {
    id: g.nextContractId++,
    offeredAt: g.baseTick,
    expiresAt: g.baseTick + 1e6,
    kind: 'cloud.archive',
    client: 'Acme Archives',
    seed: 5,
    blocks: 16,
    duration: 1e6,
    readEvery: 1e6,
    readDeadline: 40,
    readTicks: 4,
    minDriveTier: 0,
    levelPay: 1,
    maxMisses: 1e6,
    ...over,
  };
  g.contractOffers.push(o);
  assert.equal(refusal(g.acceptContract(o.id, deviceId)), '');
}

/** Runs until the OS is up. */
export function untilUp(g: Game): void {
  for (let i = 0; i < 1500 && !g.osUp(); i++) {
    g.advanceBaseTick();
  }
}

/** Lets the controller work until every set is whole (the rest of the machine stands still: that is much faster). Returns the ticks it took. */
export function rebuilt(g: Game): number {
  let n = 0;
  for (; g.driveSets.some((s) => s.disk.state !== 'ok') && n < 10_000; n++) {
    g.rebuildTick();
  }
  return n;
}

/** The share of the reads that the clients of six busy contracts on this drive miss. */
export function missedShare(g: Game, id: string): number {
  for (let k = 0; k < 6; k++) {
    hold(g, id, { seed: k + 1, readEvery: 12, readTicks: 4, readDeadline: 12, blocks: 8 });
  }
  g.syncStorage();
  for (let i = 0; i < 3000; i++) {
    g.biz.baseTick++;
    g.contractTick(); // (the contracts alone: a whole server is slow to run)
  }
  const sum = (key: 'missed' | 'served'): number => g.contracts.reduce((n, c) => n + c[key], 0),
    share = sum('missed') / (sum('missed') + sum('served'));
  for (const c of g.contracts) {
    g.disks.get(id)?.fs.remove(c.fileId);
  }
  g.contracts = [];
  const disk = g.disks.get(id);
  if (disk) {
    disk.queued = 0;
  }
  return share;
}
