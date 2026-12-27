// The air of a server: a wall of small fans behind the drives pushes the room's air through the whole chassis, and nothing else cools it: no part has a fan
// of its own (docs/SERVER_RACK.md "The server"). `serverAir` is the one place that turns fans into cooling: the thermal step (`thermalStep.ts`) asks it once a
// tick. Pure. BALANCE IS A PLACEHOLDER: round numbers, to be tuned by playing.

import { deviceSpec, findDevices, specOfDevice } from './board';
import type * as boardTypes from './board';
import type { AirZoneId, ZoneAir } from './airflow';
import { fanShare } from './serverWear';
import { AMBIENT_C, CASE_TIERS } from './specs';
import type * as specsTypes from './specs';

/** The fans never stand still while the server runs: this share of full speed at least. */
const MIN_SPEED = 0.3;
/** A part this far under its throttle limit asks for more air; `SPAN_C` warmer it gets all of it. */
const START_BELOW_C = 25;
const SPAN_C = 20;
/** For each dead fan the others turn this much faster. */
const DEAD_FAN_SPEED = 0.15;
/** A heatsink cools with the 0.8 power of its air (turbulent flow over plates); with no air this share of it is left. */
const FLOW_POWER = 0.8;
const STILL_SHARE = 0.05;
/** W that the whole air stream takes for each degree it warms, at full speed. */
const STREAM_W_PER_C = 60;
/** The air never leaves warmer than this over the room's: past it the parts have throttled. */
const MAX_RISE_C = 45;
/** What the stream does for a part with no heatsink, at full speed, in the case fans of a PC (`CASE_FAN_K` each). */
const STREAM_FANS = 25;

export interface ServerAirInput {
  board: boardTypes.Board;
  /** The server runs. */
  live: boolean;
  /** Each part's temperature in the last tick, C: the management controller sets the fans by it. */
  tempOf: (id: string) => number;
  /** What the processors draw, W: the memory beside them and the cards behind them breathe this heat. */
  cpuW: number;
  /** The air at the front of the rack, C (absent: the room of a PC). */
  inletC?: number | undefined;
}

export interface ServerAir {
  /** The fans' speed, 0 to 1. */
  speed: number;
  /** The air that goes through the chassis, 0 to 1 (1 is five good fans at full speed). */
  flow: number;
  /** The same three areas as a PC's case (`airflow.ts`): the drives stand first in the air, then the processors with the memory, then the cards. */
  air: Record<AirZoneId, ZoneAir>;
  /** What a fan draws, W: with the cube of its speed. */
  fanW: (fan: specsTypes.FanSpec) => number;
  /** What a heatsink takes from its processor, W/C. */
  sinkK: (sink: specsTypes.CoolerSpec) => number;
}

/** The speed that the hottest part asks for: each part against its own limit. */
function speedAsked({ board, tempOf }: ServerAirInput): number {
  const asks = board.devices
    .filter((d) => d.burnt !== true)
    .map((d) => (tempOf(d.id) - (deviceSpec(d).thermal.throttleC - START_BELOW_C)) / SPAN_C);
  return MIN_SPEED + (1 - MIN_SPEED) * Math.max(0, ...asks);
}

export function serverAir(input: ServerAirInput): ServerAir {
  const { board, live, cpuW } = input;
  const bays = CASE_TIERS[board.caseTier]?.rack?.bays['fan-bay'] ?? 1;
  const good = findDevices(board, 'fan').filter((d) => d.burnt !== true);
  const speed = live && good.length > 0 ? Math.min(1, speedAsked(input) + DEAD_FAN_SPEED * (bays - good.length)) : 0;
  const flow = Math.min(1, (speed * good.reduce((a, d) => a + specOfDevice(d, 'fan').airflow * fanShare(d), 0)) / bays);
  const inletRise = (input.inletC ?? AMBIENT_C) - AMBIENT_C;
  const stream = live ? Math.min(MAX_RISE_C, cpuW / Math.max(0.1, STREAM_W_PER_C * flow)) : 0;
  const area = (share: number): ZoneAir => ({ fans: STREAM_FANS * flow, flow, riseC: inletRise + stream * share });
  return {
    speed,
    flow,
    // (the memory stands beside the processors: half of the stream has passed over them)
    air: { bay: area(0), north: area(0.5), cards: area(1) },
    fanW: (fan) => (live ? fan.idleW + (fan.loadW - fan.idleW) * speed ** 3 : 0),
    sinkK: (sink) => (live ? sink.coolingPerC * (STILL_SHARE + (1 - STILL_SHARE) * flow ** FLOW_POWER) : 0),
  };
}
