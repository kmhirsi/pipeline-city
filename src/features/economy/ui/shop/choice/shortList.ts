// Which parts of a category the shop shows at first: about five, so that the choice is between parts that differ. The others stay one press away, and the shop says how
// many there are and why (docs/BRAND_CHOICE.md "The short list"). A part that is fitted, or that the game asks for, is never put away. Pure.
import * as boardSim from '@/features/board/sim/specs';
import { slotAccepts } from '@/features/board/sim/slotFit';
import { conditionOf } from '@/features/board/sim/usedParts';
import type { Snapshot } from '@/worker/game/game';
import { statsOf } from '../pickerStats';
import type { LadderStep, Stat } from '../pickerTypes';
import { doesJobs, scoreFor, wattsOf } from './facts';
import type * as factsTypes from './facts';
import { fits } from './fit';

/** A list this long or shorter hides nothing; a longer one is cut to about this many. */
const SHOWN = 5;

/** Why a part is not in the short list. */
type Why = 'yours' | 'beaten' | 'misfit' | 'step' | 'later';
export type Hidden = Record<Why, number>;

export interface ShortList {
  shown: LadderStep[];
  hidden: Hidden;
  count: number;
}

type Measure = Pick<Stat, 'key' | 'value' | 'higherIsBetter'>;
const more = (key: string, value: number): Measure => ({ key, value, higherIsBetter: true });

/** What a part can do that has no bar: a card says it in words, and a comparison must not forget it. */
function traitsOf(id: string): Measure[] {
  const spec = boardSim.getSpec(id);
  if (spec === undefined) {
    return [];
  }
  const out = [
    more('life', spec.life ?? 1),
    more('condition', conditionOf({ spec: id }) ?? 1),
    { ...more('width', spec.pcieWidth ?? 1), higherIsBetter: false },
  ];
  if (spec.kind === 'ram') {
    out.push(more('ecc', Number(spec.ecc === true)));
  } else if (spec.kind === 'psu') {
    out.push(more('leads', spec.pcieLeads));
  } else if (spec.kind === 'storage') {
    out.push(more('endurance', spec.enduranceBlocks));
  } else if (spec.kind === 'cooler') {
    out.push(more('air', spec.vrmAirPerC), more('nopump', Number(spec.loop === undefined)));
  }
  return out;
}

const known = new Map<string, Measure[]>();
/** All the numbers of a part (they never change, and the shop asks for them with each snapshot). */
function numbersOf(id: string): Measure[] {
  const out = known.get(id) ?? [...statsOf(id), ...traitsOf(id)];
  known.set(id, out);
  return out;
}

const size = (spec: boardSim.DeviceSpec): number => (spec.kind === 'fan' ? spec.size : 0);

/** Does part `a` go where `b` goes: the same kind of place (a fan's size too), or one that the machine has as well? */
function sameUse(s: Pick<Snapshot, 'slots'>, a: string, b: string): boolean {
  const x = boardSim.getSpec(a),
    y = boardSim.getSpec(b);
  if (x === undefined || y === undefined) {
    return true;
  }
  return size(x) === size(y) && (x.slot === y.slot || s.slots.some((p) => slotAccepts(p.type, x.slot)));
}

/** Is `a` as good as `b` or better in each of these numbers? */
const noWorse = (a: string, b: string, skip: readonly string[] = []): boolean =>
  numbersOf(b)
    .filter((x) => !skip.includes(x.key))
    .every((x) => {
      const mine = numbersOf(a).find((y) => y.key === x.key)?.value ?? 0;
      return x.higherIsBetter ? mine >= x.value : mine <= x.value;
    });

const have = (x: LadderStep): boolean => x.state === 'installed' || x.state === 'crate';
const onSale = (x: LadderStep): boolean => have(x) || x.state === 'ready' || x.state === 'poor';
const priceFloor = (x: LadderStep): number => x.more?.price ?? boardSim.getSpec(x.specId)?.price ?? 0;

/** The fitted part does all that this one does. (Its watts and its price do not count: the player has it.) */
const isYours = (s: Pick<Snapshot, 'slots'>, x: LadderStep, items: readonly LadderStep[]): boolean =>
  items.some(
    (y) =>
      y.state === 'installed' &&
      y !== x &&
      sameUse(s, y.specId, x.specId) &&
      noWorse(y.specId, x.specId, ['power', 'width', 'ownw']),
  );

/** Another part on sale is no worse in any number, and costs no more. */
const isBeaten = (s: Pick<Snapshot, 'slots'>, x: LadderStep, items: readonly LadderStep[]): boolean =>
  items.some(
    (y) =>
      y !== x &&
      onSale(y) &&
      (y.price ?? priceFloor(y)) <= (x.price ?? priceFloor(x)) &&
      sameUse(s, y.specId, x.specId) &&
      noWorse(y.specId, x.specId) &&
      !noWorse(x.specId, y.specId),
  );

/** The parts that stand out: the quickest at one job, the most work at once and the most work for a watt of the player's own jobs. */
export function bestFor(work: factsTypes.Work, items: readonly LadderStep[]): Record<'one' | 'all' | 'watt', string> {
  const jobs = items.filter((x) => doesJobs(x.specId)),
    top = (score: (id: string) => number): string =>
      jobs.toSorted((a, b) => score(b.specId) - score(a.specId))[0]?.specId ?? '';
  return {
    one: top((id) => scoreFor(work, id).one),
    all: top((id) => scoreFor(work, id).all),
    watt: top((id) => scoreFor(work, id).all / wattsOf(id)),
  };
}

export interface ShortAsk {
  s: Snapshot;
  work: factsTypes.Work;
  /** Every part of the category. */
  items: readonly LadderStep[];
  /** The parts that the guide or the goal of the level names, and the one that the player came for. */
  asked: ReadonlySet<string>;
  /** Are these the parts of the kind of machine in view? Only then can it say what works in it. */
  here: boolean;
}

const works = ({ s, here }: ShortAsk, x: LadderStep): boolean => !here || fits(s, x.specId);
const isRival = (x: LadderStep): boolean => boardSim.getSpec(x.specId)?.maker !== undefined;

/**
 * The parts on sale that are worth a look, the ones to keep first: those that work in the machine, then those that stand out, those of a maker with a character of its
 * own, those that the player can pay, and the strongest.
 */
function worthFirst(ask: ShortAsk, worth: readonly LadderStep[]): LadderStep[] {
  const usable = worth.filter((x) => works(ask, x)),
    best = new Set(Object.values(bestFor(ask.work, usable))),
    rank = new Map<LadderStep, number>();
  for (const x of worth) {
    const reasons = [x.state === 'ready', isRival(x), best.has(x.specId), usable.includes(x)];
    rank.set(
      x,
      reasons.reduce((n, is, k) => n + Number(is) * 2 ** k, 0),
    );
  }
  return worth.toSorted((a, b) => (rank.get(b) ?? 0) - (rank.get(a) ?? 0) || b.tier - a.tier);
}

/** Why a part that is open is not worth a look, or null. */
function dullness({ s, items, here }: ShortAsk, x: LadderStep): Why | null {
  if (here && isYours(s, x, items)) {
    return 'yours';
  }
  return isBeaten(s, x, items) ? 'beaten' : null;
}

/** The short list of a category. What is free after the parts on sale goes to the ones that come next. */
export function shortList(ask: ShortAsk): ShortList {
  const { items, asked } = ask,
    hidden: Hidden = { yours: 0, beaten: 0, misfit: 0, step: 0, later: 0 };
  if (items.length <= SHOWN) {
    return { shown: [...items], hidden, count: 0 };
  }
  const keep = new Set(items.filter((x) => x.state === 'installed' || asked.has(x.specId))),
    put = (x: LadderStep, why: Why): void => {
      if (keep.size < SHOWN) {
        keep.add(x);
      } else {
        hidden[why]++;
      }
    },
    rest = items.filter((x) => !keep.has(x)),
    worth: LadderStep[] = [];
  for (const x of rest.filter((y) => y.lock === undefined)) {
    const why = dullness(ask, x);
    if (why === null) {
      worth.push(x);
    } else {
      hidden[why]++;
    }
  }
  for (const x of worthFirst(ask, worth)) {
    put(x, works(ask, x) ? 'step' : 'misfit');
  }
  const locked = rest.filter((x) => x.lock !== undefined);
  for (const x of locked.toSorted((a, b) => (a.lock?.level ?? 0) - (b.lock?.level ?? 0))) {
    put(x, 'later');
  }
  const shown = items.filter((x) => keep.has(x));
  return { shown, hidden, count: items.length - shown.length };
}

const WORDS: readonly [Why, (n: number) => string][] = [
  ['yours', (n) => `${n} ${n === 1 ? 'does' : 'do'} no more than yours`],
  ['beaten', (n) => `${n} ${n === 1 ? 'is' : 'are'} beaten by another part here`],
  ['misfit', (n) => `${n} ${n === 1 ? 'does' : 'do'} not work in your machine`],
  ['step', (n) => `${n} ${n === 1 ? 'is a smaller step' : 'are smaller steps'}`],
  ['later', (n) => `${n} ${n === 1 ? 'comes' : 'come'} at a later level`],
];

/** Why the others are not shown, in one line: "6 do no more than yours, 2 come at a later level". */
export const hiddenWords = (hidden: Hidden): string =>
  WORDS.filter(([why]) => hidden[why] > 0)
    .map(([why, say]) => say(hidden[why]))
    .join(', ');
