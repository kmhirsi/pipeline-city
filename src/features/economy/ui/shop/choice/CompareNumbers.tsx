// The numbers of two parts, back to back from the middle: the better one is lit.
import type { JSX } from 'preact';
import { fmtMoney } from '@/core/ui/logic';
import { Icon } from '@/core/ui/kit/Icons';
import { conditionOf } from '@/features/board/sim/usedParts';
import { statsOf } from '../pickerStats';
import type { Stat } from '../pickerTypes';
import { priceOf } from '../shopdata';
import { STAT_HELP } from '../stathelp';
import { doesJobs, scoreFor, wattsOf } from './facts';
import type * as factsTypes from './facts';

/** One property of the two parts: `Stat` with a value for each. */
interface Pair extends Omit<Stat, 'value' | 'log'> {
  a: number;
  b: number;
  help?: string | undefined;
}

const fmt = (v: number, unit: string): string => {
  if (unit === '$') {
    return fmtMoney(v);
  }
  const n = Number.isInteger(v) ? v.toLocaleString('en-US') : v.toFixed(2);
  return unit === '' ? n : `${n} ${unit}`;
};

function Row({ pair }: { pair: Pair }): JSX.Element {
  const { a, b, label, icon, unit, higherIsBetter, help } = pair,
    top = Math.max(a, b, 1e-9),
    best = (v: number, other: number): string => ((higherIsBetter ? v > other : v < other) ? 'best' : '');
  return (
    <div class="ch-row" title={help}>
      <b class={best(a, b)}>{fmt(a, unit)}</b>
      <i class={`left ${best(a, b)}`}>
        <s style={{ width: `${(a / top) * 100}%` }} />
      </i>
      <span>
        <Icon name={icon} size={12} /> {label}
      </span>
      <i class={best(b, a)}>
        <s style={{ width: `${(b / top) * 100}%` }} />
      </i>
      <b class={best(b, a)}>{fmt(b, unit)}</b>
    </div>
  );
}

const more = { unit: '', higherIsBetter: true } as const;

/** What each does for the player's own jobs. */
function jobPairs(work: factsTypes.Work, a: string, b: string): Pair[] {
  const x = scoreFor(work, a),
    y = scoreFor(work, b);
  return [
    {
      ...more,
      key: 'one',
      label: 'One job',
      icon: 'clock',
      a: x.one,
      b: y.one,
      help: 'How quickly one job of your clients is done',
    },
    { ...more, key: 'all', label: 'All at once', icon: 'layers', a: x.all, b: y.all, help: STAT_HELP['allcores'] },
    {
      ...more,
      key: 'watt',
      label: 'Work for a watt',
      icon: 'eff',
      a: x.all / wattsOf(a),
      b: y.all / wattsOf(b),
      help: 'All at once, for each watt of full load',
    },
  ];
}

/** The two sums of a processor come first, for the player's jobs. */
const SUMMED: ReadonlySet<string> = new Set(['speed', 'allcores']);

/** A second-hand part against a new one: what is left of each. */
function conditionPair(a: string, b: string): Pair[] {
  const [x, y] = [a, b].map((spec) => conditionOf({ spec }));
  return typeof x === 'number' || typeof y === 'number'
    ? [
        {
          key: 'condition',
          label: 'Condition',
          icon: 'clock',
          a: 100 * (x ?? 1),
          b: 100 * (y ?? 1),
          unit: '%',
          higherIsBetter: true,
          help: STAT_HELP['condition'],
        },
      ]
    : [];
}

function partPairs(a: string, b: string): Pair[] {
  const other = statsOf(b);
  return [
    ...statsOf(a)
      .filter((x) => !SUMMED.has(x.key))
      .map(({ key, label, icon, unit, higherIsBetter, value }) => ({
        key,
        label,
        icon,
        unit,
        higherIsBetter,
        a: value,
        b: other.find((o) => o.key === key)?.value ?? 0,
        help: STAT_HELP[key],
      })),
    ...conditionPair(a, b),
    {
      key: 'price',
      label: 'Price',
      icon: 'dollar',
      a: priceOf(a) ?? 0,
      b: priceOf(b) ?? 0,
      unit: '$',
      higherIsBetter: false,
    },
  ];
}

export function CompareNumbers({ work, a, b }: { work: factsTypes.Work; a: string; b: string }): JSX.Element {
  return (
    <section class="ch-rows">
      {doesJobs(a) && (
        <>
          <h4>Your jobs</h4>
          {jobPairs(work, a, b).map((p) => (
            <Row key={p.key} pair={p} />
          ))}
          <h4>The part</h4>
        </>
      )}
      {partPairs(a, b).map((p) => (
        <Row key={p.key} pair={p} />
      ))}
    </section>
  );
}
