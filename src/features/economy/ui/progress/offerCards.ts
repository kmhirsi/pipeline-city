// The offers and the running contracts of the Jobs window as cards: client orders (docs/MID_GAME.md) and cloud storage (docs/JOBS.md "Contracts") say the
// same things in the same places. Pure: no DOM, no signals.

import type { ContractOfferSnap, ContractSnap, Snapshot } from '@/worker/game/types';
import { fmtMoney, fmtTicks } from '@/core/ui/logic';
import { fmtLeft, nameOf } from '@/features/jobs/ui/window/names';
import type { OrderOfferSnap, OrderSnap } from '../../sim/orders/snapTypes';
import { lastRun } from './orderui';
import type * as orderui from './orderui';

/** `ok` green, `slow` amber, `no` it cannot be done now, `ask` nothing is known. */
type Tone = 'ok' | 'slow' | 'no' | 'ask';

export interface Card {
  key: string;
  /** The kind of job, for the picture. */
  kind: string;
  title: string;
  sub: string;
  pay: string;
  /** The one thing to know about it now. */
  says: { tone: Tone; text: string };
  /** The time it has left, in one unit. */
  left: string;
  /** Everything else, in the tooltip. */
  more: string;
}

export interface OfferCard extends Card {
  /** Null: it can be taken. */
  why: string | null;
  /** The drives that can hold it, when there is a choice. */
  drives: { id: string; name: string }[];
  /** What the shop has that would let it be taken. */
  lacks?: 'storage' | 'os';
}

export interface RunningCard extends Card {
  /** 0 to 1. */
  progress: number;
}

type Sees = orderui.Seen & Partial<Pick<Snapshot, 'os'>>;

const each = (limit: number | null): string => (limit === null ? '' : ` Each must run in ${fmtTicks(limit)}.`);

/** How the player's machine does with these jobs, by its last one. */
function pace(o: OrderOfferSnap, s: Sees): Card['says'] {
  const last = lastRun(o.kind, s);
  if (last === null) {
    return { tone: 'ask', text: 'Not tried yet' };
  }
  if (o.limit !== null) {
    const over = last - o.limit;
    return over > 0 ? { tone: 'slow', text: `${fmtTicks(over)} too slow` } : { tone: 'ok', text: 'Fast enough' };
  }
  const need = (last * o.count) / Math.max(1, s.os?.programSlots ?? 1);
  return need > o.duration ? { tone: 'slow', text: 'Too little time' } : { tone: 'ok', text: 'Enough time' };
}

function lastText(kind: string, s: Sees): string {
  const last = lastRun(kind, s);
  return last === null ? '' : ` Your last one ran in ${fmtTicks(last)}.`;
}

/** A client order on offer. `busy`: another order runs, and there is one at a time. */
export function orderOffer(o: OrderOfferSnap, s: Sees, busy: boolean): OfferCard {
  const [need] = o.missing,
    blocked = need === undefined ? null : `Needs ${need}`,
    why = blocked ?? (busy ? 'One at a time' : null);
  return {
    key: o.id,
    kind: o.kind,
    title: `${o.count} x ${nameOf(o.kind)}`,
    sub: o.limit === null ? `in ${fmtLeft(o.duration)}` : `${fmtTicks(o.limit)} each at most`,
    pay: fmtMoney(o.bonus),
    says: why === null ? pace(o, s) : { tone: 'no', text: why },
    left: fmtLeft(o.left),
    more: `${o.client}. ${fmtMoney(o.bonus)} on top of the pay for each job, for ${o.count} jobs in ${fmtTicks(o.duration)}.${each(o.limit)}${lastText(o.kind, s)}${o.missing.length > 0 ? ` It needs ${o.missing.join(' and ')}.` : ''}`,
    why,
    drives: [],
  };
}

/** The reasons of the drives (`contractDriveWhy`), short; the whole reason is in the tooltip. */
const SHORT: readonly [RegExp, string][] = [
  [/install a storage/u, 'Needs a drive'],
  [/OS must be up/u, 'The OS is off'],
  [/Paged OS 2\.0/u, 'Needs OS 2.0'],
  [/Multicore OS 4\.0/u, 'Needs OS 4.0'],
  [/SSD or better/u, 'Drive too slow'],
  [/free blocks|reserve/u, 'Drive is full'],
  [/not mounted/u, 'Drive not ready'],
  [/not formatted/u, 'Format the drive'],
  [/burnt/u, 'Drive is burnt'],
];

const DRIVE = /install a storage|SSD or better|free blocks|burnt/u,
  OS = /Paged OS 2\.0|Multicore OS 4\.0/u;

function lacks(why: string): Pick<OfferCard, 'lacks'> {
  if (OS.test(why)) {
    return { lacks: 'os' };
  }
  return DRIVE.test(why) ? { lacks: 'storage' } : {};
}

/** Data that a client wants to leave on a drive. Its pay is the rent of the whole time. */
export function dataOffer(o: ContractOfferSnap): OfferCard {
  const why = o.canAccept ? null : (o.why ?? 'no drive can hold it'),
    size = `${Math.round((o.bytes / 1024) * 10) / 10}K`,
    fits = o.drives.filter((d) => d.why === null).map((d) => ({ id: d.deviceId, name: d.name }));
  return {
    key: `data-${o.id}`,
    kind: o.kind,
    title: o.name,
    sub: `${size} for ${fmtLeft(o.duration)}`,
    pay: fmtMoney(o.rate * o.duration),
    says:
      why === null
        ? { tone: 'ok', text: 'It fits' }
        : { tone: 'no', text: SHORT.find(([word]) => word.test(why))?.[1] ?? 'No drive fits' },
    left: fmtLeft(o.expiresIn),
    more: `${o.client}. You keep ${size} for ${fmtTicks(o.duration)}. Mirrored drives earn ${fmtMoney(o.mirrorRate * o.duration)}. A missed read costs ${fmtMoney(o.fee)}, lost data ${fmtMoney(o.penalty)}.${why === null ? '' : ` ${why.charAt(0).toUpperCase()}${why.slice(1)}.`}`,
    why,
    drives: fits.length > 1 ? fits : [],
    ...lacks(why ?? ''),
  };
}

/** The client order that runs. On time: about as much of the work is done as of the time is gone (two jobs may be on the machine). */
export function orderRunning(o: OrderSnap, s: Sees): RunningCard {
  const late = o.done + 2 < o.count * (1 - o.left / o.duration);
  return {
    key: o.id,
    kind: o.kind,
    title: `${o.count} x ${nameOf(o.kind)}`,
    sub: `${o.done} of ${o.count} done`,
    pay: fmtMoney(o.bonus),
    says: late ? { tone: 'slow', text: 'Behind' } : { tone: 'ok', text: 'On time' },
    left: fmtLeft(o.left),
    more: `${o.client}. ${fmtMoney(o.bonus)} when all are done.${each(o.limit)}${lastText(o.kind, s)}`,
    progress: o.done / o.count,
  };
}

function health(c: ContractSnap): Card['says'] {
  if (c.health === 'lost') {
    return { tone: 'no', text: 'Data lost' };
  }
  if (c.health === 'unservable') {
    return { tone: 'slow', text: 'Cannot serve' };
  }
  return c.missed >= Math.max(1, c.maxMisses - 1)
    ? { tone: 'slow', text: `${c.missed} of ${c.maxMisses} missed` }
    : { tone: 'ok', text: 'Serving' };
}

/** Data that a drive holds for a client. Its pay is what it has earned so far, less the fees. */
export function dataRunning(c: ContractSnap): RunningCard {
  const net = c.earned - c.fees;
  return {
    key: `data-${c.id}`,
    kind: c.kind,
    title: c.name,
    sub: `on ${c.drive}${c.mirrored ? ', mirrored' : ''}`,
    pay: `${net < 0 ? '-' : ''}${fmtMoney(Math.abs(net))}`,
    says: health(c),
    left: fmtLeft(c.left),
    more: `${c.client}. ${fmtMoney(c.earned)} earned, ${fmtMoney(c.fees)} in fees. ${c.served} reads served, ${c.missed} of ${c.maxMisses} missed.${c.pending > 0 ? ` ${c.pending} wait.` : ` The next read comes in ${fmtTicks(c.nextRead)}.`}`,
    progress: c.duration > 0 ? Math.min(1, Math.max(0, 1 - c.left / c.duration)) : 1,
  };
}
