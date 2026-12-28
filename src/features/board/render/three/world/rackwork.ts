/* oxlint-disable import/max-dependencies -- what the racks show joins the overlays, the machines, the power and the network */
// What the racks show of the game's machines (docs/render/rack.md "In the game"): each server its state, the gear its power and its links, and for the overlays what
// they say of each rack. `racks.ts` asks for it on the beat of the lights.
import { finale } from '@/app/finale';
import { airflowLens, networkLens, performanceLens, powerLens } from '@/app/hover';
import { placeHand } from '@/app/placeHand';
import { statusOverlay } from '@/app/statusOverlay';
import { snapshot } from '@/app/store';
import { machineWord } from '@/core/ui/logicMachine';
import { rackTitle } from '@/core/ui/logicRack';
import { RACK_SWITCH } from '@/features/network/sim/rackswitch';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import type { Gear } from '../rack/gearlist';
import type { LensMode, RackNow, ServerNow } from '../rack/lens/words';
import type { ServerState } from '../rack/state';
import { powerOf, stateOf, switchOf } from './rackpower';
import type { Racks } from './racks';
import { seenIn } from './rackseen';
import { serversIn } from './rackstand';
import type * as rackstandTypes from './rackstand';
import { withParts } from './serverparts';

/** The overlay that is on, for the racks; the Status overlay waits while another one is. */
export function lensMode(): LensMode | null {
  if (finale.peek() !== null || placeHand.peek() !== null) {
    return null; // (the ending shows the room alone, and with a thing in the hand only its places count)
  }
  if (powerLens.peek()) {
    return 'power';
  } else if (airflowLens.peek()) {
    return 'air';
  } else if (networkLens.peek()) {
    return 'net';
  } else if (performanceLens.peek()) {
    return 'work';
  }
  return statusOverlay.peek() ? 'status' : null;
}
/** What an open server draws over its inside in each overlay. */
const INSIDE = { power: 'power', air: 'air', net: 'net', work: 'activity', status: 'none' } as const satisfies Record<
  LensMode,
  ServerState['overlay']
>;

type RackNet = NonNullable<Snapshot['rackNet']>;
/** What goes over the one cable from a rack to the router; null: none is in. */
function uplinkOf(id: rackstandTypes.RackId): RackNow['uplink'] {
  const sw = snapshot.peek()?.rackNet?.switches.find((x) => x.rack === id);
  return sw && sw.links > 0 ? { mbps: sw.mbps, used: Math.max(sw.down, sw.up) * sw.mbps, full: sw.full } : null;
}

/** What goes over the network cable of a machine now (Mbit/s). */
function trafficOf(net: RackNet | undefined, machine: number): number {
  const { copper, cages } = RACK_SWITCH;
  for (const { ports } of net?.switches ?? []) {
    const p = ports.findIndex((x) => x.machine === machine && x.managed !== true);
    if (p !== -1) {
      return (ports[p]?.busy ?? 0) * (p < copper.ports ? copper.mbps : cages.mbps);
    }
  }
  return 0;
}

/** What the overlays say of a server, beside its state. */
function serverNow(m: MachineSummary, unit: number, state: ServerState): ServerNow {
  const { word, tone } = machineWord(m);
  return {
    name: m.name,
    unit,
    state,
    watts: m.wallW,
    load: m.powered ? m.load : 0,
    mbps: trafficOf(snapshot.peek()?.rackNet, m.id),
    offline: m.offline !== null,
    // (between two jobs a server waits, and needs nobody)
    word: { text: word, bad: tone === 'bad' || (tone === 'warn' && m.phase !== 'idle-os') },
  };
}

/** What every server of a rack is told the same way in one picture. */
interface Told {
  racks: Racks;
  stand: rackstandTypes.Standing;
  models: NonNullable<Racks['models']>;
  machines: readonly MachineSummary[];
  power: ReturnType<typeof powerOf>;
  mode: LensMode | null;
}

/** The state of the server `k` of a rack, whose machine is `m`. */
function stateNow({ racks, stand, models, power, mode }: Told, k: number, m: MachineSummary | undefined): ServerState {
  const server = stand.rack.servers[k],
    find = snapshot.peek()?.rackNet?.controllers.some((c) => c.machine === m?.id && c.light) === true,
    // (an open one draws the overlay over its inside)
    overlay = mode !== null && server && server.at.lid > 0 ? INSIDE[mode] : 'none',
    state = stateOf(m, { ...power, find, overlay }, models),
    // (the parts of the one in view, from its own snapshot, while an overlay says them)
    seen = overlay === 'none' ? null : seenIn(racks);
  return seen?.s && seen.server === server ? withParts(state, seen.s) : state;
}

/** Puts its state on the server `k`, whose machine has this number (none: one of the dev views). Its line for the overlays; null: the game has no such machine. */
function showServer(t: Told, k: number, { machine, unit }: Gear): ServerNow | null {
  const { racks, stand, models, machines } = t,
    m = machines.find((x) => x.id === machine),
    state = machine === undefined || m ? stateNow(t, k, m) : models.offState(),
    key = `${stand.id} ${k}`,
    now = JSON.stringify(state);
  if (racks.nowKeys.get(key) !== now) {
    racks.nowKeys.set(key, now);
    stand.rack.show(k, state);
  }
  return m ? serverNow(m, unit, state) : null;
}

/**
 * Puts what the game's machines do on the servers and the gear of the racks in sight (`shown`), and writes down what the overlay that is on says of each: a rack
 * that nobody sees costs nothing, and it is told again on the first beat that it is in the picture.
 */
export function showWork(
  racks: Racks,
  shown: readonly rackstandTypes.Standing[],
  machines: readonly MachineSummary[],
): void {
  const { models } = racks,
    mode = lensMode();
  if (!models) {
    return;
  }
  for (const stand of shown) {
    const { id, rack } = stand,
      gear = serversIn(stand),
      ids = gear.map((g) => g.machine),
      power = { ...powerOf(id), ...switchOf(id, ids, models) },
      told = { racks, stand, models, machines, power, mode };
    rack.feed(power);
    const servers = gear.flatMap((g, k) => showServer(told, k, g) ?? []);
    stand.now = mode && { name: rackTitle(id), servers, power, uplink: uplinkOf(id) };
  }
}
