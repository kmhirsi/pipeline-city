// What the gear of a rack shows from what its servers do (docs/render/rack.md "The gear"): the switch's links, the strips' amperes, the battery supply's load.
// Pure. The simulator has no state of the gear itself yet: the switch and the battery supply are on as long as the rack stands.
import { RACK_SWITCH, switchWatts } from '@/features/network/sim/rackswitch';
import type * as stateTypes from './gear/state';
import { switchState } from './gear/state';

/** A server from the foot up: does it run, how busy it is (0 to 1), and what it takes from the wall (W). */
export interface ServerNow {
  on: boolean;
  load: number;
  watts: number;
}

/** The wall's voltage. */
const VOLTS = 120;
/** The network's port of the switch: its first cage. */
const UPLINK = RACK_SWITCH.copper.ports;

const amps = (w: number): number => Math.round((w / VOLTS) * 10) / 10;

/** `free`: the full rack, whose two strips share the servers' load; the half rack's one strip has it all. */
export function gearState(servers: readonly ServerNow[], free: boolean): stateTypes.GearState {
  const watts = servers.reduce((n, s) => n + (s.on ? s.watts : 0), 0),
    load = servers.reduce((n, s) => n + (s.on ? s.load : 0), 0) / Math.max(1, servers.length),
    busy: Record<number, number> = { [UPLINK]: load };
  // (three ports a server, as far as the switch has them: `WIRED`)
  for (const [j, s] of servers.slice(0, UPLINK / 3).entries()) {
    if (s.on) {
      busy[j * 3] = s.load;
      busy[j * 3 + 1] = s.load / 2;
    }
    // (the management's port is up while the server has power at all)
    busy[j * 3 + 2] = 0;
  }
  const own = switchWatts({ copper: Object.keys(busy).length - 1, cages: 1 }, load);
  return {
    switch: switchState(busy),
    battery: { mode: 'line', charge: 1, watts: Math.round(watts + own), worn: false },
    strips: {
      a: { amps: amps((free ? watts / 2 : watts) + own), tripped: false },
      b: { amps: amps(watts / 2), tripped: false },
    },
  };
}
