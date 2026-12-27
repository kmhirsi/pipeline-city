// What the module in the helper slot shows from the outside (the snapshot's `helper`): the board view draws the chips' insides from it.

import type { FpuView } from './fputypes';
import type { ModAccess, ModCacheStats } from './modcache';

export interface CacheView {
  lines: number;
  ways: number;
  sets: number;
  /** Lines in use, and which: a bit per place (the set, then the way), 32 to a word. */
  filled: number;
  map: number[];
  stats: ModCacheStats;
  /** The last accesses, oldest first. */
  recent: ModAccess[];
}

export type HelperView = ({ kind: 'cache' } & CacheView) | ({ kind: 'fpu' } & FpuView);
