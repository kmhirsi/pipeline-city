// Game feature: the data of a contract moves to another drive, on this machine or another one (features/jobs/JOBS.md "Moving the data"). The old drive serves the client until the copy
// is whole, so a move that stops loses nothing. Every export is a `Game` method (see game.ts) but `dropMove`.

import type * as boardSim from '../../board/sim';
import { copyBlock } from '../../storage/sim/copyBlock';
import type * as copying from '../../storage/sim/copyBlock';
import type { Game } from '@/worker/game/game';
import { machineTag } from '@/worker/game/internal';
import type { Result } from '@/worker/game/types';
import { copyRate, copyWait, loadOf } from './cloudCopy';
import type * as copies from './cloudCopy';
import * as contractsSim from './contracts';
import { whyNot } from './contractFit';
import { holdPay } from './economy';

type Contract = contractsSim.Contract;
type Moving = Contract & { move: contractsSim.ContractMove };

interface End extends copying.FileOnDrive {
  g: Game;
  dev: boardSim.InstalledDevice;
}

const machineOf = (g: Game, x: { machine?: number }): Game | undefined => g.biz.machine(x.machine);
const isMoving = (c: Contract): c is Moving => c.move !== undefined;
/** The owner of the copy: it is no data of a client until it is whole (`driveSets.ts` counts the others). */
const copyOwner = (c: Contract): string => `${contractsSim.COPY_OWNER}${c.id}`;

/** A drive with this file on it that is still good; undefined: it is gone. */
function endOf(g: Game | undefined, at: { deviceId: string; fileId: number }): End | undefined {
  const dev = g?.osDrive(at.deviceId),
    disk = g?.disks.get(at.deviceId),
    file = disk?.fs.file(at.fileId);
  return g && dev && dev.burnt !== true && disk && file && !file.lost ? { g, dev, disk, file } : undefined;
}

const refuse = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });

/** The ends of a move that is only asked for. */
const wayOf = (from: Game, c: Contract, to: { g: Game; deviceId: string }): copies.CopyWay => ({
  from,
  fromDrive: c.deviceId,
  to: to.g,
  toDrive: to.deviceId,
});

/** Why the data of this contract cannot go to a drive of this machine now, or null. */
export function moveBlock(this: Game, c: Contract, deviceId: string): string | null {
  const from = machineOf(this, c),
    dev = this.osDrive(deviceId),
    fact = dev && this.driveFact(dev, c.id);
  if (!from || !fact) {
    return `no drive "${deviceId}"`;
  }
  if (from === this && c.deviceId === deviceId) {
    return 'the data is on this drive already';
  }
  const why = whyNot(fact, c),
    way = wayOf(from, c, { g: this, deviceId }),
    wait = why ?? copyWait(way);
  if (wait !== null) {
    return wait;
  }
  return c.blocks / copyRate(way) >= c.endsAt - this.baseTick
    ? 'the contract ends before the copy would be done'
    : null;
}

/** The data of a contract goes to a drive of this machine. Free: it costs time, and speed of the drives and the network. */
export function moveContract(this: Game, id: number, deviceId: string): Result {
  const c = this.contracts.find((x) => x.id === id);
  if (!c) {
    return refuse('that contract has ended');
  }
  if (c.move) {
    return refuse('its data moves already: cancel that move first');
  }
  const why = this.moveBlock(c, deviceId);
  if (why !== null) {
    return refuse(why);
  }
  const file = this.disks.get(deviceId)?.fs.create(copyOwner(c), 'dataset', c.blocks, { seed: c.seed });
  if (!file) {
    return refuse('the drive has no room for the dataset');
  }
  c.move = { ...machineTag(this), deviceId, fileId: file.id, done: 0 };
  this.note('net', `${c.client}: the data moves to ${this.name}`);
  return { ok: true };
}

/** The copy goes away; the data stays where it is. */
export function dropMove(g: Game, c: Contract): void {
  if (c.move) {
    const { deviceId, fileId } = c.move,
      fs = machineOf(g, c.move)?.disks.get(deviceId)?.fs;
    if (fs?.file(fileId)?.owner === copyOwner(c)) {
      fs.remove(fileId);
    }
    delete c.move;
  }
}

/** The player stops a move. */
export function cancelMove(this: Game, id: number): Result {
  const c = this.contracts.find((x) => x.id === id);
  if (!c?.move) {
    return refuse('no data moves there now');
  }
  dropMove(this, c);
  this.note('net', `${c.client}: the move stopped, the data stays on ${c.drive}`);
  return { ok: true };
}

/** The copy is whole: the client reads from it from now on, and the old file goes. The reads that wait go along. */
function arrive(c: Contract, from: End, to: End): void {
  const { g, dev, disk, file } = to;
  file.owner = from.file.owner;
  from.disk.queued = Math.max(0, from.disk.queued - c.pending.length);
  disk.queued += c.pending.length;
  from.disk.fs.remove(c.fileId);
  delete c.machine;
  delete c.move;
  Object.assign(c, machineTag(g), {
    deviceId: dev.id,
    drive: g.driveName(dev),
    fileId: file.id,
    mirrored: disk.redundant,
    rate: holdPay({
      cfg: g.cfg,
      kib: contractsSim.kibOf(c.blocks),
      hot: contractsSim.contractKind(c.kind)?.hot === true,
      mirrored: disk.redundant,
      levelPay: c.levelPay,
    }),
  });
  c.late = false;
  g.note('net', `${c.client}: the data is on ${g.name} now`);
}

/** The ends of the moves that run; one whose new drive is gone stops here. */
function running(g: Game): { c: Moving; from: End; to: End }[] {
  return g.contracts.filter(isMoving).flatMap((c) => {
    const from = endOf(machineOf(g, c), c),
      to = endOf(machineOf(g, c.move), c.move);
    if (!to || to.file.owner !== copyOwner(c)) {
      dropMove(g, c);
      g.note('net', `${c.client}: the move stopped, its new drive is gone`);
      return [];
    }
    return from ? [{ c, from, to }] : []; // (without the old file the contract is lost: `cloudTick.ts` says so)
  });
}

/** One base tick of the copies, called on the first machine. What they take of the network is in `biz.copies` until the next tick. */
export function moveTick(this: Game): void {
  const { biz } = this;
  if (biz.copies.size > 0) {
    biz.copies = new Map();
  }
  if (!this.contracts.some((c) => isMoving(c))) {
    return;
  }
  const active = running(this)
    .map(({ c, from, to }) => ({
      c,
      from,
      to,
      way: { from: from.g, fromDrive: from.dev.id, to: to.g, toDrive: to.dev.id },
    }))
    .filter(({ way }) => copyWait(way) === null);
  for (const { c, from, to, way } of active) {
    const rate = copyRate(way, active.length),
      was = Math.floor(c.move.done);
    c.move.done = Math.min(c.blocks, c.move.done + rate);
    for (let k = was; k < Math.floor(c.move.done); k++) {
      copyBlock(from, to, k);
    }
    for (const [hop, mbps] of loadOf(way, rate)) {
      biz.copies.set(hop, (biz.copies.get(hop) ?? 0) + mbps);
    }
    if (c.move.done >= c.blocks) {
      arrive(c, from, to);
    }
  }
}
