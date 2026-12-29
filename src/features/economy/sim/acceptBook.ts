// The rules that accept offers for the player, and what they did (features/jobs/JOBS.md "Accept for me"). Pure data with its save and checks; `acceptRules.ts` follows them.

import { isAmount, isNat, isObj } from '@/worker/game/saveGuards';

export type RuleId = 'cloud.archive' | 'cloud.hot' | 'batch';
export const RULE_IDS: readonly RuleId[] = ['cloud.archive', 'cloud.hot', 'batch'];

export interface AcceptRule {
  on: boolean;
  /** The least dollars: of the whole hold for data, the bonus for a batch. */
  least: number;
  /** For data: the contracts of the kind at once. For a batch: how full the machines may be with it, percent. */
  most: number;
  /** Why the game switched it off; gone when the player switches it on again. */
  off?: string;
}

/** What a rule did with an offer: it took it, or the one reason why not. */
export interface RuleLine {
  tick: number;
  rule: RuleId;
  /** The offer: the number of a contract's, the id of an order's. */
  offer: string;
  client: string;
  took: boolean;
  text: string;
}

export interface AcceptBook {
  rules: Record<RuleId, AcceptRule>;
  /** The newest first, one line for an offer. */
  log: RuleLine[];
  /** A batch was met once: its rule can be used. (For data the almanac says so.) */
  met: boolean;
}

/** Ticks between two looks of the rules at the offers. */
export const RULES_EVERY = 20;
/** Lines that the log keeps. */
export const RULE_LOG = 8;
/** The least and the most of `AcceptRule.most`. */
export const mostRange = (id: RuleId): [number, number] => (id === 'batch' ? [50, 100] : [1, 9]);

export const newAcceptBook = (): AcceptBook => ({
  rules: {
    'cloud.archive': { on: false, least: 0, most: 3 },
    'cloud.hot': { on: false, least: 0, most: 2 },
    batch: { on: false, least: 0, most: 90 },
  },
  log: [],
  met: false,
});

/** A deep copy as the save file holds it. */
// oxlint-disable-next-line unicorn/prefer-structured-clone, typescript/no-unsafe-return -- a JSON round trip of a `T` is a `T` for these plain records
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/** The save's part. */
export interface SavedAccept {
  /** The rules that accept offers for the player, and what they did (docs/JOBS.md "Accept for me"). Optional and additive, no version bump: absent means all of them are off. */
  accept?: AcceptBook;
}

/** Nothing while all is as in a new game. */
export const saveAccept = (book: AcceptBook): SavedAccept =>
  JSON.stringify(book) === JSON.stringify(newAcceptBook()) ? {} : { accept: plain(book) };

export const restoreAccept = (saved: AcceptBook | undefined): AcceptBook => (saved ? plain(saved) : newAcceptBook());

const isRuleId = (id: unknown): boolean => RULE_IDS.some((r) => r === id);

function isRule(r: unknown, id: RuleId): boolean {
  const [low, high] = mostRange(id);
  return (
    isObj(r) &&
    typeof r['on'] === 'boolean' &&
    isAmount(r['least']) &&
    isNat(r['most']) &&
    r['most'] >= low &&
    r['most'] <= high &&
    (r['off'] === undefined || typeof r['off'] === 'string')
  );
}

const isLine = (l: unknown): boolean =>
  isObj(l) &&
  isNat(l['tick']) &&
  isRuleId(l['rule']) &&
  ['offer', 'client', 'text'].every((k) => typeof l[k] === 'string') &&
  typeof l['took'] === 'boolean';

export function checkAccept(x: unknown): void {
  if (x === undefined) {
    return;
  }
  if (!isObj(x) || !isObj(x['rules']) || !Array.isArray(x['log']) || typeof x['met'] !== 'boolean') {
    throw new Error('save: "accept" must be {rules, log, met}');
  }
  const { rules, log } = x;
  for (const id of RULE_IDS) {
    if (!isRule(rules[id], id)) {
      throw new Error(`save: accept.rules.${id} must be a rule`);
    }
  }
  if (!log.every((l) => isLine(l))) {
    throw new Error('save: accept.log must be a list of lines');
  }
}
