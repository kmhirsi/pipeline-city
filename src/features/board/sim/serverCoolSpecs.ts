// The heatsinks and the fans of a server above the first tier (docs/SERVER_RACK.md "The ladder of server parts"). A heatsink has no fan of its own: `coolingPerC` is
// what it does in the air of the fan wall (`serverAir.ts`). A fan's `loadW` is its power at full speed, and it goes with the cube of the speed: a fan that moves
// more air turns slower for the same work, and takes less.
// BALANCE IS A PLACEHOLDER: every number here is a round, plausible guess to be tuned by playing.

import type { DeviceSpec } from './specTypes';
import { inertThermal } from './specThermal';

const sink = (s: { id: string; tier: number; name: string; price: number; coolingPerC: number }): DeviceSpec => ({
  ...s,
  kind: 'cooler',
  slot: 'heatsink-s',
  idleW: 0,
  loadW: 0,
  heatFactor: 0,
  thermal: inertThermal,
  visual: `heatsink-server-${s.tier}`,
  vrmAirPerC: 0,
});

const fan = (s: {
  id: string;
  tier: number;
  name: string;
  price: number;
  airflow: number;
  idleW: number;
  loadW: number;
}): DeviceSpec => ({
  ...s,
  kind: 'fan',
  slot: 'fan-bay',
  heatFactor: 0,
  thermal: inertThermal,
  visual: `fan-server-${s.tier}`,
  size: 80,
});

export const SERVER_COOL_SPECS: DeviceSpec[] = [
  sink({ id: 'heats2', tier: 2, name: 'Heat pipe sink (server)', price: 9000, coolingPerC: 4.4 }),
  sink({ id: 'heats3', tier: 3, name: 'Vapour sink (server, vapour chamber)', price: 14_000, coolingPerC: 5.8 }),
  fan({
    id: 'fan80h',
    tier: 1,
    name: '80 mm fast fan (server, hot-swap)',
    price: 700,
    airflow: 1.5,
    idleW: 2.5,
    loadW: 28,
  }),
  // Two rotors in one frame that turn against each other: the second one takes the swirl out of the air and turns it into push.
  fan({
    id: 'fan80c',
    tier: 2,
    name: '80 mm twin fan (server, hot-swap, two rotors)',
    price: 1300,
    airflow: 1.9,
    idleW: 2.5,
    loadW: 36,
  }),
];
