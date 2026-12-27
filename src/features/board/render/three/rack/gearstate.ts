// What the gear of a rack shows from what its servers do (docs/render/rack.md "The gear"): the switch's links, the strips' amperes, the battery supply's load.
// Pure. The switch, the battery supply and the strips are the game's own (`RackPower`) where it says them.
import { RACK_SWITCH, switchWatts } from '@/features/network/sim/rackswitch';
import { ampsOf } from '@/features/site/sim/circuits';
import type * as stateTypes from './gear/state';
import { switchState } from './gear/state';
import type { ServerState } from './state';

/** What the gear reads of a server: does it run, how busy its processors are (0 to 1), and what its supplies take (W). */
const readOf = ({ power, cpus, supplies }: ServerState): { on: boolean; load: number; watts: number } => ({
  on: power === 'on',
  load: cpus.reduce((n, c) => n + c.work, 0) / Math.max(1, cpus.length),
  watts: supplies.reduce((n, s) => n + (s.live ? s.watts : 0), 0),
});

/** What the game says of a rack's gear. */
export type RackPower = Partial<stateTypes.GearState>;

/** The network's port of the switch: its first cage. */
export const UPLINK = RACK_SWITCH.copper.ports;
/** How many servers have ports. */
export const WIRED = UPLINK / 3;
/** The ports of the server `j` from the foot up, as its leads are laid (`jackOf`): its first network jack's, its second one's, its management's. */
export const portsOf = (j: number): readonly [lan: number, second: number, managed: number] => [
  3 * j + 2,
  3 * j + 1,
  3 * j,
];

const amps = (w: number): number => Math.round(ampsOf(w) * 10) / 10;

/** The servers from the foot up. `free`: the full rack, whose two strips share the servers' load; the half rack's one strip has it all. */
export function gearState(states: readonly ServerState[], free: boolean, power: RackPower = {}): stateTypes.GearState {
  const servers = states.map((s) => readOf(s)),
    watts = servers.reduce((n, s) => n + s.watts, 0),
    load = servers.reduce((n, s) => n + (s.on ? s.load : 0), 0) / Math.max(1, servers.length),
    busy: Record<number, number> = { [UPLINK]: load };
  for (const [j, s] of servers.slice(0, WIRED).entries()) {
    const [lan, second, managed] = portsOf(j);
    if (s.on) {
      busy[lan] = s.load;
      busy[second] = s.load / 2;
    }
    // (the management's port is up while the server has power at all)
    busy[managed] = 0;
  }
  const own = switchWatts({ copper: Object.keys(busy).length - 1, cages: 1 }, load);
  return {
    switch: switchState(busy),
    battery: { mode: 'line', charge: 1, watts: Math.round(watts + own), worn: false },
    strips: {
      a: { amps: amps((free ? watts / 2 : watts) + own), tripped: false },
      b: { amps: amps(watts / 2), tripped: false },
    },
    ...power,
  };
}
