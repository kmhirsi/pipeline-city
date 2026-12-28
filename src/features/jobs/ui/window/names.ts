// The words and numbers of the Jobs window.
import { cents } from '@/core/sim/usd';
import { fmtMoney } from '@/core/ui/logic';
import { dexEntry } from '../../sim/jobdex';
import type { Phases } from '../../sim/joblog';

/** The time of a job, or the average of some, in its four parts. */
export type Split = Omit<Phases, 'total'>;

export const sumOf = (p: Split): number => p.wait + p.queue + p.run + p.collect;

/** The name of a kind of job, as the almanac has it. */
export const nameOf = (kind: string): string => dexEntry(kind)?.name ?? kind;

/** True when the almanac has a page for this kind of job. */
export const hasPage = (kind: string): boolean => dexEntry(kind) !== undefined;

/** A time that is still to come, in one unit: `9s`, `25m`. */
export const fmtLeft = (ticks: number): string =>
  ticks < 60 ? `${Math.max(0, Math.round(ticks))}s` : `${Math.floor(ticks / 60)}m`;

/** Money in a few signs: `$392`, `$9.1K`, `$2.4M`, `-$12`. */
export function fmtShort(n: number): string {
  const size = Math.abs(n),
    sign = cents(n) < 0 ? '-' : '';
  if (size < 1000) {
    return `${sign}${fmtMoney(size)}`;
  }
  const [value, unit] = size < 999_950 ? [size / 1000, 'K'] : [size / 1_000_000, 'M'];
  return `${sign}$${value >= 100 ? value.toFixed(0) : value.toFixed(1).replace(/\.0$/u, '')}${unit}`;
}
