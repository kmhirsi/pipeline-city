// The build challenges of Build my PC (SANDBOX.md "Challenges"): the same quick benchmark, with one thing to save. Each reads what the benchmark and the part tables
// know already. Pure TS, no DOM.

import { overallOf, QUICK_TASKS } from './benchtasks';
import type * as bench from './benchtasks';

/** The machine that was scored: its results, the price of its parts, its draw at full load and its fans. */
export interface Scored {
  results: Readonly<Record<string, bench.TaskResult>>;
  price: number;
  loadW: number;
  fans: number;
}

export type ChallengeId = 'cheap' | 'quiet' | 'lean';

export interface Challenge {
  id: ChallengeId;
  name: string;
  /** What to do, in one line. */
  goal: string;
  /** The machine's own number for it. */
  read: (m: Scored) => string;
  met: (m: Scored) => boolean;
}

/** The scores that "Thrifty" and "Quiet" ask for: two and three times the par machine. Each challenge was reached by a machine that was built and scored (SANDBOX.md). */
const CHEAP_SCORE = 2000,
  QUIET_SCORE = 3000,
  PRICE = 40_000,
  FANS = 2,
  POINTS_A_WATT = 30;

/** The score over the six quick tasks; null until the machine as it stands has a score in each. */
export function quickScore({ results }: Pick<Scored, 'results'>): number | null {
  const all = QUICK_TASKS.flatMap((id) => results[id] ?? []).filter((r) => r.score !== null && r.score > 0);
  return all.length === QUICK_TASKS.length ? overallOf(all) : null;
}

const scores = (m: Scored, least: number): boolean => (quickScore(m) ?? 0) >= least;

/** A part ran hot, or the machine crashed: the fans were too few. */
const heldBack = ({ results }: Scored): boolean =>
  QUICK_TASKS.some((id) => results[id]?.crashed !== undefined || results[id]?.slowed !== undefined);

const perWatt = (m: Scored): number => (m.loadW > 0 ? (quickScore(m) ?? 0) / m.loadW : 0);

const count = (n: number): string => n.toLocaleString('en-US');

export const CHALLENGES: readonly Challenge[] = [
  {
    id: 'cheap',
    name: 'Thrifty',
    goal: `${count(CHEAP_SCORE)} points with parts for $${count(PRICE)} or less`,
    read: (m) => `$${count(m.price)}`,
    met: (m) => scores(m, CHEAP_SCORE) && m.price <= PRICE,
  },
  {
    id: 'quiet',
    name: 'Quiet',
    goal: `${count(QUIET_SCORE)} points with ${FANS} fans or fewer, and no task slowed down`,
    read: (m) => `${m.fans} ${m.fans === 1 ? 'fan' : 'fans'}${heldBack(m) ? ', but it was slowed' : ''}`,
    met: (m) => scores(m, QUIET_SCORE) && m.fans <= FANS && !heldBack(m),
  },
  {
    id: 'lean',
    name: 'Lean',
    goal: `${POINTS_A_WATT} points for each watt at full load`,
    read: (m) => (quickScore(m) === null ? `${count(m.loadW)} W` : `${perWatt(m).toFixed(1)} a watt`),
    met: (m) => perWatt(m) >= POINTS_A_WATT,
  },
];
