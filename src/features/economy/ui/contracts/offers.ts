// What clients offer now, as cards with the same four facts as a running contract. An offer that is ignored costs nothing. Pure: no DOM, no signals.

import { fmtMoney, fmtTicks } from '@/core/ui/logic';
import { fmtLeft, nameOf } from '@/features/jobs/ui/window/names';
import type { ContractOfferSnap, Snapshot } from '@/worker/game/types';
import * as fit from '../../sim/contractFit';
import type { OrderOfferSnap } from '../../sim/orders/snapTypes';
import { lastRun } from '../progress/orderui';
import type * as orderui from '../progress/orderui';
import { shortWhy } from './drives';
import * as facts from './facts';

type Fact = facts.Fact;
type Tone = facts.Tone;

export interface OfferCard {
  key: string;
  /** The kind of job, for the picture. */
  kind: string;
  title: string;
  sub: string;
  pay: string;
  /** The target, how the player's machines do, the margin, and what a miss costs. */
  facts: readonly Fact[];
  left: string;
  /** Null: it can be taken. */
  why: string | null;
  /** The machines do it in time, by what is known: the button is the bright one. */
  good: boolean;
  /** What the shop has that would let it be taken. */
  lacks?: 'storage' | 'os';
}

export type Sees = orderui.Seen & Partial<Pick<Snapshot, 'os'>>;

/** How the machines did with this kind of job, against the limit of one or the time of all. */
function pace(o: OrderOfferSnap, s: Sees): { text: string; tone: Tone } {
  const last = lastRun(o.kind, s);
  if (last === null) {
    return { text: 'Not tried yet', tone: 'plain' };
  }
  if (o.limit !== null) {
    const over = last - o.limit;
    return over > 0
      ? { text: `${fmtTicks(last)}, ${fmtTicks(over)} too slow`, tone: 'warn' }
      : { text: `${fmtTicks(last)}, fast enough`, tone: 'ok' };
  }
  const need = (last * o.count) / Math.max(1, s.os?.programSlots ?? 1);
  return need > o.duration
    ? { text: `${fmtTicks(last)}, too little time`, tone: 'warn' }
    : { text: `${fmtTicks(last)}, enough time`, tone: 'ok' };
}

/** A client order on offer. `busy`: another order runs, and there is one at a time. */
export function orderOffer(o: OrderOfferSnap, s: Sees, busy: boolean): OfferCard {
  const [need] = o.missing,
    blocked = need === undefined ? null : `Needs ${need}`,
    why = blocked ?? (busy ? 'One order at a time' : null),
    last = pace(o, s),
    rush = o.limit !== null;
  return {
    key: o.id,
    kind: o.kind,
    title: `${o.count} x ${nameOf(o.kind)}`,
    sub: `${o.client}, in ${fmtLeft(o.duration)}`,
    pay: fmtMoney(o.bonus),
    facts: [
      {
        label: 'Target',
        text: rush ? `Each job runs in ${fmtTicks(o.limit ?? 0)}` : `${o.count} jobs in ${fmtLeft(o.duration)}`,
        sub: '',
        tone: 'plain',
      },
      { label: 'Your last one', text: why ?? last.text, sub: '', tone: why === null ? last.tone : 'warn' },
      { label: 'Margin', text: rush ? 'Slow jobs do not count' : 'No limit for one job', sub: '', tone: 'plain' },
      { label: 'If you miss', text: rush ? 'Half pay, no bonus' : 'No bonus, no fee', sub: '', tone: 'plain' },
    ],
    left: `${fmtLeft(o.left)} left`,
    why,
    good: why === null && last.tone === 'ok',
  };
}

const DRIVE = /install a storage|SSD or better|free blocks|burnt/u,
  OS = /Paged OS 2\.0|Multicore OS 4\.0/u;

function lacks(why: string): Pick<OfferCard, 'lacks'> {
  if (OS.test(why)) {
    return { lacks: 'os' };
  }
  return DRIVE.test(why) ? { lacks: 'storage' } : {};
}

function bestDrive(o: ContractOfferSnap, drives: readonly fit.DriveFact[]): Omit<Fact, 'label' | 'sub'> {
  const [best] = fit.drivesFor(drives, o);
  if (!best) {
    return { text: shortWhy(fit.closestWhy(drives, o)), tone: 'warn' };
  }
  return fit.isBusy(best, o)
    ? { text: `${best.on} is too busy`, tone: 'warn' }
    : { text: `${fmtTicks(fit.worstRead(best, o))} a read, ${best.on}`, tone: 'ok' };
}

/** Data that a client wants to leave on a drive of any machine. Its pay is the rent of the whole time. `drives`: undefined until the first snapshot that has them. */
export function dataOffer(o: ContractOfferSnap, drives?: readonly fit.DriveFact[]): OfferCard {
  const now = drives ? bestDrive(o, drives) : { text: 'One moment', tone: 'plain' as const },
    why = drives && fit.drivesFor(drives, o).length === 0 ? fit.closestWhy(drives, o) : null;
  return {
    key: `data-${o.id}`,
    kind: o.kind,
    title: o.name,
    sub: `${o.client}, ${facts.kib(o.bytes)} for ${fmtLeft(o.duration)}`,
    pay: fmtMoney(o.rate * o.duration),
    facts: [
      { ...facts.targetOf(o), sub: '' },
      { label: 'Your best drive', sub: '', ...now },
      { ...facts.marginOf(o, 0), sub: '', tone: 'plain' },
      { label: 'If you miss', text: `${fmtMoney(o.fee)}, then ${fmtMoney(o.breach)}`, sub: '', tone: 'plain' },
    ],
    left: `${fmtLeft(o.expiresIn)} left`,
    why,
    good: now.tone === 'ok',
    ...lacks(why ?? ''),
  };
}
