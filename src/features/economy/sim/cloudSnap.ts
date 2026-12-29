// Game feature: the contracts section of the snapshot. Every export is a `Game` method (see game.ts).

import { BLOCK_BYTES } from '@/core/sim/memmap';
import { copyRate, copyWait } from './cloudCopy';
import { allDrives } from './cloudDrives';
import * as fit from './contractFit';
import * as contractsSim from './contracts';
import { holdPay, lossPenalty, readFee } from './economy';
import type { Game } from '@/worker/game/game';
import { machineTag } from '@/worker/game/internal';
import type { ContractOfferSnap, ContractSnap, ContractsSnap } from '@/worker/game/types';

function requireKind(id: string): contractsSim.ContractKind {
  const kind = contractsSim.contractKind(id);
  if (kind === undefined) {
    throw new Error(`unknown contract kind ${id}`);
  }
  return kind;
}

/** What the player agrees on, before and after: what a drive must do, and what a miss costs. */
function termsSnap(g: Game, c: contractsSim.ContractTerms) {
  const { kind, client, duration, blocks, minDriveTier, readTicks, readDeadline, maxMisses, levelPay } = c,
    { name, hot } = requireKind(kind),
    lost = { cfg: g.cfg, kib: contractsSim.kibOf(blocks), levelPay };
  return {
    kind,
    name,
    client,
    hot,
    duration,
    blocks,
    bytes: blocks * BLOCK_BYTES,
    minDriveTier,
    readTicks,
    readDeadline,
    maxMisses,
    readEvery: c.readEvery,
    fee: readFee(g.cfg, hot, levelPay),
    breach: lossPenalty({ ...lost, breach: true }),
    penalty: lossPenalty(lost),
  };
}

function offerSnap(g: Game, o: contractsSim.ContractOffer, facts: readonly fit.DriveFact[]): ContractOfferSnap {
  const terms = termsSnap(g, o),
    pay = { cfg: g.cfg, kib: contractsSim.kibOf(o.blocks), hot: terms.hot, levelPay: o.levelPay },
    [best] = fit.drivesFor(facts, o);
  return {
    ...terms,
    id: o.id,
    rate: holdPay({ ...pay, mirrored: false }),
    mirrorRate: holdPay({ ...pay, mirrored: true }),
    expiresIn: Math.max(0, o.expiresAt - g.baseTick),
    canAccept: best !== undefined,
    why: best ? null : fit.closestWhy(facts, o),
    deviceId: best?.deviceId ?? null,
  };
}

/** Why this machine serves no read of the contract now, or null. */
function causeOf(g: Game, c: contractsSim.Contract): ContractSnap['cause'] {
  if (g.canServe(c.deviceId, c.fileId)) {
    return null;
  }
  if (!g.powered) {
    return 'off';
  }
  if (!g.os) {
    return 'os';
  }
  if (!g.osUp()) {
    return 'starting';
  }
  return g.driveUp(c.deviceId) ? 'queue' : 'drive';
}

function moveSnap(g: Game, c: contractsSim.Contract): ContractSnap['move'] {
  const { move } = c,
    to = move && g.biz.machine(move.machine),
    dev = move && to?.osDrive(move.deviceId);
  if (!move || !to || !dev) {
    return null;
  }
  const way = { from: g, fromDrive: c.deviceId, to, toDrive: move.deviceId },
    wait = copyWait(way),
    copies = g.contracts.filter((x) => x.move !== undefined).length;
  return {
    machine: to.id,
    on: to.name,
    drive: to.driveName(dev),
    done: move.done / c.blocks,
    left: wait === null ? Math.ceil((c.blocks - move.done) / copyRate(way, copies)) : 0,
    wait,
  };
}

/** `g`: the machine that holds the data. */
function activeSnap(g: Game, c: contractsSim.Contract): ContractSnap {
  const file = g.disks.get(c.deviceId)?.fs.file(c.fileId),
    cause = causeOf(g, c),
    works = cause === null ? 'ok' : 'unservable';
  return {
    ...termsSnap(g, c),
    id: c.id,
    ...machineTag(g),
    deviceId: c.deviceId,
    drive: c.drive,
    mirrored: c.mirrored,
    left: Math.max(0, c.endsAt - g.baseTick),
    health: !file || file.lost ? 'lost' : works,
    cause,
    nextRead: Math.max(0, c.nextRead - g.baseTick),
    pending: c.pending.length,
    served: c.served,
    missed: c.missed,
    rate: c.rate,
    earned: c.earned,
    fees: c.fees,
    lastRead: c.lastRead ?? null,
    readAgo: c.readAt === undefined ? null : g.baseTick - c.readAt,
    late: c.late === true,
    readLeft: c.pending.length === 0 ? null : Math.max(0, Math.min(...c.pending.map((p) => p.due)) - g.baseTick),
    auto: c.auto === true,
    move: moveSnap(g, c),
  };
}

/** The drives of every machine, while the page shows them. */
function shownDrives(g: Game): Pick<ContractsSnap, 'drives'> {
  if (g.biz.driveViews <= 0) {
    return {};
  }
  g.biz.driveViews -= 1;
  return { drives: allDrives(g.biz) };
}

/** The contracts section of the snapshot: the open offers (with where each would go, or why it cannot) and the contracts running. */
export function contractsSnap(this: Game): ContractsSnap {
  const open = this.contractsOpen(),
    some = open && this.contractOffers.length > 0,
    facts = some ? this.osDrives().flatMap((d) => this.driveFact(d) ?? []) : [];
  return {
    open,
    offers: some ? this.contractOffers.map((o) => offerSnap(this, o, facts)) : [],
    active: this.contracts.map((c) => activeSnap(this.biz.machine(c.machine) ?? this, c)),
    ...(open && shownDrives(this)),
    rules: this.rulesSnap(),
  };
}
