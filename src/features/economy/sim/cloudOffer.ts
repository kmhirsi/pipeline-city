// Game feature: cloud-storage contract offers. Accept, ignore, and choose a drive. Every export is a `Game` method (see game.ts).

import type * as boardSim from '../../board/sim';
import { Prng } from '@/core/sim/prng';
import * as contractsSim from './contracts';
import { closestWhy, drivesFor, whyNot } from './contractFit';
import { holdPay } from './economy';
import type { Game } from '@/worker/game/game';
import { machineTag } from '@/worker/game/internal';
import { jobClass } from './levels';
import type { Result } from '@/worker/game/types';

/** Contracts are on offer from the level the class starts at, outside the sandbox (its money is a constant). */
export function contractsOpen(this: Game): boolean {
  const cls = jobClass('cloud');
  return cls !== undefined && !this.sandbox && this.level >= cls.firstLevel && this.progress.poweredOn;
}

/** Why drive `d` cannot hold the offer's dataset now, or null. */
export function contractDriveWhy(
  this: Game,
  offer: contractsSim.ContractOffer,
  d: boardSim.InstalledDevice,
): string | null {
  const fact = this.driveFact(d);
  return fact ? whyNot(fact, offer) : `${this.driveName(d)} is not a drive`;
}

/** The drive of this machine an offer would go on: `deviceId` if given, else the best that qualifies (`contractFit.ts`). With the reason when there is none. */
export function contractPlan(
  this: Game,
  offer: contractsSim.ContractOffer,
  deviceId?: string,
): { deviceId: string | null; why: string | null } {
  const drives = this.osDrives();
  if (deviceId !== undefined) {
    const d = drives.find((x) => x.id === deviceId);
    if (!d) {
      return { deviceId: null, why: `no drive "${deviceId}"` };
    }
    const why = this.contractDriveWhy(offer, d);
    return why === null ? { deviceId: d.id, why: null } : { deviceId: null, why };
  }
  const facts = drives.flatMap((d) => this.driveFact(d) ?? []),
    [best] = drivesFor(facts, offer);
  return best ? { deviceId: best.deviceId, why: null } : { deviceId: null, why: closestWhy(facts, offer) };
}

/** Accept an offer: the dataset goes onto a drive of this machine and the hold begins. */
export function acceptContract(this: Game, offerId: number, deviceId?: string): Result<{ contractId: number }> {
  const offer = this.contractOffers.find((o) => o.id === offerId);
  if (!offer) {
    return { ok: false, reason: 'that offer is gone' };
  }
  if (!this.contractsOpen()) {
    return { ok: false, reason: 'no contracts are open' };
  }
  const plan = this.contractPlan(offer, deviceId);
  if (plan.deviceId === null) {
    return { ok: false, reason: plan.why ?? 'no drive can hold it' };
  }
  const dev = this.osDrive(plan.deviceId);
  const disk = dev === undefined ? undefined : this.disks.get(dev.id);
  if (dev !== undefined && disk !== undefined) {
    const file = disk.fs.create(`c${offer.id}`, 'dataset', offer.blocks, { seed: offer.seed });
    if (!file) {
      return { ok: false, reason: 'the drive has no room for the dataset' };
    }
    disk.fs.write(file.id, contractsSim.datasetBytes(offer.seed, offer.blocks));
    const c = beginContract(this, { offer, dev, disk, fileId: file.id });
    this.contractOffers = this.contractOffers.filter((o) => o.id !== offerId);
    return { ok: true, contractId: c.id };
  }
  return { ok: false, reason: plan.why ?? 'no drive can hold it' };
}

function requireKind(id: string): contractsSim.ContractKind {
  const kind = contractsSim.contractKind(id);
  if (kind === undefined) {
    throw new Error(`unknown contract kind ${id}`);
  }
  return kind;
}

function beginContract(
  game: Game,
  opts: {
    offer: contractsSim.ContractOffer;
    dev: boardSim.InstalledDevice;
    disk: NonNullable<ReturnType<Game['disks']['get']>>;
    fileId: number;
  },
): contractsSim.Contract {
  const { offer, dev, disk, fileId } = opts;
  const kind = requireKind(offer.kind);
  const mirrored = disk.redundant;
  const rng = new Prng(offer.seed);
  const nextRead = game.baseTick + contractsSim.nextReadGap(rng, offer.readEvery);
  const rngState = rng.getState();
  const { id: _offerId, offeredAt: _at, expiresAt: _exp, ...terms } = offer;
  const c: contractsSim.Contract = {
    ...terms,
    id: game.nextContractId++,
    ...machineTag(game),
    deviceId: dev.id,
    drive: game.driveName(dev),
    fileId,
    startedAt: game.baseTick,
    endsAt: game.baseTick + offer.duration,
    mirrored,
    rate: holdPay({
      cfg: game.cfg,
      kib: contractsSim.kibOf(offer.blocks),
      hot: kind.hot,
      mirrored,
      levelPay: offer.levelPay,
    }),
    owed: 0,
    rng: rngState,
    nextRead,
    pending: [],
    served: 0,
    missed: 0,
    earned: 0,
    fees: 0,
  };
  game.contracts.push(c);
  game.dex[c.kind] ??= { seen: game.baseTick, runs: 0, best: 0 };
  game.note('contract', `${c.client}: ${kind.name} accepted on ${c.drive}`);
  return c;
}

/** Turn an offer down. It just goes away: no penalty. */
export function ignoreContract(this: Game, offerId: number): Result<{ offerId: number }> {
  if (!this.contractOffers.some((o) => o.id === offerId)) {
    return { ok: false, reason: 'that offer is gone' };
  }
  this.contractOffers = this.contractOffers.filter((o) => o.id !== offerId);
  return { ok: true, offerId };
}
