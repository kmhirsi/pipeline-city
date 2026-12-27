// What holds the heat of a part back, and what helps (docs/render/air.md "The rules"). Each rule reads the sim's numbers: what is broken or not plugged in
// comes first, then a hot room, then the step of the heat's way that costs the most degrees. Pure.
import { fansOut } from '../alerts/setup';
import * as boards from '../board';
import { AMBIENT_C, basicFan, CASE_TIERS } from '../specs';
import type * as specs from '../specs';
import { fanFor, nextFor } from './better';
import * as parts from './parts';
import type * as types from './types';

type DeviceSpec = specs.DeviceSpec;
type HeatIn = types.HeatIn;
type HeatPart = types.HeatPart;
type Advice = types.HeatAdvice;

/** From here the room itself is warm. */
const HOT_ROOM_C = 29;
/** Under this share of its designed air an area is short of air. */
const POOR_AIR = 0.7;

const says = (cause: types.HeatCause, fix: types.HeatFix | null, best = false): Advice => ({ cause, best, fix });
const look = (id: string): types.HeatFix => ({ do: 'look', id });

const coolingOf = (s: DeviceSpec): number | null => ('coolingPerC' in s ? s.coolingPerC : null);
const isPart = (kinds: readonly string[]) => (s: DeviceSpec) => (kinds.includes(s.kind) ? coolingOf(s) : null);

/** The regulators work for a part with a clock: the processor, the memory. */
const FED: Partial<Record<types.HeatKind, specs.DeviceKind>> = { vrm: 'cpu', 'ram-vrm': 'ram' };

/** Nothing better goes in: a lower clock makes less heat, where the part has one to lower. */
function slower({ board }: HeatIn, { id, kind }: HeatPart): types.HeatFix | null {
  const fed = FED[kind],
    dev = board.devices.find((d) => (fed ? boards.deviceSpec(d).kind === fed : d.id === id)),
    clock = dev && boards.deviceSpec(dev).clock;
  return dev && clock && (dev.clock ?? clock.base) > clock.min ? { do: 'clock', id: dev.id } : null;
}

/** The fans of the case that are fitted and not plugged in. `on`: these mounts alone. */
function looseFan({ board, cables }: HeatIn, on?: readonly string[]): Advice | null {
  const out = fansOut(board, cables).find(
    ({ id }) => id === 'sysfan' || (id.startsWith('fan:') && (!on || on.includes(id.slice(4)))),
  );
  return out ? says('fan-out', look(`seat.${out.id}`)) : null;
}

/** A dead fan of a server's fan wall, or a bay without one. */
function deadFan({ board }: HeatIn): Advice | null {
  if (!boards.isServer(board)) {
    return null;
  }
  const bay = boards
    .boardSlots(board)
    .find((x) => x.type === 'fan-bay' && !board.devices.some((d) => d.slot === x.id && d.burnt !== true));
  return bay ? says('fan-dead', look(board.devices.find((d) => d.slot === bay.id)?.id ?? bay.id)) : null;
}

/** The room is so warm that the part would be far from its limit in one of the normal temperature. */
function hotRoom({ airC, airCon }: HeatIn, { tempC, limitC }: HeatPart): Advice | null {
  return airC >= HOT_ROOM_C && parts.toneOf(tempC - (airC - AMBIENT_C), limitC) === 'ok'
    ? says('room', airCon ? { do: 'room', id: 'aircon' } : { do: 'shop', id: 'aircon1' })
    : null;
}

/** More air through the area of the part: a fan that is not plugged in, then a new one, then a lower clock. */
function moreAir(s: HeatIn, part: HeatPart): Advice {
  const loose = looseFan(s);
  if (loose) {
    return loose;
  }
  const fan = fanFor(s, parts.areaOf(part.kind));
  return says('air', fan ?? slower(s, part), fan === null);
}

/** The fans on a heatsink: not plugged in, or none on it. */
function sinkFans({ board, cables }: HeatIn, sink: boards.InstalledDevice, header: string): Advice | null {
  const spots = boards.hostSpots(sink),
    slot = `${sink.slot}.fan0`;
  if (!spots) {
    return null;
  }
  if (boards.fansOn(board, sink.slot).length === 0) {
    return says('no-fan', { do: 'shop', id: basicFan(spots.size).id, slot });
  }
  return cables[header] === true ? null : says('fan-out', look(`seat.${header}`));
}

/** The liquid loop: its pump, its radiator with the fans on it. */
function loopFault(s: HeatIn): Advice | null {
  const { board, cables } = s,
    rad = boards.fittedRadiator(board);
  if (cables['cpufan'] !== true) {
    return says('pump', look('seat.cpufan'));
  }
  if (!rad || rad.dev.burnt === true) {
    const side = boards.boardSlots(board).find((x) => x.type === 'radiator');
    return says('no-radiator', side ? nextFor(board, side.id, { now: 0, value: isPart(['radiator']) }) : null);
  }
  const bare = rad.mounts.find((m) => !boards.mountFan(board, m)),
    size = CASE_TIERS[board.caseTier]?.fanSize;
  return (
    looseFan(s, rad.mounts) ??
    (bare !== undefined && size !== undefined
      ? says('no-fan', { do: 'shop', id: basicFan(size).id, slot: bare })
      : null)
  );
}

const HEADER: Partial<Record<types.HeatKind, string>> = { cpu: 'cpufan', vrm: 'vrmfan', 'ram-vrm': 'ramfan' };

const SINK: Partial<Record<types.HeatKind, specs.SlotType>> = { cpu: 'cooler', vrm: 'vrm-sink', 'ram-vrm': 'ram-sink' };

/** The heatsink over a part: the slot it goes to, and the one that is there. */
function sinkOver(
  { board }: HeatIn,
  { kind, id }: HeatPart,
): { slot: string; dev: boards.InstalledDevice | null } | null {
  const socket = board.devices.find((d) => d.id === id)?.slot ?? '',
    slot =
      kind === 'cpu' && boards.isServer(board)
        ? socket.replace('socket-s', 'heatsink-s')
        : boards.boardSlots(board).find((x) => x.type === SINK[kind])?.id;
  return slot === undefined ? null : { slot, dev: board.devices.find((d) => d.slot === slot) ?? null };
}

/** The part with a heatsink: what is wrong with its fans, then the better heatsink. */
function betterSink(s: HeatIn, part: HeatPart): Advice {
  const over = sinkOver(s, part),
    header = HEADER[part.kind],
    fault = over?.dev && header !== undefined && !boards.isServer(s.board) ? sinkFans(s, over.dev, header) : null;
  if (fault) {
    return fault;
  }
  const now = over?.dev ? (coolingOf(boards.deviceSpec(over.dev)) ?? 0) : 0,
    next = over && nextFor(s.board, over.slot, { now, value: isPart(['cooler', 'vrm-sink', 'ram-sink']) });
  return says('sink', next ?? slower(s, part), next === null);
}

function betterRadiator(s: HeatIn, part: HeatPart): Advice {
  const rad = boards.fittedRadiator(s.board),
    now = rad ? (coolingOf(boards.deviceSpec(rad.dev)) ?? 0) : 0,
    next = rad && nextFor(s.board, rad.dev.slot, { now, value: isPart(['radiator']) });
  return says('radiator', next ?? slower(s, part), next === null);
}

/** A card cools itself with the air of its area: with too little of it more air helps, else the card works at its limit. */
function forCard(s: HeatIn, part: HeatPart): Advice {
  const more = s.air[parts.areaOf(part.kind)].flow < POOR_AIR || boards.isServer(s.board) ? moreAir(s, part) : null;
  return more && !more.best ? more : says('card', slower(s, part), true);
}

const hasLoop = (spec: DeviceSpec): boolean => spec.kind === 'cooler' && spec.loop !== undefined;

/** Why this part is hot, and what helps. */
export function adviceFor(s: HeatIn, part: HeatPart): Advice {
  const loop = part.kind === 'cpu' && s.board.devices.some((d) => hasLoop(boards.deviceSpec(d)));
  const fault = (loop ? loopFault(s) : null) ?? deadFan(s) ?? hotRoom(s, part);
  if (fault) {
    return fault;
  }
  if (parts.isCardKind(part.kind)) {
    return forCard(s, part);
  }
  const [weakest] = parts.heatSteps(s, part).toSorted((a, b) => b.degC - a.degC);
  if (weakest?.key === 'radiator' || weakest?.key === 'block') {
    return betterRadiator(s, part);
  }
  return weakest?.key === 'sink' ? betterSink(s, part) : moreAir(s, part);
}

/** The supply gives less than the parts ask for: every clock goes down with it. */
function smallSupply({ board, psuFactor }: HeatIn): Advice | null {
  const psu = board.devices.find((d) => boards.deviceSpec(d).kind === 'psu'),
    next =
      psu &&
      nextFor(board, psu.slot, {
        now: boards.specOfDevice(psu, 'psu').watts,
        value: (x) => (x.kind === 'psu' ? x.watts : null),
      });
  return psuFactor < 1 && psu ? says('supply', next ?? null, !next) : null;
}

/** What the machine needs: for its hottest part, or for a fault that no part feels yet. Null: nothing. */
export const adviceOf = (s: HeatIn, part: HeatPart | null): Advice | null =>
  part && part.tone !== 'ok' ? adviceFor(s, part) : (smallSupply(s) ?? looseFan(s) ?? deadFan(s));

/** The short account of a machine that runs. */
export function machineHeat(s: HeatIn): types.MachineHeat | null {
  const part = parts.hottest(parts.heatParts(s));
  return (
    part && {
      kind: part.kind,
      id: part.id,
      tone: part.tone,
      tempC: Math.round(part.tempC),
      limitC: part.limitC,
      advice: adviceOf(s, part),
    }
  );
}
