// What makes up the turnaround average behind the reputation: each cause's share of it, so that the game can say what lowered the reputation.
// Pure: the average itself is `Game.avgTurnaround`, fed by `countTurnaround` (clients.ts) with the same numbers.

/** What feeds the average: a slow delivery, a client that found no free place, a job the machine cannot run, a declined job, a broken contract. */
export const REP_CAUSES = ['slow', 'full', 'expired', 'declined', 'contract'] as const;
export type RepCause = (typeof REP_CAUSES)[number];

/** Why the reputation is under 1: the cause with the most weight in the average, or a client that waits right now. */
export type RepReason = RepCause | 'waiting';

/** One cause's part of the average: its weight (0 to 1) and the ticks it brings. The parts and an unnamed rest (the start, a set value) add up to the average. */
interface CausePart {
  share: number;
  ticks: number;
}
export type RepParts = Partial<Record<RepCause, CausePart>>;

/** What a game says of its clients (`Game` fits it). */
interface Clients {
  readonly level: number;
  readonly sandbox: boolean;
  readonly cfg: { readonly friendlyLevel: number };
  readonly targetTurnaround: () => number;
}

/** Are the clients still the first ones (`friendlyLevel`)? They are friends. The sandbox sets its own reputation. */
const isFriendly = (g: Clients): boolean => !g.sandbox && g.level <= g.cfg.friendlyLevel;

/** The wait as the clients count it: to friends no wait is longer than fine. */
export const friendTicks = (g: Clients, ticks: number): number =>
  isFriendly(g) ? Math.min(ticks, g.targetTurnaround()) : ticks;

/** The part of a loss that the clients mind at the levels after the friends (6 to 9). From then on it is all of it. */
export const MIND = [0.1, 0.25, 0.45, 0.7] as const;

/** How much the clients mind a wait: friends not at all, then more with each level (`MIND`). With no friends (`friendlyLevel` 0) always all of it. */
export function mindOf(g: Clients): number {
  const step = g.level - g.cfg.friendlyLevel;
  if (g.sandbox || g.cfg.friendlyLevel === 0) {
    return 1;
  }
  return step <= 0 ? 0 : (MIND[step - 1] ?? 1);
}

/**
 * What a client costs who found no free place, or whose job the PC cannot run, as a part of the full cost. A friend goes without a word: the player may be
 * reading a lesson.
 */
export const costOf = (g: Clients, cause: RepCause): number =>
  cause === 'full' || cause === 'expired' ? mindOf(g) : 1;

/** The reputation: `usual` comes from the average turnaround, `now` from the clients that wait, if they are worse off. The clients mind only a part of a loss (`mindOf`). */
export function mindedRep(mind: number, usual: number, now: number): number {
  const full = Math.max(1, usual);
  return mind === 1 ? now : full - mind * (full - now);
}

/** The parts after the average took `ticks` in with `weight` (its own step: `avg += weight * (ticks - avg)`). */
export function feedParts(parts: RepParts, cause: RepCause, fed: { ticks: number; weight: number }): RepParts {
  const { ticks, weight } = fed;
  const out: RepParts = {};
  for (const c of REP_CAUSES) {
    const old = parts[c] ?? { share: 0, ticks: 0 };
    const mine = c === cause ? weight : 0;
    const next = { share: old.share * (1 - weight) + mine, ticks: old.ticks * (1 - weight) + mine * ticks };
    // (a part that has faded away is dropped)
    if (next.share > 1e-6) {
      out[c] = next;
    }
  }
  return out;
}

/** The cause that lifts the average the most over `target`, or null when that is the unnamed rest (or nothing does). */
export function mainCause(parts: RepParts, avg: number, target: number): RepCause | null {
  let rest = avg - target;
  let best: RepCause | null = null;
  let most = 0;
  for (const c of REP_CAUSES) {
    const p = parts[c];
    const over = p ? p.ticks - p.share * target : 0;
    rest -= over;
    if (over > most) {
      most = over;
      best = c;
    }
  }
  return rest > most ? null : best;
}
