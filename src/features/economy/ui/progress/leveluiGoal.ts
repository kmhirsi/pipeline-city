// The next goal, in one line beside the level bar: how many clients are left and what the next level opens. Pure: no DOM, no signals.

import type { MachineSummary, Snapshot } from '@/worker/game/game';
import { fmtMoney } from '@/core/ui/logic';
import { rivalOf } from '@/features/board/sim/specs';
import { SECOND_PC } from '../../sim/machineOffers';
import { shortName } from '../shop/pickerText';

export interface LevelGoal {
  /** "31 clients to Level 5". */
  need: string;
  /** "Mainstream board, DDR4 128K memory"; empty when the level opens nothing and pays the same. */
  gain: string;
  /** A thing to buy: its id in the shop (the load balancer is in the port table). Then also its price, and whether the player has the money. */
  at?: string;
  price?: number;
  ready?: boolean;
}

type Unlock = Snapshot['level']['upcoming'][number]['unlocks'][number];

/** The kinds of item, the ones a player waits for first. A kind that is not here comes last. */
const KIND_ORDER = [
  'pc',
  'room',
  'rack',
  'cpu',
  'gpu',
  'npu',
  'board',
  'os',
  'ram',
  'storage',
  'helper',
  'tpm',
  'router',
  'isp',
  'nic',
  'psu',
  'cooler',
];

/** The word a kind needs after its name: "Mainstream" alone does not say that it is a board. */
const KIND_WORD: Readonly<Record<string, string>> = { cpu: ' CPU', board: ' board', ram: ' memory' };

/** How many items the line names. */
const NAMED = 2;
/** The letters that the bar has for them; two names that are longer leave room for the first alone. */
const NAMES_FIT = 38;

const rank = (u: Unlock): number => {
  const i = KIND_ORDER.indexOf(u.kind);
  return i === -1 ? KIND_ORDER.length : i;
};

/** The most wanted items of a level, one of each kind. An item that is only planned is not promised, and a part that is a choice beside the standard line is no step. */
const wanted = (unlocks: readonly Unlock[]): Unlock[] =>
  unlocks
    .filter((u) => !u.planned && rivalOf(u.id) === undefined)
    .toSorted((a, b) => rank(a) - rank(b))
    .filter((u, i, all) => all.findIndex((x) => x.kind === u.kind) === i)
    .slice(0, NAMED);

function gainText(unlocks: readonly Unlock[]): string {
  const [first = '', ...more] = wanted(unlocks).map((u) => `${shortName(u.name)}${KIND_WORD[u.kind] ?? ''}`);
  const both = [first, ...more].join(', ');
  return both.length > NAMES_FIT ? first : both;
}

/** The ids of the items that the goal names: the shop never puts them away. */
export const goalParts = (l: Pick<Snapshot['level'], 'level' | 'upcoming'>): string[] =>
  wanted(l.upcoming[l.level]?.unlocks ?? []).map((u) => u.id);

/** What the player saves for, in words: an offer of the shop that opens the next part of the game. */
function saveFor(s: Pick<Snapshot, 'purchases' | 'money'>, id: string, name: string): LevelGoal | null {
  const offer = s.purchases.find((p) => p.id === id);
  if (offer === undefined || offer.locked) {
    return null;
  }
  const buy = { at: offer.id, price: offer.price, ready: offer.affordable };
  return offer.affordable
    ? { need: `You can buy ${name}`, gain: 'it is in the shop', ...buy }
    : { need: `Save for ${name}`, gain: `${fmtMoney(s.money)} of ${fmtMoney(offer.price)}`, ...buy };
}

/** From the level that opens it, a player with one PC saves for one more: the first thing in the game that takes a while. (The shop goes on to sell them.) */
export const pcGoal = (
  s: Pick<Snapshot, 'purchases' | 'money'>,
  machines: readonly Pick<MachineSummary, 'kind'>[],
): LevelGoal | null =>
  machines.filter((m) => m.kind === 'pc').length > 1 ? null : saveFor(s, SECOND_PC.id, 'one more PC');

/**
 * The first rack from the level that opens it, whichever the player takes; at the top level the full rack, and then the last goal: a room that does a good part of
 * what the flat can do (`site/sim/full.ts`). The line has no number of it.
 */
export function rackGoal(s: Pick<Snapshot, 'purchases' | 'money' | 'level' | 'site'>): LevelGoal | null {
  const { racks, power } = s.site,
    { full } = power,
    first = racks.length === 0 ? saveFor(s, 'rack1', 'a half rack') : null;
  if (first || s.level.next !== null || !full) {
    return first;
  }
  if (full.at !== null) {
    return { need: 'The last goal is reached', gain: 'free play goes on' };
  }
  if (full.needs === 'hold') {
    return { need: 'Your room is running at its best. Keep it up.', gain: '' };
  }
  if (full.needs === 'profit') {
    return { need: 'Earn a steady profit', gain: `${full.minutes} of ${full.goalMinutes} minutes` };
  }
  const rack = racks.some((r) => r.kind === 'full') ? null : saveFor(s, 'rack2', 'a full rack');
  return rack ?? { need: 'Get the most out of this room', gain: '' };
}

/** The next goal of a campaign. `points` is the whole client base the bar shows, so that the two numbers agree. */
export function levelGoal(l: Snapshot['level'], points: number): LevelGoal {
  if (l.next === null) {
    return { need: 'Top level', gain: 'every part is open' };
  }
  const left = Math.max(1, l.next - points);
  const row = l.upcoming[l.level];
  const pay = row && row.payMul > l.payMul ? 'bigger payouts' : '';
  return {
    need: `${left} ${left === 1 ? 'client' : 'clients'} to Level ${l.level + 1}`,
    gain: gainText(row?.unlocks ?? []) || pay,
  };
}
