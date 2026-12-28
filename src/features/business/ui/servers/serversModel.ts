// The laptop's Servers page in words and places (ServersPage.tsx draws it): what stands in each rack, where a piece of gear can go, and the line of fact. Pure.

import { machineWord } from '@/core/ui/logicMachine';
import type * as rackNet from '@/features/network/sim/rackNetTypes';
import { GEAR, rackName, RACKS, Racks } from '@/worker/game/site/racks';
import type * as racksTypes from '@/worker/game/site/racks';
import type { SnapSite } from '@/worker/game/typesSite';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import type { Fact } from '../facts';

/** What the player holds: gear of the racks, or a new piece from the shelf. */
export type Held = { id: number } | { buy: Exclude<racksTypes.GearKind, 'server'> };

export interface Place {
  rack: racksTypes.RackId;
  unit: number;
}

type SnapGear = SnapSite['racks'][number]['gear'][number];

export interface ServerView {
  m: MachineSummary;
  c: rackNet.SnapController;
}

export interface GearView extends SnapGear {
  rack: racksTypes.RackId;
  name: string;
  /** A short word under the name: the state of a server or a switch. */
  word: string;
  tone: 'ok' | 'busy' | 'warn' | 'bad' | 'idle';
  server?: ServerView;
  sw?: rackNet.SnapSwitch;
}

interface RackView {
  id: racksTypes.RackId;
  kind: racksTypes.RackKind;
  units: number;
  gear: GearView[];
}

const cap = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

function serverGear(s: Snapshot, machines: readonly MachineSummary[], id: number | undefined): Partial<GearView> {
  const m = machines.find((x) => x.id === id);
  const c = s.rackNet?.controllers.find((x) => x.machine === id);
  if (!m || !c) {
    return {};
  }
  const { word, tone } = machineWord(m);
  return { name: m.name, word, tone, server: { m, c } };
}

function switchGear(sw: rackNet.SnapSwitch | undefined): Partial<GearView> {
  if (!sw) {
    return { word: 'Spare', tone: 'idle' };
  }
  if (!sw.on) {
    return { word: 'No power', tone: 'bad', sw };
  }
  return sw.full ? { word: 'Uplink full', tone: 'warn', sw } : { word: 'Running', tone: 'ok', sw };
}

const BATTERY_WORD = {
  line: { word: 'Ready', tone: 'ok' },
  charging: { word: 'Charging', tone: 'busy' },
  battery: { word: 'Carries the load', tone: 'warn' },
  off: { word: 'Empty', tone: 'bad' },
} as const;

function gearView(
  s: Snapshot,
  machines: readonly MachineSummary[],
  at: { rack: racksTypes.RackId; g: SnapGear },
): GearView {
  const { rack, g } = at;
  const plain: GearView = { ...g, rack, name: cap(GEAR[g.kind].name), word: '', tone: 'idle' };
  if (g.kind === 'server') {
    return { ...plain, ...serverGear(s, machines, g.machine) };
  }
  if (g.kind === 'battery') {
    const b = s.site.power.batteries.find((x) => x.rack === rack);
    return b ? { ...plain, ...BATTERY_WORD[b.mode] } : plain;
  }
  return g.kind === 'switch' ? { ...plain, ...switchGear(s.rackNet?.switches.find((x) => x.id === g.id)) } : plain;
}

export const rackViews = (s: Snapshot, machines: readonly MachineSummary[]): RackView[] =>
  s.site.racks.map(({ id, kind, units, gear }) => ({
    id,
    kind,
    units,
    gear: gear.map((g) => gearView(s, machines, { rack: id, g })),
  }));

/** The racks of the room under the rules of the game, to ask them where something fits. */
function rulesOf(s: Snapshot): Racks {
  const racks = new Racks((id) => s.rackNet?.controllers.find((c) => c.machine === id)?.depth ?? 0);
  for (const { id, kind, place, gear } of s.site.racks) {
    racks.stands.set(id, { id, kind, place, gear: structuredClone(gear) });
  }
  return racks;
}

/** The places that take what the player holds, by the lowest unit. A server that runs has none: it stays where it is. */
export function placesFor(s: Snapshot, machines: readonly MachineSummary[], held: Held | null): Place[] {
  if (held === null) {
    return [];
  }
  const racks = rulesOf(s),
    now = 'id' in held ? racks.where(held.id) : null,
    what = 'id' in held ? now?.gear : { kind: held.buy };
  if (!what || machines.some((m) => m.id === now?.gear.machine && m.powered)) {
    return [];
  }
  // (a rack has one battery supply at the most: strip A hangs on it)
  const full = (rack: racksTypes.RackId): boolean =>
    what.kind === 'battery' && rack !== now?.rack && racks.gearOf(rack).some((g) => g.kind === 'battery');
  const open = racks.list.filter((r) => !full(r.id));
  return open.flatMap(({ id: rack, kind }) =>
    Array.from({ length: RACKS[kind].units }, (_, k) => ({ rack, unit: k + 1 })).filter(
      (at) => (at.unit !== now?.gear.unit || at.rack !== now.rack) && racks.spot(what, at).ok,
    ),
  );
}

/** The place that a pointer over this unit means: the one that starts there, else one that reaches over it. */
export function placeAt(places: readonly Place[], { rack, unit }: Place, units: number): Place | null {
  const near = places.filter((p) => p.rack === rack && p.unit <= unit && unit < p.unit + units);
  return near.find((p) => p.unit === unit) ?? near.at(-1) ?? null;
}

/** "unit 3" or "units 3 and 4", in the half rack or the full one. */
export function placeText({ rack, unit, units }: { rack: racksTypes.RackId; unit: number; units: number }): string {
  return `${cap(rackName(rack))}, ${units === 1 ? `unit ${unit}` : `units ${unit} and ${unit + 1}`}`;
}

/** The hottest part of a kind, or null. */
export function hottest(
  temps: rackNet.SnapSensors['temps'],
  kind: rackNet.SnapSensors['temps'][number]['kind'],
): rackNet.SnapSensors['temps'][number] | null {
  return temps.filter((t) => t.kind === kind).toSorted((a, b) => b.tempC - a.tempC)[0] ?? null;
}

export const mbit = (mbps: number): string => (mbps >= 1000 ? `${mbps / 1000} Gbit/s` : `${mbps} Mbit/s`);

/** The line at the head of the page: what is wrong first, then what the servers do. */
export function serversFact(s: Snapshot, machines: readonly MachineSummary[]): Fact {
  const net = s.rackNet,
    servers = machines.filter((m) => m.kind === 'server');
  if (s.site.racks.length === 0 || !net) {
    return { tone: 'plain', text: 'You have no rack yet. The Shop sells them, and you choose where each one stands.' };
  }
  const lost = servers.find((m) => net.controllers.some((c) => c.machine === m.id && c.lost !== null));
  if (lost) {
    const why = net.controllers.find((c) => c.machine === lost.id)?.lost ?? '';
    return { tone: 'bad', text: `${lost.name} does not answer: ${why}.` };
  }
  const cut = servers.find((m) => m.powered && m.offline !== null && m.phase !== 'posting' && m.phase !== 'booting-os');
  if (cut) {
    return { tone: 'warn', text: `Clients cannot reach ${cut.name}: ${cut.offline ?? ''}.` };
  }
  const full = net.switches.find((x) => x.full);
  if (full) {
    return {
      tone: 'warn',
      text: `The uplink of the switch in the ${rackName(full.rack)} is full: clients wait for it.`,
    };
  }
  const watts = servers.reduce((n, m) => n + m.wallW, 0),
    on = servers.filter((m) => m.powered).length;
  return {
    tone: servers.length > 0 && on === servers.length ? 'ok' : 'plain',
    text:
      servers.length === 0
        ? 'The racks have no server in them.'
        : `${on} of ${servers.length} ${servers.length === 1 ? 'server is' : 'servers are'} on. They take ${Math.round(watts)} W from the wall.`,
  };
}
