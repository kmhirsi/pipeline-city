// What the heat does to a machine. Two readings with the same words: what it will do at full load (a dry run of the game's thermal model on a copy of the
// board) and what it does now, while the machine runs. The run burns parts of the copy; the real ones stay as they are. Pure.
import { Prng } from '@/core/sim';
import type { DeviceSnap, Snapshot, VrmSnap } from '@/worker/game/types';
import { deviceSpec } from '../board';
import type { Board, DeviceKind, FanPower, InstalledDevice, Loads } from '../index';
import { requireDefined } from '../requireDefined';
import { AMBIENT_C, BOARD_TIERS } from '../specs';
import { ThermalModel } from '../thermal';
import type { Alert } from './types';
import { alertOf, degrees, KIND_NAME, percent, sentence } from './words';

/** A drive and a network card work in bursts: they are warm while they work, and a machine that does a long job holds them near idle (the game's `idleLoad`). */
const BURST_LOAD = 0.1;
/** The machine busy: the processor, the memory, the monitor and the cards flat out. */
const BUSY: Loads = { cpu: 1, ram: 1, display: 1, gpu: 1, npu: 1, storage: BURST_LOAD, nic: BURST_LOAD };
/** Ticks of the dry run: every part has settled (or burnt) by about 400. */
const SETTLE_TICKS = 500;

const COOL_CPU = 'Fit a better cooler, add case fans or lower the clock.';
const COOL_PART = 'Add case fans.';
const COOL_BOARD = 'Fit a heatsink with a fan on the regulator, or lower the clock.';

const fixOf = (kind: DeviceKind): string => (kind === 'cpu' ? COOL_CPU : COOL_PART);

/** The machine flat out until its heat has settled, on a copy of the board. `airC`: the air that it takes in. */
export function runHeat(
  board: Board,
  fans: FanPower,
  airC = AMBIENT_C,
): { copy: Board; th: ThermalModel; peak: Map<string, number> } {
  const copy = structuredClone(board),
    th = new ThermalModel(new Prng(1)),
    peak = new Map<string, number>();
  th.ambientC = airC;
  for (let i = 0; i < SETTLE_TICKS; i++) {
    th.step(copy, { loads: BUSY, powered: true, fans });
    for (const d of copy.devices) {
      const temp = th.state(d.id)?.tempC ?? 0;
      if (temp > (peak.get(d.id) ?? 0)) {
        peak.set(d.id, temp);
      }
    }
  }
  return { copy, th, peak };
}

function partAlert(d: InstalledDevice, st: { throttle: number; unstable: boolean }, peakC: number): Alert | null {
  const spec = deviceSpec(d),
    name = KIND_NAME[spec.kind];
  if (name === undefined || spec.thermal.throttleC >= 900) {
    return null;
  }
  const near = degrees(peakC),
    on = { part: d.id, at: d.id, fix: fixOf(spec.kind) };
  if (d.burnt === true) {
    return alertOf({
      ...on,
      id: 'hot-burn',
      level: 'bad',
      title: `${name} burns out`,
      text: `${spec.name} reaches ${near} at full load, past its damage point (${spec.thermal.damageC} °C): it burns out.`,
    });
  }
  if (st.unstable) {
    return alertOf({
      ...on,
      id: 'hot-errors',
      level: 'bad',
      title: `${name} makes errors`,
      text: `${spec.name} settles near ${near} at full load, past ${spec.thermal.unstableC} °C where it makes errors${spec.kind === 'cpu' ? ': the machine crashes at random' : ''}.`,
    });
  }
  return st.throttle < 0.995
    ? alertOf({
        ...on,
        id: 'hot-throttle',
        level: 'warn',
        title: `${name} throttles`,
        text: `${spec.name} settles near ${near} at full load, past its throttle point (${spec.thermal.throttleC} °C): it runs at ${percent(st.throttle)} of its speed.`,
      })
    : null;
}

/** The board's two regulators: where each stands on the board, and its words. */
const RAILS = {
  cpu: { own: 'vrm', at: 'vrm', what: "the board's voltage regulator", slows: 'processor' },
  ram: { own: 'ram-vrm', at: 'vrm2', what: "the memory's regulator", slows: 'memory' },
} as const;

/** A regulator that is too hot. `when`: how the sentence says at what time ("settles near 90 °C at full load"). */
function railAlert(
  rail: keyof typeof RAILS,
  v: Pick<VrmSnap, 'tempC' | 'throttle' | 'unstable'>,
  at: { unstableC: number; throttleC: number; when: string },
): Alert | null {
  const { own, at: place, what, slows } = RAILS[rail],
    on = { at: place, fix: COOL_BOARD };
  // (one that is overloaded, not hot, is the supply check's: `supply.ts`)
  if (v.unstable && v.tempC > at.unstableC) {
    return alertOf({
      ...on,
      id: `${own}-hot-errors`,
      level: 'bad',
      title: 'Board regulator too hot',
      text: `${sentence(what)} ${at.when}, past ${at.unstableC} °C: the machine crashes at random.`,
    });
  }
  return v.throttle < 0.995
    ? alertOf({
        ...on,
        id: `${own}-hot-throttle`,
        level: 'warn',
        title: 'Board regulator throttles',
        text: `${sentence(what)} ${at.when}, past its throttle point (${at.throttleC} °C): the ${slows} runs at ${percent(v.throttle)} of its speed.`,
      })
    : null;
}

function railAlerts(copy: Board, th: ThermalModel, skip: ReadonlySet<string>): Alert[] {
  if (copy.burnt === true) {
    return skip.has('vrm-burn') || skip.has('ram-vrm-burn')
      ? []
      : [
          alertOf({
            id: 'board-hot-burn',
            level: 'bad',
            title: 'Board burns out',
            text: "The board's voltage regulators burn out at full load.",
            fix: COOL_BOARD,
            at: 'vrm',
          }),
        ];
  }
  const tier = requireDefined(BOARD_TIERS[copy.tier], 'board tier');
  const of = (rail: keyof typeof RAILS, v: ThermalModel['vrm'], spec: typeof tier.vrm) =>
    railAlert(rail, v, { ...spec, when: `settles near ${degrees(v.tempC)} at full load` }) ?? [];
  return [of('cpu', th.vrm, tier.vrm), of('ram', th.ramVrm, tier.ramVrm)].flat();
}

/**
 * What the heat does to the machine working flat out (`BUSY`), with the fans that turn (`fanPowerOf`). The static check of the CPU's cooling (`checkCompat`)
 * leaves the case fans out and so calls a machine too hot that they keep cool; the model does not. A part past its throttle point runs slower, past its error
 * point it makes errors, past its damage point for long enough it burns. The board's regulators the same. A machine with no working supply does not run, and
 * has no heat to judge. `skip`: the ids the list has already. It takes some milliseconds: once for each change of the machine.
 */
export function heatAlerts(board: Board, fans: FanPower, skip: ReadonlySet<string> = new Set()): Alert[] {
  const { copy, th, peak } = runHeat(board, fans);
  if (th.power.off) {
    return [];
  }
  const dead = new Set(board.devices.filter((d) => d.burnt === true).map((d) => d.id));
  const parts = copy.devices.flatMap((d) => {
    const st = dead.has(d.id) ? undefined : th.state(d.id);
    return (st && partAlert(d, st, peak.get(d.id) ?? st.tempC)) ?? [];
  });
  return [...parts, ...railAlerts(copy, th, skip)];
}

function hotNow(d: DeviceSnap): Alert | null {
  const name = KIND_NAME[d.kind];
  if (name === undefined || d.burnt || (!d.unstable && d.throttle >= 0.995)) {
    return null;
  }
  const on = { part: d.id, at: d.id, fix: fixOf(d.kind) };
  return d.unstable
    ? alertOf({
        ...on,
        id: 'hot-errors',
        level: 'bad',
        title: `${name} makes errors`,
        text: `${d.name} is at ${degrees(d.tempC)}. Errors restart the jobs, and it can burn out.`,
      })
    : alertOf({
        ...on,
        id: 'hot-throttle',
        level: 'warn',
        title: `${name} throttles`,
        text: `${d.name} is at ${degrees(d.tempC)} and slows down to ${percent(d.throttle)} of its speed.`,
      });
}

const railNow = (rail: keyof typeof RAILS, v: VrmSnap): Alert | null =>
  railAlert(rail, v, { ...v, when: `is at ${degrees(v.tempC)}` });

/** What the heat does to a machine that runs, now. */
export function heatNow(s: Pick<Snapshot, 'powered' | 'devices' | 'board'>): Alert[] {
  if (!s.powered || s.board.burnt) {
    return [];
  }
  return [...s.devices.map((d) => hotNow(d)), railNow('cpu', s.board.vrm), railNow('ram', s.board.ramVrm)].filter(
    (a) => a !== null,
  );
}
