// The rack's battery supply, 2 units: what it holds and gives, with a real one's numbers (docs/render/rack.md "The gear"). Data and plain sums only: the model
// reads it now, the simulator can use it later.

/**
 * A line-interactive supply for one 10 A circuit at 230 V. `trays`: its two hot-swap battery trays, each two sealed lead blocks of 12 V and 9 Ah, all four in
 * series (48 V). `transferMs`: from the wall's failure to the inverter. `efficiency`: on the wall's power, and from the battery. `chargerWatts`: what it takes from
 * the wall to charge. `peukert`: how much sooner a lead battery is empty at a high load. `worn`: the share of its first capacity at which it is to be replaced.
 */
export const RACK_BATTERY = {
  voltAmps: 1500,
  watts: 1350,
  volts: 48,
  ampHours: 9,
  trays: 2,
  transferMs: 6,
  efficiency: { wall: 0.97, battery: 0.9 },
  chargerWatts: 150,
  peukert: 1.25,
  worn: 0.8,
  years: 4,
} as const;

/** What the battery holds (watt-hours) when it is new and full. */
export const batteryWattHours = (): number => RACK_BATTERY.volts * RACK_BATTERY.ampHours;

/**
 * The minutes the battery carries `watts` of load from `charge` (0 to 1), with `health` of its first capacity left (Peukert's law on the 20 hour rating).
 * No load: Infinity.
 */
export function batteryMinutes(watts: number, { charge, health }: { charge: number; health: number }): number {
  const { volts, ampHours, efficiency, peukert } = RACK_BATTERY,
    amps = watts / efficiency.battery / volts;
  return amps > 0 ? 60 * 20 * (ampHours / (amps * 20)) ** peukert * charge * health : Infinity;
}

/** What it draws from the wall (watts) under this load; `charging`: with its charger at work. */
export const wallWatts = (watts: number, charging: boolean): number =>
  watts / RACK_BATTERY.efficiency.wall + (charging ? RACK_BATTERY.chargerWatts : 0);

/** The hours to charge it from empty: lead takes back about a fifth more than it gave. */
export const chargeHours = (): number => (batteryWattHours() * 1.2) / RACK_BATTERY.chargerWatts;
