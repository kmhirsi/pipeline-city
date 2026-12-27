// What the racks' gear and servers read of the room's power (`Snapshot.site.power`): the battery supply of each rack, its two strips, and which cords are dead.
import { snapshot } from '@/app/store';
import type { MachineSummary } from '@/worker/protocol';
import type { RackPower } from '../rack/gearstate';
import type { ServerState } from '../rack/state';
import type { RackId } from './racks';
import type * as rackmodelsTypes from './rackmodels';

/** The power of this rack now; empty: the game says nothing of it (the dev views). */
export function powerOf(id: RackId): RackPower {
  const power = snapshot.peek()?.site?.power,
    battery = power?.batteries.find((b) => b.rack === id),
    strips = power?.strips[id];
  return {
    ...(battery && {
      battery: { mode: battery.mode, charge: battery.charge, watts: Math.round(battery.watts), worn: battery.worn },
    }),
    ...(strips && {
      strips: {
        a: { amps: Math.round(strips.a.amps * 10) / 10, tripped: strips.a.dark },
        b: { amps: Math.round(strips.b.amps * 10) / 10, tripped: strips.b.dark },
      },
    }),
  };
}

/** What a server shows of its machine; a server of the dev views is no machine of the game: it is at work. */
export function stateOf(
  m: MachineSummary | undefined,
  { strips }: RackPower,
  { runningState, offState }: Pick<typeof rackmodelsTypes, 'runningState' | 'offState'>,
): ServerState {
  if (!m) {
    return runningState();
  }
  const live = [strips?.a.tripped !== true, strips?.b.tripped !== true],
    fed = live.filter(Boolean).length,
    s = m.powered ? runningState(Math.round(m.load * 10) / 10) : offState();
  return {
    ...s,
    // (off, its cords in: only its controller runs)
    power: m.powered || fed === 0 ? s.power : 'standby',
    // (the supplies that have power share what the machine takes from the wall)
    supplies: s.supplies.map(({ failed }, k) => ({
      live: live[k] === true,
      failed,
      watts: m.powered && live[k] === true ? Math.round(m.wallW / fed) : 0,
    })),
  };
}
