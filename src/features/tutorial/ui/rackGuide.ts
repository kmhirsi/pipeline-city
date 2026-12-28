// The guide for the server rack: one card at the side when the player needs it, one idea each. It never holds the clock (ADR 0004). Some cards lead (buy the rack,
// build the first server), the others explain a thing on the day it first matters (a breaker, a full uplink, a part to change). Skip or the card's button puts a
// topic away for good. Nothing shows before the rack is for sale. Pure.

import { HOT_ROOM_C } from '@/features/site/sim/climate';
import { byHand } from '@/features/network/ui/trafficModel';
import { airToBuy } from '@/features/site/ui/airModel';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import * as cards from './rackCards';
import { RACK_TASKS } from './rackGuideTasks';
import { changeOf } from './rackSwap';
import type { RackStepId, StepDef, TutorialState } from './tutorialTypes';

/** The last step, the clients, is there only for a player who splits them by hand: else the router shares them as soon as the server is on the network. */
const STEPS = 6,
  STEPS_BY_HAND = 7;

export interface RackGuide {
  step: StepDef<RackStepId>;
  /** The small line over the title. */
  label: string;
  problem: string;
  topic: cards.RackCard['topic'];
  act: cards.RackAct | null;
  once: boolean;
  /** The server that the card is about. */
  machine: number | null;
  /** It cannot wait for another guide. */
  urgent: boolean;
}

interface More {
  machine?: MachineSummary | undefined;
  goal?: string | undefined;
  targets?: string[];
  problem?: string;
  urgent?: boolean;
  /** What the button does now, in place of what it does as a rule. */
  now?: cards.RackAct | undefined;
  /** How many steps the first server takes. */
  steps?: number;
}

function card(id: RackStepId, more: More = {}): RackGuide {
  const { machine, goal, targets = [], problem = '', urgent = false, now, steps = STEPS } = more,
    { topic, title, text, act = null, once = false, n } = cards.RACK_CARDS[id];
  const about = machine?.name ?? 'Server rack';
  return {
    step: {
      id,
      chapter: null,
      title,
      text,
      flag: null,
      targets: () => targets,
      ...(goal === undefined ? {} : { goal: () => goal }),
    },
    label: n === undefined ? about : `${about}, step ${n} of ${steps}`,
    problem,
    topic,
    act: now ?? act,
    once,
    machine: machine?.id ?? null,
    urgent,
  };
}

interface Room {
  inView: number;
  machines: readonly MachineSummary[];
}

const serversOf = ({ machines }: Pick<Room, 'machines'>): MachineSummary[] =>
  machines.filter((m) => m.kind === 'server');

/** Clients go to a server and can reach it: the player knows how to build one. */
export const serverServes = (machines: readonly MachineSummary[]): boolean =>
  serversOf({ machines }).some((m) => m.offline === null && m.clients.length > 0);

const watts = (w: number): string => `${Math.round(w).toLocaleString('en-US')} W`;

/** What cannot wait: a breaker that is off, a wire that gets warm, a part of a server that dies. */
function trouble(s: Snapshot, { machines }: Room): RackGuide[] {
  const circuits = s.site.power.circuits.filter((c) => c.owned),
    off = s.site.power.cut ? undefined : circuits.find((c) => !c.closed),
    warm = circuits.find((c) => c.closed && c.warm),
    change = changeOf(s.rackNet);
  return [
    ...(off ? [card('rackTrip', { goal: `Off now: the ${off.name.toLowerCase()}.`, urgent: true })] : []),
    ...(warm
      ? [
          card('rackWarm', {
            goal: `${warm.name}: ${watts(warm.watts)}. The wire is made for ${watts(warm.continuousW)} all day.`,
            urgent: true,
          }),
        ]
      : []),
    ...(change
      ? [card('rackSwap', { machine: machines.find((m) => m.id === change.machine), goal: change.what })]
      : []),
  ];
}

/** What the server in view still needs before clients can reach it. */
function build(s: Snapshot, server: MachineSummary): RackGuide {
  const task = RACK_TASKS.find((t) => !t.done(s)),
    steps = byHand(s) ? STEPS_BY_HAND : STEPS;
  if (task) {
    const next = card(task.card, { machine: server, goal: task.goal(s), targets: task.targets(s), steps });
    return task.off === true && s.powered
      ? { ...next, act: 'power', problem: `${server.name} is on. Press Power to switch it off, then fit the parts.` }
      : next;
  }
  return server.offline === null
    ? card('rackClients', { machine: server, steps })
    : card('rackWait', { machine: server, steps, problem: `Waiting for the link: ${server.offline}` });
}

/** The first server, until one serves; and the network cable of any server that runs without one. */
function firstServer(s: Snapshot, room: Room): RackGuide[] {
  const [first] = serversOf(room),
    here = serversOf(room).find((m) => m.id === room.inView);
  if (!serverServes(room.machines)) {
    // (a rack in Parts has no power and no network: it goes in the room before anything else)
    const { racks } = s.site,
      parts = racks.length > 0 && racks.every((r) => r.place === null);
    if (parts) {
      return [card('rackPlace')];
    }
    return first ? [here ? build(s, here) : card('rackGo', { machine: first })] : [];
  }
  const loose = here && s.os !== null && s.cables.some((c) => c.id === 'lan' && !c.connected);
  return loose === true ? [card('rackLan', { machine: here })] : [];
}

/** The room is hot: where the heat comes from, and what takes it out. */
function hotRoom(s: Snapshot): RackGuide[] {
  const { purchases, site } = s,
    { climate } = site;
  if (climate.airC < HOT_ROOM_C) {
    return [];
  }
  const now = `The room is ${Math.round(climate.airC)} °C.`,
    lock = purchases.find((p) => p.id.startsWith('aircon'))?.locked,
    way = `The Shop sells an air conditioner${lock ? ` from level ${lock.level}` : ''}.`;
  return [
    card('rackAir', { goal: climate.airCon ? now : `${now} ${way}`, now: airToBuy(s) === null ? undefined : 'air' }),
  ];
}

/** At the top level, with the full rack in the room: what is left to do, and how (`site/sim/full.ts`). */
function lastGoal({ level, site }: Snapshot): RackGuide[] {
  const { full } = site.power;
  return level.next === null && full?.at === null && site.racks.some((r) => r.kind === 'full')
    ? [card('rackFill')]
    : [];
}

/** What is worth to know once there are more servers. */
function lessons(s: Snapshot, room: Room): RackGuide[] {
  const servers = serversOf(room),
    { circuits } = s.site.power,
    full = s.rackNet?.switches.some((sw) => sw.full && sw.rack !== null) === true,
    share = byHand(s) && s.rackNet?.balancer?.owned === false && servers.filter((m) => m.offline === null).length > 1,
    second = circuits.some((c) => c.id === 'rack' && c.owned),
    fulls = new Set(s.site.racks.filter((r) => r.kind === 'full').map((r) => r.id));
  return [
    ...hotRoom(s),
    ...(full || servers.length > 1 ? [card('rackSwitch')] : []),
    ...(share ? [card('rackShare')] : []),
    ...(servers.some((m) => m.rack !== undefined && fulls.has(m.rack.id))
      ? [card('rackCircuits', { goal: second ? undefined : 'The Shop sells the second one: Wall circuit.' })]
      : []),
    ...lastGoal(s),
  ];
}

const offered = (s: Snapshot): boolean =>
  s.purchases.some((p) => p.id === 'rack1' && p.affordable && p.locked === undefined);

/** The card to show now, or null: no rack and none to buy, or the player knows it all. */
export function rackGuide(s: Snapshot, room: Room, st: TutorialState): RackGuide | null {
  if (s.sandbox) {
    return null;
  }
  const buy = offered(s) ? [card('rackBuy')] : [],
    all = s.site.racks.length > 0 ? [...trouble(s, room), ...firstServer(s, room), ...lessons(s, room)] : buy;
  return all.find((c) => !st.acks.includes(c.topic)) ?? null;
}
