// The player buys one more PC with the parts that he chose (GAME.md "The second PC"): one price, then it waits in Parts for its place (`settlePc.ts` starts it there).
import type { BuildLayout } from '../../../board/sim/buildspecs';
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';
import { buildLike, gameLayout, planOf } from '../copyMachine';
import type { CopyPlan } from '../copyPlan';
import { watchBuy } from '../watchBuy';
import { deliverPc } from './deliverPc';
import { fitSpec } from './fitAll';
import { fitPc } from './pcFit';

/** The parts of the new PC, or the PC that it is a copy of; `hand`: the player builds it. */
export type PcOrder = ({ layout: BuildLayout } | { like: number }) & { hand?: boolean | undefined };

/** The OS on its drive, and every cable in the case. */
function setUp(g: Game, os: number): void {
  if (os > 0) {
    fitSpec(g, `os${os}`);
  }
  for (const cable of g.missingCables()) {
    g.connectCable(cable);
  }
}

function bring(g: Game, { from, layout, plan }: { from: Game | null; layout: BuildLayout; plan: CopyPlan }): Game {
  if (from) {
    return buildLike(from, plan).made;
  }
  const { made } = deliverPc(g, { plan, layout });
  setUp(made, layout.os ?? 0);
  return made;
}

/** What the order asks for, or why it is no PC. */
function layoutFor(g: Game, order: PcOrder): Result<{ from: Game | null; layout: BuildLayout }> {
  if ('like' in order) {
    const from = g.biz.machine(order.like);
    return from?.kind === 'pc'
      ? { ok: true, from, layout: gameLayout(from) }
      : { ok: false, reason: 'there is no such PC' };
  }
  const fitted = fitPc(order.layout);
  return fitted.ok ? { ok: true, from: null, layout: fitted.layout } : fitted;
}

/** One more PC, in Parts until the player gives it a place. */
export function newPc(g: Game, order: PcOrder): Result<{ machine: number }> {
  const asked = layoutFor(g, order);
  if (!asked.ok) {
    return asked;
  }
  const { from, layout } = asked,
    { hand = false } = order,
    plan = planOf(g, layout);
  if (plan.why !== null) {
    return { ok: false, reason: plan.why };
  }
  const buy = (): Game => (hand ? deliverPc(g, { plan, layout, hand }).made : bring(g, { from, layout, plan })),
    { result: made, items, whole } = watchBuy(g, buy);
  if (whole) {
    g.noteDeal({ kind: 'buy', name: made.name, money: plan.total, items, whole });
  }
  return { ok: true, machine: made.id };
}
