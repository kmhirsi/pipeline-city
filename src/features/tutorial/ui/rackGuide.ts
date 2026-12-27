// The guide for the server rack: one card at the side when the player needs it, one idea each. It never holds the clock (ADR 0004). Some cards lead (buy the rack,
// build the first server), the others explain a thing on the day it first matters (a breaker, a full uplink, a part to change). Skip or the card's button puts a
// topic away for good. Nothing shows before the rack is for sale. Pure.

import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { RACK_TASKS } from './rackGuideTasks';
import { changeOf } from './rackSwap';
import type { RackStepId, StepDef, TutorialState } from './tutorialTypes';

/** What the button of a card does (rackFace.ts). */
export type RackAct = 'shop' | 'server' | 'plug' | 'ports' | 'servers' | 'room' | 'power';

interface Card {
  /** The answer in `TutorialState.acks` that puts it away. The cards of the first server share one. */
  topic:
    | 'rackBuy'
    | 'rackBuild'
    | 'rackLan'
    | 'rackTrip'
    | 'rackWarm'
    | 'rackSwap'
    | 'rackSwitch'
    | 'rackShare'
    | 'rackCircuits';
  title: string;
  text: string;
  act?: RackAct;
  /** Its button puts it away too: there is nothing more to say. */
  once?: true;
  /** Its place among the steps of the first server. */
  n?: number;
}

const STEPS = 7;
const CARDS: Record<RackStepId, Card> = {
  rackBuy: {
    topic: 'rackBuy',
    title: 'A rack for servers',
    text: 'The desk has no place for more PCs. A rack holds many machines, one over the other, and each one works for your clients. The first one goes under the desk.',
    act: 'shop',
    once: true,
  },
  rackGo: {
    topic: 'rackBuild',
    title: 'Your first server',
    text: 'It is in the rack, and it is empty. Its parts wait on the shelf. Go to it and build it, as you built your PC.',
    act: 'server',
  },
  rackOpen: {
    topic: 'rackBuild',
    title: 'Open the server',
    text: 'Take a part from the shelf. The server slides out on its rails and its lid comes off. Then drop the part in its place.',
    n: 1,
  },
  rackFans: {
    topic: 'rackBuild',
    title: 'A wall of fans',
    text: 'The heatsink has no fan of its own. Five fans in a row blow through the whole server. When one dies, the others turn faster.',
    n: 2,
  },
  rackRear: {
    topic: 'rackBuild',
    title: 'Two power supplies',
    text: 'They go in at the rear, so the half rack rolls out. One is enough to run. With two, one can die and the server stays on.',
    n: 3,
  },
  rackDrive: {
    topic: 'rackBuild',
    title: 'The drives',
    text: 'They go in at the front, sixteen at the most. Put one in, then its OS.',
    n: 4,
  },
  rackLan: {
    topic: 'rackLan',
    title: 'Connect it',
    text: 'The network cable of a server goes to the switch in its rack. The switch joins all the servers to your router.',
    act: 'plug',
    n: 5,
  },
  rackOn: {
    topic: 'rackBuild',
    title: 'Switch it on',
    text: 'The button below starts it. The laptop can do it too: its Servers page shows each server, its heat and its parts.',
    act: 'power',
    n: 6,
  },
  rackWait: {
    topic: 'rackBuild',
    title: 'It starts',
    text: 'The OS loads, then the server joins the network. The line below says what it waits for.',
    n: 6,
  },
  rackClients: {
    topic: 'rackBuild',
    title: 'Send it clients',
    text: 'No clients come to it by themselves. The port table says which machine gets which clients.',
    act: 'ports',
    n: 7,
  },
  rackTrip: {
    topic: 'rackTrip',
    title: 'A breaker is off',
    text: 'A breaker goes off when its circuit carries too much. All that was on it is dark. First take load away, then switch it on again.',
    act: 'room',
  },
  rackWarm: {
    topic: 'rackWarm',
    title: 'Too much on one circuit',
    text: 'All that is on a circuit shares one wire, and this one gets warm. With more load its breaker goes off. Switch a machine off, or move a cord.',
    act: 'room',
    once: true,
  },
  rackSwap: {
    topic: 'rackSwap',
    title: 'Hot swap',
    text: 'You can change a drive, a fan or a power supply while the server runs. Pull the old one, push in the new one.',
    act: 'server',
    once: true,
  },
  rackSwitch: {
    topic: 'rackSwitch',
    title: 'One cable for all',
    text: 'One cable, the uplink, joins the switch to your router. All your servers share it. When it is full, clients wait. The Servers page shows how full it is.',
    act: 'servers',
    once: true,
  },
  rackShare: {
    topic: 'rackShare',
    title: 'Share the clients',
    text: 'A load balancer sends one type of client to several machines. When one stops, the others go on. It is at the top of the port table.',
    act: 'ports',
    once: true,
  },
  rackCircuits: {
    topic: 'rackCircuits',
    title: 'Two cords, two circuits',
    text: 'Each server has two power cords. Put them on two circuits: when one breaker goes off, the other cord keeps the server on.',
    act: 'servers',
    once: true,
  },
};

export interface RackGuide {
  step: StepDef<RackStepId>;
  /** The small line over the title. */
  label: string;
  problem: string;
  topic: Card['topic'];
  act: RackAct | null;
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
}

function card(id: RackStepId, { machine, goal, targets = [], problem = '', urgent = false }: More = {}): RackGuide {
  const { topic, title, text, act = null, once = false, n } = CARDS[id];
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
    label: n === undefined ? about : `${about}, step ${n} of ${STEPS}`,
    problem,
    topic,
    act,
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
  const task = RACK_TASKS.find((t) => !t.done(s));
  if (task) {
    const next = card(task.card, { machine: server, goal: task.goal(s), targets: task.targets(s) });
    return task.off === true && s.powered
      ? { ...next, act: 'power', problem: `${server.name} is on. Press Power to switch it off, then fit the parts.` }
      : next;
  }
  return server.offline === null
    ? card('rackClients', { machine: server })
    : card('rackWait', { machine: server, problem: `Waiting for the link: ${server.offline}` });
}

/** The first server, until one serves; and the network cable of any server that runs without one. */
function firstServer(s: Snapshot, room: Room): RackGuide[] {
  const [first] = serversOf(room),
    here = serversOf(room).find((m) => m.id === room.inView);
  if (first && !serverServes(room.machines)) {
    return [here ? build(s, here) : card('rackGo', { machine: first })];
  }
  const loose = here && s.os !== null && s.cables.some((c) => c.id === 'lan' && !c.connected);
  return loose === true ? [card('rackLan', { machine: here })] : [];
}

/** What is worth to know once there are more servers. */
function lessons(s: Snapshot, room: Room): RackGuide[] {
  const servers = serversOf(room),
    { circuits } = s.site.power,
    full = s.rackNet?.switches.some((sw) => sw.full) === true,
    share = s.rackNet?.balancer?.owned === false && servers.filter((m) => m.offline === null).length > 1,
    second = circuits.some((c) => c.id === 'rack' && c.owned);
  return [
    ...(full || servers.length > 1 ? [card('rackSwitch')] : []),
    ...(share ? [card('rackShare')] : []),
    ...(servers.some((m) => m.rack?.id === 'full')
      ? [card('rackCircuits', { goal: second ? undefined : 'The Shop sells the second one: Wall circuit.' })]
      : []),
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
    cards = s.site.racks.length > 0 ? [...trouble(s, room), ...firstServer(s, room), ...lessons(s, room)] : buy;
  return cards.find((c) => !st.acks.includes(c.topic)) ?? null;
}

/** For the test that keeps the pages short. */
export const RACK_TEXTS: readonly string[] = Object.values(CARDS).map((c) => c.text);
