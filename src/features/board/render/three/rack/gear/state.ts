// What the rack's gear shows (docs/render/rack.md "The gear"): plain data. The dev views fill it by hand; the simulator will. The measures that are fixed are in
// `rackswitch.ts` and `rackbattery.ts`.
import { RACK_SWITCH } from '@/features/network/sim/rackswitch';

/** A port of the switch: its link, and how busy it is (0 to 1 of its speed). */
export interface PortState {
  up: boolean;
  busy: number;
}
export interface SwitchState {
  on: boolean;
  /** The copper ports first, then the cages (`portAt`). */
  ports: readonly PortState[];
  /** A fan that stands still, or a chip that is too hot. */
  fault?: 'fan' | 'hot';
}
/** The battery supply: on the wall's power, on its battery, filling it again. `worn`: the battery needs a new one. */
export interface BatteryState {
  mode: 'off' | 'line' | 'battery' | 'charging';
  /** 0 to 1. */
  charge: number;
  /** What its outlets give. */
  watts: number;
  worn: boolean;
}
export interface StripState {
  amps: number;
  /** Its breaker is out: every outlet is dead. */
  tripped: boolean;
}
export interface GearState {
  switch: SwitchState;
  battery: BatteryState;
  strips: { a: StripState; b: StripState };
}

const PORTS = RACK_SWITCH.copper.ports + RACK_SWITCH.cages.ports;
/** A switch that runs with these ports up, each as busy as it says. */
export const switchState = (busy: Readonly<Record<number, number>>, fault?: SwitchState['fault']): SwitchState => ({
  on: true,
  ports: Array.from({ length: PORTS }, (_, p) => ({ up: busy[p] !== undefined, busy: busy[p] ?? 0 })),
  ...(fault ? { fault } : {}),
});
