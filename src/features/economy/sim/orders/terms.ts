// What an order asks and gives in this game: the offers that are open, the bonus, and what the PC lacks. Plain helpers for orders.ts, not `Game` methods.

import type { Game } from '@/worker/game/game';
import { capsLinked } from '../../../business/sim/ability';
import { REP } from '../../../business/sim/config';
import * as jobs from '../../../jobs/sim/jobdex';
import { clientTypeOf } from '../../../network/sim/ports';
import { payout } from '../economy';
import { JOB_TICKS } from '../jobTicks';
import { jobClass, levelPayMul, needsMet } from '../levels';
import { ORDER } from './config';
import * as standing from './offers';

export function entryOf(kind: string): { entry: jobs.DexEntry; cls: NonNullable<ReturnType<typeof jobClass>> } {
  const entry = jobs.dexEntry(kind);
  const cls = entry && jobClass(entry.cls);
  if (!entry || !cls) {
    throw new Error(`no job of the kind ${kind}`);
  }
  return { entry, cls };
}

/** What the client adds when the order is met: a share of the usual pay of its jobs. */
export function bonusOf(g: Game, o: standing.OrderTerms): number {
  const { cls } = entryOf(o.kind);
  const pay = payout({
    cfg: g.cfg,
    ticks: (JOB_TICKS[o.kind] ?? 0) * cls.payMul,
    turnaround: g.cfg.targetTurnaround,
    late: false,
    levelPay: levelPayMul(g.level),
  });
  return Math.max(1, Math.round(pay * o.count * (o.limit === null ? ORDER.batch.bonus : ORDER.rush.bonus)));
}

/** Pays the bonus of an order that is met; its client speaks well of the player to others of his type. */
export function reward(g: Game, kind: string, bonus: number): void {
  const type = clientTypeOf(entryOf(kind).cls.id);
  g.money += bonus;
  g.meterPay(bonus);
  g.trade.earn(type, bonus);
  const known = g.trade.s.types[type];
  known.rep = Math.min(REP.max, known.rep + ORDER.rep);
}

/** What the PC lacks for this kind of job, as the shop names it; empty when one of the machines that get these jobs can run them. */
export function missingFor(g: Game, kind: string): string[] {
  const { entry, cls } = entryOf(kind);
  const all = g.biz.serversFor(cls.id).map((m) => needsMet(jobs.taskNeeds(entry), capsLinked(m)));
  return all.some((m) => m.ok) ? [] : (all[0]?.missing ?? []);
}

/** The offers that the player can take now; none in the sandbox (its money is a constant). */
export const openOffers = (g: Game): standing.OrderOffer[] =>
  g.sandbox || !g.progress.poweredOn
    ? []
    : standing.offersAt(g.biz.first.seed, g.level, g.baseTick).filter((o) => o.id !== g.orders.taken);
