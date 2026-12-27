// Where a part settles once the advice is followed: a run of the game's own thermal model at full load, on a copy of the machine. It takes some milliseconds: once for
// each new advice, and never in the worker.
import { runHeat } from '../alerts/heat';
import type { Board } from '../board';
import type { Cables } from '../cableList';
import { fanPowerOf } from '../fanpower';
import { getSpec } from '../specs';
import type { HeatFix, HeatIn, HeatPart } from './types';

/** The least that a fix must bring, °C: a smaller number is not worth a promise. */
const WORTH_C = 1;

/** The header that feeds the fans on a heatsink, by the slot of the heatsink. */
const HEADERS = [
  ['cooler', 'cpufan'],
  ['vrm-sink', 'vrmfan'],
  ['ram-sink', 'ramfan'],
] as const;

interface Machine {
  board: Board;
  cables: Cables;
}

/** The machine with the advice followed; null: the model cannot say (a lower clock is the player's own number, a liquid loop needs a radiator too). */
export function withFix({ board, cables }: Machine, fix: HeatFix): Machine | null {
  if (fix.do === 'look' && fix.id.startsWith('seat.')) {
    return { board, cables: { ...cables, sysfan: true, [fix.id.slice(5)]: true } };
  }
  const { id, slot } = fix,
    spec = getSpec(id);
  if (fix.do !== 'shop' || slot === undefined || !spec || (spec.kind === 'cooler' && spec.loop)) {
    return null;
  }
  const old = board.devices.find((d) => d.slot === slot),
    mine = { id: old?.id ?? `new:${slot}`, spec: id, slot },
    header = HEADERS.find(([host]) => slot.startsWith(host))?.[1] ?? 'cpufan',
    plug = slot.includes('.fan') ? { [header]: true } : { [`fan:${slot}`]: true, sysfan: true };
  return {
    board: { ...board, devices: [...board.devices.filter((d) => d !== old), mine] },
    cables: spec.kind === 'fan' ? { ...cables, ...plug } : cables,
  };
}

/** The part at full load, once its heat has settled, °C; null: the machine does not hold full load that long (it burns a part, or its supply trips). */
export function settlesAt(
  { board, cables }: Machine,
  { ids, id }: Pick<HeatPart, 'ids' | 'id'>,
  airC: number,
): number | null {
  const { copy, th } = runHeat(board, fanPowerOf(board, cables), airC);
  if (th.power.off || copy.burnt === true || copy.devices.some((d) => d.burnt === true && ids.includes(d.id))) {
    return null;
  }
  if (id === 'vrm' || id === 'vrm2') {
    return th[id === 'vrm' ? 'vrm' : 'ramVrm'].tempC;
  }
  return Math.max(...ids.map((x) => th.state(x)?.tempC ?? airC));
}

/** Where the part settles at full load after the fix, in whole degrees; null: the model cannot say, or it does not help enough. */
export function afterFix(s: Pick<HeatIn, 'board' | 'cables' | 'airC'>, part: HeatPart, fix: HeatFix): number | null {
  const next = withFix(s, fix);
  if (!next) {
    return null;
  }
  const then = settlesAt(next, part, s.airC),
    now = settlesAt(s, part, s.airC) ?? Infinity;
  return then !== null && then <= now - WORTH_C ? Math.round(then) : null;
}
