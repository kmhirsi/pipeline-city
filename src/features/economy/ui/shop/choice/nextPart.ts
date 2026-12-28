// The part that the shop opens at when one of the player's is at its end. Pure.
import type { DeviceSnap, Snapshot } from '@/worker/game/types';
import { ladderFor, nextUpgrade } from '../pickerLadder';
import type { LadderStep, PickerKind } from '../pickerTypes';
import { shopFor } from '../shopdata';
import { doesJobs, scoreFor, workOf } from './facts';
import { fits } from './fit';

/** The part up that does the most work for the player's jobs, of those that work here; undefined: none does more than the fitted one, or the kind runs no jobs. */
function mostWork(s: Snapshot, here: readonly LadderStep[]): LadderStep | undefined {
  const work = workOf(s, true),
    fitted = here.find((x) => x.state === 'installed'),
    now = fitted === undefined ? 0 : scoreFor(work, fitted.specId).all;
  const up = here
    .filter((x) => doesJobs(x.specId) && scoreFor(work, x.specId).all > now)
    .toSorted((a, b) => scoreFor(work, b.specId).all - scoreFor(work, a.specId).all);
  // (one that the player has already comes before one to buy)
  return up.find((x) => x.state === 'crate') ?? up[0];
}

/** The part to show to a player who wants a better one of this kind: one that the machine can carry, before the next of the ladder that it cannot. */
export function upHere(s: Snapshot, ladder: readonly LadderStep[]): LadderStep | undefined {
  const here = ladder.filter((x) => x.state === 'installed' || fits(s, x.specId));
  return mostWork(s, here) ?? nextUpgrade(here) ?? nextUpgrade([...ladder]);
}

/** The better part of a kind for the machine in view: `open` when the player's level lets it in (it can be too dear). `last`: the end of the ladder. */
export function partUp(
  s: Snapshot,
  kind: PickerKind,
): { part: LadderStep | undefined; open: boolean; last: LadderStep | undefined } {
  const ladder = ladderFor(s, kind),
    now = upHere(
      s,
      ladder.filter((r) => r.state !== 'level' && r.state !== 'locked'),
    );
  return { part: now ?? nextUpgrade(ladder), open: now !== undefined, last: ladder.at(-1) };
}

/** The part to look at in place of a worn one: the best that the player can buy now and that works here, or else what the shop shows first of its kind. */
export function nextFor(s: Snapshot, d: DeviceSnap): string {
  const items = shopFor(s).find((x) => x.items.some((i) => i.specId === d.spec))?.items ?? [],
    work = workOf(s, true),
    worth = (x: LadderStep): number => (doesJobs(x.specId) ? scoreFor(work, x.specId).all : x.tier),
    open = items.filter((x) => x.lock === undefined && (x.more?.price ?? x.price ?? Infinity) <= s.money),
    [best] = open.filter((x) => fits(s, x.specId)).toSorted((a, b) => worth(b) - worth(a));
  return best?.specId ?? d.kind;
}
