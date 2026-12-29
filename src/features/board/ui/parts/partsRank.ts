// How much a part does in this machine, against the others of its kind. Pure.
import { doesJobs, scoreFor, workOf } from '@/features/economy/ui/shop/choice/facts';
import { rankOf } from '@/features/economy/ui/shop/own/rank';
import type { Snapshot } from '@/worker/game/types';

/** What each part is worth to this machine: the jobs it does, or its place in the shop's order. */
export function worthIn(s: Snapshot): (spec: string) => number {
  const work = workOf(s, true);
  return (spec) => (doesJobs(spec) ? scoreFor(work, spec).all : rankOf(spec));
}
