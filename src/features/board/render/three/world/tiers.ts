// The layout is one for the page and is the focused PC's: what belongs to another PC, or to the desk's, is read and built at that one's tiers.
import { LAYOUT_CASE, LAYOUT_TIER, setLayoutTier } from '../../layout/layout';

/** A PC's board and case. */
export interface Tiers {
  tier: number;
  caseTier: number;
}

/** Runs `fn` with the layout at the tiers `at` (null: as it is). */
export function atTiers<T>(at: Readonly<Tiers> | null, fn: () => T): T {
  const was = { tier: LAYOUT_TIER, caseTier: LAYOUT_CASE };
  if (!at || (at.tier === was.tier && at.caseTier === was.caseTier)) {
    return fn();
  }
  setLayoutTier(at.tier, at.caseTier);
  try {
    return fn();
  } finally {
    setLayoutTier(was.tier, was.caseTier);
  }
}
