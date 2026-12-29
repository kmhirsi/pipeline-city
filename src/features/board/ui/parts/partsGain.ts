// What changes with another part in a place, in a few words: the jobs, the numbers of the part, the watts. (The heat comes later: `useHeat.ts`.) Pure.
import { scoreFor, workOf } from '@/features/economy/ui/shop/choice/facts';
import { statsOf } from '@/features/economy/ui/shop/pickerStats';
import type { MachineSummary, Snapshot } from '@/worker/game/types';
import { BOARD_TIERS, getSpec } from '../../sim/specs';
import type * as trialTypes from '../../sim/heat/trial';
import { HEAT_NAMES } from '../../sim/heat/trial';

export interface Change {
  label: string;
  text: string;
  tone: 'good' | 'bad' | '';
}

/** Under these a machine has done too little to say how many jobs it can do. */
const SURE = { load: 0.25, jobs: 3 };

/** The jobs a minute that the machine would do with its processors always at work; null: it has not done enough to say. */
export function fullRate(m: Pick<MachineSummary, 'programsPerMinute' | 'load'> | undefined): number | null {
  return m && m.load >= SURE.load && m.programsPerMinute >= SURE.jobs ? Math.round(m.programsPerMinute / m.load) : null;
}

const times = (x: number): string => `×${x.toFixed(x < 10 ? 1 : 0)}`;

/** How much more work the processors, or the cards, of the machine do. `rate`: its jobs a minute now. */
function workChange(s: Snapshot, at: Swap, rate: number | null): Change[] {
  const kind = getSpec(at.spec)?.kind;
  if (kind !== 'cpu' && kind !== 'gpu') {
    return [];
  }
  const work = workOf(s, true),
    of = (spec: string): number => scoreFor(work, spec).all,
    rest = s.devices
      .filter((d) => d.kind === kind && d.slot !== at.slot && !d.burnt)
      .reduce((n, d) => n + of(d.spec), 0),
    was = rest + (at.was === null ? 0 : of(at.was)),
    ratio = was > 0 ? (rest + of(at.spec)) / was : null;
  if (ratio === null) {
    return [];
  }
  const tone = ratio > 1 ? 'good' : 'bad';
  if (Math.abs(ratio - 1) < 0.05) {
    return [{ label: kind === 'cpu' ? 'Jobs' : 'Card jobs', text: 'the same', tone: '' }];
  }
  return kind === 'cpu' && rate !== null
    ? [{ label: 'Jobs a minute', text: `about ${rate} → ${Math.round(rate * ratio)}`, tone }]
    : [{ label: kind === 'cpu' ? 'Work' : 'Card work', text: times(ratio), tone }];
}

/** The numbers that the tab says in its own way, or not at all. */
const ELSEWHERE = new Set(['power', 'ownw']);
/** The numbers of the part that show at most. */
const NUMBERS = 2;

const num = (x: number): string => (Number.isInteger(x) ? String(x) : x.toFixed(1));

/** A part that runs no jobs: its first numbers that differ. */
function numberChanges({ spec, was }: Swap): Change[] {
  const kind = getSpec(spec)?.kind;
  if (kind === 'cpu' || kind === 'gpu') {
    return [];
  }
  const old = new Map(was === null ? [] : statsOf(was).map((x) => [x.key, x.value]));
  return statsOf(spec)
    .filter((x) => !ELSEWHERE.has(x.key) && x.value !== old.get(x.key))
    .slice(0, NUMBERS)
    .map(({ key, label, unit, value, higherIsBetter }) => {
      const from = old.get(key),
        to = `${num(value)}${unit === '' ? '' : ` ${unit}`}`;
      if (from === undefined) {
        return { label, text: to, tone: '' };
      }
      return { label, text: `${num(from)} → ${to}`, tone: value > from === higherIsBetter ? 'good' : 'bad' };
    });
}

/** The watts that a part takes at full load. */
function watts(spec: string | null): number {
  const board = /^board(?<tier>\d+)$/u.exec(spec ?? '')?.groups?.['tier'],
    part = spec === null ? undefined : getSpec(spec);
  if (board !== undefined) {
    return BOARD_TIERS[Number(board)]?.ownW ?? 0;
  }
  return part === undefined || part.kind === 'psu' ? 0 : part.loadW;
}

function wattChange({ spec, was }: Swap): Change[] {
  const more = Math.round(watts(spec) - watts(was));
  return more === 0 ? [] : [{ label: 'Power', text: `${more > 0 ? '+' : '−'}${Math.abs(more)} W`, tone: '' }];
}

/** A part (`spec`) in a place, for the one that is there now (`was`). */
export interface Swap {
  slot: string;
  spec: string;
  was: string | null;
}

export const changesOf = (s: Snapshot, at: Swap, rate: number | null): Change[] => [
  ...workChange(s, at, rate),
  ...numberChanges(at),
  ...wattChange(at),
];

/** A change under this number of degrees is not worth a word. */
const FELT_C = 2;
/** The temperatures that show at most. */
const HEATS = 2;

export const degrees = (c: number): string => (Number.isFinite(c) ? `${Math.round(c)}°` : 'burns out');

const KEYS = ['cpu', 'ram', 'vrm', 'gpu', 'npu'] as const;

export interface HeatRow {
  label: string;
  now: number;
  after: number;
}

/** Every thing that both machines have, with its heat at full load in each. */
export const heatRows = (now: trialTypes.Heat, then: trialTypes.Heat): HeatRow[] =>
  KEYS.flatMap((k) => {
    const a = now[k],
      b = then[k];
    return a === undefined || b === undefined ? [] : [{ label: HEAT_NAMES[k], now: a, after: b }];
  });

/** The largest changes of the heat at full load, for one line. */
export const heatChanges = (now: trialTypes.Heat, then: trialTypes.Heat): Change[] =>
  heatRows(now, then)
    .filter((x) => x.now !== x.after && Math.abs(x.after - x.now) >= FELT_C)
    .toSorted((a, b) => Math.abs(b.after - b.now) - Math.abs(a.after - a.now))
    .slice(0, HEATS)
    .map((x) => ({
      label: x.label,
      text: `${degrees(x.now)} → ${degrees(x.after)}`,
      tone: x.after < x.now ? 'good' : 'bad',
    }));
