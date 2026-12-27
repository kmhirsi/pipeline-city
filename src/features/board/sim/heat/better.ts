// What the shop has for a step of the heat's way: the next better part for a slot, and the fan that moves the most air through an area. Pure.
import * as airflow from '../airflow';
import * as boards from '../board';
import { fanPowerOf } from '../fanpower';
import { slotRefusal } from '../slotFit';
import { basicFan, CASE_TIERS, caseMounts, specList } from '../specs';
import type * as specs from '../specs';
import type { HeatFix, HeatIn } from './types';

/** The least gain in ventilation (a share of the case as designed) for which a new fan is worth a word. */
const WORTH = 0.03;

/** The cheapest part of the standard line that goes into `slot` and has more of `value` than `now`. */
export function nextFor(
  board: boards.Board,
  slot: string,
  better: { now: number; value: (s: specs.DeviceSpec) => number | null },
): HeatFix | null {
  const at = boards.boardSlots(board).find((x) => x.id === slot);
  const [next] = at
    ? specList
        .filter(
          (s) => s.maker === undefined && (better.value(s) ?? -Infinity) > better.now && slotRefusal(at, s) === null,
        )
        .toSorted((a, b) => a.price - b.price)
    : [];
  return next ? { do: 'shop', id: next.id, slot } : null;
}

/** The ventilation of an area with the fans that turn, and one more. */
function flowWith({ board, cables }: HeatIn, area: airflow.AirZoneId, more: Readonly<Record<string, number>>): number {
  const { mounts = [], mountFlow = {} } = fanPowerOf(board, cables);
  return airflow.zoneAir({
    tier: board.caseTier,
    turning: [...new Set([...mounts, ...Object.keys(more)])],
    caseFans: 0,
    cardW: 0,
    heatPerW: 0,
    flowOf: { ...mountFlow, ...more },
  })[area].fans;
}

/** A fan for a PC: on the empty mount where it does the most for the area, or a stronger one where all mounts are full. */
function fanForCase(s: HeatIn, area: airflow.AirZoneId): HeatFix | null {
  const { board } = s,
    size = CASE_TIERS[board.caseTier]?.fanSize;
  if (size === undefined) {
    return null;
  }
  const now = flowWith(s, area, {}),
    strongest = Math.max(...specList.flatMap((x) => (x.kind === 'fan' && x.size === size ? [x.airflow] : []))),
    mounts = caseMounts(board.caseTier),
    empty = mounts.filter((m) => !boards.mountFan(board, m));
  const best = (at: readonly string[], airflow_: number): string | null => {
    const [first] = at
      .map((m) => ({ m, gain: flowWith(s, area, { [m]: airflow_ }) - now }))
      .filter((x) => x.gain > WORTH)
      .toSorted((a, b) => b.gain - a.gain);
    return first?.m ?? null;
  };
  const free = best(empty, basicFan(size).airflow);
  if (free !== null) {
    return { do: 'shop', id: basicFan(size).id, slot: free };
  }
  const weak = best(mounts, strongest);
  return weak === null
    ? null
    : nextFor(board, weak, { now: basicFan(size).airflow, value: (x) => (x.kind === 'fan' ? x.airflow : null) });
}

/** A better fan for the fan wall of a server. */
function fanForServer({ board }: HeatIn): HeatFix | null {
  const [weakest] = boards
    .findDevices(board, 'fan')
    .map((d) => ({ slot: d.slot, now: boards.specOfDevice(d, 'fan').airflow }))
    .toSorted((a, b) => a.now - b.now);
  return (
    (weakest &&
      nextFor(board, weakest.slot, { now: weakest.now, value: (x) => (x.kind === 'fan' ? x.airflow : null) })) ??
    null
  );
}

/** What moves more air through an area; null: nothing does. */
export const fanFor = (s: HeatIn, area: airflow.AirZoneId): HeatFix | null =>
  boards.isServer(s.board) ? fanForServer(s) : fanForCase(s, area);
