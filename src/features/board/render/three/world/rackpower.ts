// What the racks' gear and servers show of the game (docs/render/rack.md "In the game"): the room's power (`Snapshot.site.power`: the battery supply of each rack, its
// two strips, which cords are dead), the ports of the switch (`Snapshot.rackNet`), and each server's own parts and air (`MachineSummary.care`).
import { snapshot } from '@/app/store';
import type { MachineSummary } from '@/worker/protocol';
import type { RackPower } from '../rack/gearstate';
import type { ServerState } from '../rack/state';
import type * as rackmodelsTypes from './rackmodels';
import type { RackId } from './rackstand';

/** Where the leads of a rack end at its switch (`rack/gearstate.ts`: a part of the racks' own chunk). */
type Ports = Pick<typeof rackmodelsTypes, 'UPLINK' | 'WIRED' | 'portsOf' | 'switchState'>;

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

/**
 * The switch of this rack, as its leads are laid. `machines`: the servers of the rack from the foot up. The game counts the ports of the switch from its uplink on
 * (`cabling.ts`), and the leads go to the ports by the servers' places: each lamp says what the lead under it carries.
 */
export function switchOf(id: RackId, machines: readonly (number | undefined)[], ports: Ports): RackPower {
  const sw = snapshot.peek()?.rackNet?.switches.find((x) => x.rack === id);
  if (!sw) {
    return {};
  }
  const busy: Record<number, number> = sw.links > 0 ? { [ports.UPLINK]: Math.max(sw.down, sw.up) } : {};
  for (const { up, busy: load, machine, managed } of sw.ports) {
    const j = machine === undefined ? -1 : machines.indexOf(machine),
      [lan, , control] = ports.portsOf(j);
    if (up && j >= 0 && j < ports.WIRED) {
      busy[managed === true ? control : lan] = load;
    }
  }
  return { switch: { ...ports.switchState(sw.on ? busy : {}), on: sw.on } };
}

/** What asks for a person in the server itself: its health light blinks. The room and the network are not its own. */
const FAULTS: ReadonlySet<MachineSummary['warnings'][number]['kind']> = new Set([
  'power',
  'post',
  'fault',
  'burnt',
  'hot',
  'drive',
  'wear',
  'raid',
]);

/** How the part in a slot is, by the short account (`slot=worn slot=dead`). */
const wearsIn = (bad: string, slot: string): { failed: boolean; worn: boolean } => {
  const list = bad.split(' ');
  return { failed: list.includes(`${slot}=dead`), worn: list.includes(`${slot}=worn`) };
};

/** The state of a server that runs or not with what the game says of its parts and of its air. */
function withCare(s: ServerState, { bad, fan, inC, outC, hotC }: NonNullable<MachineSummary['care']>): ServerState {
  const on = s.power === 'on',
    // (whole degrees: a server shows its state again only when it is another one)
    warm = (share: number): number => Math.round(on ? inC + share * (hotC - inC) : inC);
  return {
    ...s,
    fans: s.fans.map((f, k) => {
      const wears = wearsIn(bad, `fan-bay${k}`);
      // (a fan that dies turns slower than the others)
      return { ...f, ...wears, speed: on && !wears.failed ? Math.round(20 * fan * (wears.worn ? 0.6 : 1)) / 20 : 0 };
    }),
    drives: s.drives.map((d, k) => ({ ...d, ...wearsIn(bad, `drive-bay${k}`) })),
    supplies: s.supplies.map((p, k) => ({ ...p, ...wearsIn(bad, `psu-bay${k}`) })),
    cpus: s.cpus.map((c, k) => ({ ...c, tempC: warm(k === 0 ? 1 : 0.95) })),
    memory: s.memory.map((c) => ({ ...c, tempC: warm(0.5) })),
    cards: s.cards.map((c) => ({ ...c, tempC: warm(0.45) })),
    inletC: inC,
    outletC: outC,
  };
}

/** What a server shows beside its own state: its blue light, and an overlay over its open inside. */
type Shown = Partial<Pick<ServerState, 'find' | 'overlay'>>;

/** What a server shows of its machine; a server of the dev views is no machine of the game: it is at work. */
export function stateOf(
  m: MachineSummary | undefined,
  { strips, find = false, overlay = 'none' }: Pick<RackPower, 'strips'> & Shown,
  { runningState, offState }: Pick<typeof rackmodelsTypes, 'runningState' | 'offState'>,
): ServerState {
  const shown = { find, overlay };
  if (!m) {
    return { ...runningState(), ...shown };
  }
  const live = [strips?.a.tripped !== true, strips?.b.tripped !== true],
    fed = live.filter(Boolean).length,
    plain = m.powered ? runningState(Math.round(m.load * 10) / 10) : offState(),
    s = m.care ? withCare(plain, m.care) : plain,
    gives = s.supplies.filter((p, k) => live[k] === true && !p.failed).length;
  return {
    ...s,
    ...shown,
    fault: m.warnings.some((w) => FAULTS.has(w.kind)),
    // (off, its cords in: only its controller runs)
    power: m.powered || fed === 0 ? s.power : 'standby',
    // (the supplies that have power share what the machine takes from the wall)
    supplies: s.supplies.map((p, k) =>
      Object.assign(p, {
        live: live[k] === true,
        watts: m.powered && live[k] === true && !p.failed ? Math.round(m.wallW / Math.max(1, gives)) : 0,
      }),
    ),
  };
}
