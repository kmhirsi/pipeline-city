// The part that the shop opens at when one of the player's is at its end. Pure.
import type { DeviceSnap, Snapshot } from '@/worker/game/types';
import type { LadderStep } from '../pickerTypes';
import { shopFor } from '../shopdata';
import { doesJobs, scoreFor, workOf } from './facts';
import { fits } from './fit';

/** The part to look at in place of a worn one: the best that the player can buy now and that works here, or else what the shop shows first of its kind. */
export function nextFor(s: Snapshot, d: DeviceSnap): string {
  const items = shopFor(s).find((x) => x.items.some((i) => i.specId === d.spec))?.items ?? [],
    work = workOf(s, true),
    worth = (x: LadderStep): number => (doesJobs(x.specId) ? scoreFor(work, x.specId).all : x.tier),
    open = items.filter((x) => x.lock === undefined && (x.more?.price ?? x.price ?? Infinity) <= s.money),
    [best] = open.filter((x) => fits(s, x.specId)).toSorted((a, b) => worth(b) - worth(a));
  return best?.specId ?? d.kind;
}
