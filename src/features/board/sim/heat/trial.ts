// A change of the machine tried on a copy: the machine with another part in a place, by the rules of the game's own `install`, and how hot it gets at full load. Pure.
import { runHeat } from '../alerts/heat';
import { boardSlots, deviceSpec, fittedRadiator, upgradeCase } from '../board';
import type * as boardTypes from '../board';
import { install, uninstall, upgradeBoard } from '../boardEdit';
import type { Cables } from '../cableList';
import { fanPowerOf } from '../fanpower';
import { getSpec } from '../specs';

/** A machine as the model of its heat reads it. */
export interface Build {
  board: boardTypes.Board;
  cables: Cables;
}

/** Above every number of a real part: a new part of the copy never has the id of another one. */
const NEW_IDS = 1e6;

const BOARD = /^board(?<tier>\d+)$/u,
  CASE = /^case(?<tier>\d+)$/u;
const tierIn = (re: RegExp, id: string): number | null => {
  const tier = re.exec(id)?.groups?.['tier'];
  return tier === undefined ? null : Number(tier);
};

function put(board: boardTypes.Board, specId: string, slot: string): boardTypes.Result<object> {
  const caseTier = tierIn(CASE, specId),
    boardTier = tierIn(BOARD, specId);
  if (caseTier !== null) {
    return upgradeCase(board, caseTier);
  }
  if (boardTier !== null) {
    return upgradeBoard(board, boardTier);
  }
  const old = board.devices.find((d) => d.slot === slot);
  if (old) {
    uninstall(board, old.id);
  }
  return install(board, specId, slot);
}

/** The machine with this part in this place (`slot`; a board and a case have one alone), and how many fans come off as their spot is gone. */
export function withPart(
  { board, cables }: Build,
  specId: string,
  slot: string,
): boardTypes.Result<Build & { stray: number }> {
  const next = { ...structuredClone(board), nextId: NEW_IDS },
    done = put(next, specId, slot);
  if (!done.ok) {
    return done;
  }
  const spots = new Map(boardSlots(next).map((x) => [x.id, x.size])),
    all = next.devices.length;
  next.devices = next.devices.filter((d) => {
    const spec = deviceSpec(d);
    return spec.kind !== 'fan' || spots.get(d.slot) === spec.size;
  });
  // (the press that fits a fan plugs its cable too)
  const isFan = getSpec(specId)?.kind === 'fan' && !slot.includes('.fan');
  return {
    ok: true,
    board: next,
    cables: isFan ? { ...cables, sysfan: true, [`fan:${slot}`]: true } : cables,
    stray: all - next.devices.length,
  };
}

/** The things whose heat the player reads, in his order. */
export const HEAT_NAMES = {
  cpu: 'Processor',
  ram: 'Memory',
  vrm: 'Board regulator',
  gpu: 'Graphics card',
  npu: 'AI card',
} as const;
type Warm = keyof typeof HEAT_NAMES;

/** How hot each settles at full load, °C; Infinity: it burns out. Absent: the machine has none. */
export type Heat = Partial<Record<Warm, number>>;

const isWarm = (kind: string): kind is Warm => Object.hasOwn(HEAT_NAMES, kind);

/** The machine at full load, once its heat has settled. Null: it cannot hold full load. It takes some milliseconds: once for each change, and never in the worker. */
export function fullLoad({ board, cables }: Build, airC: number): Heat | null {
  const { copy, th } = runHeat(board, fanPowerOf(board, cables), airC);
  if (th.power.off) {
    return null;
  }
  const heat: Heat = { vrm: copy.burnt === true ? Infinity : th.vrm.tempC };
  for (const d of copy.devices) {
    const { kind } = deviceSpec(d);
    if (isWarm(kind)) {
      heat[kind] = Math.max(heat[kind] ?? 0, d.burnt === true ? Infinity : (th.state(d.id)?.tempC ?? airC));
    }
  }
  return heat;
}

/** Is a pump there with nothing that cools its water? */
export const loopOpen = (board: boardTypes.Board): boolean =>
  !fittedRadiator(board) &&
  board.devices.some((d) => {
    const spec = deviceSpec(d);
    return spec.kind === 'cooler' && spec.loop !== undefined;
  });
