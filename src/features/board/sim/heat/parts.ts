// The parts of a machine that have a heat limit, how near each is to it, and the way the heat takes out of each. Pure.
import * as airflow from '../airflow';
import { deviceSpec, isServer } from '../board';
import type * as specs from '../specs';
import { BOARD_TIERS } from '../specs';
import type * as types from './types';

type HeatPart = types.HeatPart;

/** A part this near to its limit (°C) is worth a word. */
export const NEAR_C = 10;
/** The kinds with a limit, in the order of the tags. */
const KINDS: readonly (specs.DeviceKind & types.HeatKind)[] = [
  'cpu',
  'ram',
  'gpu',
  'npu',
  'nic',
  'storage',
  'tpm',
  'helper',
];
/** The kinds whose parts speak as one. */
const TOGETHER: ReadonlySet<types.HeatKind> = new Set<types.HeatKind>(['ram', 'storage']);
/** A limit from here on is none (`inertThermal`). */
const NO_LIMIT = 900;

export function toneOf(tempC: number, limitC: number): types.HeatTone {
  if (tempC >= limitC) {
    return 'bad';
  }
  return tempC >= limitC - NEAR_C ? 'warn' : 'ok';
}

type Raw = Pick<HeatPart, 'id' | 'kind' | 'tempC' | 'limitC'>;

const partOf = (raw: Raw, airC: number, ids: string[]): HeatPart => ({
  ...raw,
  ids,
  near: (raw.tempC - airC) / Math.max(1, raw.limitC - airC),
  tone: toneOf(raw.tempC, raw.limitC),
});

/** The part to speak of: the nearest to its limit. */
export function hottest(parts: readonly HeatPart[]): HeatPart | null {
  let top: HeatPart | null = null;
  for (const p of parts) {
    if (top === null || p.near > top.near) {
      top = p;
    }
  }
  return top;
}

/** Every part that works and has a limit. */
export function heatParts(s: types.HeatIn): HeatPart[] {
  const { board, airC } = s,
    tier = BOARD_TIERS[board.tier];
  const devices = KINDS.flatMap((kind) => {
    const all = board.devices.flatMap((d) => {
        const spec = deviceSpec(d),
          limitC = spec.thermal.throttleC;
        return spec.kind === kind && d.burnt !== true && limitC < NO_LIMIT
          ? [partOf({ id: d.id, kind, tempC: s.tempOf(d.id), limitC }, airC, [d.id])]
          : [];
      }),
      top = TOGETHER.has(kind) ? hottest(all) : null;
    return top ? [{ ...top, ids: all.flatMap((p) => p.ids) }] : all;
  });
  return [
    ...devices,
    ...(tier
      ? [
          partOf({ id: 'vrm', kind: 'vrm', tempC: s.vrmC, limitC: tier.vrm.throttleC }, airC, ['vrm']),
          partOf({ id: 'vrm2', kind: 'ram-vrm', tempC: s.ramVrmC, limitC: tier.ramVrm.throttleC }, airC, ['vrm2']),
        ]
      : []),
  ];
}

/** The area of the case that a part breathes from. */
export const areaOf = (kind: types.HeatKind): airflow.AirZoneId =>
  kind === 'vrm' || kind === 'ram-vrm' ? 'north' : (airflow.zoneOf(kind) ?? 'north');

export const isCardKind = (kind: types.HeatKind): boolean => kind === 'gpu' || kind === 'npu';

const step = (key: types.HeatStep['key'], degC: number): types.HeatStep => ({ key, degC: Math.max(0, degC) });

/** The way of the heat from the part to the room, each step with the degrees that it costs: they add up to what the part is over the room. */
export function heatSteps(s: types.HeatIn, { kind, tempC }: Pick<HeatPart, 'kind' | 'tempC'>): types.HeatStep[] {
  const { airC, loop } = s;
  if (kind === 'cpu' && loop) {
    // (a radiator at the front breathes the room's air, one at the top the air of the case)
    const riseC = loop.side === 'top' ? s.air.north.riseC : 0;
    return [
      step('block', tempC - loop.coolantC),
      step('radiator', loop.coolantC - airC - riseC),
      ...(loop.side === 'top' ? [step('air', riseC)] : []),
    ];
  }
  // (the cards of a PC make the warm air: they do not feel it themselves)
  const riseC = isCardKind(kind) && !isServer(s.board) ? 0 : s.air[areaOf(kind)].riseC,
    cooled = kind === 'cpu' || kind === 'vrm' || kind === 'ram-vrm';
  return [step(cooled ? 'sink' : 'own', tempC - airC - riseC), step('air', riseC)];
}
