// Building a metric, and the words of its value (the game's own formatters).

import { fmtNum, percent } from '@/core/ui/logicFormat';
import { fmtMbit } from '@/features/network/ui/fmt';
import { fmtBytes } from '@/features/os/ui/osrows';
import type { PerfMetric, PerfState } from './types';

const clamp = (v: number): number => Math.min(1, Math.max(0, v));

/** `part` of `whole`, 0 to 1; 0 of nothing. */
export const shareOf = (part: number, whole: number): number => (whole > 0 ? clamp(part / whole) : 0);

export function metric(m: Omit<PerfMetric, 'share' | 'limit'> & { limit?: number | null }): PerfMetric {
  const limit = m.limit ?? null;
  const share = m.value === null || limit === null || limit <= 0 ? null : clamp(m.value / limit);
  return { ...m, limit, share };
}

/** A share of something as a metric in percent. */
export const percentMetric = (key: string, label: string, share: number): PerfMetric =>
  metric({ key, label, value: share * 100, limit: 100, unit: '%', text: `${percent(share)}%` });

/** The same for `part` of `whole`, or none when there was nothing to count. */
export const ratioMetric = (key: string, label: string, [part, whole]: readonly [number, number]): PerfMetric[] =>
  whole > 0 ? [percentMetric(key, label, part / whole)] : [];

/** Bytes a second. The machine is small: a starter PC moves a few bytes a second, a late one some thousands (a few KB keep a digit after the point). */
export function bytesText(n: number): string {
  if (n > 0 && n < 1) {
    return '<1 B/s';
  }
  return n >= 1024 && n < 10 * 1024 ? `${(n / 1024).toFixed(1)} KB/s` : `${fmtBytes(n)}/s`;
}

export function mbitText(n: number): string {
  if (n > 0 && n < 0.1) {
    return '<0.1 Mbit/s';
  }
  return `${fmtMbit(n >= 100 ? Math.round(n) : n)}/s`;
}

export const ipcText = (n: number): string => `${fmtNum(n, 2)} IPC`;

const STATE_TEXT: Record<Exclude<PerfState, 'active'>, string> = {
  off: 'off',
  dead: 'burnt out',
  measuring: '...',
  idle: 'idle',
};

/** The main metric of a part in `state`: a part that is not active says so instead of a zero. */
export const mainIn = (state: PerfState, m: PerfMetric): PerfMetric =>
  state === 'active' ? m : { ...m, value: null, share: null, text: STATE_TEXT[state] };
