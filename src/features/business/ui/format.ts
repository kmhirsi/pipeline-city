// The laptop's numbers as text. Money and requests are always a minute, times are always minutes.

import { cents } from '@/core/sim/usd';

const MINUS = '−';

/** Dollars: with cents under ten, else whole, and short from a hundred thousand up ($1.2M). */
export function dollars(n: number): string {
  const exact = cents(Math.abs(n));
  const size = Math.round(exact);
  const sign = n < 0 && exact > 0 ? MINUS : '';
  if (exact < 10 && !Number.isInteger(exact)) {
    return `${sign}$${exact.toFixed(2)}`;
  }
  if (size >= 999_500) {
    return `${sign}$${(size / 1_000_000).toFixed(size < 10_000_000 ? 2 : 1)}M`;
  }
  return size >= 100_000 ? `${sign}$${Math.round(size / 1000)}k` : `${sign}$${size.toLocaleString('en-US')}`;
}

/** The same with its sign: a gain or a loss. */
export const gain = (n: number): string => (cents(n) > 0 ? `+${dollars(n)}` : dollars(n));

/** For the large figures, which have less room: "$49k" from ten thousand up. */
export function short(n: number): string {
  const size = Math.abs(n);
  return size >= 10_000 && size < 999_500 ? `${n < 0 ? MINUS : ''}$${Math.round(size / 1000)}k` : dollars(n);
}
export const shortGain = (n: number): string => (cents(n) > 0 ? `+${short(n)}` : short(n));

/** Dollars of an estimate, as round as it is sure: to ten cents under a dollar, to half dollars under ten, else whole. */
export function about(n: number): string {
  const size = Math.abs(n);
  const step = size < 1 ? 0.1 : 0.5;
  return dollars(size < 10 ? Math.round(n / step) * step : Math.round(n));
}

/** Requests a minute: two digits under one, else one. */
export function rate(n: number): string {
  const size = Math.abs(n);
  const text = size >= 0.995 ? size.toFixed(1) : size.toFixed(2);
  return `${n < 0 && Number(text) > 0 ? MINUS : ''}${text}`;
}

export const moreRate = (n: number): string => (n >= 0 ? `+${rate(n)}` : rate(n));

/** A change with its sign: "+25%". */
export const change = (part: number): string => `${part < 0 ? MINUS : '+'}${Math.round(Math.abs(part) * 100)}%`;

export const percent = (part: number): string => `${Math.round(part * 100)}%`;

export const minutes = (n: number): string => `${Math.max(1, Math.round(n)).toLocaleString('en-US')} min`;

export const megabytes = (mb: number): string =>
  mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${Math.max(1, Math.round(mb))} MB`;

/** A width in a bar, from a part of the whole. */
export const width = (part: number): { width: string } => ({
  width: `${(Math.min(1, Math.max(0, part)) * 100).toFixed(1)}%`,
});
