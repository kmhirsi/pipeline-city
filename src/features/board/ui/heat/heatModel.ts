// What the Airflow overlay shows of the machine in view: its parts with their temperatures, the hottest one, the way of its heat and what helps. Pure.
import type { Snapshot } from '@/worker/game/types';
import { deviceSpec } from '../../sim/board';
import type { DeviceKind } from '../../sim/specs';
import { adviceFor, adviceOf } from '../../sim/heat/advice';
import * as parts from '../../sim/heat/parts';
import { heatOfSnapshot } from '../../sim/heat/read';
import type * as heat from '../../sim/heat/types';
import { stepLabel } from './heatWords';

export interface StepRow {
  label: string;
  degC: number;
  /** The one that holds the most back. */
  most: boolean;
}

export interface HeatModel {
  powered: boolean;
  /** Every part with a limit, by the id of the overlay's tag (`tagOf`). */
  items: readonly heat.HeatPart[];
  /** The part the box speaks of. */
  top: heat.HeatPart | null;
  advice: heat.HeatAdvice | null;
  /** The world id of the thing that holds the heat back: the box has its line to it. */
  culprit: string | null;
  /** The numbers behind it, for the box of one part and for what the advice brings. */
  from: heat.HeatIn;
}

/** The sticks have one tag, and the drives: it keeps its id when another of them is the hottest. */
export const tagOf = ({ ids, id }: heat.HeatPart): string => ids[0] ?? id;

/** Another part must be this much nearer to its limit before the box speaks of it: two that are as hot would take turns. */
const CLEAR = 0.03;

function topOf(items: readonly heat.HeatPart[], was: string | null): heat.HeatPart | null {
  const top = parts.hottest(items),
    held = items.find((p) => tagOf(p) === was);
  return top && held && held.tone === top.tone && top.near - held.near < CLEAR ? held : top;
}

/** The kind of the thing in the way, by what holds the heat back. */
const IN_THE_WAY: Partial<Record<heat.HeatCause, DeviceKind>> = {
  pump: 'cooler',
  'no-radiator': 'cooler',
  radiator: 'radiator',
  supply: 'psu',
};
const SINK_OF: Partial<Record<heat.HeatKind, DeviceKind>> = { cpu: 'cooler', vrm: 'vrm-sink', 'ram-vrm': 'ram-sink' };

/** The thing that the advice is about, or the part itself. */
function culpritOf({ board }: heat.HeatIn, top: heat.HeatPart | null, advice: heat.HeatAdvice | null): string | null {
  const { cause, fix } = advice ?? {},
    kind = cause === 'sink' && top ? SINK_OF[top.kind] : cause && IN_THE_WAY[cause],
    own = board.devices.filter((d) => deviceSpec(d).kind === kind);
  // (a server has a heatsink on each socket: the one that the new part takes the place of)
  return (own.find((d) => d.slot === fix?.slot) ?? own[0])?.id ?? top?.id ?? null;
}

export function modelOf(s: Snapshot, was: string | null): HeatModel {
  const from = heatOfSnapshot(s),
    items = parts.heatParts(from),
    top = topOf(items, was),
    advice = s.powered ? adviceOf(from, top) : null;
  return { powered: s.powered, items, top, advice, culprit: culpritOf(from, top, advice), from };
}

/** The way of the heat of one part, in the words of the box. */
export function stepsOf({ from }: HeatModel, part: heat.HeatPart): StepRow[] {
  const steps = parts.heatSteps(from, part),
    most = Math.max(...steps.map((x) => x.degC));
  return steps.map(({ key, degC }) => ({
    label: stepLabel(key, part.kind, from.loop?.side === 'top'),
    degC: Math.round(degC),
    most: degC === most && part.tone !== 'ok',
  }));
}

/** What helps one part, for the box of its tag. */
export const adviceOn = ({ from }: HeatModel, part: heat.HeatPart): heat.HeatAdvice | null =>
  part.tone === 'ok' ? null : adviceFor(from, part);

/** What the screen shows of a model, as one text: the overlay draws again only when it changes. */
export function modelKey(m: HeatModel): string {
  const { powered, items, top, advice, from } = m;
  return JSON.stringify([
    powered,
    items.map((p) => [tagOf(p), p.kind, Math.round(p.tempC), p.tone]),
    top && [tagOf(top), stepsOf(m, top).map((x) => x.degC)],
    advice,
    Math.round(from.airC),
  ]);
}
