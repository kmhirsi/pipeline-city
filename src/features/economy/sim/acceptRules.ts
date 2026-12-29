// Game feature: the rules that accept offers for the player (features/jobs/JOBS.md "Accept for me"): what the player sets, and the log. All are off in a new game, and with all
// of them off nothing runs. What they take is in acceptData.ts and acceptBatch.ts. Every export is a `Game` method (see game.ts) but `isKnown` and `tell`.

import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';
import * as book from './acceptBook';

type RuleId = book.RuleId;
type AcceptRule = book.AcceptRule;

/** What the page gets: the rules, their log, and which of them the player can use. */
export interface RulesSnap extends Pick<book.AcceptBook, 'rules' | 'log'> {
  known: Record<RuleId, boolean>;
}

/** One offer of a type ended well: the player knows the work, so a rule may do it. */
const isKnown = (g: Game, id: RuleId): boolean =>
  id === 'batch'
    ? g.biz.accept.met || g.orders.ended.some((o) => o.how === 'met' && o.limit === null)
    : (g.dex[id]?.runs ?? 0) > 0;

export function rulesSnap(this: Game): RulesSnap {
  const { rules, log } = this.biz.accept;
  return {
    rules,
    log,
    known: {
      'cloud.archive': isKnown(this, 'cloud.archive'),
      'cloud.hot': isKnown(this, 'cloud.hot'),
      batch: isKnown(this, 'batch'),
    },
  };
}

/** The player sets a rule. */
export function setAcceptRule(this: Game, id: RuleId, set: Partial<Pick<AcceptRule, 'on' | 'least' | 'most'>>): Result {
  const rule = this.biz.accept.rules[id],
    next = { on: set.on ?? rule.on, least: set.least ?? rule.least, most: set.most ?? rule.most },
    [low, high] = book.mostRange(id);
  if (!Number.isFinite(next.least) || next.least < 0) {
    return { ok: false, reason: 'the least pay must be 0 or more' };
  }
  if (!Number.isInteger(next.most) || next.most < low || next.most > high) {
    return { ok: false, reason: `the most must be ${low} to ${high}` };
  }
  if (next.on && !isKnown(this, id)) {
    return { ok: false, reason: 'finish one of these yourself first' };
  }
  this.biz.accept.rules[id] = { ...next, ...(!next.on && rule.off !== undefined && { off: rule.off }) };
  return { ok: true };
}

/** Writes what a rule did with an offer: one line for each offer, the last word counts. */
export function tell(g: Game, line: Omit<book.RuleLine, 'tick'>): void {
  const { log } = g.biz.accept,
    was = log.find((l) => l.offer === line.offer);
  if (was?.text === line.text && was.took === line.took) {
    return;
  }
  g.biz.accept.log = [{ tick: g.baseTick, ...line }, ...log.filter((l) => l !== was)].slice(0, book.RULE_LOG);
}

/** A contract or a batch that a rule took went wrong: the rule goes off and says why. */
export function ruleFailed(this: Game, id: RuleId, why: string): void {
  const rule = this.biz.accept.rules[id];
  if (rule.on) {
    this.biz.accept.rules[id] = { ...rule, on: false, off: why };
    this.note('net', `a rule went off: ${why}`);
  }
}
