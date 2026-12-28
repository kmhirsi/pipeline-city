// The words of the Airflow overlay's boxes: short, plain, one idea each. Pure.
import type { JSX } from 'preact';
import type { Icon } from '@/core/ui/kit/Icons';
import type * as heat from '../../sim/heat/types';
import { getSpec } from '../../sim/specs';

type HeatAdvice = heat.HeatAdvice;
type HeatKind = heat.HeatKind;
type IconName = Parameters<(props: Parameters<typeof Icon>[0]) => JSX.Element>[0]['name'];

interface Named {
  name: string;
  /** In the line of a step: "Card to case air". */
  short: string;
  icon: IconName;
}
const named = (name: string, icon: IconName, short = name): Named => ({ name, icon, short });

export const KIND: Record<HeatKind, Named> = {
  cpu: named('Processor', 'cpu'),
  ram: named('Memory', 'memory'),
  gpu: named('Graphics card', 'card', 'Card'),
  npu: named('AI card', 'card', 'Card'),
  nic: named('Network card', 'net', 'Card'),
  tpm: named('Secure module', 'lock', 'Module'),
  helper: named('Cache module', 'memory', 'Module'),
  storage: named('Drive', 'disk'),
  vrm: named('Regulator', 'bolt'),
  'ram-vrm': named('Memory regulator', 'bolt', 'Regulator'),
};

export const TONE_WORD: Record<heat.HeatTone, string> = { ok: 'Cool', warn: 'Nearly too hot', bad: 'Too hot' };

export const deg = (c: number): string => `${Math.round(c)}°`;

interface Say {
  /** What holds the heat back. */
  why: string;
  /** The same with the best part fitted. */
  best?: string;
  /** The start of "…, the processor stays near 52° at full load." */
  start?: string;
}

/** What cools a part from above: a processor has a cooler, the regulators a heatsink. */
const sinkOf = (kind: HeatKind): string => (kind === 'cpu' ? 'cooler' : 'heatsink');

const CAUSE: Record<heat.HeatCause, (kind: HeatKind) => Say> = {
  pump: () => ({ why: 'The pump is not plugged in', start: 'With the pump on' }),
  'fan-out': () => ({ why: 'A fan is not plugged in', start: 'With the fan on' }),
  'fan-dead': () => ({ why: 'A fan is dead' }),
  'no-radiator': () => ({ why: 'The pump has no radiator', start: 'With a radiator' }),
  'no-fan': () => ({ why: 'A fan is missing', start: 'With the fan' }),
  room: () => ({ why: 'The room is hot' }),
  supply: () => ({ why: 'The power supply is too small', best: 'The biggest power supply is fitted' }),
  radiator: () => ({
    why: 'The radiator is the limit',
    best: 'The biggest radiator is fitted',
    start: 'With a bigger one',
  }),
  sink: (kind) => ({
    why: `The ${sinkOf(kind)} is the limit`,
    best: `The best ${sinkOf(kind)} is fitted`,
    start: 'With a better one',
  }),
  air: () => ({
    why: 'Little air moves in the case',
    best: 'More fans do not help here',
    start: 'With one more fan',
  }),
  card: () => ({ why: 'The card is at its limit', best: 'The card is at its limit' }),
};

/** What holds the heat back, in one line. */
export function whyOf({ cause, best, fix }: HeatAdvice, kind: HeatKind): string {
  const say = CAUSE[cause](kind);
  // (a heatsink takes one size of fan, and a fan of the case does not help it)
  if (cause === 'no-fan' && fix?.do === 'shop' && fix.slot?.endsWith('.fan0') === true) {
    const fan = getSpec(fix.id);
    return `The ${sinkOf(kind)} has no fan${fan?.kind === 'fan' ? `: it takes one of ${fan.size} mm` : ''}`;
  }
  return best ? (say.best ?? say.why) : say.why;
}

/** Where the part settles once the advice is followed, also when that is still too hot; null: the advice makes no promise. */
export function promiseOf(
  { cause, best }: HeatAdvice,
  { kind, limitC }: Pick<heat.HeatPart, 'kind' | 'limitC'>,
  settlesC: number | null,
): string | null {
  const start = best ? undefined : CAUSE[cause](kind).start;
  if (start === undefined || settlesC === null) {
    return null;
  }
  const what = KIND[kind].name.toLowerCase().replace(/^ai /u, 'AI ');
  return `${start}, the ${what} ${settlesC < limitC ? 'stays near' : 'still goes to'} ${deg(settlesC)} at full load.`;
}

const BUY: Partial<Record<heat.HeatCause, string>> = {
  'no-radiator': 'Add a radiator',
  'no-fan': 'Add a fan',
  room: 'Air conditioner',
  supply: 'Bigger supply',
  radiator: 'Bigger radiator',
};

/** The words of the button; null: there is nothing to do. */
export function fixLabel({ cause, fix }: HeatAdvice, kind: HeatKind): string | null {
  if (!fix) {
    return null;
  }
  if (fix.do === 'look') {
    return cause === 'fan-dead' ? 'Show the fan' : 'Show the plug';
  } else if (fix.do === 'clock') {
    return 'Lower the clock';
  } else if (fix.do === 'room') {
    return 'Room power and air';
  } else if (cause === 'air') {
    return fix.slot?.startsWith('fan-bay') === true ? 'Stronger fan' : 'Case fan';
  }
  return BUY[cause] ?? `Better ${sinkOf(kind)}`;
}

/** A step of the way out: from what to what. `water`: the part gives its heat to a liquid loop. */
export function stepLabel(key: heat.HeatStep['key'], kind: HeatKind, topRadiator: boolean): string {
  const { short } = KIND[kind];
  return {
    block: `${short} to water`,
    radiator: topRadiator ? 'Water to case air' : 'Water to room air',
    sink: `${short} to case air`,
    own: `${short} to its air`,
    air: 'Case air to room air',
  }[key];
}
