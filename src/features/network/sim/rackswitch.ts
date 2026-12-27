// The rack's network switch, 1 unit: its ports, its chip and its power, with a real one's numbers (docs/render/rack.md "The gear"). Data and plain sums only:
// the model reads it now, the simulator can use it later.

/**
 * 24 copper ports of 1 Gbit/s and 4 cages of 10 Gbit/s. `buffer`: the packet memory that all ports share (bytes). `macs`: the addresses its table holds.
 * `latencyUs`: port to port with an empty queue. `watts`: awake with no link, then for each link of a kind that is up, then for the chip at full traffic.
 * `supplyWatts`: what its supply can give.
 */
export const RACK_SWITCH = {
  copper: { ports: 24, mbps: 1000 },
  cages: { ports: 4, mbps: 10_000 },
  buffer: 1_572_864,
  macs: 16_384,
  latencyUs: 2.4,
  watts: { idle: 13, copper: 0.45, cage: 1.1, traffic: 4 },
  supplyWatts: 50,
} as const;

/** All that its ports can move at once, in and out (Gbit/s). */
export const switchCapacity = (s: typeof RACK_SWITCH = RACK_SWITCH): number =>
  (2 * (s.copper.ports * s.copper.mbps + s.cages.ports * s.cages.mbps)) / 1000;

/** What it draws (watts) with so many links up and this share of its capacity in use (0 to 1). */
export function switchWatts(up: { copper: number; cages: number }, load: number): number {
  const { idle, copper, cage, traffic } = RACK_SWITCH.watts;
  return idle + copper * up.copper + cage * up.cages + traffic * Math.min(1, Math.max(0, load));
}

/** The seconds that `bytes` in a port's queue wait before the last of them leaves at the port's speed. */
export const queueSeconds = (bytes: number, mbps: number): number => (bytes * 8) / (mbps * 1e6);
