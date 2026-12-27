// The next goal, in one line beside the level bar: how many clients are left and what the next level opens. Pure: no DOM, no signals.

import type { Snapshot } from '@/worker/game/game';
import { fmtMoney } from '@/core/ui/logic';
import { shortName } from '../shop/pickerText';

export interface LevelGoal {
  /** "31 clients to Level 5". */
  need: string;
  /** "Mainstream board, DDR4 128K memory"; empty when the level opens nothing and pays the same. */
  gain: string;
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

const rank = (u: Unlock): number => {
  const i = KIND_ORDER.indexOf(u.kind);
  return i === -1 ? KIND_ORDER.length : i;
};

/** The most wanted items of a level, one of each kind. An item that is only planned is not in the game, so it is not promised. */
function gainText(unlocks: readonly Unlock[]): string {
  return unlocks
    .filter((u) => !u.planned)
    .toSorted((a, b) => rank(a) - rank(b))
    .filter((u, i, all) => all.findIndex((x) => x.kind === u.kind) === i)
    .slice(0, NAMED)
    .map((u) => `${shortName(u.name)}${KIND_WORD[u.kind] ?? ''}`)
    .join(', ');
}

/** From the level that opens it until it is on the desk, the goal is the second PC: the first thing in the game that a player must save for. */
export function pcGoal(s: Pick<Snapshot, 'purchases' | 'money'>): LevelGoal | null {
  const offer = s.purchases.find((p) => p.kind === 'pc');
  if (offer === undefined || offer.locked) {
    return null;
  }
  return offer.affordable
    ? { need: 'You can buy a second PC', gain: 'it is in the shop' }
    : { need: 'Save for a second PC', gain: `${fmtMoney(s.money)} of ${fmtMoney(offer.price)}` };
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
