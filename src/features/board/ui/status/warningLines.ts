// The lines of the warnings beside the case: the same trouble at several parts is one line with a count.
import type { Alert } from '../../sim/alerts/types';

export interface WarningLine {
  /** The one that a click leads to: the first, or the first that is bad. */
  first: Alert;
  count: number;
}

export function warningLines(warnings: readonly Alert[]): WarningLine[] {
  const same = Map.groupBy(warnings, (w) => w.title);
  return [...same.values()].flatMap((all) => {
    const first = all.find((w) => w.level === 'bad') ?? all[0];
    return first ? [{ first, count: all.length }] : [];
  });
}
