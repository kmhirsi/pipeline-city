// What a contract asks and costs, in the same four facts before and after the player takes it: the target, the value now, the margin, and what a miss costs. Pure.

import { fmtMoney, fmtTicks } from '@/core/ui/logic';
import type { ContractOfferSnap, ContractSnap } from '@/worker/game/types';

/** `ok` green, `warn` amber, `bad` red, `plain` ink. */
export type Tone = 'ok' | 'warn' | 'bad' | 'plain';

export interface Fact {
  label: 'Target' | 'Now' | 'Margin' | 'If you miss' | 'Your best drive' | 'Your last one';
  text: string;
  sub: string;
  tone: Tone;
}

export type Terms = Pick<
  ContractOfferSnap | ContractSnap,
  'readDeadline' | 'readEvery' | 'duration' | 'fee' | 'breach' | 'penalty' | 'maxMisses'
>;

/** 1st, 2nd, 3rd, 4th. */
function nth(n: number): string {
  const tens = n % 100,
    word = tens > 10 && tens < 14 ? undefined : ['th', 'st', 'nd', 'rd'][n % 10];
  return `${n}${word ?? 'th'}`;
}

export const countOf = (n: number, thing: string): string => `${n} ${thing}${n === 1 ? '' : 's'}`;
export const kib = (bytes: number): string => `${Math.round((bytes / 1024) * 10) / 10}K`;

/** How fast each read must be. */
export const targetOf = (t: Terms): Fact => ({
  label: 'Target',
  text: `Each read in ${fmtTicks(t.readDeadline)}`,
  sub: `About ${countOf(Math.max(1, Math.round(t.duration / t.readEvery)), 'read')} in all`,
  tone: 'plain',
});

/** The reads that may still be missed. */
export function marginOf({ maxMisses }: Terms, missed: number): Fact {
  const left = Math.max(0, maxMisses - missed),
    more = missed > 0 ? ' more' : '',
    calm = missed === 0 ? 'ok' : 'plain';
  return {
    label: 'Margin',
    text: left === 0 ? 'No miss left' : `${left}${more} ${left === 1 ? 'miss' : 'misses'} allowed`,
    sub: `The ${nth(maxMisses + 1)} miss ends it`,
    tone: left <= 1 ? 'warn' : calm,
  };
}

/** What a read that is missed costs, and what the end costs. */
export const missOf = (t: Terms): Fact => ({
  label: 'If you miss',
  text: `${fmtMoney(t.fee)} a read`,
  sub: `If it ends: ${fmtMoney(t.breach)} and reputation`,
  tone: 'plain',
});
