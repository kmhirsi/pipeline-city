// The rules that accept offers for the player, and what they did, as rows (features/jobs/JOBS.md "Accept for me"). Pure: no DOM, no signals.

import { fmtMoney } from '@/core/ui/logic';
import { fmtLeft, nameOf } from '@/features/jobs/ui/window/names';
import type { Snapshot } from '@/worker/protocol';
import * as book from '../../sim/acceptBook';
import type { Tone } from './facts';

type AcceptRule = book.AcceptRule;
type RuleId = book.RuleId;

type Set = Partial<Pick<AcceptRule, 'least' | 'most'>>;

export interface Step {
  label: string;
  text: string;
  /** What the two buttons set; null: no further. */
  less: Set | null;
  more: Set | null;
}

export interface RuleRow {
  id: RuleId;
  name: string;
  sub: string;
  on: boolean;
  /** The player can switch it on: he ended one of these well. */
  known: boolean;
  steps: readonly [Step, Step];
  state: { text: string; sub: string; tone: Tone };
}

const WORDS: Record<RuleId, { name: string; sub: string }> = {
  'cloud.archive': { name: 'Cold archive', sub: 'Keeps data. Slow reads.' },
  'cloud.hot': { name: 'Hot storage', sub: 'Keeps data. Read often.' },
  batch: { name: 'Batch order', sub: 'Many jobs in a set time.' },
};
/** A press changes the least pay by this many dollars, and a percent by this many. */
const DOLLARS = 5,
  PERCENT = 10;

function leastStep(id: RuleId, { least }: AcceptRule): Step {
  return {
    label: id === 'batch' ? 'Bonus at least' : 'Pays at least',
    text: least === 0 ? 'Any' : fmtMoney(least),
    less: least > 0 ? { least: Math.max(0, least - DOLLARS) } : null,
    more: { least: least + DOLLARS },
  };
}

function mostStep(id: RuleId, { most }: AcceptRule): Step {
  const [low, high] = book.mostRange(id),
    by = id === 'batch' ? PERCENT : 1;
  return {
    label: id === 'batch' ? 'Use PC time up to' : 'At most',
    text: id === 'batch' ? `${most}%` : `${most} at once`,
    less: most - by >= low ? { most: most - by } : null,
    more: most + by <= high ? { most: most + by } : null,
  };
}

function stateOf(id: RuleId, rule: AcceptRule, s: Snapshot): RuleRow['state'] {
  const order = s.orders?.active,
    held = (s.contracts?.active ?? []).filter((c) => c.kind === id).length;
  if (s.contracts?.rules.known[id] !== true) {
    return { text: 'Not yet', sub: 'Finish one of these yourself first.', tone: 'plain' };
  }
  if (!rule.on) {
    return rule.off === undefined
      ? { text: 'Off', sub: 'You accept these by hand.', tone: 'plain' }
      : { text: 'It went off by itself', sub: `${rule.off}.`, tone: 'warn' };
  }
  if (id === 'batch') {
    return order
      ? {
          text: 'Waits: one order runs',
          sub: `${order.done} of ${order.count} ${nameOf(order.kind)} jobs done.`,
          tone: 'warn',
        }
      : { text: 'Accepts the next one', sub: 'One order at a time.', tone: 'ok' };
  }
  return held >= rule.most
    ? { text: `Waits: ${held} run`, sub: 'That is your most at once.', tone: 'warn' }
    : { text: 'Accepts the next one', sub: held === 0 ? 'None is held now.' : `${held} held now.`, tone: 'ok' };
}

export function ruleRows(s: Snapshot): RuleRow[] {
  const all = s.contracts?.rules;
  return all
    ? book.RULE_IDS.map((id) => {
        const rule = all.rules[id],
          { name, sub } = WORDS[id];
        return {
          id,
          name,
          sub,
          on: rule.on,
          known: all.known[id],
          steps: [leastStep(id, rule), mostStep(id, rule)],
          state: stateOf(id, rule, s),
        };
      })
    : [];
}

export interface LogRow {
  key: string;
  ago: string;
  took: boolean;
  text: string;
  /** The offer is still open and was not taken: the player can take it by hand. */
  open: { offer: string; data: boolean; left: string } | null;
}

export function logRows(s: Snapshot): LogRow[] {
  return (s.contracts?.rules.log ?? []).map((l) => {
    const data = l.rule !== 'batch',
      left = data
        ? s.contracts?.offers.find((o) => String(o.id) === l.offer)?.expiresIn
        : s.orders?.offers.find((o) => o.id === l.offer)?.left;
    return {
      key: `${l.rule} ${l.offer}`,
      ago: `${fmtLeft(s.baseTick - l.tick)} ago`,
      took: l.took,
      text: `${WORDS[l.rule].name}, ${l.client}: ${l.text}.`,
      open: l.took || left === undefined ? null : { offer: l.offer, data, left: fmtLeft(left) },
    };
  });
}
