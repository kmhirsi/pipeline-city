// The shapes of the machines of a business: what one is, and the short account of it that the page gets while another machine is in view.

import type { MachineHeat } from '../../features/board/sim/heat/types';
import type { Need } from '../../features/economy/sim/levels';
import type { DrainSnap } from '../../features/network/sim/drain';
import type { ClientType } from '../../features/network/sim/ports';
import type { PlaceId } from './site/places';
import type { RackId } from './site/racks';
import type { Phase } from './types';

export type { PortTable } from '../../features/network/sim/ports';

/** A desktop PC stands on the desk, a server in the rack. */
export type MachineKind = 'pc' | 'server';

/** Which machine it is. The ids start at 1 (the PC every game starts with) and are never used again. */
export interface MachineInfo {
  id: number;
  kind: MachineKind;
  name: string;
}

/** The machine to make: with a `chassis` (its case tier) a server, with no board of a PC in between. */
export interface NewMachine extends MachineInfo {
  chassis?: number | undefined;
  /** Where a PC stands (null: in Parts); without it, the first free place of the room. */
  place?: PlaceId | null | undefined;
}

export interface MachineWarning {
  /**
   * `power` no power at the wall, `post` a failed self-test, `fault` stopped, `burnt` a dead part, `hot` a part slowed by heat, `link` clients cannot reach it,
   * `drive` a damaged drive, `wear` a part of a server that dies soon, `raid` a drive set with no protection or no data,
   * `circuit` the wire it hangs on is warm, `room` the air it takes in is hot,
   * `wait` one of its clients waits too long.
   */
  kind: 'power' | 'post' | 'fault' | 'burnt' | 'hot' | 'link' | 'drive' | 'wear' | 'raid' | 'circuit' | 'room' | 'wait';
  text: string;
}

/** What the lamps of a server and its overlays show, also while another machine is in view. */
export interface ServerCare {
  /** The parts that wear out or are dead: `slot=worn` or `slot=dead`, a space between them. */
  bad: string;
  /** How fast its fans turn, 0 to 1. */
  fan: number;
  /** The air that it takes in, the air that leaves it, and its hottest processor, °C. */
  inC: number;
  outC: number;
  hotC: number;
}

/** A job on a machine, in short. */
export interface WorkSnap {
  id: number;
  type: string;
  /** `line` it comes in or waits for the CPU, `run` it runs, `out` its result goes back to the client. */
  at: 'line' | 'run' | 'out';
  /** The tick it began to run; absent before that, and after a load until it runs again. */
  ran?: number;
}

/** What the shop pays for a whole machine (features/economy/GAME.md "Selling a whole machine"), dollars. */
export interface SnapWorth {
  /** The case with its board; a server's chassis. */
  shell: number;
  /** The parts in it, and how many they are. */
  parts: number;
  count: number;
  /** Why it cannot be sold now. */
  stays?: string;
}

export interface MachineSummary extends MachineInfo {
  worth?: SnapWorth;
  powered: boolean;
  /** Off for a change of parts: it starts by itself. */
  starts?: true;
  /** It is off and cannot start: why (a part or a cable is missing). Absent while it runs, and when the power button would do. */
  cannot?: string;
  phase: Phase;
  /** Programs delivered in the last 60 ticks (a minute of game time), and the dollars it earned in them. */
  programsPerMinute: number;
  incomePerMinute: number;
  /** The jobs it delivered since the game was loaded, and the money they brought. */
  made?: { jobs: number; money: number };
  /** The jobs on it now, how many more fit in the queue of its OS (0 without one), and how many it runs at a time. */
  work: WorkSnap[];
  freePlaces: number;
  atOnce: number;
  /** How busy its cores were lately, 0 to 1. */
  load: number;
  /** What it takes from the wall now (W). */
  wallW: number;
  /** The types of client the router's port table sends here. */
  clients: ClientType[];
  /** Why clients cannot reach it over the network now, or null. */
  offline: string | null;
  /** It takes no new clients: the jobs that it still has to end. Absent while it takes them. */
  drain?: DrainSnap;
  /** What it lacks for the work of each type of client, as the player's level sends it; a type it can serve is not listed. Empty while it is the only machine. */
  lacks: Partial<Record<ClientType, Need[]>>;
  /** The types it can serve, but slowly: it does not have the part that is made for their work. Empty while it is the only machine. */
  slow: ClientType[];
  warnings: MachineWarning[];
  /** A PC's alone: where it stands (`site/places.ts`), or null while it waits in Parts; and its case. */
  place?: PlaceId | null;
  caseTier?: number;
  /** A server's alone. */
  care?: ServerCare;
  /** Its hottest part and what helps (docs/render/air.md "The boxes and the tags"); absent while it is off. */
  heat?: MachineHeat;
  /**
   * A server in a rack: which one, its lowest unit, and what its model shows. `parts`: each part as `slot=spec`, a space between them (one text: it goes with
   * every snapshot); `loose`: the bays of the supplies whose power cord is out, and
   * `lan` with the network cable out. (`board=<tier>` leads the list of the parts.)
   */
  rack?: { id: RackId; unit: number; parts?: string; loose?: string[] };
}
