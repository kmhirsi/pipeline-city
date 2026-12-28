// What the Airflow overlay says about the heat of a machine (docs/render/air.md "The boxes and the tags"). The worker says it of every machine in short
// (`MachineSummary.heat`), the page of the one in view in full.
import type { AirZoneId } from '../airflow';
import type { Board, RadiatorSide } from '../board';
import type { Cables } from '../cableList';

/** What the heat of a machine is read from: numbers that the sim has. */
export interface HeatIn {
  board: Board;
  cables: Cables;
  /** The air that the machine takes in, °C. */
  airC: number;
  tempOf: (id: string) => number;
  /** The two regulators, °C. */
  vrmC: number;
  ramVrmC: number;
  air: Readonly<Record<AirZoneId, { flow: number; riseC: number }>>;
  loop: { coolantC: number; side: RadiatorSide } | null;
  /** Under 1 the supply gives less than the parts ask for. */
  psuFactor: number;
  /** An air conditioner hangs in the room. */
  airCon: boolean;
}

export type HeatKind = 'cpu' | 'ram' | 'gpu' | 'npu' | 'nic' | 'tpm' | 'helper' | 'storage' | 'vrm' | 'ram-vrm';
/** `warn`: near its limit; `bad`: at it, or past it. */
export type HeatTone = 'ok' | 'warn' | 'bad';

/** A part that has a limit. The memory sticks are one part, and the drives: the hottest of them speaks. */
export interface HeatPart {
  /** The world id of the one it speaks for: a device, or a regulator (`vrm`, `vrm2`). */
  id: string;
  ids: string[];
  kind: HeatKind;
  tempC: number;
  /** From here it slows down. */
  limitC: number;
  /** How far it went from the air it takes in to its limit, 0 to 1 and over. */
  near: number;
  tone: HeatTone;
}

/** A step of the way that the heat takes out of a part, and the degrees it costs. */
export interface HeatStep {
  key: 'block' | 'radiator' | 'sink' | 'own' | 'air';
  degC: number;
}

/** What holds the heat back. The first ones are broken or missing things, the last ones the weakest step of a machine that works. */
export type HeatCause =
  'pump' | 'fan-out' | 'fan-dead' | 'no-radiator' | 'no-fan' | 'room' | 'supply' | 'radiator' | 'sink' | 'air' | 'card';

/** What helps: a part of the shop, a thing in the machine to look at, the room's power and air, or a lower clock of the part `id`. */
export interface HeatFix {
  do: 'shop' | 'look' | 'room' | 'clock';
  id: string;
  /** The slot that the part of the shop goes to. */
  slot?: string;
}

export interface HeatAdvice {
  cause: HeatCause;
  /** The best part for this step is fitted: the fix is another one. */
  best: boolean;
  /** Null: nothing in the shop helps. */
  fix: HeatFix | null;
}

/** The hottest part of a machine in whole degrees, and what helps: the short account that goes with every snapshot. */
export interface MachineHeat extends Pick<HeatPart, 'kind' | 'id' | 'tone'> {
  tempC: number;
  limitC: number;
  advice: HeatAdvice | null;
}
